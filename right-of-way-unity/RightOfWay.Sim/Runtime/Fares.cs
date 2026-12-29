using System;

namespace RightOfWay.Sim
{
    /// <summary>
    /// Fare types for each line (fares.mjs): flat, by km, or by 6 km zone ring,
    /// with an optional off-peak discount and passes.
    /// </summary>
    public static class Fares
    {
        public static readonly string[] Kinds = { "flat", "km", "zone" };
        public const double ZoneWidth = 6000;
        /// <summary>Zone centres: downtown Austin and San Antonio, or a drawn area's downtowns.</summary>
        public static Vec2[] ZoneCenters = { new Vec2(-10, -300), new Vec2(-72200, 93500) };
        public static readonly double[] PerKm = { 0.1, 0.1, 0.12, 0.1, 0.15 };
        public static readonly double[] PerZone = { 0.5, 0.5, 0.75, 0.5, 0.75 };
        public const double KmStep = 0.01, ZoneStep = 0.25, MaxRate = 25;
        public const double OffPeakShare = 0.35, OffPeakShift = 0.4;
        public static readonly double[] OffPeakSteps = { 0, 0.1, 0.25, 0.5 };

        public struct LinePrice
        {
            public double M, Base;
            public double[] Ladder;
            public bool Flat;
        }

        public static string KindOf(Line l) =>
            l?.FareKind == "km" || l?.FareKind == "zone" || l?.FareKind == "flat" ? l.FareKind : "flat";

        public static double OffOf(Line l)
        {
            double o = l?.OffPeak ?? 0;
            return !double.IsNaN(o) && !double.IsInfinity(o) && o > 0 ? Math.Min(0.5, o) : 0;
        }

        static bool Ok(double? v) => v.HasValue && !double.IsNaN(v.Value) && !double.IsInfinity(v.Value) && v.Value >= 0;

        public static double RateOf(Line l)
        {
            string k = KindOf(l);
            int mode = l?.Mode ?? 0;
            if (k == "km") return Ok(l.PerKm) ? l.PerKm.Value : (mode >= 0 && mode < PerKm.Length ? PerKm[mode] : PerKm[0]);
            if (k == "zone") return Ok(l.PerZone) ? l.PerZone.Value : (mode >= 0 && mode < PerZone.Length ? PerZone[mode] : PerZone[0]);
            return 0;
        }

        /// <summary>Zone number of a point: 1 within 6 km of a downtown, 2 to 12 km, …</summary>
        public static int ZoneOf(Vec2 p)
        {
            double d = double.PositiveInfinity;
            foreach (var c in ZoneCenters) d = Math.Min(d, JsMath.Hypot(p.X - c.X, p.Y - c.Y));
            return (int)Math.Floor(d / ZoneWidth) + 1;
        }

        static double OffShare(double off) => OffPeakShare + (1 - OffPeakShare) * OffPeakShift * off;

        /// <summary>What the average rider pays against the full price.</summary>
        public static double Mult(Line l)
        {
            double off = OffOf(l);
            double pass = l?.Pass == "monthly" ? 0.9 : l?.Pass == "student" ? 0.85 : 1;
            return pass * (off != 0 ? 1 - OffShare(off) * off : 1);
        }

        /// <summary>Room for more riders a day once riders move off peak. 1 with no discount.</summary>
        public static double Relief(Line l)
        {
            double off = OffOf(l);
            return off != 0 ? (1 - OffPeakShare) / (1 - OffShare(off)) : 1;
        }

        /// <summary>Dollars added on top of line.Fare, counted from the first stop.</summary>
        public static double[] Ladder(Line l)
        {
            int n = l.Points?.Length ?? 0;
            var output = new double[n];
            string k = KindOf(l);
            if (k == "flat" || n < 2) return output;
            double rate = RateOf(l);
            for (int i = 1; i < n; i++)
            {
                Vec2[] leg = l.Legs != null && i - 1 < l.Legs.Length && l.Legs[i - 1] != null && l.Legs[i - 1].Length >= 2
                    ? l.Legs[i - 1]
                    : new[] { l.Points[i - 1], l.Points[i] };
                double add = 0;
                for (int j = 1; j < leg.Length; j++)
                {
                    Vec2 a = leg[j - 1], b = leg[j];
                    double len = JsMath.Hypot(b.X - a.X, b.Y - a.Y);
                    if (k == "km") add += len / 1000;
                    else
                    {
                        int steps = Math.Max(1, (int)Math.Ceiling(len / 1000));
                        int z = ZoneOf(leg[j - 1]);
                        for (int q = 1; q <= steps; q++)
                        {
                            int next = ZoneOf(new Vec2(a.X + ((b.X - a.X) * q) / steps, a.Y + ((b.Y - a.Y) * q) / steps));
                            add += Math.Abs(next - z);
                            z = next;
                        }
                    }
                }
                output[i] = output[i - 1] + add * rate;
            }
            return output;
        }

        public static LinePrice PriceOf(Line l)
        {
            double m = Mult(l);
            var L = Ladder(l);
            if (m != 1) for (int i = 0; i < L.Length; i++) L[i] *= m;
            return new LinePrice { M = m, Base = l.Fare * m, Ladder = L, Flat = KindOf(l) == "flat" };
        }

        /// <summary>Everything the forecast needs to price rides on each line.</summary>
        public static LinePrice[] Prices(System.Collections.Generic.IReadOnlyList<Line> lines)
        {
            var output = new LinePrice[lines.Count];
            for (int i = 0; i < lines.Count; i++) output[i] = PriceOf(lines[i]);
            return output;
        }

        /// <summary>Price of one ride from stop a to stop b at full (peak) fare.</summary>
        public static double Price(Line l, int a, int b)
        {
            var L = Ladder(l);
            double la = a >= 0 && a < L.Length ? L[a] : 0, lb = b >= 0 && b < L.Length ? L[b] : 0;
            return JsMath.Round((l.Fare + Math.Abs(lb - la)) * 100) / 100;
        }

        public static (int Lo, int Hi) ZoneSpan(Line l)
        {
            if (l.Points == null || l.Points.Length == 0) return (1, 1);
            int lo = int.MaxValue, hi = int.MinValue;
            foreach (var p in l.Points) { int z = ZoneOf(p); lo = Math.Min(lo, z); hi = Math.Max(hi, z); }
            return (lo, hi);
        }
    }
}
