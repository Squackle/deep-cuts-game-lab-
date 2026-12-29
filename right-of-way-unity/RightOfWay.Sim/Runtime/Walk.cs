using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Text;

namespace RightOfWay.Sim
{
    /// <summary>
    /// Street junctions and the walkable pieces between them (walk.mjs walkGraph),
    /// in compressed rows: junction i's neighbours are To[Off[i] .. Off[i + 1]) at
    /// Len metres (float, as the web game keeps them). Order lists the junctions
    /// that have a walkable piece, sorted by their 250 m cell Keys.
    /// </summary>
    public sealed class WalkGraph
    {
        public int[] X, Y, Off, To, Order;
        public float[] Len;
        public double[] Keys;

        internal sealed class PerZones
        {
            public (int J, double D)[][] Joins;
            public readonly Dictionary<string, List<(int Id, double D)>> Sheds = new Dictionary<string, List<(int, double)>>();
        }
        // walk.mjs caches each zone's join and each stop's walkshed by graph and zone list.
        internal readonly ConditionalWeakTable<object, PerZones> Cache = new ConditionalWeakTable<object, PerZones>();
    }

    /// <summary>A paid platform link onto the streets (service-rules.mjs platform crossings).</summary>
    public sealed class Crossing
    {
        public Vec2 To;
        /// <summary>"bridge" or anything else (a tunnel).</summary>
        public string Kind;
    }

    /// <summary>
    /// walk.mjs: riders walk to a stop along the street network, not in a
    /// straight line, so a freeway, river or rail yard between a home and a stop
    /// makes the walk as long as the way round it. Interstates and their ramps
    /// can't be walked (walk.bin).
    /// </summary>
    public static class Walk
    {
        /// <summary>Street metres per straight metre in a US grid: a stop's walk limit is its radius times this.</summary>
        public const double Detour = 1.3;
        /// <summary>A point joins the streets at junctions within this many metres...</summary>
        public const double JoinMetres = 250;
        /// <summary>...or the nearest one within this many.</summary>
        public const double Far = 600;

        const double CellSize = 250;

        /// <summary>One bit per street piece (walk.bin): set means no walking on it.</summary>
        public static bool Blocked(byte[] flags, int k) =>
            flags != null && (k >> 3) < flags.Length && ((flags[k >> 3] >> (k & 7)) & 1) != 0;

        static double CellOf(double x, double y) =>
            (Math.Floor(x / CellSize) + 4000) * 8192 + Math.Floor(y / CellSize) + 4000;

        /// <summary>
        /// Reads streets.bin (little-endian): uint32 junction count, then for each
        /// street piece uint32 a, uint32 b (its end junctions), uint32 n (points),
        /// int32 x, int32 y (first point, metres), and n − 1 pairs of int8 dx, dy
        /// steps to each next point. flags: walk.bin, one bit per piece in that
        /// order (set = interstate or ramp, not walkable), or null.
        /// </summary>
        public static WalkGraph Graph(byte[] streets, byte[] flags = null)
        {
            var buf = new ReadOnlySpan<byte>(streets);
            int junctions = (int)BinaryPrimitives.ReadUInt32LittleEndian(buf);
            var x = new int[junctions];
            var y = new int[junctions];
            var has = new byte[junctions];
            var from = new List<int>();
            var dest = new List<int>();
            var size = new List<double>();
            for (int k = 4, piece = 0; k < streets.Length; piece++)
            {
                int a = (int)BinaryPrimitives.ReadUInt32LittleEndian(buf.Slice(k)),
                    b = (int)BinaryPrimitives.ReadUInt32LittleEndian(buf.Slice(k + 4)),
                    n = (int)BinaryPrimitives.ReadUInt32LittleEndian(buf.Slice(k + 8));
                int px = BinaryPrimitives.ReadInt32LittleEndian(buf.Slice(k + 12)),
                    py = BinaryPrimitives.ReadInt32LittleEndian(buf.Slice(k + 16));
                double length = 0;
                x[a] = px;
                y[a] = py;
                has[a] = 1;
                k += 20;
                for (int j = 1; j < n; j++)
                {
                    int dx = (sbyte)streets[k++], dy = (sbyte)streets[k++];
                    length += JsMath.Hypot(dx, dy);
                    px += dx;
                    py += dy;
                }
                x[b] = px;
                y[b] = py;
                has[b] = 1;
                if (a == b || Blocked(flags, piece)) continue;
                from.Add(a); from.Add(b);
                dest.Add(b); dest.Add(a);
                size.Add(length); size.Add(length);
            }
            var off = new int[junctions + 1];
            foreach (var a in from) off[a + 1]++;
            for (int i = 0; i < junctions; i++) off[i + 1] += off[i];
            var to = new int[dest.Count];
            var len = new float[dest.Count];
            var fill = new int[junctions];
            Array.Copy(off, fill, junctions);
            for (int e = 0; e < from.Count; e++)
            {
                int at = fill[from[e]]++;
                to[at] = dest[e];
                len[at] = (float)size[e];
            }
            // Junctions bucketed into 250 m cells, sorted (stably) so each cell is one run.
            var cells = new List<int>();
            for (int i = 0; i < junctions; i++)
                if (has[i] != 0 && off[i + 1] > off[i]) cells.Add(i);
            var order = cells.OrderBy(i => CellOf(x[i], y[i])).ToArray();
            var keys = order.Select(i => CellOf(x[i], y[i])).ToArray();
            return new WalkGraph { X = x, Y = y, Off = off, To = to, Len = len, Order = order, Keys = keys };
        }

        // First index in keys at or after k.
        static int Lower(double[] keys, double k)
        {
            int lo = 0, hi = keys.Length;
            while (lo < hi)
            {
                int mid = (lo + hi) >> 1;
                if (keys[mid] < k) lo = mid + 1;
                else hi = mid;
            }
            return lo;
        }

        /// <summary>Junctions within r metres of p: visit(junction, straight metres).</summary>
        public static void Around(WalkGraph g, Vec2 p, double r, Action<int, double> visit)
        {
            double px = p.X, py = p.Y, r2 = r * r;
            for (double a = Math.Floor((px - r) / CellSize); a <= Math.Floor((px + r) / CellSize); a++)
            {
                double b0 = Math.Floor((py - r) / CellSize), b1 = Math.Floor((py + r) / CellSize),
                    k0 = (a + 4000) * 8192 + b0 + 4000;
                for (int i = Lower(g.Keys, k0); i < g.Keys.Length; i++)
                {
                    if (g.Keys[i] > k0 + (b1 - b0)) break;
                    int j = g.Order[i];
                    double dx = g.X[j] - px, dy = g.Y[j] - py, d2 = dx * dx + dy * dy;
                    if (d2 <= r2) visit(j, Math.Sqrt(d2));
                }
            }
        }

        /// <summary>Where a point joins the streets: junctions within JoinMetres, or the nearest within Far. Empty off-grid.</summary>
        public static (int J, double D)[] Join(WalkGraph g, Vec2 p)
        {
            var output = new List<(int, double)>();
            Around(g, p, JoinMetres, (j, d) => output.Add((j, d)));
            if (output.Count > 0) return output.ToArray();
            int best = -1;
            double dist = double.PositiveInfinity;
            Around(g, p, Far, (j, d) =>
            {
                if (d < dist) { best = j; dist = d; }
            });
            return best < 0 ? Array.Empty<(int, double)>() : new[] { (best, dist) };
        }

        /// <summary>Approach metres over a platform link, ramps or stairs at both ends included.</summary>
        public static double CrossingLength(Vec2 p, Crossing link) =>
            JsMath.Hypot(p.X - link.To.X, p.Y - link.To.Y) + (link.Kind == "bridge" ? 90 : 45);

        /// <summary>Street metres from p to every junction within limit (junction → metres).</summary>
        public static Dictionary<int, double> Spread(WalkGraph g, Vec2 p, double limit, IReadOnlyList<Crossing> crossings = null)
        {
            var seen = new Dictionary<int, double>();
            // Binary heap on metres, exactly as walk.mjs keeps it.
            var hd = new List<double>();
            var hj = new List<int>();
            void Push(int j, double d)
            {
                if (d > limit || d >= (seen.TryGetValue(j, out var s) ? s : double.PositiveInfinity)) return;
                seen[j] = d;
                int k = hd.Count;
                hd.Add(0); hj.Add(0);
                while (k != 0 && hd[(k - 1) >> 1] > d)
                {
                    hd[k] = hd[(k - 1) >> 1];
                    hj[k] = hj[(k - 1) >> 1];
                    k = (k - 1) >> 1;
                }
                hd[k] = d;
                hj[k] = j;
            }
            var start = Join(g, p);
            foreach (var (j, d) in start) Push(j, d);
            // A paid platform link enters the street graph at its far junction.
            if (crossings != null)
                foreach (var link in crossings)
                {
                    double metres = CrossingLength(p, link);
                    Around(g, link.To, 1, (j, d) => Push(j, metres + d));
                }
            while (hd.Count > 0)
            {
                double topD = hd[0];
                int topJ = hj[0];
                int last = hd.Count - 1;
                double endD = hd[last];
                int endJ = hj[last];
                hd.RemoveAt(last); hj.RemoveAt(last);
                if (hd.Count > 0)
                {
                    int k = 0;
                    for (;;)
                    {
                        int c = k * 2 + 1;
                        if (c >= hd.Count) break;
                        if (c + 1 < hd.Count && hd[c + 1] < hd[c]) c++;
                        if (endD <= hd[c]) break;
                        hd[k] = hd[c];
                        hj[k] = hj[c];
                        k = c;
                    }
                    hd[k] = endD;
                    hj[k] = endJ;
                }
                if (topD > seen[topJ]) continue;
                for (int e = g.Off[topJ]; e < g.Off[topJ + 1]; e++) Push(g.To[e], topD + g.Len[e]);
            }
            return seen;
        }

        static WalkGraph.PerZones For(WalkGraph g, object zones) => g.Cache.GetValue(zones, _ => new WalkGraph.PerZones());

        static (int J, double D)[] ZoneJoin(WalkGraph g, WalkGraph.PerZones m, IReadOnlyList<Vec2> zones, int id)
        {
            var list = m.Joins;
            if (list == null)
                lock (m)
                    list = m.Joins ?? (m.Joins = new (int, double)[zones.Count][]);
            return list[id] ?? (list[id] = Join(g, zones[id]));
        }

        /// <summary>candidates(p, r, visit): the zones within r metres of p in a straight line, visit(zone, metres).</summary>
        public delegate void Candidates(Vec2 p, double r, Action<int, double> visit);

        static string ShedKey(Vec2 p, double limit, IReadOnlyList<Crossing> crossings)
        {
            var sb = new StringBuilder();
            sb.Append(JsMath.Str(p.X)).Append(',').Append(JsMath.Str(p.Y)).Append(',').Append(JsMath.Str(limit));
            if (crossings != null && crossings.Count > 0)
            {
                sb.Append('|');
                foreach (var c in crossings)
                    sb.Append(JsMath.Str(c.To.X)).Append(',').Append(JsMath.Str(c.To.Y)).Append(',').Append(c.Kind).Append(';');
            }
            return sb.ToString();
        }

        /// <summary>
        /// Census cells a stop at p serves on foot, with the street metres to each:
        /// visit(zone, metres) for every zone within limit. A stop with no street
        /// near it falls back to straight lines (candidates at limit / Detour).
        /// Cached by graph, zone list (by reference), stop and limit, so the
        /// candidates for one zone list must always be the same. Safe to call from
        /// several threads.
        /// </summary>
        public static void Walkshed(WalkGraph g, IReadOnlyList<Vec2> zones, Vec2 p, double limit, Candidates candidates,
            Action<int, double> visit, IReadOnlyList<Crossing> crossings = null)
        {
            var mine = For(g, zones);
            string key = ShedKey(p, limit, crossings);
            List<(int Id, double D)> list;
            lock (mine.Sheds) mine.Sheds.TryGetValue(key, out list);
            if (list == null)
            {
                list = new List<(int, double)>();
                var found = list;
                if ((crossings == null || crossings.Count == 0) && Join(g, p).Length == 0)
                    candidates(p, limit / Detour, (id, d) => found.Add((id, d)));
                else
                {
                    var reached = Spread(g, p, limit, crossings);
                    candidates(p, limit, (id, _) =>
                    {
                        var z = ZoneJoin(g, mine, zones, id);
                        double best = double.PositiveInfinity;
                        foreach (var (j, d) in z)
                            if (reached.TryGetValue(j, out var r) && r + d < best) best = r + d;
                        if (best <= limit) found.Add((id, best));
                    });
                }
                lock (mine.Sheds)
                {
                    if (mine.Sheds.Count > 20000) mine.Sheds.Clear();
                    mine.Sheds[key] = list;
                }
            }
            foreach (var (id, d) in list) visit(id, d);
        }
    }
}
