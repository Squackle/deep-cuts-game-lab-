using System;
using System.Collections.Generic;

namespace RightOfWay.Sim
{
    /// <summary>
    /// Vehicles per line (fleet.mjs). Each month every line picks the service
    /// that earns the most: more vehicles when riders are left behind or shorter
    /// waits pay for themselves, fewer when vehicles run near empty.
    /// </summary>
    public static class Fleet
    {
        public static readonly double[] Standard = { 15, 10, 10, 30, 60 };
        public static readonly (double Lo, double Hi)[] Range = { (3, 22.5), (2, 15), (3, 15), (8, 45), (15, 90) };
        public static readonly double[] Hourly = { 155, 200, 550, 970, 2650 };
        public static readonly double[] Seats = { 60, 105, 380, 600, 740 };
        public const double React = 25;
        public const double MarginLeast = 0.005, MarginShare = 0.02;
        public const double Hold = 12;
        public static readonly double[] Tries = { 0.67, 0.8, 1, 1.25, 1.5 };
        public const double Sparse = 60;

        public static bool Full(LineStats t) =>
            t != null && (t.Top > 1.05 || JsMath.Or0(t.Demand) > 1.05 * t.Rides);

        static double Clamp(double n, (double Lo, double Hi) r) => Math.Min(r.Hi, Math.Max(r.Lo, n));

        public static (double Lo, double Hi) RangeOf(Line l)
        {
            int m = l?.Mode ?? 0;
            var r = m >= 0 && m < Range.Length ? Range[m] : Range[0];
            return l != null && l.Real ? (r.Lo, Math.Max(r.Hi, Sparse)) : r;
        }

        public static double Every(Line l)
        {
            int m = l?.Mode ?? 0;
            double e = l?.Every is double v && !double.IsNaN(v) && !double.IsInfinity(v)
                ? v
                : (m >= 0 && m < Standard.Length ? Standard[m] : 15);
            return Clamp(e, RangeOf(l));
        }

        public static double CycleOf(double[] times) => 2 * (times.Length > 0 ? times[times.Length - 1] : 0) + 10;
        public static double Vehicles(double cycle, double minutes) => Math.Ceiling(cycle / minutes);
        public static double StandardFleet(int mode, double cycle) => Vehicles(cycle, mode >= 0 && mode < Standard.Length ? Standard[mode] : 15);
        public static double Capacity(int mode, double minutes) => JsMath.Round(((Seats[mode] * 16 * 120) / minutes) * 0.55);

        public struct Estimate
        {
            public double Every, Vehicles, Riders, Fares, Grant, Build, Costs, Net;
        }

        /// <summary>The line's monthly money at `minutes` between departures ($M a month).</summary>
        public static Estimate EstimateAt(Line l, LineStats t, double minutes)
        {
            double now = Every(l);
            int mode = l.Mode;
            const double days = 22;
            double paid = JsMath.Truthy(t.Rides) ? t.Revenue / (t.Rides * days) : l.Fare,
                want = t.Demand ?? t.Rides,
                left = Math.Max(0, Economy.Rules.BuildShare * Settings.Tune.Grants * l.Cost - l.Granted),
                perVehicle = (Hourly[mode] * Rush.Served(t.Night) * 30) / 1e6,
                market = JsMath.Truthy(t.Market) ? Math.Min(0.9, (t.Potential ?? t.Rides) / (1.6 * t.Market)) : 0,
                slope = React / (1 - Math.Max(0, market));
            double fixedRiders = Math.Min(want, t.Intercity),
                riders = Rush.Crowd(l, Seats[mode], minutes, fixedRiders + (want - fixedRiders) * Math.Exp((now - minutes) / slope), t.Night).Rides,
                trips = riders * days,
                fares = trips * paid,
                fleet = JsMath.Truthy(t.Cycle) ? Vehicles(t.Cycle, minutes) : 0,
                costs = fleet * perVehicle,
                grant = Economy.RideGrant(trips, fares, costs),
                build = Math.Min(left, (trips / 1e6) * Economy.Rules.BuildPerRide);
            return new Estimate
            {
                Every = minutes, Vehicles = fleet, Riders = riders, Fares = fares, Grant = grant,
                Build = build, Costs = costs, Net = fares + grant + build - costs,
            };
        }

        /// <summary>A fleet of n vehicles runs as often as one round trip shared out over them allows.</summary>
        public static double Tightest(double cycle, double n, int mode = 0) =>
            Tightest(cycle, n, mode >= 0 && mode < Range.Length ? Range[mode] : Range[0]);

        public static double Tightest(double cycle, double n, (double Lo, double Hi) r) =>
            Clamp(Math.Ceiling((cycle / Math.Max(1, n)) * 2) / 2, r);

        /// <summary>The best minutes between departures for this month. held: may not add vehicles.</summary>
        public static double Plan(Line l, LineStats t, bool held = false)
        {
            double now = Every(l);
            if (t == null || !JsMath.Truthy(t.Limit) || !JsMath.Truthy(t.Cycle)) return now;
            double have = Vehicles(t.Cycle, now);
            var fleets = new List<double>();
            void AddFleet(double v) { if (!fleets.Contains(v)) fleets.Add(v); }
            AddFleet(have); AddFleet(have - 1); AddFleet(have + 1);
            foreach (var f in Tries) AddFleet(JsMath.Round(have / f));
            var cur = EstimateAt(l, t, now);
            double here = cur.Net, best = now, top = here;
            Estimate? more = null;
            double need = Math.Max(MarginLeast, MarginShare * JsMath.Or0(t.Expense));
            bool crowded = Full(t);
            var range = RangeOf(l);
            foreach (var n in fleets)
            {
                if (n < 1 || (held && n > have)) continue;
                double m = Tightest(t.Cycle, n, range);
                if (m == now || (held && Vehicles(t.Cycle, m) > have)) continue;
                var v = EstimateAt(l, t, m);
                if (v.Net > top) { top = v.Net; best = m; }
                if (crowded && m < now && v.Net >= here - 1e-6 && v.Riders >= 1.02 * cur.Riders && (more == null || v.Riders > more.Value.Riders))
                    more = v;
            }
            if (top - here >= need) return best;
            return more?.Every ?? now;
        }

        /// <summary>The service a line settles at once the scaler has had its way (for previews).</summary>
        public static Estimate Settled(Line l, LineStats t)
        {
            var (lo, hi) = RangeOf(l);
            if (t == null || !JsMath.Truthy(t.Cycle)) return EstimateAt(l, t ?? new LineStats(), Every(l));
            bool crowded = Full(t);
            var top = EstimateAt(l, t, Every(l));
            for (double m = lo; m <= hi; m += 0.5)
            {
                var v = EstimateAt(l, t, m);
                if (v.Net > top.Net + 1e-6 || (crowded && v.Net >= top.Net - 1e-6 && v.Riders > 1.02 * top.Riders)) top = v;
            }
            return top;
        }

        public struct Change { public int Line; public double Added; }

        /// <summary>Run once a month on the last forecast. Returns lines that changed and vehicles added (+) or dropped (−).</summary>
        public static List<Change> Adjust(GameState state, MonthResults results)
        {
            var changed = new List<Change>();
            double month = state.Month;
            for (int i = 0; i < state.Lines.Count; i++)
            {
                var l = state.Lines[i];
                var t = results?.Stats != null && i < results.Stats.Length ? results.Stats[i] : null;
                if (t == null || l.Kept) continue;
                double before = Every(l);
                var trial = l.Trial;
                l.Trial = null;
                if (trial != null && trial.To == before && JsMath.Truthy(t.Cycle) && Math.Abs(t.Cycle - trial.Cycle) < 1)
                {
                    double need = Math.Max(MarginLeast, MarginShare * JsMath.Or0(t.Expense));
                    double nowNet = EstimateAt(l, t, before).Net;
                    if (nowNet < trial.Net - need || (nowNet <= trial.Net + need && t.Rides < 1.02 * trial.Rides))
                    {
                        l.Every = trial.From;
                        l.Hold = month + Hold;
                        double added = Vehicles(t.Cycle, trial.From) - Vehicles(t.Cycle, before);
                        if (JsMath.Truthy(added)) changed.Add(new Change { Line = i, Added = added });
                        continue;
                    }
                }
                if (l.Hold <= month) l.Hold = null;
                double next = Plan(l, t, l.Hold > month || state.Cut);
                if (next == before) continue;
                double was = Vehicles(t.Cycle, before), now = Vehicles(t.Cycle, next);
                l.Every = next;
                if (now > was) l.Trial = new Trial { From = before, To = next, Cycle = t.Cycle, Net = EstimateAt(l, t, before).Net, Rides = t.Rides };
                changed.Add(new Change { Line = i, Added = now - was });
            }
            return changed;
        }
    }
}
