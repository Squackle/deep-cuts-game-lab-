using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;

namespace RightOfWay.Sim
{
    /// <summary>The circular curve fitted to one bend (curves.mjs fillets).</summary>
    public sealed class Fillet
    {
        public int K;
        public Vec2 P, From, To, O;
        public double R, Turn;
    }

    /// <summary>The path a train runs on a leg and its top speed (m/s) at each point.</summary>
    public sealed class LegShape
    {
        public Vec2[] Path;
        public double[] Caps;
        public Fillet[] Bends;
    }

    /// <summary>A bend that slows trains below cruise (curves.mjs slow).</summary>
    public readonly struct SlowBend
    {
        public readonly Vec2 P, Mid;
        public readonly double R, Kmh;
        public SlowBend(Vec2 p, double r, double kmh, Vec2 mid) { P = p; R = r; Kmh = kmh; Mid = mid; }
    }

    /// <summary>curves.mjs: rail legs as the widest circular curves that fit their bends.</summary>
    public static class Curves
    {
        public static class Comfort
        {
            /// <summary>Sideways push riders accept (m/s²), braking rate, straight platform (m), how far a curve may leave its bend (m).</summary>
            public const double Lateral = 1, Brake = 0.8, Platform = 80, Hug = 40;
        }

        /// <summary>Fastest a curve of radius r (m) can be run, km/h.</summary>
        public static double Limit(double r) => 3.6 * Math.Sqrt(Comfort.Lateral * r);

        const double step = Math.PI / 36;
        static readonly ConditionalWeakTable<Vec2[], LegShape> shapes = new ConditionalWeakTable<Vec2[], LegShape>();

        public static Fillet[] Fillets(Vec2[] leg)
        {
            int n = leg.Length - 1;
            var len = new double[Math.Max(0, n)];
            for (int j = 1; j <= n; j++) len[j - 1] = JsMath.Hypot(leg[j].X - leg[j - 1].X, leg[j].Y - leg[j - 1].Y);
            double Room(int j, bool toStation) =>
                toStation ? Math.Max(len[j] / 2, len[j] - Comfort.Platform) : len[j] / 2;
            var o = new List<Fillet>();
            for (int k = 1; k < n; k++)
            {
                Vec2 b = leg[k], a = leg[k - 1], c = leg[k + 1];
                double la = len[k - 1], lc = len[k];
                if (la < 0.5 || lc < 0.5) continue;
                double u1x = (a.X - b.X) / la, u1y = (a.Y - b.Y) / la,
                    u2x = (c.X - b.X) / lc, u2y = (c.Y - b.Y) / lc,
                    dot = Math.Max(-1, Math.Min(1, u1x * u2x + u1y * u2y)),
                    turn = Math.PI - Math.Acos(dot);
                if (turn < 0.004) continue;
                double half = Math.Tan(turn / 2),
                    t = Math.Min(Room(k - 1, k == 1), Room(k, k == n - 1)),
                    r = Math.Max(
                        Math.Min(1, t / half),
                        Math.Min(t / half, Comfort.Hug / (1 / Math.Cos(turn / 2) - 1))),
                    reach = Math.Min(r * half, t),
                    sx = u1x + u2x, sy = u1y + u2y,
                    sl = JsMath.Hypot(sx, sy),
                    off = JsMath.Hypot(r, reach);
                if (!JsMath.Truthy(sl)) sl = 1;
                o.Add(new Fillet
                {
                    K = k,
                    P = b,
                    R = r,
                    Turn = turn,
                    From = new Vec2(b.X + u1x * reach, b.Y + u1y * reach),
                    To = new Vec2(b.X + u2x * reach, b.Y + u2y * reach),
                    O = new Vec2(b.X + (sx / sl) * off, b.Y + (sy / sl) * off),
                });
            }
            return o.ToArray();
        }

        /// <summary>The path a train runs, with top speed (m/s) at each point: Infinity on straight track. Cached per leg array.</summary>
        public static LegShape Shape(Vec2[] leg)
        {
            if (shapes.TryGetValue(leg, out var got)) return got;
            var path = new List<Vec2> { leg[0] };
            var caps = new List<double> { double.PositiveInfinity };
            var bends = Fillets(leg);
            int at = 0;
            for (int k = 1; k < leg.Length - 1; k++)
            {
                var f = at < bends.Length && bends[at].K == k ? bends[at++] : null;
                if (f == null)
                {
                    path.Add(leg[k]);
                    caps.Add(double.PositiveInfinity);
                    continue;
                }
                double a0 = Math.Atan2(f.From.Y - f.O.Y, f.From.X - f.O.X),
                    a1 = Math.Atan2(f.To.Y - f.O.Y, f.To.X - f.O.X),
                    sweep = a1 - a0;
                while (sweep > Math.PI) sweep -= 2 * Math.PI;
                while (sweep < -Math.PI) sweep += 2 * Math.PI;
                int n = (int)Math.Max(1, Math.Ceiling(Math.Abs(sweep) / step));
                double v = Math.Sqrt(Comfort.Lateral * f.R);
                for (int i = 0; i <= n; i++)
                {
                    double a = a0 + (sweep * i) / n;
                    path.Add(new Vec2(f.O.X + f.R * Math.Cos(a), f.O.Y + f.R * Math.Sin(a)));
                    caps.Add(v);
                }
            }
            path.Add(leg[leg.Length - 1]);
            caps.Add(double.PositiveInfinity);
            got = new LegShape { Path = path.ToArray(), Caps = caps.ToArray(), Bends = bends };
            return shapes.GetValue(leg, _ => got);
        }

        /// <summary>A leg as drawn: rail legs curve, bus and BRT legs follow the streets as stored.</summary>
        public static Vec2[] Curve(Vec2[] leg, int mode) => mode >= 2 ? Shape(leg).Path : leg;

        // Seconds to run a path whose points cap the speed. ends: speed at both stations.
        static double Run(Vec2[] path, double[] caps, double cruise, double ends)
        {
            int n = path.Length;
            var v = new double[n];
            var len = new double[n];
            const double a = Comfort.Brake;
            for (int i = 0; i < n; i++) v[i] = Math.Min(cruise, caps[i]);
            v[0] = Math.Min(v[0], ends);
            v[n - 1] = Math.Min(v[n - 1], ends);
            for (int i = 1; i < n; i++) len[i] = JsMath.Hypot(path[i].X - path[i - 1].X, path[i].Y - path[i - 1].Y);
            for (int i = 1; i < n; i++) v[i] = Math.Min(v[i], Math.Sqrt(v[i - 1] * v[i - 1] + 2 * a * len[i]));
            for (int i = n - 2; i >= 0; i--) v[i] = Math.Min(v[i], Math.Sqrt(v[i + 1] * v[i + 1] + 2 * a * len[i + 1]));
            double time = 0;
            for (int i = 1; i < n; i++)
            {
                double L = len[i], p = v[i - 1], q = v[i];
                if (!JsMath.Truthy(L)) continue;
                double up = (cruise * cruise - p * p) / (2 * a),
                    down = (cruise * cruise - q * q) / (2 * a);
                if (up + down <= L)
                    time += (cruise - p) / a + (cruise - q) / a + (L - up - down) / cruise;
                else
                {
                    double top = Math.Sqrt((2 * a * L + p * p + q * q) / 2);
                    time += (top - p) / a + (top - q) / a;
                }
            }
            return time;
        }

        /// <summary>Track length (m) and minutes lost to curves on one leg, at cruise km/h.</summary>
        public static (double Length, double Lost) Slowdown(Vec2[] leg, double cruise)
        {
            var s = Shape(leg);
            var path = s.Path;
            double c = cruise / 3.6, length = 0;
            for (int i = 1; i < path.Length; i++) length += JsMath.Hypot(path[i].X - path[i - 1].X, path[i].Y - path[i - 1].Y);
            bool any = false;
            foreach (var v in s.Caps) if (v < c) { any = true; break; }
            if (!any) return (length, 0);
            return (length, Math.Max(0, Run(path, s.Caps, c, c) - length / c) / 60);
        }

        /// <summary>The bends that slow trains below cruise: where, radius, km/h and the arc's middle.</summary>
        public static List<SlowBend> Slow(Vec2[] leg, double cruise)
        {
            var o = new List<SlowBend>();
            foreach (var f in Shape(leg).Bends)
            {
                double kmh = JsMath.Round(Limit(f.R));
                if (kmh < cruise) o.Add(new SlowBend(f.P, f.R, kmh, Mid(f)));
            }
            return o;
        }

        static Vec2 Mid(Fillet f)
        {
            double x = (f.From.X + f.To.X) / 2 - f.O.X,
                y = (f.From.Y + f.To.Y) / 2 - f.O.Y,
                l = JsMath.Hypot(x, y);
            if (!JsMath.Truthy(l)) l = 1;
            return new Vec2(f.O.X + (x / l) * f.R, f.O.Y + (y / l) * f.R);
        }

        /// <summary>
        /// Where a train is a share u of the way through a leg's running time,
        /// starting and ending stopped, for animation: u → (x, y, heading, metres along).
        /// </summary>
        public static Func<double, (double X, double Y, double Heading, double Along)> Glide(Vec2[] leg, double cruise)
        {
            var s = Shape(leg);
            var path = s.Path;
            var caps = s.Caps;
            var pts = new List<Vec2> { path[0] };
            var cap = new List<double> { caps[0] };
            for (int i = 1; i < path.Length; i++)
            {
                Vec2 a0 = path[i - 1], b0 = path[i];
                double L = JsMath.Hypot(b0.X - a0.X, b0.Y - a0.Y);
                int m = (int)Math.Min(60, Math.Max(1, Math.Ceiling(L / 40)));
                for (int j = 1; j < m; j++)
                {
                    pts.Add(new Vec2(a0.X + ((b0.X - a0.X) * j) / m, a0.Y + ((b0.Y - a0.Y) * j) / m));
                    cap.Add(Math.Max(caps[i - 1], caps[i]));
                }
                pts.Add(b0);
                cap.Add(caps[i]);
            }
            double c = cruise / 3.6;
            const double a = Comfort.Brake;
            int n = pts.Count;
            var v = new double[n];
            var t = new double[n];
            for (int i = 0; i < n; i++) v[i] = Math.Min(c, cap[i]);
            v[0] = v[n - 1] = 0;
            double Len(int i) => JsMath.Hypot(pts[i].X - pts[i - 1].X, pts[i].Y - pts[i - 1].Y);
            for (int i = 1; i < n; i++) v[i] = Math.Min(v[i], Math.Sqrt(v[i - 1] * v[i - 1] + 2 * a * Len(i)));
            for (int i = n - 2; i >= 0; i--) v[i] = Math.Min(v[i], Math.Sqrt(v[i + 1] * v[i + 1] + 2 * a * Len(i + 1)));
            for (int i = 1; i < n; i++)
            {
                double sum = v[i - 1] + v[i];
                if (!JsMath.Truthy(sum)) sum = 1e-6;
                t[i] = t[i - 1] + (2 * Len(i)) / sum;
            }
            double total = t[n - 1];
            if (!JsMath.Truthy(total)) total = 1;
            var run = new double[n];
            for (int i = 1; i < n; i++) run[i] = run[i - 1] + Len(i);
            var P = pts.ToArray();
            return u =>
            {
                double target = u * total;
                int l = 0, h = n - 1;
                while (h - l > 1)
                {
                    int mid = (h + l) >> 1;
                    if (t[mid] < target) l = mid;
                    else h = mid;
                }
                double span = t[h] - t[l];
                if (!JsMath.Truthy(span)) span = 1;
                double f = Math.Max(0, Math.Min(1, (target - t[l]) / span)),
                    x = P[l].X, y = P[l].Y,
                    dx = P[h].X - x, dy = P[h].Y - y;
                return (x + dx * f, y + dy * f, Math.Atan2(dy, dx), run[l] + (run[h] - run[l]) * f);
            };
        }

        /// <summary>Kilometres of the new track that don't run within 15 m of the old.</summary>
        public static double Moved(Vec2[] before, Vec2[] after) => Beside(new[] { before })(after);

        /// <summary>An index of existing track; the function gives the km of a path not within 15 m of any of it.</summary>
        public static Func<Vec2[], double> Beside(IEnumerable<Vec2[]> paths)
        {
            const double cell = 20;
            void Walk(Vec2[] path, Action<double, double, double> each)
            {
                for (int i = 1; i < path.Length; i++)
                {
                    Vec2 a = path[i - 1], b = path[i];
                    double L = JsMath.Hypot(b.X - a.X, b.Y - a.Y);
                    int n = (int)Math.Max(1, Math.Ceiling(L / 10));
                    for (int j = 0; j < n; j++)
                        each(a.X + ((b.X - a.X) * (j + 0.5)) / n, a.Y + ((b.Y - a.Y) * (j + 0.5)) / n, L / n);
                }
            }
            var old = new Dictionary<(long, long), List<double>>();
            foreach (var before in paths)
                Walk(before ?? Array.Empty<Vec2>(), (x, y, _) =>
                {
                    var k = ((long)Math.Floor(x / cell), (long)Math.Floor(y / cell));
                    if (!old.TryGetValue(k, out var list)) old[k] = list = new List<double>();
                    list.Add(x);
                    list.Add(y);
                });
            return after =>
            {
                double km = 0;
                Walk(after ?? Array.Empty<Vec2>(), (x, y, d) =>
                {
                    long cx = (long)Math.Floor(x / cell), cy = (long)Math.Floor(y / cell);
                    for (int i = -1; i <= 1; i++)
                        for (int j = -1; j <= 1; j++)
                            if (old.TryGetValue((cx + i, cy + j), out var pts))
                                for (int q = 0; q < pts.Count; q += 2)
                                {
                                    double dx = pts[q] - x, dy = pts[q + 1] - y;
                                    if (dx * dx + dy * dy < 225) return;
                                }
                    km += d / 1000;
                });
                return km;
            };
        }
    }
}
