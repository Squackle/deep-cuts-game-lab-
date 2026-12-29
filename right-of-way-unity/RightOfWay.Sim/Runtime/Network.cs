using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace RightOfWay.Sim
{
    /// <summary>
    /// Riders route over the whole network (engine.mjs routes): walk to a stop,
    /// wait, ride, change lines where stations sit close together, and walk from
    /// the last stop. Generalized minutes include fares at 3 minutes a dollar.
    ///
    /// The graph is kept as flat arrays (compressed rows), and the best path from
    /// every stop is found on its own core: rows don't share any writes, so the
    /// result is the same whichever core finishes first.
    /// </summary>
    public sealed class Network
    {
        public int N;
        public int[] Base;
        public short[] LineOf, StopOf;
        public double[] X, Y;
        /// <summary>Generalized minutes from node s to node e at [s * N + e] (float, as the web game keeps it).</summary>
        public float[] Time;
        /// <summary>Minutes on board from s to e.</summary>
        public float[] Ride;
        /// <summary>The node before e on the best path from s, or −1.</summary>
        public int[] From;
        public double[] Wait;
        public Fares.LinePrice[] Price;

        // Edges as compressed rows: node u's edges are EdgeStart[u] .. EdgeStart[u + 1].
        public int[] EdgeStart, EdgeTo;
        public double[] EdgeCost, EdgeRide;

        /// <summary>How long the last Build took, in milliseconds.</summary>
        public double Milliseconds;

        /// <summary>A snapshot to route: the lines and their timetables.</summary>
        public sealed class Input
        {
            public IReadOnlyList<Line> Lines;
            public IReadOnlyList<LineStats> Stats;

            /// <summary>size × size crossing bus and rail lines 600 m apart, for checks and benchmarks.</summary>
            public static Input TestGrid(int size, double spacing = 600)
            {
                var lines = new Line[2 * size];
                var stats = new LineStats[2 * size];
                for (int i = 0; i < size; i++)
                    for (int d = 0; d < 2; d++)
                    {
                        var pts = new Vec2[size];
                        var times = new double[size];
                        for (int k = 0; k < size; k++)
                        {
                            pts[k] = d == 0 ? new Vec2(k * spacing, i * spacing) : new Vec2(i * spacing + 15, k * spacing);
                            times[k] = k * 2.1;
                        }
                        lines[2 * i + d] = new Line { Mode = i % 3, Fare = 1.5 + 0.25 * d, Points = pts };
                        stats[2 * i + d] = new LineStats { Times = times, Every = 6 + i % 5 };
                    }
                return new Input { Lines = lines, Stats = stats };
            }
        }

        public static Network Build(IReadOnlyList<Line> lines, IReadOnlyList<LineStats> stats,
            Fares.LinePrice[] price = null, int maxThreads = 0)
        {
            var clock = System.Diagnostics.Stopwatch.StartNew();
            price = price ?? Fares.Prices(lines);
            var net = new Network { Price = price };
            int n = 0;
            net.Base = new int[lines.Count];
            for (int i = 0; i < lines.Count; i++) { net.Base[i] = n; n += lines[i].Points.Length; }
            net.N = n;
            var line = net.LineOf = new short[n];
            var stop = net.StopOf = new short[n];
            var X = net.X = new double[n];
            var Y = net.Y = new double[n];
            var adj = new List<double>[n];
            for (int u = 0; u < n; u++) adj[u] = new List<double>();
            for (int i = 0; i < lines.Count; i++)
            {
                var l = lines[i];
                var times = stats[i].Times;
                for (int k = 0; k < l.Points.Length; k++)
                {
                    int u = net.Base[i] + k;
                    line[u] = (short)i;
                    stop[u] = (short)k;
                    X[u] = l.Points[k].X;
                    Y[u] = l.Points[k].Y;
                    if (k > 0)
                    {
                        double t = times[k] - times[k - 1];
                        var L = price[i].Ladder;
                        double c = t + Math.Abs(L[k] - L[k - 1]) * 3;
                        adj[u].Add(u - 1); adj[u].Add(c); adj[u].Add(t);
                        adj[u - 1].Add(u); adj[u - 1].Add(c); adj[u - 1].Add(t);
                    }
                }
            }
            var wait = net.Wait = new double[lines.Count];
            for (int i = 0; i < lines.Count; i++)
                wait[i] = (stats[i].Every ?? Engine.Modes[lines[i].Mode].Every) / 2;
            double r2 = Engine.Change.Reach * Engine.Change.Reach;
            for (int u = 0; u < n; u++)
            {
                double x = X[u], y = Y[u];
                for (int v = u + 1; v < n; v++)
                {
                    if (line[u] == line[v]) continue;
                    double dx = X[v] - x, dy = Y[v] - y, d2 = dx * dx + dy * dy;
                    if (d2 > r2) continue;
                    double distance = Math.Sqrt(d2),
                        walk = distance / Engine.Change.Pace + Engine.Change.Penalty,
                        fu = price[line[u]].Base,
                        fv = price[line[v]].Base;
                    var lv = lines[line[v]];
                    var lu = lines[line[u]];
                    adj[u].Add(v); adj[u].Add(walk + ServiceRules.TransferWait(lv, lv.Points[stop[v]], wait[line[v]], distance) + Math.Max(0, fv - fu) * 3); adj[u].Add(0);
                    adj[v].Add(u); adj[v].Add(walk + ServiceRules.TransferWait(lu, lu.Points[stop[u]], wait[line[u]], distance) + Math.Max(0, fu - fv) * 3); adj[v].Add(0);
                }
            }
            // Flatten to compressed rows, keeping each node's edge order (ties break the same way).
            net.EdgeStart = new int[n + 1];
            for (int u = 0; u < n; u++) net.EdgeStart[u + 1] = net.EdgeStart[u] + adj[u].Count / 3;
            int m = net.EdgeStart[n];
            net.EdgeTo = new int[m];
            net.EdgeCost = new double[m];
            net.EdgeRide = new double[m];
            for (int u = 0; u < n; u++)
            {
                var e = adj[u];
                int at = net.EdgeStart[u];
                for (int j = 0; j < e.Count; j += 3, at++)
                {
                    net.EdgeTo[at] = (int)e[j];
                    net.EdgeCost[at] = e[j + 1];
                    net.EdgeRide[at] = e[j + 2];
                }
            }
            net.Solve(maxThreads);
            net.Milliseconds = clock.Elapsed.TotalMilliseconds;
            return net;
        }

        void Solve(int maxThreads)
        {
            int n = N;
            Time = new float[(long)n * n];
            Ride = new float[(long)n * n];
            From = new int[(long)n * n];
            var options = new ParallelOptions { MaxDegreeOfParallelism = maxThreads > 0 ? maxThreads : Environment.ProcessorCount };
            Parallel.For(0, n, options,
                () => new Scratch(n),
                (s, _, scratch) => { Row(s, scratch); return scratch; },
                _ => { });
        }

        sealed class Scratch
        {
            public readonly int[] Heap;
            public readonly byte[] Done;
            public Scratch(int n) { Heap = new int[n * 8 + 8]; Done = new byte[n]; }
        }

        /// <summary>Dijkstra from one node, the web game's heap and tie-breaking exactly.</summary>
        void Row(int s, Scratch scratch)
        {
            int n = N;
            long o = (long)s * n;
            var time = Time;
            var ride = Ride;
            var from = From;
            var heap = scratch.Heap;
            var done = scratch.Done;
            for (int i = 0; i < n; i++) { time[o + i] = float.PositiveInfinity; from[o + i] = -1; ride[o + i] = 0; done[i] = 0; }
            time[o + s] = 0;
            int size = 0;
            void Push(int v)
            {
                int i = size++;
                heap[i] = v;
                while (i > 0)
                {
                    int p = (i - 1) >> 1;
                    if (time[o + heap[p]] <= time[o + v]) break;
                    heap[i] = heap[p];
                    i = p;
                }
                heap[i] = v;
            }
            int Pop()
            {
                int top = heap[0], last = heap[--size], i = 0;
                for (;;)
                {
                    int c = 2 * i + 1;
                    if (c >= size) break;
                    if (c + 1 < size && time[o + heap[c + 1]] < time[o + heap[c]]) c++;
                    if (time[o + heap[c]] >= time[o + last]) break;
                    heap[i] = heap[c];
                    i = c;
                }
                heap[i] = last;
                return top;
            }
            Push(s);
            while (size > 0)
            {
                int u = Pop();
                if (done[u] != 0) continue;
                done[u] = 1;
                double tu = time[o + u];
                for (int j = EdgeStart[u]; j < EdgeStart[u + 1]; j++)
                {
                    int v = EdgeTo[j];
                    double t = tu + EdgeCost[j];
                    if (t < time[o + v] && done[v] == 0 && size < heap.Length)
                    {
                        time[o + v] = (float)t;
                        ride[o + v] = (float)(ride[o + u] + EdgeRide[j]);
                        from[o + v] = u;
                        Push(v);
                    }
                }
            }
        }

        public sealed class Boarded
        {
            /// <summary>Lines boarded on the best path, in order.</summary>
            public List<int> Lines = new List<int>();
            /// <summary>[from node, to node] for each change made on foot between stations apart.</summary>
            public List<int> Walks = new List<int>();
        }

        readonly Dictionary<long, Boarded> paths = new Dictionary<long, Boarded>();

        /// <summary>Lines boarded on the best path from node s to node e, in order.</summary>
        public Boarded Path(int s, int e)
        {
            long key = (long)s * N + e;
            lock (paths) if (paths.TryGetValue(key, out var hit)) return hit;
            var p = new Boarded();
            p.Lines.Add(LineOf[e]);
            var walks = new List<int>();
            long o = (long)s * N;
            double apart = Engine.Change.Apart * Engine.Change.Apart;
            for (int v = e; v != s;)
            {
                int u = From[o + v];
                if (u < 0) break;
                if (LineOf[u] != LineOf[v])
                {
                    p.Lines.Add(LineOf[u]);
                    double dx = X[v] - X[u], dy = Y[v] - Y[u];
                    if (dx * dx + dy * dy > apart) { walks.Add(v); walks.Add(u); }
                }
                v = u;
            }
            p.Lines.Reverse();
            walks.Reverse();
            p.Walks = walks;
            lock (paths) paths[key] = p;
            return p;
        }

        /// <summary>The stretches ridden from node s to node e: [on, off, on, off, …] in travel order.</summary>
        public List<int> Legs(int s, int e, List<int> output = null)
        {
            output = output ?? new List<int>();
            output.Clear();
            long o = (long)s * N;
            int off = e;
            for (int v = e; v != s;)
            {
                int u = From[o + v];
                if (u < 0) break;
                if (LineOf[u] != LineOf[v]) { output.Add(off); output.Add(v); off = u; }
                v = u;
            }
            output.Add(off);
            output.Add(s);
            output.Reverse();
            return output;
        }
    }
}
