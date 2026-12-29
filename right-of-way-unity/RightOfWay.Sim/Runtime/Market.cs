using System;
using System.Collections.Generic;

namespace RightOfWay.Sim
{
    public sealed class SitePlan
    {
        public int Use;
        public double? Stories, Share;
    }

    /// <summary>A development site (game.mjs sites).</summary>
    public sealed partial class Site
    {
        public Vec2? P;
        public string Phase;
        public double? Land;
        public double Cost, Spent, Rent, GroundRent, Bridges;
        public double? Occupancy, Price, Draw, ObstructedUntil;
        public bool Efficient, Workforce, Worn, Old;
        public double Spaces, Residents, Jobs, Homes;
        public double? Shops;
        public SitePlan Plan;
        public double? Built, Opens, Refit, Months;
        public double Term;
    }

    /// <summary>A station area: the land closer to one stop than to others.</summary>
    public sealed class StationArea
    {
        public Vec2 P;
        public double Riders, Since, People, Home, Work, Built, Pipeline;
        public double Grown, Gain, Reach, Room;
        public double Homes, Jobs, Shops, Ph, Pj, Ps, Mixed, Fill;
    }

    public sealed class SiteMarket
    {
        public int Area;
        public double Room, Built, Pipeline, Used, Base, Homes, Jobs, Shops, Cap, Level;
    }

    /// <summary>
    /// Property market for developments (market.mjs). Each station area takes a
    /// limited number of new homes and jobs; past that leases and rents fall.
    /// Buildings pay upkeep and tax, wear out and can be refitted. Money in $M a month.
    /// </summary>
    public static class Market
    {
        public const double Reach = 900, Merge = 150, Base = 1000, Local = 0.1, RidersPer = 1, Grow = 40,
            GrowRiders = 0.04, GrowYears = 20, Mix = 0.25, ShopsPer = 0.1, Noi = 0.62, Upkeep = 0.15,
            Tax = 0.018, WearAfter = 15, Wear = 0.015, Worn = 0.55, RefitShare = 0.3, Life = 50, Fade = 0.04,
            Last = 0.4, RebuildShare = 0.9;

        public static (double Cap, double Level) Fit(double used)
        {
            double u = !double.IsNaN(used) && !double.IsInfinity(used) ? Math.Max(0, used) : 3;
            return (u <= 1 ? 1 : Math.Pow(u, -1.2), Math.Min(1.05, Math.Max(0.7, 1.1 - 0.2 * u)));
        }

        /// <summary>The wider rental market drifts ±7% over about nine years.</summary>
        public static double Cycle(double month = 0) =>
            1 + 0.05 * Math.Sin((2 * Math.PI * month) / 108) + 0.02 * Math.Sin((2 * Math.PI * month) / 41 + 1);

        static double Born(Site site, double month) => site.Built ?? site.Opens ?? month;
        public static double PastLife(Site site, double month = 0) => (month - Born(site, month)) / 12 - Life;
        public static bool Expired(Site site, double month = 0) => PastLife(site, month) >= 0;

        public static double Condition(Site site, double month = 0)
        {
            double from = site.Refit ?? site.Opens ?? month,
                years = (month - from) / 12 - WearAfter,
                past = PastLife(site, month),
                c = years <= 0 ? 1 : Math.Max(Worn, 1 - Wear * years);
            return past > 0 ? Math.Min(c, Math.Max(Last, 1 - Fade * past)) : c;
        }

        public static double RefitCost(Site site, double month = 0)
        {
            double c = Condition(site, month);
            return c >= 1 || Expired(site, month) ? 0 : (site.Spent * RefitShare * (1 - c)) / (1 - Worn);
        }

        public static double RebuildCost(Site site) => site.Spent * RebuildShare;

        public static bool WorthRebuild(Site site, double month, double cash, double rent)
        {
            double cost = RebuildCost(site), c = Math.Max(Condition(site, month), Worn);
            return cost > 0 && cash > 3 * cost && (Math.Max(0, rent) / c) * 12 * 20 >= cost;
        }

        public static void Rebuild(Site site, double month = 0)
        {
            site.Phase = "building";
            site.Opens = month + (JsMath.Truthy(site.Months) ? site.Months.Value : 24);
            site.Built = null;
            site.Refit = null;
            site.Worn = site.Old = false;
            site.Occupancy = 0.75;
            site.Term = 12;
        }

        public static double Reserved(Site site) =>
            site.Workforce && site.Plan != null && (site.Plan.Use == 0 || site.Plan.Use == 5) && site.Homes >= 5
                ? Math.Floor(site.Homes / 5) / site.Homes
                : 0;

        public struct Roll { public double Gross, Upkeep, Tax, Net; }

        /// <summary>What a site earns this month. used: its area's demand already built (null: 0.5).</summary>
        public static Roll RentRoll(Site site, double uplift = 1, double? used = null, double month = 0)
        {
            double land = (site.Land ?? site.Cost / 1.1) * uplift;
            if (site.Phase == "listed") return new Roll();
            double ground = site.GroundRent;
            if (site.Phase != "open" || JsMath.Truthy(site.Spaces))
            {
                double value = land + (site.Phase == "open" ? site.Spent : 0), tx = (value * Tax) / 12;
                return new Roll { Gross = 0, Upkeep = ground, Tax = tx, Net = -tx - ground };
            }
            double full = site.Rent / Noi,
                c = Condition(site, month),
                level = Fit(used ?? 0.5).Level,
                guaranteed = Reserved(site),
                gross = full *
                        (Math.Max(0, (site.Occupancy ?? 1) - guaranteed) * (site.Price ?? 1) + guaranteed * 0.7) *
                        uplift * level * c *
                        (site.Draw ?? 1) *
                        (site.ObstructedUntil > month ? 0.9 : 1) *
                        (1 + 0.03 * Math.Min(2, site.Bridges)) *
                        Cycle(month),
                upkeep = ground + full * Upkeep * (site.Efficient ? 0.75 : 1),
                tax = ((land + site.Spent * c) * Tax) / 12;
            return new Roll { Gross = gross, Upkeep = upkeep, Tax = tax, Net = gross - upkeep - tax };
        }

        public static double MixRoom(double homes = 0, double jobs = 0, double shops = 0)
        {
            double s = Math.Min(shops, jobs);
            return Mix * 2 * Math.Min(homes, jobs - s) + Math.Min(s, ShopsPer * homes);
        }

        public static double ShopJobs(Site site)
        {
            if (site.Shops.HasValue) return site.Shops.Value;
            var p = site.Plan;
            double jobs = site.Jobs;
            if (p == null || !JsMath.Truthy(jobs)) return 0;
            if (p.Use == 2) return jobs;
            if (p.Use != 3) return 0;
            double res = (p.Share ?? 70) / 100,
                retail = Math.Min(1 / (JsMath.Truthy(p.Stories) ? p.Stories.Value : 1), 1 - res),
                office = Math.Max(0, 1 - res - retail),
                per = retail / 440 + office / 225;
            return per > 0 ? JsMath.Round((jobs * retail) / 440 / per) : 0;
        }

        public static double Grown(double since, double month, double riders = 0)
        {
            double years = Math.Min(GrowYears, Math.Max(0, (month - since) / 12));
            return years * (Grow + GrowRiders * riders);
        }

        /// <summary>Regional growth won near p: [x, y, total, last year's gain, jobs within 30 min].</summary>
        public static (double Total, double Gain, double Jobs) WonAt(IReadOnlyList<double[]> won, Vec2 p)
        {
            double total = 0, gain = 0, jobs = 0;
            if (won != null)
                foreach (var w in won)
                    if (JsMath.Hypot(w[0] - p.X, w[1] - p.Y) < Merge)
                    {
                        total += w.Length > 2 ? JsMath.Or0(w[2]) : 0;
                        gain += w.Length > 3 ? JsMath.Or0(w[3]) : 0;
                        jobs = Math.Max(jobs, w.Length > 4 ? JsMath.Or0(w[4]) : 0);
                    }
            return (total, gain, jobs);
        }

        public delegate void Near(Vec2 p, double r, Action<int, double> visit);

        public sealed class AreaOptions
        {
            public double? Month;
            public IReadOnlyList<double[]> Won;
            public Func<int, (double Home, double Work)> Split;
        }

        /// <summary>Station areas from the lines' stops, the people around each and the riders using it.</summary>
        public static List<StationArea> Areas(IReadOnlyList<Line> lines, IReadOnlyList<double> use, Near near,
            Func<int, double> people, AreaOptions o = null)
        {
            o = o ?? new AreaOptions();
            var output = new List<StationArea>();
            double month = o.Month ?? 0;
            int node = 0;
            foreach (var l in lines)
            {
                double since = l.Opened ?? month - GrowYears * 12;
                foreach (var p in l.Points)
                {
                    StationArea a = null;
                    foreach (var v in output)
                        if (JsMath.Hypot(v.P.X - p.X, v.P.Y - p.Y) < Merge) { a = v; break; }
                    double riders = use != null && node < use.Count ? JsMath.Or0(use[node]) : 0;
                    node++;
                    if (a != null) { a.Riders += riders; a.Since = Math.Min(a.Since, since); }
                    else output.Add(new StationArea { P = p, Riders = riders, Since = since });
                }
            }
            var order = new List<int>();
            var best = new Dictionary<int, (int I, double D)>();
            for (int i = 0; i < output.Count; i++)
            {
                int ai = i;
                near(output[i].P, Reach, (z, d) =>
                {
                    if (!best.TryGetValue(z, out var b)) { order.Add(z); best[z] = (ai, d); }
                    else if (d < b.D) best[z] = (ai, d);
                });
            }
            foreach (var z in order)
            {
                int i = best[z].I;
                output[i].People += people(z);
                if (o.Split != null)
                {
                    var (h, w) = o.Split(z);
                    output[i].Home += h;
                    output[i].Work += w;
                }
            }
            foreach (var a in output)
            {
                if (o.Won != null)
                {
                    var w = WonAt(o.Won, a.P);
                    a.Grown = w.Total;
                    a.Gain = w.Gain;
                    a.Reach = w.Jobs;
                }
                else a.Grown = Grown(a.Since, month, a.Riders);
                a.Room = Base + Local * a.People + RidersPer * a.Riders + a.Grown;
            }
            return output;
        }

        /// <summary>Each site's station area and how much of its demand is built. Null for car parks.</summary>
        public static SiteMarket[] SiteMarkets(IReadOnlyList<Site> sites, IReadOnlyList<StationArea> list)
        {
            var of = new int[sites.Count];
            for (int k = 0; k < sites.Count; k++)
            {
                var s = sites[k];
                if (JsMath.Truthy(s.Spaces) || s.P == null) { of[k] = -1; continue; }
                int best = -1;
                double d = 1500;
                for (int i = 0; i < list.Count; i++)
                {
                    double e = JsMath.Hypot(list[i].P.X - s.P.Value.X, list[i].P.Y - s.P.Value.Y);
                    if (e < d) { d = e; best = i; }
                }
                of[k] = best;
            }
            foreach (var a in list) { a.Homes = a.Jobs = a.Shops = a.Ph = a.Pj = a.Ps = 0; }
            for (int k = 0; k < sites.Count; k++)
            {
                if (of[k] < 0) continue;
                var a = list[of[k]];
                var s = sites[k];
                double h = s.Residents, j = s.Jobs, sh = ShopJobs(s);
                if (s.Phase == "open") { a.Built += h + j; a.Homes += h; a.Jobs += j; a.Shops += sh; }
                else if (s.Phase == "building") { a.Pipeline += h + j; a.Ph += h; a.Pj += j; a.Ps += sh; }
            }
            foreach (var a in list)
            {
                a.Mixed = MixRoom(a.Homes, a.Jobs, a.Shops);
                a.Fill = a.Built / (a.Room + a.Mixed);
            }
            var output = new SiteMarket[sites.Count];
            for (int k = 0; k < sites.Count; k++)
            {
                var s = sites[k];
                if (JsMath.Truthy(s.Spaces)) continue;
                var a = of[k] >= 0 ? list[of[k]] : null;
                double room = a != null ? a.Room + a.Mixed : Base / 2,
                    built = a != null ? a.Built : s.Residents + s.Jobs,
                    used = built / room;
                var f = Fit(used);
                output[k] = new SiteMarket
                {
                    Area = of[k],
                    Room = JsMath.Round(room),
                    Built = JsMath.Round(built),
                    Pipeline = JsMath.Round(a != null ? a.Pipeline : 0),
                    Used = JsMath.Round(used * 1000) / 1000,
                    Base = JsMath.Round(a != null ? a.Room : Base / 2),
                    Homes = a != null ? a.Homes + a.Ph : 0,
                    Jobs = a != null ? a.Jobs + a.Pj : 0,
                    Shops = a != null ? a.Shops + a.Ps : 0,
                    Cap = f.Cap,
                    Level = f.Level,
                };
            }
            return output;
        }

        public static double RoomWith(SiteMarket m, double residents = 0, double jobs = 0, double shops = 0)
        {
            if (m == null) return Base / 2;
            return m.Base + MixRoom(m.Homes + residents, m.Jobs + jobs, m.Shops + shops);
        }
    }
}
