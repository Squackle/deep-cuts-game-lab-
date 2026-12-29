using System;

namespace RightOfWay.Sim
{
    /// <summary>
    /// Rush hour (rush.mjs): riders bunch into a morning and evening rush, mostly
    /// one way, so vehicles fill at the busiest hour. Squeezes, crowding delays
    /// and breakdowns follow from that.
    /// </summary>
    public static class Rush
    {
        public const double DayStart = 5, DayHours = 16;
        public static readonly double[] Profile =
        {
            0.02, 0.07, 0.11, 0.095, 0.045, 0.035, 0.035, 0.04, 0.04, 0.045, 0.08, 0.1,
            0.11, 0.085, 0.05, 0.04,
        };
        public static readonly bool[] IsRush;
        static readonly double Peak;
        public const double Tide = 0.65, Stretch = 0.8;
        public const double SqueezeFrom = 0.7, SqueezeLose = 0.1, SqueezeAvoid = 0.3;
        public const double SlowFrom = 0.85, SlowPerStop = 0.3, SlowMost = 2;
        public static readonly double[] BreakRate = { 0.05, 0.05, 0.03, 0.03, 0.02 };
        public static readonly double[] BreakRepair = { 0.02, 0.025, 0.07, 0.12, 0.3 };
        public const double BreakWorn = 3, BreakLate = 0.04;
        public const double NightHours = 1, NightLost = 2;
        public const double Visual = 48;

        static Rush()
        {
            IsRush = new bool[Profile.Length];
            double p = 0;
            for (int h = 0; h < Profile.Length; h++)
            {
                IsRush[h] = (h >= 1 && h <= 3) || (h >= 10 && h <= 13);
                p += IsRush[h] ? Profile[h] : 0;
            }
            Peak = p;
        }

        /// <summary>Each hour's share of the line's riders. cut: freight hours at day's end.</summary>
        public static double[] Shares(Line l, double cut = 0)
        {
            double r = Fares.Relief(l);
            var sh = (double[])Profile.Clone();
            if (r != 1)
            {
                double busy = Peak / r, calm = (1 - busy) / (1 - Peak);
                for (int h = 0; h < sh.Length; h++) sh[h] = IsRush[h] ? Profile[h] / r : Profile[h] * calm;
            }
            if (!JsMath.Truthy(cut)) return sh;
            int end = (int)(sh.Length - cut);
            double gone = 0;
            for (int h = end; h < sh.Length; h++) gone += sh[h];
            double keep = Math.Max(0, 1 - gone * (NightLost - 1));
            for (int h = 0; h < sh.Length; h++) sh[h] = h >= end ? 0 : sh[h] * keep;
            return sh;
        }

        public static double Served(double cut = 0) => DayHours - cut;
        public static double Room(double seats, double minutes) => (seats * 60) / minutes;

        /// <summary>Riders a day at which the busiest hour is just full.</summary>
        public static double Full(Line l, double seats, double minutes, double cut = 0)
        {
            var sh = Shares(l, cut);
            double top = 0;
            for (int h = 0; h < sh.Length; h++) top = Math.Max(top, sh[h] * (IsRush[h] ? Tide : 0.5));
            return JsMath.Round(Room(seats, minutes) / (Stretch * top));
        }

        public struct Day
        {
            public double Rides, Top, Late;
            public double[] Fill;
        }

        /// <summary>A day on line l at `minutes` between departures when `want` riders would come.</summary>
        public static Day Crowd(Line l, double seats, double minutes, double want, double cut = 0)
        {
            var sh = Shares(l, cut);
            double cap = Room(seats, minutes);
            if (JsMath.Truthy(cap))
            {
                double peakFill = 0;
                for (int h = 0; h < sh.Length; h++)
                    peakFill = Math.Max(peakFill, (want * sh[h] * (IsRush[h] ? Tide : 0.5) * Stretch) / cap);
                want *= 1 - SqueezeAvoid * JsMath.Clamp(peakFill - 1, 0, 1);
            }
            int n0 = l.Points?.Length ?? 0;
            double stops = Math.Max(1, (n0 != 0 ? n0 : 2) - 1) / 2.0;
            var fill = new double[sh.Length];
            double rides = 0, late = 0, wait = 0, top = 0;
            for (int h = 0; h < sh.Length; h++)
            {
                double n = want * sh[h], busy = IsRush[h] ? Tide : 0.5, carried = 0;
                for (int w = 0; w < 2; w++)
                {
                    double way = w == 0 ? busy : 1 - busy;
                    double part = n * way,
                        f = JsMath.Truthy(cap) ? (part * Stretch) / cap : 0,
                        tight = SqueezeLose * JsMath.Clamp((Math.Min(1, f) - SqueezeFrom) / (1 - SqueezeFrom), 0, 1);
                    double on = part * Math.Min(1, JsMath.Truthy(f) ? 1 / f : 1) * (1 - tight);
                    if (f > 1) wait += on * minutes * Math.Min(SlowMost, f - 1) * 0.5;
                    carried += on;
                }
                double ff = JsMath.Truthy(cap) ? (n * busy * Stretch) / cap : 0;
                fill[h] = JsMath.Round(ff * 100) / 100;
                top = Math.Max(top, ff);
                late += carried * SlowPerStop * stops * JsMath.Clamp((ff - SlowFrom) / (1 - SlowFrom), 0, SlowMost);
                rides += carried;
            }
            return new Day { Rides = rides, Fill = fill, Top = top, Late = JsMath.Truthy(rides) ? (late + wait) / rides : 0 };
        }

        public struct Breakdowns { public double N, Cost, Late; }

        /// <summary>Breakdowns a month for a fleet in this condition and busiest-hour fill.</summary>
        public static Breakdowns Breaks(int mode, double fleet, double condition = 1, double top = 0)
        {
            double rate = mode >= 0 && mode < BreakRate.Length ? BreakRate[mode] : 0.05;
            double repair = mode >= 0 && mode < BreakRepair.Length ? BreakRepair[mode] : 0.02;
            double n = fleet * rate * (1 + BreakWorn * (1 - condition)) * (1 + Math.Max(0, top - 0.9));
            return new Breakdowns { N = n, Cost = n * repair, Late = n * BreakLate };
        }

        /// <summary>Once a month each line carries half of last month's lateness into the next.</summary>
        public static void Update(GameState state, MonthResults results)
        {
            for (int i = 0; i < state.Lines.Count; i++)
            {
                if (results?.Stats == null || i >= results.Stats.Length || results.Stats[i] == null) continue;
                var l = state.Lines[i];
                var t = results.Stats[i];
                double v = JsMath.Round((0.5 * l.Late + 0.5 * t.Late) * 100) / 100;
                l.Late = v >= 0.05 ? v : 0;
            }
        }

        public struct Clock { public int H; public double Minutes; public double Day; }

        public static Clock HourOf(double clock)
        {
            double x = clock / Visual;
            double f = (((x % 1) + 1) % 1);
            double minutes = DayStart * 60 + f * DayHours * 60;
            return new Clock { H = (int)Math.Min(DayHours - 1, Math.Floor(f * DayHours)), Minutes = minutes, Day = Math.Floor(clock / Visual) };
        }

        public static double Busyness(int h) => Profile[h] * DayHours;

        /// <summary>The odd breakdown on the map: [vehicle, start, length] or null.</summary>
        public static double[] Stall(int line, double dayNo, double fleet, double perMonth)
        {
            if (!JsMath.Truthy(perMonth) || !JsMath.Truthy(fleet)) return null;
            double R(int k)
            {
                double x = Math.Sin((line + 1) * 12.9898 + dayNo * 78.233 + k * 37.719) * 43758.5453;
                return x - Math.Floor(x);
            }
            if (R(0) > Math.Min(0.5, perMonth / 4)) return null;
            return new[] { Math.Floor(R(1) * fleet), dayNo * Visual + (0.1 + 0.7 * R(2)) * Visual, 3 };
        }
    }
}
