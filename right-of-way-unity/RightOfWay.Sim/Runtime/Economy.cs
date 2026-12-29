using System;
using System.Collections.Generic;
using System.Globalization;

namespace RightOfWay.Sim
{
    /// <summary>
    /// Money rules (economy.mjs). Pure, or touching only the state given, so the
    /// forecast can run off the main thread. Capital in $M, rides are weekday
    /// trips, months have 22 weekdays.
    /// </summary>
    public static class Economy
    {
        public static class Rules
        {
            public const double RideGrant = 15, FareMatch = 3, RideBase = 4, Recovery = 0.17;
            public const double BuildShare = 0.6, BuildPerRide = 40;
            public const double LoanRate = 0.05 / 12, OverdraftRate = 0.18 / 12;
            public const double LoanStep = 100, BaseCredit = 400, CreditMonths = 100;
            public const int CutAfter = 3;
            public const double CutCost = 0.75, CutRides = 0.85;
            public static readonly double[] Premium = { 0.05, 0.2, 0.4, 0.3, 0.45 };
            public const double PremiumReach = 900, PremiumMonths = 24, CapRate = 0.05, SaleFee = 0.05;
            public const double DistrictShare = 0.015, DistrictPeople = 1000, DistrictMin = 1;
        }

        const double Days = 22;

        /// <summary>Ride grant for a month: trips in the month, fares and costs in $M.</summary>
        public static double RideGrant(double trips, double fares, double costs = double.PositiveInfinity)
        {
            if (!(trips > 0) || !(fares > 0)) return 0;
            double paid = (fares * 1e6) / trips,
                each = Math.Min(Rules.RideGrant, Rules.RideBase * Math.Min(1, paid) + Rules.FareMatch * paid);
            return Math.Min((trips / 1e6) * each * Settings.Tune.Grants, Math.Max(0, costs - fares));
        }

        public static double GrantShare(double trips, double fares) =>
            JsMath.Truthy(trips) && JsMath.Truthy(Settings.Tune.Grants)
                ? RideGrant(trips, fares) / ((trips / 1e6) * Rules.RideGrant * Settings.Tune.Grants)
                : 0;

        /// <summary>Ride and build grants; fills Grant, Recovery and Build on each line's stats.</summary>
        public static (double Ride, double Build) Grants(IReadOnlyList<Line> lines, IReadOnlyList<LineStats> stats)
        {
            double ride = 0, build = 0;
            for (int i = 0; i < stats.Count; i++)
            {
                var t = stats[i];
                var l = lines[i];
                double monthly = (t.Rides * Days) / 1e6;
                t.Grant = RideGrant(t.Rides * Days, t.Revenue, t.Expense ?? double.PositiveInfinity);
                t.Recovery = JsMath.Truthy(t.Expense) ? t.Revenue / t.Expense.Value : 0;
                double left = Math.Max(0, Rules.BuildShare * Settings.Tune.Grants * l.Cost - l.Granted);
                t.Build = Math.Min(left, monthly * Rules.BuildPerRide);
                ride += t.Grant;
                build += t.Build;
            }
            return (ride, build);
        }

        public static double Interest(double debt, double cash) =>
            debt * Rules.LoanRate + Math.Max(0, -cash) * Rules.OverdraftRate;

        /// <summary>How much the agency can still borrow.</summary>
        public static double Credit(GameState state, MonthResults results)
        {
            double surplus = results != null ? results.Net + results.Interest - results.Build : 0;
            return Math.Max(0, JsMath.Round(Rules.BaseCredit + Rules.CreditMonths * Math.Max(0, surplus) - state.Debt));
        }

        public static double Borrow(GameState state, MonthResults results, double amount = Rules.LoanStep)
        {
            double n = Math.Min(amount, Credit(state, results));
            if (n <= 0) return 0;
            state.Debt += n;
            state.Cash += n;
            return n;
        }

        public static double Repay(GameState state, double amount = Rules.LoanStep)
        {
            double n = Math.Min(amount, Math.Min(state.Debt, Math.Max(0, state.Cash)));
            if (n <= 0) return 0;
            state.Debt -= n;
            state.Cash -= n;
            return n;
        }

        /// <summary>Close the month: book the net and build grants, apply a negative balance. Returns notices.</summary>
        public static List<string> Settle(GameState state, MonthResults results)
        {
            var notes = new List<string>();
            state.Cash += results.Net;
            for (int i = 0; i < results.Stats.Length; i++)
            {
                var t = results.Stats[i];
                if (i < state.Lines.Count && state.Lines[i] != null && t != null && JsMath.Truthy(t.Build))
                    state.Lines[i].Granted += t.Build;
            }
            double surplus = results.Net + results.Interest - results.Build,
                most = Rules.BaseCredit + Rules.CreditMonths * Math.Max(0, surplus),
                owes = state.Debt + Math.Max(0, -state.Cash);
            if (owes > most && state.Cash < 0)
            {
                double debt = Math.Min(state.Debt, most / 2);
                notes.Add("The state took over $" + ((owes - debt) / 1000).ToString("F2", CultureInfo.InvariantCulture) + "B the network couldn't pay");
                state.Cash = 0;
                state.Debt = debt;
            }
            if (state.Cash < 0)
            {
                state.Red += 1;
                if (state.Red == 1) notes.Add("Cash below zero · building paused, overdraft costs 18% a year");
                if (state.Red >= Rules.CutAfter && !state.Cut)
                {
                    state.Cut = true;
                    notes.Add("Three months below zero · service cut by a quarter");
                }
            }
            else
            {
                if (state.Cut) notes.Add("Cash recovered · full service is back");
                state.Red = 0;
                state.Cut = false;
                double left = results.Net < 0 ? state.Cash / -results.Net : double.PositiveInfinity;
                if (left < 6 && !state.Warned)
                {
                    state.Warned = true;
                    notes.Add("Cash runs out in about " + Math.Max(1, Math.Floor(left)).ToString(CultureInfo.InvariantCulture) + " months · raise fares, borrow or cut a line");
                }
                else if (left >= 12) state.Warned = false;
            }
            return notes;
        }

        /// <summary>Land near a station gains value over the two years after it opens.</summary>
        public static double Uplift(Vec2 p, IReadOnlyList<Line> lines, double month = 0)
        {
            double best = 0;
            foreach (var l in lines)
            {
                double age = month - (l.Opened ?? double.NegativeInfinity),
                    ramp = Math.Min(1, Math.Max(0, age) / Rules.PremiumMonths),
                    top = Rules.Premium[l.Mode] * ramp;
                if (top <= best) continue;
                foreach (var q in l.Points)
                {
                    double d = JsMath.Hypot(q.X - p.X, q.Y - p.Y);
                    if (d < Rules.PremiumReach) best = Math.Max(best, top * Math.Min(1, (Rules.PremiumReach - d) / 500));
                }
            }
            return 1 + best;
        }

        // ---- Intercity trips: visits between places at least 40 km apart ----
        static double ReachOf(int mode) => mode >= 3 ? 5000 : new double[] { 800, 950, 1100 }[mode];

        static double Mass(RegionData data, Vec2 p, double r)
        {
            var key = (p.X, p.Y, r);
            lock (data.Mass)
                if (data.Mass.TryGetValue(key, out var hit)) return hit;
            double m = 0;
            var zones = data.Zones;
            for (int i = 0; i < zones.Length; i++)
            {
                var z = zones[i];
                if (Math.Abs(z.X - p.X) < r && Math.Abs(z.Y - p.Y) < r)
                    if (JsMath.Hypot(z.X - p.X, z.Y - p.Y) < r) m += data.Home[i] + data.Work[i];
            }
            lock (data.Mass) data.Mass[key] = m;
            return m;
        }

        public static readonly double[] Headways = { 15, 10, 10, 30, 60 };
        public const double TravelGravity = 0.005, TravelMinKm = 40, TravelRampKm = 20, TravelScale = 18;

        static string Cell(Vec2 p) =>
            JsMath.Str(Math.Floor(p.X / 10000)) + ":" + JsMath.Str(Math.Floor(p.Y / 10000));

        /// <summary>Adds intercity rides to each line's stats. price: optional fares per line.</summary>
        public static void Intercity(IReadOnlyList<Line> lines, IReadOnlyList<LineStats> stats, RegionData data,
            IReadOnlyList<double> scale = null, Fares.LinePrice[] price = null)
        {
            // Insertion-ordered, as a JavaScript Map is: the sums below run in the same order.
            var index = new Dictionary<string, int>();
            var best = new List<(int I, double Rides, double Add)>();
            for (int i = 0; i < lines.Count; i++)
            {
                var l = lines[i];
                var pts = l.Points;
                if (pts.Length < 2) continue;
                double interval = Headways[l.Mode], r = ReachOf(l.Mode),
                    access = l.Mode >= 3 ? 14 : r / 80,
                    wait = Math.Min(15, interval / 2);
                var times = stats[i].Times;
                for (int a = 0; a < pts.Length; a++)
                    for (int b = a + 1; b < pts.Length; b++)
                    {
                        double km = JsMath.Hypot(pts[a].X - pts[b].X, pts[a].Y - pts[b].Y) / 1000;
                        if (km < TravelMinKm) continue;
                        double trips = (TravelGravity * Mass(data, pts[a], r) * Mass(data, pts[b], r) *
                                        Math.Min(1, (km - TravelMinKm) / TravelRampKm)) / (km * km);
                        bool priced = price != null && i < price.Length && price[i].Ladder != null;
                        double add = priced ? Math.Abs(price[i].Ladder[b] - price[i].Ladder[a]) : 0;
                        double t = access + wait + Math.Abs(times[b] - times[a]) + ((priced ? price[i].Base : l.Fare) + add) * 1.2,
                            car = (km * 60) / 95 + 20,
                            s = scale != null && i < scale.Count ? scale[i] : 1,
                            rides = (trips * s) / (1 + Math.Exp((t - car) / TravelScale));
                        string ca = Cell(pts[a]), cb = Cell(pts[b]);
                        string key = string.CompareOrdinal(ca, cb) <= 0 ? ca + "|" + cb : cb + "|" + ca;
                        if (index.TryGetValue(key, out int k))
                        {
                            if (!(best[k].Rides >= rides)) best[k] = (i, rides, add);
                        }
                        else
                        {
                            index[key] = best.Count;
                            best.Add((i, rides, add));
                        }
                    }
            }
            foreach (var (i, rides, add) in best)
            {
                stats[i].Rides += rides;
                if (JsMath.Truthy(add)) stats[i].Extra += rides * add;
                stats[i].Intercity += rides;
            }
        }

        public const double FareGate = 10000;

        /// <summary>Do network fares cover the US average share of running costs?</summary>
        public static bool CoversFares(double farebox, double ops) => farebox >= Rules.Recovery * ops;
    }
}
