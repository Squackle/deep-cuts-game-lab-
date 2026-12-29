using System;
using System.Collections.Generic;

namespace RightOfWay.Sim
{
    /// <summary>
    /// engine.mjs: what a line costs to build and run, and how long it takes
    /// (quote), plus the car trip every rider weighs it against (carMinutes) and
    /// the map's study area (corridor, metro, inside).
    /// </summary>
    public static class Quotes
    {
        // ---- The car trip (engine.mjs drive) ----

        /// <summary>
        /// The car trip each rider weighs a transit trip against: road km per
        /// straight-line km, minutes per road km in town (first Near km) and in the
        /// open, minutes to start and park, busy job cells, $ fuel per road km and
        /// minutes a dollar. Sources in the web game's costs.md.
        /// </summary>
        public static class Drive
        {
            public const double Detour = 1.25, Near = 18.75, Town = 1.92, Open = 0.784, Start = 7;
            public const double BusyPer = 500, BusyMost = 15;
            public const double Fuel = 0.081, MinutesPerDollar = 3;

            static readonly Downtown[] austin =
            {
                new Downtown { Name = "Downtown Austin", P = new Vec2(0, 0), R = 1200, Edge = 600, Trip = 4.75 },
                new Downtown { Name = "Downtown San Antonio", P = new Vec2(-72400, 93400), R = 1200, Edge = 600, Trip = 1.75 },
            };

            /// <summary>Paid downtowns: a drawn area's own, or Austin and San Antonio.</summary>
            public static IReadOnlyList<Downtown> Parking =>
                Area.Current != null ? (IReadOnlyList<Downtown>)(Area.Current.Downtowns ?? Array.Empty<Downtown>()) : austin;
        }

        /// <summary>Parking a driver pays at the end of a trip to p, in dollars.</summary>
        public static double ParkingAt(Vec2 p)
        {
            double most = 0;
            foreach (var z in Drive.Parking)
            {
                double d = Engine.Distance(p, z.P),
                    share = d <= z.R ? 1 : Math.Max(0, 1 - (d - z.R) / z.Edge);
                most = Math.Max(most, z.Trip * share);
            }
            return most;
        }

        /// <summary>Minutes the car trip from a to b costs, money included. jam: the destination district's traffic.</summary>
        public static double CarMinutes(Vec2 a, Vec2 b, double jobs = 0, double jam = 1)
        {
            double road = (Engine.Distance(a, b) / 1000) * Drive.Detour,
                money = road * Drive.Fuel + ParkingAt(b);
            return Drive.Start +
                Math.Min(Drive.BusyMost, jobs / Drive.BusyPer) * jam +
                Math.Min(Drive.Near, road) * Drive.Town +
                Math.Max(0, road - Drive.Near) * Drive.Open +
                money * Drive.MinutesPerDollar;
        }

        // ---- The map ----

        /// <summary>The 4 km district a point is in, "i,j".</summary>
        public static string Tile(Vec2 p) => Tile(p.X, p.Y);
        public static string Tile(double x, double y) =>
            JsMath.Str(Math.Floor(x / 4000)) + "," + JsMath.Str(Math.Floor(y / 4000));

        /// <summary>The first study area: a 48 km band along I-35 from Round Rock to San Antonio (none on a drawn area).</summary>
        public static bool Corridor(Vec2 p) =>
            Area.Current == null &&
            p.Y >= -32000 &&
            p.Y < 116000 &&
            Math.Abs(p.X + Math.Min(72000, Math.Max(0, p.Y * 0.78))) < 24000;

        // Region edges bucketed into 1 km rows, built once per region.
        static RegionInfo rowsFor;
        static Dictionary<long, List<double[]>> rows;
        static readonly object rowsLock = new object();

        static Dictionary<long, List<double[]>> Rows(RegionInfo region)
        {
            lock (rowsLock)
            {
                if (rowsFor == region && rows != null) return rows;
                var m = new Dictionary<long, List<double[]>>();
                foreach (var r in region.Rings ?? Array.Empty<double[]>())
                    for (int i = 0, j = r.Length - 2; i < r.Length; j = i, i += 2)
                    {
                        var e = new[] { r[i], r[i + 1], r[j], r[j + 1] };
                        for (long k = (long)Math.Floor(Math.Min(e[1], e[3]) / 1000); k <= (long)Math.Floor(Math.Max(e[1], e[3]) / 1000); k++)
                        {
                            if (!m.TryGetValue(k, out var list)) m[k] = list = new List<double[]>();
                            list.Add(e);
                        }
                    }
                rowsFor = region;
                return rows = m;
            }
        }

        /// <summary>Inside the region's metro counties (region.mjs rings).</summary>
        public static bool Metro(Vec2 p)
        {
            var region = Region.Current;
            double x = p.X, y = p.Y;
            var bounds = region.Bounds;
            double l = bounds[0], t = bounds[1], r = bounds[2], b = bounds[3];
            if (x < l || x > r || y < t || y > b) return false;
            bool yes = false;
            if (Rows(region).TryGetValue((long)Math.Floor(y / 1000), out var edges))
                foreach (var e in edges)
                {
                    double a = e[0], c = e[1], ex = e[2], d = e[3];
                    if ((c > y) != (d > y) && x < ((ex - a) * (y - c)) / (d - c) + a) yes = !yes;
                }
            return yes;
        }

        public static bool Inside(Vec2 p) => Corridor(p) || Metro(p);

        // ---- Prices ----

        /// <summary>Guideway $M per km for each way rail track is built.</summary>
        public static readonly IReadOnlyDictionary<string, double> Guideway = new Dictionary<string, double>
        {
            ["surface"] = 0, ["cut"] = 60, ["deep"] = 115, ["elevated"] = 35,
        };

        /// <summary>Extra station $M for each way rail track is built.</summary>
        public static readonly IReadOnlyDictionary<string, double> PlatformCost = new Dictionary<string, double>
        {
            ["surface"] = 0, ["cut"] = 14, ["deep"] = 32, ["elevated"] = 7,
        };

        /// <summary>What the same work costs in the US today, as a multiple of high-wage Europe prices.</summary>
        public static class UsToday
        {
            /// <summary>Bus and BRT, by mode.</summary>
            public static readonly double[] Road = { 1.3, 2 };
            public const double Surface = 3, Cut = 3.5, Elevated = 3.5, Deep = 4, Portal = 4, Fleet = 1.3;
            /// <summary>US regional rail track: the multiples averaged with the Travis County memo.</summary>
            public static readonly IReadOnlyDictionary<string, double> Regional;

            /// <summary>usToday[k] for a construction kind: NaN where the web game's entry is not a number.</summary>
            internal static double Of(string k)
            {
                switch (k)
                {
                    case "surface": return Surface;
                    case "cut": return Cut;
                    case "elevated": return Elevated;
                    case "deep": return Deep;
                    case "portal": return Portal;
                    case "fleet": return Fleet;
                    // An array and an object: a number times either is NaN in JavaScript.
                    case "road": case "regional": return double.NaN;
                    default: return 3;
                }
            }

            static UsToday()
            {
                var o = new Dictionary<string, double>();
                foreach (var kv in Memo)
                {
                    double eu = Engine.Modes[3].PerKm + Guideway[kv.Key];
                    o[kv.Key] = (eu * Of(kv.Key) + kv.Value) / 2 / eu;
                }
                Regional = o;
            }
        }

        /// <summary>The Travis County passenger rail memo's all-in $M per km, at ground level and elevated.</summary>
        public static readonly IReadOnlyDictionary<string, double> Memo = new Dictionary<string, double>
        {
            ["surface"] = 45.05, ["elevated"] = 90.1,
        };

        static double Or(IReadOnlyDictionary<string, double> d, string k, double fallback) =>
            k != null && d.TryGetValue(k, out var v) ? v : fallback;

        /// <summary>US multiple for a mode's stations and fleet work built as k.</summary>
        public static double UsOf(int mode, string k) => mode < 2 ? UsToday.Road[mode] : UsToday.Of(k);

        /// <summary>Track (and the ground works under it) at US prices.</summary>
        public static double UsTrackOf(int mode, string k)
        {
            if (mode == 3 && k != null && UsToday.Regional.TryGetValue(k, out var v) && JsMath.Truthy(v)) return v;
            return UsOf(mode, k);
        }

        static readonly double[] FleetPrice = { 0.65, 1, 5, 9, 32 };

        // ---- quote ----

        /// <summary>What a line costs and how long it takes, at the current settings (Settings.Tune).</summary>
        public static LineStats Quote(Line line, IReadOnlyList<string> owned) => Quote(line, owned, Settings.Tune);

        /// <summary>quote(line, owned) with the given settings.</summary>
        public static LineStats Quote(Line line, IReadOnlyList<string> owned, Tune tune)
        {
            var points = line.Points ?? Array.Empty<Vec2>();
            int mode = line.Mode;
            var legs = line.Legs;
            var info = Engine.Modes[mode];
            double perKm = info.PerKm, stop = info.PerStop, interval = info.Every, hour = info.Hourly, seats = info.Capacity;
            bool longer = ServiceRules.LongFleet(line);
            double capacity = longer ? Math.Floor(seats * 1.4) : seats;
            var (cruise, dwell) = Engine.Service[mode];
            double km = 0, rights = 0, track = 0, usTrack = 0, old = 0, saved = 0, locked = 0,
                spare = 0, earth = 0, viaduct = 0, bored = 0;
            var carried = new List<KeyValuePair<string, double>>();
            var carriedAt = new Dictionary<string, int>();
            double RateOf(string k) => perKm + (mode < 2 ? 0 : Or(Guideway, k, 0));
            double StationOf(string k) => stop + (mode < 2 ? 0 : Or(PlatformCost, k, 0));
            var times = new List<double> { 0 };
            var legKm = new List<double>();
            var mine = new HashSet<string>(owned ?? Array.Empty<string>());
            double highway = 0, lost = 0, dwellSaved = 0, dispatch = 0;
            if (line.Platforms != null)
                foreach (var p in points)
                    if (ServiceRules.At(line, p)?.Pulse ?? false) dispatch += 0.006;
            bool terrain = Terrain.HasTerrain();
            for (int i = 1; i < points.Length; i++)
            {
                double before = km;
                var given = legs != null && i - 1 < legs.Length ? legs[i - 1] : null;
                var leg = given ?? new[] { points[i - 1], points[i] };
                if (mode >= 2 && leg.Length > 2)
                {
                    leg = Curves.Curve(leg, mode);
                    lost += Curves.Slowdown(legs[i - 1], cruise).Lost;
                }
                string kind = Depth.KindAt(line, i - 1);
                double height = mode >= 2 ? Depth.HeightAt(line, i - 1) : 0,
                    extra = kind == "deep" || kind == "cut"
                        ? Math.Max(0, Math.Abs(height) - Math.Abs(Depth.Level(kind))) * Guideway[kind] * 0.03
                        : kind == "elevated" && !terrain ? Math.Max(0, height - 8) * Guideway["elevated"] * 0.03 : 0,
                    rate = RateOf(kind) + extra,
                    cut = kind == "surface" ? perKm * Corridors.Reuse.Surface : 0;
                bool haul = kind == "surface" && Corridors.Freight.Carries(mode) && !line.NoFreight;
                double usTrackRate = UsTrackOf(mode, kind);
                if (mode >= 2)
                {
                    var g = Terrain.Works(leg, kind, mode, Guideway["elevated"], Guideway["deep"], height);
                    if (JsMath.Truthy(g.Cost))
                    {
                        track += g.Cost;
                        usTrack += g.Cost * usTrackRate;
                        earth += g.Cost;
                        viaduct += g.Viaduct;
                        bored += g.Tunnel;
                    }
                }
                for (int j = 1; j < leg.Length; j++)
                {
                    Vec2 a = leg[j - 1], b = leg[j];
                    double length = Engine.Distance(a, b) / 1000;
                    km += length;
                    track += length * rate;
                    usTrack += length * rate * usTrackRate;
                    double n = Math.Ceiling(length * 50);
                    for (double k = 0; k < n; k++)
                    {
                        double x = a.X + ((b.X - a.X) * (k + 0.5)) / n,
                            y = a.Y + ((b.Y - a.Y) * (k + 0.5)) / n;
                        bool free = mine.Contains(Tile(x, y));
                        var c = mode >= 2 ? Corridors.CorridorAt(x, y) : null;
                        if (c != null && Corridors.Owns(c))
                        {
                            old += length / n;
                            track -= (length / n) * cut;
                            usTrack -= (length / n) * cut * usTrackRate;
                            saved += (length / n) * (cut + (free ? 0 : 2));
                            if (haul)
                            {
                                if (carriedAt.TryGetValue(c.Id, out int at))
                                    carried[at] = new KeyValuePair<string, double>(c.Id, JsMath.Or0(carried[at].Value) + length / n);
                                else
                                {
                                    carriedAt[c.Id] = carried.Count;
                                    carried.Add(new KeyValuePair<string, double>(c.Id, 0 + length / n));
                                }
                            }
                            continue;
                        }
                        if (c != null) spare += length / n;
                        if (!free)
                        {
                            locked += length / n;
                            rights += length / n;
                        }
                    }
                }
                legKm.Add(km - before);
                if (line.Platforms != null)
                {
                    if (ServiceRules.At(line, points[i - 1])?.Level ?? false) dwellSaved += dwell * 0.15;
                    if (ServiceRules.At(line, points[i])?.Level ?? false) dwellSaved += dwell * 0.15;
                }
                if (mode < 2) highway += Math.Min(km - before, Math.Max(0, JsMath.Or0(Depth.DesignAt(line, i - 1)?.Highway)));
                times.Add(((km - highway) * 60) / cruise + (highway * 60) / 80 + i * dwell + lost - dwellSaved);
            }
            double stations = 0, usStations = 0;
            var at3 = new List<string>(3);
            for (int i = 0; i < points.Length; i++)
            {
                at3.Clear();
                if (i > 0) at3.Add(Depth.KindAt(line, i - 1));
                if (i < points.Length - 1) at3.Add(Depth.KindAt(line, i));
                if (points.Length < 2) at3.Add(Depth.KindAt(line, 0));
                double best = 0, us0 = 0;
                foreach (var k in at3)
                    if (StationOf(k) >= best)
                    {
                        best = StationOf(k);
                        us0 = best * UsOf(mode, k);
                    }
                stations += best;
                usStations += us0;
            }
            var levels = Depth.Changes(line);
            var slopes = mode >= 2 ? Depth.Ramps(line, i => i >= 0 && i < legKm.Count ? JsMath.Or0(legKm[i]) : 0) : new List<Ramp>();
            double portals = 0;
            foreach (var v in levels) portals += v.Cost;
            double ramps = 0;
            foreach (var v in slopes)
            {
                string k = Math.Abs(Depth.Level(v.From)) > Math.Abs(Depth.Level(v.To)) ? v.From : v.To;
                ramps += (Math.Min(v.Need, Math.Max(0, v.Have)) / 1000) * Or(Guideway, k, 0) * 0.6;
            }
            portals += ramps;
            double rateAvg = JsMath.Truthy(km) ? track / km : RateOf(Depth.KindAt(line, 0)),
                station = points.Length > 0 ? stations / points.Length : StationOf(Depth.KindAt(line, 0));
            var timesArr = times.ToArray();
            double cycle = Fleet.CycleOf(timesArr),
                fleet = Fleet.Vehicles(cycle, interval),
                minutes = Fleet.Every(line),
                running = Fleet.Vehicles(cycle, minutes),
                hauled = 0;
            foreach (var kv in carried) hauled += kv.Value;
            double late = hauled >= Corridors.Freight.Least ? Rush.NightHours : 0;
            double eu = (track + stations + portals + rights * 2 + fleet * FleetPrice[mode]) * tune.Cost;
            double us = (Observed.HistoricalCost(line, km, running) ??
                (usTrack +
                    usStations +
                    portals * UsToday.Portal +
                    rights * 2 +
                    fleet * FleetPrice[mode] * UsToday.Fleet)) *
                tune.Cost;
            var seen = Observed.ObservedFor(line);
            double expense = (seen != null
                    ? seen.Hourly * seen.Hours
                    : running * hour * (16 - late) * 30) / 1e6 * (longer ? 1.19 : 1)
                + dispatch + (line.ReserveFleet ? ServiceRules.StandbyCost(running, hour) : 0);
            var steep = new List<Ramp>();
            foreach (var v in slopes) if (!v.Ok) steep.Add(v);
            return new LineStats
            {
                Km = km,
                Highway = highway,
                Rate = rateAvg,
                Station = station,
                Times = timesArr,
                Rights = rights,
                Locked = locked,
                Old = old,
                Saved = saved,
                Spare = spare,
                Carried = JsMath.Truthy(late) ? carried : new List<KeyValuePair<string, double>>(),
                Freight = JsMath.Truthy(late) ? hauled : 0,
                Night = late,
                Portals = portals,
                Levels = levels,
                Steep = steep,
                Earth = earth,
                Viaduct = viaduct,
                Bored = bored,
                Cost = tune.Prices == "us" ? us : eu,
                Us = us,
                Eu = eu,
                Expense = expense,
                Capacity = capacity,
                Limit = Rush.Full(line, capacity, minutes, late),
                Cycle = cycle,
                Every = minutes,
                Fleet = running,
                Curves = lost,
            };
        }

        /// <summary>Wear (renewal.mjs lineWear) on a quote: running costs up and trains slower once worn.</summary>
        public static LineStats Aged(LineStats q, LineWear w)
        {
            q.Condition = w.Condition;
            if (w.Condition < 1)
            {
                q.Expense *= w.Cost;
                var t = new double[q.Times.Length];
                for (int i = 0; i < t.Length; i++) t[i] = q.Times[i] * w.Slow;
                q.Times = t;
            }
            return q;
        }

        /// <summary>A line's late minutes (rush.mjs) stretch its timetable and fleet.</summary>
        public static LineStats Delayed(LineStats q, Line l)
        {
            double late = JsMath.Or0(l.Late),
                end = q.Times.Length > 0 ? JsMath.Or0(q.Times[q.Times.Length - 1]) : 0;
            if (late > 0 && end > 0)
            {
                var t = new double[q.Times.Length];
                for (int i = 0; i < t.Length; i++) t[i] = q.Times[i] * (1 + late / end);
                q.Times = t;
                double cycle = Fleet.CycleOf(q.Times),
                    fleet = Fleet.Vehicles(cycle, q.Every ?? double.NaN);
                double was = q.Fleet;
                q.Expense *= fleet / (JsMath.Truthy(was) ? was : 1);
                q.Cycle = cycle;
                q.Fleet = fleet;
            }
            return q;
        }
    }
}
