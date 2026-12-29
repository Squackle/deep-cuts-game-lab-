using System;
using System.Collections.Generic;
using System.Linq;

namespace RightOfWay.Sim
{
    /// <summary>One old rail section you can buy (corridors.mjs corridors).</summary>
    public sealed class Corridor
    {
        public string Id, Legacy, Name;
        public double Km;
        /// <summary>Flat [x, y, ...] lines (one per section).</summary>
        public List<double[]> Lines;
        /// <summary>[left, top, right, bottom]</summary>
        public double[] Box;
        /// <summary>Halfway along the section.</summary>
        public double[] Mid;
    }

    /// <summary>The nearest point on a corridor (corridors.mjs nearCorridor).</summary>
    public sealed class CorridorHit
    {
        public Corridor C;
        public Vec2 P;
        public double D;
    }

    /// <summary>
    /// corridors.mjs: old rail corridors (abandoned, disused and razed railways,
    /// rails.json's "old" group). Rail built along one you own buys no rights,
    /// costs less at surface level, goes up faster and carries freight at night.
    /// Module state, set once on load (SetOld, SetBought), as in the web game.
    /// </summary>
    public static class Corridors
    {
        const double Cell = 30;
        static long Key(long i, long j) => (i + 20000) * 40000 + (j + 20000);

        // Cell key → corridor index; cells where sections overlap list their candidates.
        static Dictionary<long, int> single;
        static Dictionary<long, List<Corridor>> many;
        /// <summary>Longest first.</summary>
        public static List<Corridor> List { get; private set; } = new List<Corridor>();
        static HashSet<string> bought = new HashSet<string>();
        static bool every;

        /// <summary>Rail rules on an old corridor (engine.mjs quote, works.mjs pace).</summary>
        public static class Reuse
        {
            /// <summary>Share of the base track rate saved at surface level.</summary>
            public const double Surface = 0.3;
            /// <summary>Share of build time saved on surface stretches.</summary>
            public const double Faster = 0.3;
            /// <summary>$M per km to buy a corridor outright.</summary>
            public const double Price = 1;
            /// <summary>Shorter pieces (km) are left alone.</summary>
            public const double Least = 1;
        }

        /// <summary>Freight on your own track: $M a month per km, least km for night freight, modes that carry it.</summary>
        public static class Freight
        {
            public const double Fee = 0.005, Least = 0.5;
            public static readonly int[] Modes = { 2, 3 };
            public static bool Carries(int mode) => Array.IndexOf(Modes, mode) >= 0;
        }

        static (double X, double Y, double D) Segment(double px, double py, double ax, double ay, double bx, double by)
        {
            double dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
            double t = l != 0 ? Math.Max(0, Math.Min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
            return (ax + t * dx, ay + t * dy, JsMath.Hypot(px - ax - t * dx, py - ay - t * dy));
        }

        static double Length(IReadOnlyList<double> l)
        {
            double m = 0;
            for (int k = 2; k < l.Count; k += 2) m += JsMath.Hypot(l[k] - l[k - 2], l[k + 1] - l[k - 1]);
            return m;
        }

        static string TownAt(double x, double y)
        {
            string best = "";
            double d = double.PositiveInfinity;
            foreach (var t in Region.Current.Towns)
            {
                if (t.People < 2500) continue;
                double v = JsMath.Hypot(t.X - x, t.Y - y);
                if (v < d) { best = t.Name; d = v; }
            }
            return best;
        }

        // ---- rail-sections.mjs: purchase sections follow the source geometry ----
        sealed class Node { public double X, Y; public List<Edge> Edges = new List<Edge>(); }
        sealed class Edge { public Node A, B; public bool Used; }

        /// <summary>
        /// rail-sections.mjs sections(): through runs split at forks and ends, then
        /// closed loops, each cut evenly into pieces of at most 10 km.
        /// </summary>
        public static List<double[]> Sections(IEnumerable<IReadOnlyList<double>> lines)
        {
            var nodes = new Dictionary<string, Node>();
            var order = new List<Node>();
            Node NodeAt(double x, double y)
            {
                var k = JsMath.Str(x) + "," + JsMath.Str(y);
                if (!nodes.TryGetValue(k, out var n))
                {
                    nodes[k] = n = new Node { X = x, Y = y };
                    order.Add(n);
                }
                return n;
            }
            foreach (var line in lines)
            {
                var a = NodeAt(line[0], line[1]);
                for (int i = 2; i < line.Count; i += 2)
                {
                    var b = NodeAt(line[i], line[i + 1]);
                    if (a == b) continue;
                    var edge = new Edge { A = a, B = b };
                    a.Edges.Add(edge);
                    b.Edges.Add(edge);
                    a = b;
                }
            }
            var output = new List<double[]>();
            foreach (var loops in new[] { false, true })
                foreach (var n in order)
                {
                    if ((n.Edges.Count == 2) != loops) continue;
                    foreach (var start in n.Edges)
                    {
                        if (start.Used) continue;
                        var path = new List<Node> { n };
                        Node at = n;
                        Edge edge = start;
                        double metres = 0;
                        while (edge != null && !edge.Used)
                        {
                            edge.Used = true;
                            var next = edge.A == at ? edge.B : edge.A;
                            metres += JsMath.Hypot(next.X - at.X, next.Y - at.Y);
                            path.Add(next);
                            at = next;
                            edge = at.Edges.Count == 2 ? at.Edges.FirstOrDefault(e => !e.Used) : null;
                        }
                        Divide(path, metres, output);
                    }
                }
            return output;
        }

        // No section exceeds 10 km; even cuts avoid a tiny last piece.
        static void Divide(List<Node> path, double metres, List<double[]> output)
        {
            double count = Math.Ceiling(metres / 10000), size = metres / count;
            double part = 1, along = 0;
            var line = new List<double> { path[0].X, path[0].Y };
            for (int i = 1; i < path.Count; i++)
            {
                Node a = path[i - 1], b = path[i];
                double dx = b.X - a.X, dy = b.Y - a.Y, len = JsMath.Hypot(dx, dy);
                while (part < count && part * size <= along + len)
                {
                    double t = (part * size - along) / len;
                    double x = a.X + t * dx, y = a.Y + t * dy;
                    line.Add(x);
                    line.Add(y);
                    output.Add(line.ToArray());
                    line = new List<double> { x, y };
                    part++;
                }
                if (line[line.Count - 2] != b.X || line[line.Count - 1] != b.Y) { line.Add(b.X); line.Add(b.Y); }
                along += len;
            }
            output.Add(line.ToArray());
        }

        static string RoundJoin(double x, double y) => JsMath.Str(JsMath.Round(x)) + "," + JsMath.Str(JsMath.Round(y));

        /// <summary>
        /// Builds the corridor list and cell index from rails.json's "old" group:
        /// every group's lines, flat [x, y, ...], in the order JS Object.values(old).flat()
        /// gives them (the file's key order, since its keys are "x,y" strings). Null
        /// clears it, so no track counts as old.
        /// </summary>
        public static void SetOld(IReadOnlyList<IReadOnlyList<double>> lines)
        {
            List = new List<Corridor>();
            if (lines == null) { single = null; many = null; return; }
            int count = lines.Count;
            var up = new int[count];
            for (int i = 0; i < count; i++) up[i] = i;
            int Find(int i) => up[i] == i ? i : (up[i] = Find(up[i]));
            var boxes = new double[count][];
            for (int i = 0; i < count; i++)
            {
                var l = lines[i];
                var b = new[] { double.PositiveInfinity, double.PositiveInfinity, double.NegativeInfinity, double.NegativeInfinity };
                for (int k = 0; k < l.Count; k += 2)
                {
                    b[0] = Math.Min(b[0], l[k]);
                    b[1] = Math.Min(b[1], l[k + 1]);
                    b[2] = Math.Max(b[2], l[k]);
                    b[3] = Math.Max(b[3], l[k + 1]);
                }
                boxes[i] = b;
            }
            for (int i = 0; i < count; i++)
            {
                var l = lines[i];
                foreach (var e in new[] { 0, l.Count - 2 })
                {
                    double x = l[e], y = l[e + 1];
                    for (int j = 0; j < count; j++)
                    {
                        var b = boxes[j];
                        var L = lines[j];
                        if (j == i || x < b[0] - 250 || x > b[2] + 250 || y < b[1] - 250 || y > b[3] + 250) continue;
                        for (int k = 2; k < L.Count; k += 2)
                            if (Segment(x, y, L[k - 2], L[k - 1], L[k], L[k + 1]).D < 250)
                            {
                                int ri = Find(i), rj = Find(j);
                                up[ri] = rj;
                                break;
                            }
                    }
                }
            }
            var sets = new Dictionary<int, List<int>>();
            var setOrder = new List<List<int>>();
            for (int i = 0; i < count; i++)
            {
                int r = Find(i);
                if (!sets.TryGetValue(r, out var s)) { sets[r] = s = new List<int>(); setOrder.Add(s); }
                s.Add(i);
            }
            var named = new Dictionary<string, int>();
            var used = new HashSet<string>();
            var found = new List<Corridor>();
            foreach (var ids in setOrder)
            {
                var ls = ids.Select(i => lines[i]).ToList();
                double km = 0;
                foreach (var l in ls) km = km + Length(l);
                km /= 1000;
                if (km < Reuse.Least) continue;
                var ends = new List<(double X, double Y)>();
                foreach (var l in ls)
                {
                    ends.Add((l[0], l[1]));
                    ends.Add((l[l.Count - 2], l[l.Count - 1]));
                }
                var far = new[] { ends[0], ends[0] };
                double d = -1;
                foreach (var a in ends)
                    foreach (var b in ends)
                    {
                        double v = JsMath.Hypot(a.X - b.X, a.Y - b.Y);
                        if (v > d) { far = new[] { a, b }; d = v; }
                    }
                double cmp = far[0].X - far[1].X;
                if (!JsMath.Truthy(cmp)) cmp = far[0].Y - far[1].Y;
                if (cmp > 0) far = new[] { far[1], far[0] };
                string legacy = RoundJoin(far[0].X / 100, far[0].Y / 100);
                foreach (var line in Sections(ls))
                {
                    double metres = Length(line);
                    string ta = TownAt(line[0], line[1]), tb = TownAt(line[line.Length - 2], line[line.Length - 1]);
                    string bas = ta == tb ? ta : ta + " – " + tb;
                    if (bas.Length == 0) bas = "Old rail";
                    int n = (named.TryGetValue(bas, out var c0) ? c0 : 0) + 1;
                    named[bas] = n;
                    var box = new[] { double.PositiveInfinity, double.PositiveInfinity, double.NegativeInfinity, double.NegativeInfinity };
                    double[] mid = null;
                    double remaining = metres / 2;
                    for (int i = 0; i < line.Length; i += 2)
                    {
                        double x = line[i], y = line[i + 1];
                        box[0] = Math.Min(box[0], x);
                        box[1] = Math.Min(box[1], y);
                        box[2] = Math.Max(box[2], x);
                        box[3] = Math.Max(box[3], y);
                        if (i != 0 && mid == null)
                        {
                            double dx = x - line[i - 2], dy = y - line[i - 1], dd = JsMath.Hypot(dx, dy);
                            if (remaining <= dd)
                                mid = new[] { line[i - 2] + (dx * remaining) / dd, line[i - 1] + (dy * remaining) / dd };
                            remaining -= dd;
                        }
                    }
                    var endKeys = new List<string>
                    {
                        RoundJoin(line[0], line[1]),
                        RoundJoin(line[line.Length - 2], line[line.Length - 1]),
                    };
                    endKeys.Sort(string.CompareOrdinal);
                    // mid is always found on a line of two points or more; JS would throw otherwise.
                    string key = "rail:" + endKeys[0] + "|" + endKeys[1] + "|" + RoundJoin(mid[0], mid[1]);
                    string id = key;
                    int suffix = 1;
                    while (used.Contains(id)) id = key + ":" + suffix++;
                    used.Add(id);
                    found.Add(new Corridor
                    {
                        Id = id,
                        Legacy = legacy,
                        Name = n > 1 ? bas + " " + n : bas,
                        Km = metres / 1000,
                        Lines = new List<double[]> { line },
                        Box = box,
                        Mid = mid,
                    });
                }
            }
            // Stable, longest first (JS sort is stable).
            List = found.OrderByDescending(c => c.Km).ToList();
            single = new Dictionary<long, int>();
            many = new Dictionary<long, List<Corridor>>();
            for (int index = 0; index < List.Count; index++)
            {
                var c = List[index];
                foreach (var line in c.Lines)
                    for (int k = 2; k < line.Length; k += 2)
                    {
                        double ax = line[k - 2], ay = line[k - 1], dx = line[k] - ax, dy = line[k + 1] - ay,
                            n = Math.Max(1, Math.Ceiling(JsMath.Hypot(dx, dy) / (Cell / 2)));
                        for (double s = 0; s <= n; s++)
                        {
                            long i = (long)Math.Floor((ax + (dx * s) / n) / Cell),
                                j = (long)Math.Floor((ay + (dy * s) / n) / Cell);
                            for (int u = -1; u <= 1; u++)
                                for (int v = -1; v <= 1; v++)
                                {
                                    long cell = Key(i + u, j + v);
                                    if (many.TryGetValue(cell, out var list))
                                    {
                                        if (list[list.Count - 1] != c) list.Add(c);
                                    }
                                    else if (!single.TryGetValue(cell, out var prev)) single[cell] = index;
                                    else if (prev != index)
                                    {
                                        single.Remove(cell);
                                        many[cell] = new List<Corridor> { List[prev], c };
                                    }
                                }
                        }
                    }
            }
        }

        public static bool HasOld => single != null;

        /// <summary>The corridors you own, by id (or legacy id); all of them in the sandbox and shared views.</summary>
        public static void SetBought(IEnumerable<string> ids) { every = false; bought = new HashSet<string>(ids ?? Array.Empty<string>()); }
        public static void SetBoughtAll() { every = true; bought = new HashSet<string>(); }

        public static bool Owns(Corridor c) => c != null && (every || bought.Contains(c.Id) || bought.Contains(c.Legacy));
        public static Corridor ById(string id) => List.FirstOrDefault(c => c.Id == id);
        public static double PriceOf(Corridor c) => Math.Max(0.001, JsMath.Round(c.Km * Reuse.Price * 1000) / 1000);

        /// <summary>The corridor at (x, y), bought or not, or null.</summary>
        public static Corridor CorridorAt(double x, double y)
        {
            if (single == null) return null;
            long k = Key((long)Math.Floor(x / Cell), (long)Math.Floor(y / Cell));
            // A longer neighbour must not take the last 30 m of a bought section.
            if (many.TryGetValue(k, out var list)) return NearCorridor(new Vec2(x, y), double.PositiveInfinity, false, list)?.C;
            return single.TryGetValue(k, out var i) ? List[i] : null;
        }

        public static bool OnOld(double x, double y) => CorridorAt(x, y) != null;
        public static bool OnMine(double x, double y) => Owns(CorridorAt(x, y));

        /// <summary>Metres of a path that run along a corridor you own (any corridor with mine false), sampled every 20 m.</summary>
        public static double OldAlong(IReadOnlyList<Vec2> path, bool mine = true)
        {
            if (single == null || path == null) return 0;
            double m = 0;
            for (int j = 1; j < path.Count; j++)
            {
                Vec2 a = path[j - 1], b = path[j];
                double len = JsMath.Hypot(b.X - a.X, b.Y - a.Y), n = Math.Ceiling(len / 20);
                for (double k = 0; k < n; k++)
                {
                    var c = CorridorAt(a.X + ((b.X - a.X) * (k + 0.5)) / n, a.Y + ((b.Y - a.Y) * (k + 0.5)) / n);
                    if (c != null && (!mine || Owns(c))) m += len / n;
                }
            }
            return m;
        }

        /// <summary>The nearest point on a corridor within reach metres of p (only ones you own with mine), or null.</summary>
        public static CorridorHit NearCorridor(Vec2 p, double reach, bool mine = false, IReadOnlyList<Corridor> candidates = null)
        {
            CorridorHit best = null;
            foreach (var c in candidates ?? List)
            {
                if (mine && !Owns(c)) continue;
                var b = c.Box;
                if (p.X < b[0] - reach || p.X > b[2] + reach || p.Y < b[1] - reach || p.Y > b[3] + reach) continue;
                foreach (var l in c.Lines)
                    for (int k = 2; k < l.Length; k += 2)
                    {
                        var (x, y, d) = Segment(p.X, p.Y, l[k - 2], l[k - 1], l[k], l[k + 1]);
                        if (d <= reach && (best == null || d < best.D))
                            best = new CorridorHit { C = c, P = new Vec2(JsMath.Round(x), JsMath.Round(y)), D = d };
                    }
            }
            return best;
        }

        /// <summary>
        /// Freight fees for a month ($M): each owned corridor km under surface light
        /// rail or regional track pays once, however many lines share it.
        /// </summary>
        public static double FreightFee(IEnumerable<LineStats> stats)
        {
            var km = new Dictionary<string, double>();
            var order = new List<string>();
            foreach (var t in stats)
            {
                if (t?.Carried == null) continue;
                foreach (var kv in t.Carried)
                {
                    if (!km.TryGetValue(kv.Key, out var had)) { order.Add(kv.Key); had = 0; }
                    km[kv.Key] = JsMath.Or0(had) + kv.Value;
                }
            }
            double fee = 0;
            foreach (var id in order)
            {
                double v = km[id];
                var c = ById(id);
                fee += Math.Min(v, c != null ? c.Km : v) * Freight.Fee;
            }
            return fee;
        }
    }
}
