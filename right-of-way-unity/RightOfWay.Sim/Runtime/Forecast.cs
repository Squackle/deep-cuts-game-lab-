using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace RightOfWay.Sim
{
    /// <summary>
    /// The ridership and money forecast (engine.mjs from `others` to the end):
    /// census, zone lookups, commuteNetwork, forecast, board and nearby.
    ///
    /// Every sum runs in the web game's order, so results match it to the last
    /// bit apart from Math.exp. The parts that only read (each line's walksheds,
    /// each trip's best boarding and alighting stops) run on every core and are
    /// then booked in order on one thread, so one core and sixteen agree exactly.
    /// </summary>
    public static class Forecasts
    {
        /// <summary>Who rides besides commuters (engine.mjs others).</summary>
        public static class Others
        {
            /// <summary>Errand trips for every commute trip, before rate and draw.</summary>
            public const double Errands = 0.6;
            /// <summary>Minutes a rider with no car would give up before driving was an option.</summary>
            public const double NoCar = 55;
        }

        // ---------------------------------------------------------------- quote

        /// <summary>
        /// The one place the forecast quotes a line: quote() → aged() → delayed(),
        /// as commuteNetwork does. Tests may swap in quotes taken from the web game.
        /// Must return a fresh LineStats (the forecast copies it before writing anyway).
        /// </summary>
        public static Func<Line, ForecastState, LineStats> DefaultQuote =
            (l, s) => Quotes.Delayed(Quotes.Aged(Quotes.Quote(l, s.Owned), Renewal.LineWear(l, s.Month, s.Sandbox)), l);

        static LineStats QuoteLine(Line l, ForecastState state)
        {
            var q = DefaultQuote ?? throw new NotImplementedException(
                "Forecasts.DefaultQuote is not set: wire it to Quotes (quote, aged, delayed) or pass quoteLine.");
            return q(l, state);
        }

        // ---------------------------------------------------------------- census

        /// <summary>trips.bin: 4 bytes a zone, or null when missing or short.</summary>
        public static TripSurvey DecodeTrips(byte[] bytes, int n)
        {
            if (bytes == null || bytes.Length < 4 * n) return null;
            var s = new TripSurvey { NoCar = new float[n], Homes = new float[n], Rate = new float[n], Draw = new float[n] };
            for (int i = 0; i < n; i++)
            {
                s.NoCar[i] = (float)(bytes[4 * i] / 255.0);
                s.Homes[i] = (float)(bytes[4 * i + 1] / 255.0);
                s.Rate[i] = (float)(bytes[4 * i + 2] / 40.0);
                s.Draw[i] = (float)(bytes[4 * i + 3] / 60.0);
            }
            return s;
        }

        /// <summary>Homes, jobs and links from [home, work, count, …] triples (commutes.bin as uint16).</summary>
        public static RegionData Census(Vec2[] zones, ushort[] flows, byte[] trips = null) =>
            Census(zones, flows.Length, i => flows[i], trips);

        /// <summary>Same, for uint32 triples.</summary>
        public static RegionData Census(Vec2[] zones, uint[] flows, byte[] trips = null) =>
            Census(zones, flows.Length, i => flows[i], trips);

        /// <summary>Same, for plain number triples (counts may be fractional).</summary>
        public static RegionData Census(Vec2[] zones, IReadOnlyList<double> flows, byte[] trips = null) =>
            Census(zones, flows.Count, i => flows[i], trips);

        static RegionData Census(Vec2[] zones, int length, Func<int, double> flows, byte[] trips)
        {
            int Z = zones.Length;
            var start = new int[Z + 1];
            for (int i = 0; i < length; i += 3) start[(int)flows(i) + 1]++;
            for (int a = 0; a < Z; a++) start[a + 1] += start[a];
            var to = new int[start[Z]];
            var count = new double[start[Z]];
            var at = new int[Z];
            Array.Copy(start, at, Z);
            for (int i = 0; i < length; i += 3)
            {
                int k = at[(int)flows(i)]++;
                to[k] = (int)flows(i + 1);
                count[k] = flows(i + 2);
            }
            return Census(zones, new PackedLinks { Start = start, To = to, Count = count }, trips);
        }

        /// <summary>From links another census packed (what goes to a worker thread). Shares the arrays.</summary>
        public static RegionData Census(Vec2[] zones, PackedLinks packed, byte[] trips = null)
        {
            int Z = zones.Length;
            var home = new double[Z];
            var work = new double[Z];
            double total = 0;
            var start = packed.Start;
            var to = packed.To;
            var count = packed.Count;
            for (int a = 0; a < Z; a++)
                for (int j = start[a]; j < start[a + 1]; j++)
                {
                    home[a] += count[j];
                    work[to[j]] += count[j];
                    total += count[j];
                }
            var survey = DecodeTrips(trips, Z);
            double noCar = 0;
            if (survey != null)
                for (int i = 0; i < Z; i++) noCar += home[i] * survey.NoCar[i];
            return new RegionData
            {
                Zones = zones, Home = home, Work = work, LinkStart = start, LinkTo = to, LinkCount = count,
                Total = total, Trips = survey, NoCarWorkers = noCar,
            };
        }

        // ---------------------------------------------------------------- zone lookups

        static long CellKey(double a, double b) => (long)((a + 2048) * 8192 + b + 2048);

        static Dictionary<long, int[]> Grid(RegionData data)
        {
            var g = data.Grid;
            if (g != null) return g;
            lock (data)
            {
                if (data.Grid != null) return data.Grid;
                var lists = new Dictionary<long, List<int>>();
                var zones = data.Zones;
                for (int id = 0; id < zones.Length; id++)
                {
                    long k = CellKey(Math.Floor(zones[id].X / 1000), Math.Floor(zones[id].Y / 1000));
                    if (!lists.TryGetValue(k, out var l)) lists[k] = l = new List<int>();
                    l.Add(id);
                }
                g = new Dictionary<long, int[]>(lists.Count);
                foreach (var kv in lists) g[kv.Key] = kv.Value.ToArray();
                return data.Grid = g;
            }
        }

        /// <summary>Zones within r metres of p (strictly), cell by cell: visit(zone, metres).</summary>
        public static void Near(RegionData data, Vec2 p, double r, Action<int, double> visit)
        {
            var g = Grid(data);
            var zones = data.Zones;
            double x = p.X, y = p.Y, r2 = r * r;
            double a1 = Math.Floor((x + r) / 1000), b0 = Math.Floor((y - r) / 1000), b1 = Math.Floor((y + r) / 1000);
            for (double a = Math.Floor((x - r) / 1000); a <= a1; a++)
                for (double b = b0; b <= b1; b++)
                {
                    if (!g.TryGetValue(CellKey(a, b), out var ids)) continue;
                    foreach (int id in ids)
                    {
                        double dx = zones[id].X - x, dy = zones[id].Y - y, d2 = dx * dx + dy * dy;
                        if (d2 < r2) visit(id, Math.Sqrt(d2));
                    }
                }
        }

        /// <summary>The nearest zone to p, searching out to 400 km, or −1.</summary>
        public static int Nearest(RegionData data, Vec2 p)
        {
            for (double r = 400; r < 400000; r *= 2)
            {
                double best = double.PositiveInfinity;
                int id = -1;
                Near(data, p, r, (k, d) =>
                {
                    if (d < best) { best = d; id = k; }
                });
                if (id >= 0) return id;
            }
            return -1;
        }

        /// <summary>A point's 4 km district (engine.mjs tile).</summary>
        public static string Tile(Vec2 p) => JsMath.Str(Math.Floor(p.X / 4000)) + "," + JsMath.Str(Math.Floor(p.Y / 4000));

        public sealed class Districts
        {
            public List<string> Keys;
            /// <summary>Each zone's index in Keys.</summary>
            public int[] Of;
        }

        /// <summary>Each zone's 4 km district, for traffic.</summary>
        public static Districts District(RegionData data)
        {
            if (data.District != null) return data.District;
            lock (data)
            {
                if (data.District != null) return data.District;
                var keys = new List<string>();
                var index = new Dictionary<string, int>();
                var of = new int[data.Zones.Length];
                for (int i = 0; i < of.Length; i++)
                {
                    string k = Tile(data.Zones[i]);
                    if (!index.TryGetValue(k, out int v)) { v = keys.Count; keys.Add(k); index[k] = v; }
                    of[i] = v;
                }
                return data.District = new Districts { Keys = keys, Of = of };
            }
        }

        public sealed class Catchment
        {
            /// <summary>The terminal's own zone.</summary>
            public int Id;
            /// <summary>Share of the airport's passengers from each zone (float, as the web game keeps it).</summary>
            public float[] Weight;
        }

        /// <summary>Each airport's terminal zone and where its passengers come from.</summary>
        public static Catchment[] Catchments(RegionData data)
        {
            if (data.Catchments != null) return data.Catchments;
            lock (data)
            {
                if (data.Catchments != null) return data.Catchments;
                var zones = data.Zones;
                var ports = Airports.List;
                var output = new Catchment[ports.Length];
                for (int i = 0; i < ports.Length; i++)
                {
                    var p = ports[i].Terminal;
                    var weight = new float[zones.Length];
                    double total = 0, top = 0;
                    for (int b = 0; b < zones.Length; b++)
                    {
                        double w = (data.Home[b] + data.Work[b]) *
                                   Math.Exp(-JsMath.Hypot(zones[b].X - p.X, zones[b].Y - p.Y) / Airports.Air.Reach);
                        weight[b] = (float)w;
                        total += w;
                        top = Math.Max(top, w);
                    }
                    for (int b = 0; b < zones.Length; b++)
                        weight[b] = weight[b] < top * Airports.Air.Min ? 0 : (float)(weight[b] / total);
                    output[i] = new Catchment { Id = Nearest(data, p), Weight = weight };
                }
                return data.Catchments = output;
            }
        }

        public sealed class Pull
        {
            /// <summary>Jobs and homes across the region, weighted by Near.</summary>
            public double Work, Home;
            /// <summary>exp(−distance / 11 km) to every zone.</summary>
            public double[] Near;
            public double this[int k] => k == 0 ? Work : Home;
        }

        /// <summary>
        /// Zone id's pull on new homes and jobs from across the region. The web game
        /// keeps the newest 64; here the newest that fit in about 32 MB (at least 64),
        /// so a city with more development sites than that isn't worked out again
        /// every forecast.
        /// </summary>
        public static Pull PullOf(RegionData data, int id)
        {
            lock (data.Pulls)
                if (data.Pulls.TryGetValue(id, out var hit)) return hit;
            var zones = data.Zones;
            double x = zones[id].X, y = zones[id].Y;
            var near = new double[zones.Length];
            var t = new Pull { Near = near };
            for (int b = 0; b < zones.Length; b++)
            {
                double d = near[b] = Math.Exp(-JsMath.Hypot(zones[b].X - x, zones[b].Y - y) / 11000);
                t.Work += data.Work[b] * d;
                t.Home += data.Home[b] * d;
            }
            lock (data.Pulls)
            {
                if (data.Pulls.TryGetValue(id, out var again)) return again;
                int most = Math.Max(64, (1 << 22) / Math.Max(1, zones.Length));
                while (data.Pulls.Count >= most) data.Pulls.Remove(data.PullOrder.Dequeue());
                data.Pulls[id] = t;
                data.PullOrder.Enqueue(id);
            }
            return t;
        }

        /// <summary>Residents and jobs within r metres of p.</summary>
        public static (double Home, double Work) Nearby(RegionData data, Vec2 p, double r)
        {
            string k = JsMath.Str(p.X) + "," + JsMath.Str(p.Y) + "," + JsMath.Str(r);
            lock (data.Around)
                if (data.Around.TryGetValue(k, out var hit)) return hit;
            double home = 0, work = 0;
            Near(data, p, r, (id, _) =>
            {
                home += data.Home[id];
                work += data.Work[id];
            });
            lock (data.Around) data.Around[k] = (home, work);
            return (home, work);
        }

        // ---------------------------------------------------------------- driving
        // engine.mjs drive, parkingAt and carMinutes. Ported here privately until
        // the Quotes port lands; the integrator may point these at Quotes.

        static class Drive
        {
            public const double Detour = 1.25, Near = 18.75, Town = 1.92, Open = 0.784, Start = 7,
                BusyPer = 500, BusyMost = 15, Fuel = 0.081, MinutesPerDollar = 3;
        }

        static readonly Downtown[] AustinParking =
        {
            new Downtown { Name = "Downtown Austin", P = new Vec2(0, 0), R = 1200, Edge = 600, Trip = 4.75 },
            new Downtown { Name = "Downtown San Antonio", P = new Vec2(-72400, 93400), R = 1200, Edge = 600, Trip = 1.75 },
        };

        static Downtown[] ParkingZones => Area.Current != null ? Area.Current.Downtowns : AustinParking;

        /// <summary>Parking a driver pays at the end of a trip to p, in dollars.</summary>
        static double ParkingAt(Vec2 p, Downtown[] zones)
        {
            double most = 0;
            foreach (var z in zones)
            {
                double d = Engine.Distance(p, z.P),
                    share = d <= z.R ? 1 : Math.Max(0, 1 - (d - z.R) / z.Edge);
                most = Math.Max(most, z.Trip * share);
            }
            return most;
        }

        /// <summary>Minutes the car trip from a to b costs, money included (parking: parkingAt(b)).</summary>
        static double CarMinutes(Vec2 a, Vec2 b, double parking, double jobs, double jam)
        {
            double road = (Engine.Distance(a, b) / 1000) * Drive.Detour,
                money = road * Drive.Fuel + parking;
            return Drive.Start +
                   Math.Min(Drive.BusyMost, jobs / Drive.BusyPer) * jam +
                   Math.Min(Drive.Near, road) * Drive.Town +
                   Math.Max(0, road - Drive.Near) * Drive.Open +
                   money * Drive.MinutesPerDollar;
        }

        // ---------------------------------------------------------------- commute network

        /// <summary>The network riders use this month: quotes, routes and each zone's stops.</summary>
        public sealed class CommuteNetwork
        {
            public Districts Area;
            /// <summary>Each district's traffic (1 when no line has taken cars off).</summary>
            public double[] Jam;
            public LineStats[] Stats;
            public Fares.LinePrice[] Price;
            public Network Net;
            /// <summary>access[zone] = [node, minutes to stand on the platform, walking minutes, …], or null.</summary>
            public double[][] Access;
            /// <summary>Zones with any stop, in the order first reached.</summary>
            public List<int> Served;
        }

        sealed class Scratch
        {
            public readonly double[] Seen;
            public readonly int[] StopOf;
            public Scratch(int z)
            {
                Seen = new double[z];
                StopOf = new int[z];
                for (int i = 0; i < z; i++) Seen[i] = double.PositiveInfinity;
            }
        }

        /// <summary>Routing, street access and traffic, shared with the trip inspector.</summary>
        public static CommuteNetwork BuildCommuteNetwork(ForecastState state, RegionData data, Func<Line, LineStats> quoteLine = null)
        {
            var lines = state.Lines;
            var zones = data.Zones;
            var area = District(data);
            var jam = new double[area.Keys.Count];
            for (int i = 0; i < jam.Length; i++)
                jam[i] = state.Traffic != null && state.Traffic.TryGetValue(area.Keys[i], out var v) ? v : 1;
            var stats = new LineStats[lines.Count];
            for (int i = 0; i < lines.Count; i++)
            {
                var q = (quoteLine != null ? quoteLine(lines[i]) : QuoteLine(lines[i], state)).Copy();
                q.Rides = q.Market = q.Transfers = q.Discount = q.Extra = 0;
                q.Potential = 0;
                q.Intercity = 0;
                q.Air = null;
                q.Park = null;
                stats[i] = q;
            }
            var price = Fares.Prices(lines);
            var net = Network.Build(lines, stats, price);
            Grid(data);
            // Each line's stops reach zones on their own core; booked in line order below.
            var reached = new (int Id, int K, double D)[lines.Count][];
            var onFoot = data.Walk;
            Walk.Candidates within = (p, r, visit) => Near(data, p, r, visit);
            Parallel.For(0, lines.Count, () => new Scratch(zones.Length), (i, _, s) =>
            {
                var l = lines[i];
                var touched = new List<int>();
                int mode = l.Mode;
                bool commuter = mode == 3 && l.Real;
                var seen = s.Seen;
                var stopOf = s.StopOf;
                for (int k = 0; k < l.Points.Length; k++)
                {
                    var p = l.Points[k];
                    int kk = k;
                    Action<int, double> reach = (id, d) =>
                    {
                        if (double.IsPositiveInfinity(seen[id])) touched.Add(id);
                        if (d < seen[id])
                        {
                            seen[id] = d;
                            stopOf[id] = kk;
                        }
                    };
                    double r = ServiceRules.StationRadius(l, p, commuter ? 2 : mode);
                    if (l.Feeders)
                        Near(data, p, 4828, (id, d) =>
                        {
                            double bus = d * Sim.Walk.Detour * 60 / (Engine.Modes[0].KmH * 1000);
                            reach(id, 80 * (10 + 15 + Engine.Change.Penalty + bus));
                        });
                    if (onFoot != null && (Engine.Walked(mode) || commuter))
                        Sim.Walk.Walkshed(onFoot, zones, p, r * Sim.Walk.Detour, within, reach, ServiceRules.At(l, p)?.Crossings);
                    else Near(data, p, r, reach);
                }
                var output = new (int, int, double)[touched.Count];
                for (int j = 0; j < touched.Count; j++)
                {
                    int id = touched[j];
                    output[j] = (id, stopOf[id], seen[id]);
                    seen[id] = double.PositiveInfinity;
                }
                reached[i] = output;
                return s;
            }, _ => { });
            var lists = new List<double>[zones.Length];
            var served = new List<int>();
            for (int i = 0; i < lines.Count; i++)
            {
                int mode = lines[i].Mode;
                bool commuter = mode == 3 && lines[i].Real;
                double pace = mode >= 3 && !commuter ? 150 : 80, fare = price[i].Base;
                foreach (var (id, k, d) in reached[i])
                {
                    var A = lists[id];
                    if (A == null) { served.Add(id); lists[id] = A = new List<double>(); }
                    A.Add(net.Base[i] + k);
                    A.Add(d / pace + net.Wait[i] + fare * 3);
                    A.Add(d / pace);
                }
            }
            var access = new double[zones.Length][];
            foreach (int id in served) access[id] = lists[id].ToArray();
            return new CommuteNetwork { Area = area, Jam = jam, Stats = stats, Price = price, Net = net, Access = access, Served = served };
        }

        // ---------------------------------------------------------------- forecast

        /// <summary>
        /// The month's riders, fares, rents and money (engine.mjs forecast).
        /// quoteLine: each line's quote, aged and delayed (null: DefaultQuote).
        /// </summary>
        public static ForecastResult Forecast(ForecastState state, RegionData data, Func<Line, LineStats> quoteLine = null)
        {
            var lines = state.Lines;
            var sites = state.Sites ?? Array.Empty<Site>();
            double month = state.Month;
            bool cut = state.Cut;
            var zones = data.Zones;
            var home = data.Home;
            var work = data.Work;
            var T = data.Trips;
            var cn = BuildCommuteNetwork(state, data, quoteLine);
            var area = cn.Area;
            var jam = cn.Jam;
            var stats = cn.Stats;
            var price = cn.Price;
            var net = cn.Net;
            var access = cn.Access;
            var served = cn.Served;
            var arrive = new double[area.Keys.Count];
            var jobs = new double[area.Keys.Count];
            var ages = new double[lines.Count];
            for (int i = 0; i < lines.Count; i++)
                ages[i] = Engine.Adoption(lines[i], month) * (cut ? Economy.Rules.CutRides : 1) * Settings.Tune.Riders;
            bool staged = false;
            foreach (var v in price) if (!v.Flat) staged = true;
            var stretch = new List<int>();

            // New homes and jobs at open sites and campuses, by nearest zone (insertion order).
            var addedOrder = new List<int>();
            var added = new Dictionary<int, double[]>();
            double[] AddedAt(int id)
            {
                if (!added.TryGetValue(id, out var a)) { addedOrder.Add(id); added[id] = a = new double[2]; }
                return a;
            }
            // (The web game reads a site with no residents or jobs field as NaN, which
            // drops every new home or job at that zone; saved sites always carry both.)
            foreach (var s in sites)
            {
                if (s.Phase != "open") continue;
                var a = AddedAt(Nearest(data, s.P.Value));
                a[0] += s.Residents * (s.Occupancy ?? 1);
                a[1] += s.Jobs * (s.Occupancy ?? 1);
            }
            if (state.Campuses != null)
                foreach (var c in state.Campuses)
                {
                    if (c.Opens > month) continue;
                    AddedAt(Nearest(data, c.P))[1] += c.Jobs;
                }

            int N = net.N;
            var flow = new double[N * N];
            var pool = new double[N * N];
            var zoneTrips = new float[zones.Length];
            var time = net.Time;
            var ride = net.Ride;
            var of = area.Of;
            var downtowns = ParkingZones;
            var parking = new double[zones.Length];
            for (int z = 0; z < parking.Length; z++) parking[z] = double.NaN;
            bool countWork = state.Detail;
            double workTrips = 0, noCarTrips = 0, carKm = 0;

            // Best trip from zone a to zone b: (minutes, boarding * N + alighting node), key −1 when none.
            (double Best, int Key) Search(int a, int b)
            {
                if (a == b) return (0, -1);
                var A = access[a];
                var E = access[b];
                if (A == null || E == null) return (0, -1);
                double best = double.PositiveInfinity;
                int key = -1;
                for (int i = 0; i < A.Length; i += 3)
                {
                    int o = (int)A[i] * N;
                    double start = A[i + 1];
                    for (int j = 0; j < E.Length; j += 3)
                    {
                        int k = o + (int)E[j];
                        if (!(ride[k] > 0)) continue;
                        double t = start + time[k] + E[j + 2];
                        if (t < best) { best = t; key = k; }
                    }
                }
                return (best, key);
            }

            // settle(): riders from zone a to zone b over the best transit trip (best
            // minutes, boarding * N + alighting node key) against driving. k turns n
            // into trips: commuters make 1.6 a weekday, air passengers one each way.
            // Worked out apart from booking, so the maths can run on every core and
            // the sums still run in the web game's order.
            Riders Weigh(int a, int b, double n, double best, double k, bool air)
            {
                double park = parking[b];
                if (double.IsNaN(park)) park = parking[b] = ParkingAt(zones[b], downtowns);
                double car = CarMinutes(zones[a], zones[b], park, work[b], jam[of[b]]),
                    gap = best - car,
                    pick = 1 / (1 + Math.Exp(gap / 10));
                var o = new Riders { R = n * k * pick, Market = n };
                // Commuters and errands (not air passengers): riders with no car
                // mostly go by transit when it serves them at all.
                if (T != null && !air)
                {
                    double free = 1 / (1 + Math.Exp((gap - Others.NoCar) / 10)),
                        z = T.NoCar[a],
                        h = T.Homes[a],
                        more = Others.Errands * T.Rate[a] * T.Draw[b];
                    o.Arrive = n * k * ((1 - z) * pick + z * free);
                    o.R = o.Arrive + n * k * more * ((1 - h) * pick + h * free);
                    o.Market = n * (1 + more);
                }
                else o.Arrive = o.R;
                if (countWork)
                {
                    double w = n * k, noCar = T != null ? T.NoCar[a] : 0;
                    o.Car = w * (1 - noCar) * pick;
                    o.Free = JsMath.Truthy(noCar) ? w * noCar / (1 + Math.Exp((gap - Others.NoCar) / 10)) : 0;
                    o.Km = o.Car * Engine.Distance(zones[a], zones[b]) / 1000;
                }
                return o;
            }

            void Book(int a, int b, int key, in Riders o, float[] into)
            {
                arrive[of[b]] += o.Arrive;
                if (countWork)
                {
                    workTrips += o.Car + o.Free;
                    noCarTrips += o.Free;
                    carKm += o.Km;
                }
                flow[key] += o.R;
                pool[key] += o.Market;
                zoneTrips[a] = (float)(zoneTrips[a] + o.R);
                if (into != null) into[key] = (float)(into[key] + o.R);
            }

            void Settle(int a, int b, double n, double best, int key, double k, float[] into)
            {
                var o = Weigh(a, b, n, best, k, into != null);
                Book(a, b, key, o, into);
            }

            // assign(): queued, searched and weighed on every core a block at a
            // time, then booked in the order queued.
            const int Block = 1 << 15, Chunk = 256;
            var keyOf = new int[Block];
            var pairA = new int[Block];
            var pairB = new int[Block];
            var weight = new double[Block];
            var weighed = new Riders[Block];
            int queued = 0;
            void Flush()
            {
                int n = queued;
                Parallel.For(0, (n + Chunk - 1) / Chunk, c =>
                {
                    int end = Math.Min(n, (c + 1) * Chunk);
                    for (int q = c * Chunk; q < end; q++)
                    {
                        var (best, key) = Search(pairA[q], pairB[q]);
                        keyOf[q] = key;
                        if (key >= 0) weighed[q] = Weigh(pairA[q], pairB[q], weight[q], best, 1.6, false);
                    }
                });
                for (int q = 0; q < n; q++)
                    if (keyOf[q] >= 0) Book(pairA[q], pairB[q], keyOf[q], weighed[q], null);
                queued = 0;
            }
            void Assign(int a, int b, double n)
            {
                pairA[queued] = a;
                pairB[queued] = b;
                weight[queued] = n;
                if (++queued == Block) Flush();
            }

            var linkStart = data.LinkStart;
            var linkTo = data.LinkTo;
            var linkCount = data.LinkCount;
            foreach (int a in served)
                for (int j = linkStart[a]; j < linkStart[a + 1]; j++) Assign(a, linkTo[j], linkCount[j]);
            Flush();
            countWork = false;
            // New projects use a separate gravity approximation, including unreachable destinations.
            // Each zone's pull is the same sum every month, so new ones are worked out side by side first.
            Parallel.ForEach(addedOrder, id =>
            {
                if (access[id] != null && (JsMath.Truthy(added[id][0]) || JsMath.Truthy(added[id][1]))) PullOf(data, id);
            });
            foreach (int id in addedOrder)
            {
                if (access[id] == null) continue;
                var counts = added[id];
                for (int k = 0; k < 2; k++)
                {
                    double count = counts[k];
                    if (!JsMath.Truthy(count)) continue;
                    var from = k == 1 ? home : work;
                    var p = PullOf(data, id);
                    double total = p[k];
                    var near = p.Near;
                    if (!JsMath.Truthy(total)) continue;
                    foreach (int b in served)
                    {
                        double w = (from[b] * near[b]) / total;
                        if (k == 1) Assign(b, id, count * w);
                        else Assign(id, b, count * w);
                    }
                }
            }
            Flush();

            // Air passengers: half arrive at the terminal from across the region, half leave it.
            var ports = Airports.List;
            var catchments = ports.Length > 0 ? Catchments(data) : Array.Empty<Catchment>();
            var flights = new (string Code, double Trips, double Riders, float[] Into)[ports.Length];
            for (int pi = 0; pi < ports.Length; pi++)
            {
                var port = ports[pi];
                var gate = AtGate(port, lines, net, price);
                int id = catchments[pi].Id;
                var wt = catchments[pi].Weight;
                double trips = Airports.Daily(port);
                float[] into = gate != null ? new float[N * N] : null;
                if (into != null)
                {
                    var to = new double[N];
                    var toKey = new int[N];
                    var fromT = new double[N];
                    var fromKey = new int[N];
                    Parallel.For(0, N, u =>
                    {
                        double tu = double.PositiveInfinity, fu = double.PositiveInfinity;
                        int tk = -1, fk = -1;
                        for (int j = 0; j < gate.Length; j += 3)
                        {
                            int k = u * N + (int)gate[j];
                            if (ride[k] > 0 && time[k] + gate[j + 2] < tu)
                            {
                                tu = time[k] + gate[j + 2];
                                tk = k;
                            }
                            int q = (int)gate[j] * N + u;
                            if (ride[q] > 0 && gate[j + 1] + time[q] < fu)
                            {
                                fu = gate[j + 1] + time[q];
                                fk = q;
                            }
                        }
                        to[u] = tu; toKey[u] = tk; fromT[u] = fu; fromKey[u] = fk;
                    });
                    foreach (int b in served)
                    {
                        float w = wt[b];
                        if (w == 0 || float.IsNaN(w) || b == id) continue;
                        double n = (trips * w) / 2;
                        var A = access[b];
                        double go = double.PositiveInfinity, back = double.PositiveInfinity;
                        int goKey = -1, backKey = -1;
                        for (int j = 0; j < A.Length; j += 3)
                        {
                            int u = (int)A[j];
                            if (A[j + 1] + to[u] < go)
                            {
                                go = A[j + 1] + to[u];
                                goKey = toKey[u];
                            }
                            if (fromT[u] + A[j + 2] < back)
                            {
                                back = fromT[u] + A[j + 2];
                                backKey = fromKey[u];
                            }
                        }
                        if (goKey >= 0) Settle(b, id, n, go + Airports.Air.Bags, goKey, 1, into);
                        if (backKey >= 0) Settle(id, b, n, back + Airports.Air.Bags, backKey, 1, into);
                    }
                }
                flights[pi] = (port.Code, JsMath.Round(trips), 0, into);
            }
            var flying = new List<int>();
            for (int pi = 0; pi < flights.Length; pi++) if (flights[pi].Into != null) flying.Add(pi);

            // Book each boarding/alighting pair onto the lines its best path rides.
            var usedKey = new List<int>();
            var usedR = new List<double>();
            var usedPath = new List<Network.Boarded>();
            double settled = 0;
            for (int key = 0; key < flow.Length; key++)
            {
                if (!JsMath.Truthy(pool[key])) continue;
                var bp = net.Path(key / N, key % N);
                var p = bp.Lines;
                double g = 1;
                foreach (int i in p) g = Math.Min(g, ages[i]);
                double r = flow[key] * g;
                settled += flow[key];
                usedKey.Add(key);
                usedR.Add(r);
                usedPath.Add(bp);
                double up = 0;
                foreach (int v in flying) up += flights[v].Into[key];
                up = (up / flow[key]) * r;
                double paid = 0;
                if (staged) net.Legs(key / N, key % N, stretch);
                for (int q = 0; q < p.Count; q++)
                {
                    int i = p[q];
                    var st = stats[i];
                    double fare = price[i].Base;
                    if (staged && !price[i].Flat)
                    {
                        var L = price[i].Ladder;
                        st.Extra += r * Math.Abs(L[net.StopOf[stretch[2 * q + 1]]] - L[net.StopOf[stretch[2 * q]]]);
                    }
                    st.Market += pool[key];
                    st.Rides += r;
                    st.Potential = st.Potential.Value + flow[key];
                    if (p.Count > 1) st.Transfers += r;
                    if (JsMath.Truthy(up)) st.Air = JsMath.Or0(st.Air) + up;
                    st.Discount += r * (fare - Math.Max(0, fare - paid));
                    paid = Math.Max(paid, fare);
                }
            }
            Economy.Intercity(lines, stats, data, ages, price);
            if (cut) foreach (var t in stats) t.Expense *= Economy.Rules.CutCost;
            var lots = Operations.Parking(sites, lines, stats, s => s.Fee, s => s.Shared);
            double rides = 0, tripsAll = 0, farebox = 0, ops = 0;
            var kept = new double[stats.Length];
            for (int i = 0; i < stats.Length; i++)
            {
                // Rush hour (rush.mjs): vehicles fill at the busiest hours; packed
                // and worn fleets run late and break down more.
                var s = stats[i];
                double raw = s.Rides, seats = s.Capacity, every = s.Every.Value;
                var l = lines[i];
                var day = Rush.Crowd(l, seats, every, raw, s.Night);
                var fault = Rush.Breaks(l.Mode, s.Fleet, s.Condition ?? 1, day.Top);
                double capped = JsMath.Round(day.Rides);
                s.Demand = JsMath.Round(raw);
                s.Rides = capped;
                s.Potential = JsMath.Round(Rush.Crowd(l, seats, every, s.Potential.Value, s.Night).Rides);
                s.Rush = day.Fill;
                s.Top = JsMath.Round(day.Top * 100) / 100;
                s.Late = JsMath.Round((day.Late + fault.Late * (l.ReserveFleet ? 0.25 : 1)) * 100) / 100;
                s.Breakdowns = JsMath.Round(fault.N * 100) / 100;
                s.Repairs = fault.Cost;
                s.Transfers = JsMath.Round(s.Transfers * (JsMath.Truthy(raw) ? capped / raw : 0));
                if (JsMath.Truthy(s.Air)) s.Air = JsMath.Round(s.Air.Value * (JsMath.Truthy(raw) ? capped / raw : 0));
                kept[i] = JsMath.Truthy(raw) ? capped / raw : 1;
            }
            // Riders who walk between nearby stations to change lines, by from/to node.
            var walkOrder = new List<long>();
            var walking = new Dictionary<long, double>();
            var use = new double[N];
            for (int j = 0; j < usedKey.Count; j++)
            {
                double f = 1;
                var bp = usedPath[j];
                foreach (int i in bp.Lines) f = Math.Min(f, kept[i]);
                int key = usedKey[j];
                double r = usedR[j];
                rides += r * f * bp.Lines.Count;
                tripsAll += r * f;
                use[key / N] += r * f;
                use[key % N] += r * f;
                foreach (int v in flying)
                {
                    var into = flights[v].Into;
                    if (into[key] != 0 && !float.IsNaN(into[key]))
                        flights[v].Riders += (r * f * into[key]) / flow[key];
                }
                for (int w = 0; w < bp.Walks.Count; w += 2)
                {
                    long k = (long)bp.Walks[w] * N + bp.Walks[w + 1];
                    if (!walking.TryGetValue(k, out var had)) { walkOrder.Add(k); had = 0; }
                    walking[k] = had + r * f;
                }
            }
            var stations = state.Detail ? Board(lines, stats, net, usedKey, usedR, usedPath, kept) : null;
            var airports = new List<AirportRiders>();
            foreach (var fl in flights) airports.Add(new AirportRiders { Code = fl.Code, Trips = fl.Trips, Riders = JsMath.Round(fl.Riders) });
            var walks = new List<double[]>();
            foreach (long k in walkOrder)
            {
                double r = walking[k];
                if (!(r >= 1)) continue;
                int u = (int)(k / N), v = (int)(k % N);
                walks.Add(new[] { net.X[u], net.Y[u], net.X[v], net.Y[v], JsMath.Round(r) });
            }
            StableSortDescending(walks);
            for (int i = 0; i < stats.Length; i++)
            {
                var s = stats[i];
                double extraRides = (JsMath.Or0(s.Park) + s.Intercity) * kept[i];
                rides += extraRides;
                tripsAll += extraRides;
                double raw = s.Rides / (JsMath.Truthy(kept[i]) ? kept[i] : 1);
                s.Revenue = (s.Rides * 22 * (price[i].Base + (JsMath.Truthy(raw) ? (s.Extra - s.Discount) / raw : 0))) / 1e6;
                // Prior receipts per boarding already include free transfers and passes.
                if (Observed.ObservedFor(lines[i]) != null && price[i].Flat)
                    s.Revenue = s.Rides * 22 * price[i].Base * lines[i].Observed.Collected / 1e6;
                s.Discount = 0;
                s.Extra = 0;
                farebox += s.Revenue;
                ops += s.Expense.Value + s.Repairs;
            }
            rides = JsMath.Round(rides);
            for (int z = 0; z < zones.Length; z++) jobs[of[z]] += work[z];
            var share = new Dictionary<string, double>();
            for (int i = 0; i < area.Keys.Count; i++)
            {
                if (!JsMath.Truthy(arrive[i])) continue;
                double w = jobs[i];
                double left = Math.Max(0, 1 - arrive[i] / 1.6 / w);
                if (left < 0.999) share[area.Keys[i]] = JsMath.Round(left * 1000) / 1000;
            }
            // Station areas take a limited amount of new homes and jobs (market.mjs).
            var stopAreas = Market.Areas(lines, use, (p, r, visit) => Near(data, p, r, visit), z => home[z] + work[z],
                new Market.AreaOptions { Month = month, Won = state.Won, Split = z => (home[z], work[z]) });
            var markets = Market.SiteMarkets(sites, stopAreas);
            double rent = 0, upkeep = 0, tax = 0;
            for (int i = 0; i < sites.Count; i++)
            {
                var s = sites[i];
                var roll = Market.RentRoll(s, Economy.Uplift(s.P.Value, lines, month), markets[i]?.Used, month);
                rent += roll.Gross;
                upkeep += roll.Upkeep;
                tax += roll.Tax;
            }
            double fee = state.Manager ? rent * 0.06 : 0, parkingNet = 0;
            foreach (var lot in lots) parkingNet += lot.Net;
            var (grant, build) = Economy.Grants(lines, stats);
            double owed = Economy.Interest(state.Debt, state.Cash),
                hauls = Corridors.FreightFee(stats),
                levy = state.Levy,
                overhead = state.Overhead;
            return new ForecastResult
            {
                Stats = stats,
                Rides = rides,
                Trips = JsMath.Round(tripsAll),
                Settled = JsMath.Round(settled),
                Cars = JsMath.Round(tripsAll / 1.6),
                Commute = state.Detail
                    ? new CommuteReport
                    {
                        Share = workTrips / Math.Max(1, data.Total * 1.6),
                        Km = carKm,
                        Without = T != null && JsMath.Truthy(data.NoCarWorkers) ? noCarTrips / (data.NoCarWorkers * 1.6) : (double?)null,
                    }
                    : null,
                Traffic = share,
                ZoneTrips = zoneTrips,
                Walks = walks,
                Stations = stations,
                Airports = airports,
                Farebox = farebox,
                Ops = ops,
                Rent = rent,
                Upkeep = upkeep,
                Tax = tax,
                Markets = markets,
                Areas = Fullness(stopAreas),
                Market = Sim.Market.Cycle(month),
                Grant = grant,
                Build = build,
                Interest = owed,
                Fee = fee,
                Lots = lots,
                ParkingNet = parkingNet,
                Freight = hauls,
                Levy = levy,
                Overhead = overhead,
                Net = levy - overhead + hauls + grant + build + farebox + rent - upkeep - tax - ops - fee + parkingNet - owed,
            };
        }

        struct Riders
        {
            /// <summary>Riders, potential riders (market), riders arriving at the district, and the commute report's parts.</summary>
            public double R, Market, Arrive, Car, Free, Km;
        }

        /// <summary>Stops at an airport's terminal doors: [node, minutes to the platform, walking minutes, …], or null.</summary>
        static double[] AtGate(Airport port, IReadOnlyList<Line> lines, Network net, Fares.LinePrice[] price)
        {
            var T = new List<double>();
            for (int i = 0; i < lines.Count; i++)
            {
                var pts = lines[i].Points;
                int k = -1;
                double d = Airports.Air.Walk;
                for (int j = 0; j < pts.Length; j++)
                {
                    double e = JsMath.Hypot(pts[j].X - port.Terminal.X, pts[j].Y - port.Terminal.Y);
                    if (e < d) { d = e; k = j; }
                }
                if (k >= 0)
                {
                    T.Add(net.Base[i] + k);
                    T.Add(d / 80 + net.Wait[i] + price[i].Base * 3);
                    T.Add(d / 80);
                }
            }
            return T.Count > 0 ? T.ToArray() : null;
        }

        // Array.prototype.sort is stable; List.Sort is not.
        static void StableSortDescending(List<double[]> walks)
        {
            var idx = new int[walks.Count];
            for (int i = 0; i < idx.Length; i++) idx[i] = i;
            var copy = walks.ToArray();
            Array.Sort(idx, (a, b) =>
            {
                int c = copy[b][4].CompareTo(copy[a][4]);
                return c != 0 ? c : a.CompareTo(b);
            });
            for (int i = 0; i < idx.Length; i++) walks[i] = copy[idx[i]];
        }

        /// <summary>
        /// Station by station: riders getting on and off, changing lines, walking to
        /// or from a nearby station, and how full the busiest vehicles leaving it are.
        /// </summary>
        static List<StationLoad> Board(IReadOnlyList<Line> lines, LineStats[] stats, Network net,
            List<int> usedKey, List<double> usedR, List<Network.Boarded> usedPath, double[] kept)
        {
            int n = net.N;
            var line = net.LineOf;
            var stop = net.StopOf;
            var X = net.X;
            var Y = net.Y;
            var legs = new List<int>();
            var on = new double[n];
            var off = new double[n];
            var changes = new double[n];
            var walked = new double[n];
            var load = new double[lines.Count][];
            for (int i = 0; i < lines.Count; i++) load[i] = new double[lines[i].Points.Length + 1];
            double apart = Engine.Change.Apart * Engine.Change.Apart;
            for (int j = 0; j < usedKey.Count; j++)
            {
                int key = usedKey[j];
                double want = usedR[j];
                var p = usedPath[j].Lines;
                if (!JsMath.Truthy(want)) continue;
                double f = 1;
                foreach (int i in p) f = Math.Min(f, kept[i]);
                double r = want * f;
                net.Legs(key / n, key % n, legs);
                int last = -1;
                for (int k = 0; k < legs.Count; k += 2)
                {
                    int x = legs[k], y = legs[k + 1];
                    if (x == y) continue;
                    on[x] += r;
                    off[y] += r;
                    int lo = Math.Min(stop[x], stop[y]), hi = Math.Max(stop[x], stop[y]);
                    var L = load[line[x]];
                    L[lo] += want;
                    L[hi] -= want;
                    if (last >= 0)
                    {
                        changes[last] += r;
                        double dx = X[x] - X[last], dy = Y[x] - Y[last];
                        if (dx * dx + dy * dy > apart)
                        {
                            walked[last] += r;
                            walked[x] += r;
                        }
                    }
                    last = y;
                }
            }
            var full = new double[lines.Count][];
            for (int i = 0; i < lines.Count; i++)
            {
                var L = load[i];
                int m = lines[i].Points.Length;
                var output = new double[m];
                double sum = 0;
                for (int k = 0; k < m - 1; k++)
                {
                    sum += L[k];
                    double fl = JsMath.Truthy(stats[i].Limit) ? sum / stats[i].Limit : 0;
                    output[k] = Math.Max(output[k], fl);
                    output[k + 1] = Math.Max(output[k + 1], fl);
                }
                full[i] = output;
            }
            var at = new Dictionary<Vec2, StationLoad>();
            var list = new List<StationLoad>();
            for (int u = 0; u < n; u++)
            {
                var k = new Vec2(X[u], Y[u]);
                if (!at.TryGetValue(k, out var st))
                {
                    st = new StationLoad { P = k };
                    at[k] = st;
                    list.Add(st);
                }
                int i = line[u];
                if (!st.Lines.Contains(i)) st.Lines.Add(i);
                st.On += on[u];
                st.Off += off[u];
                st.Change += changes[u];
                st.Walk += walked[u];
                st.Full = Math.Max(st.Full, full[i][stop[u]]);
                st.Wait = Math.Min(st.Wait, (stats[i].Every ?? Engine.Modes[lines[i].Mode].Every) / 2);
            }
            foreach (var st in list)
            {
                st.On = JsMath.Round(st.On);
                st.Off = JsMath.Round(st.Off);
                st.Change = JsMath.Round(st.Change);
                st.Walk = JsMath.Round(st.Walk);
                st.Full = JsMath.Round(st.Full * 100) / 100;
            }
            return list;
        }

        /// <summary>market.mjs fullness(): each station area's numbers, rounded for the map.</summary>
        public static List<AreaFill> Fullness(IReadOnlyList<StationArea> list)
        {
            var output = new List<AreaFill>(list.Count);
            foreach (var a in list)
                output.Add(new AreaFill
                {
                    P = a.P,
                    Room = JsMath.Round(a.Room + JsMath.Or0(a.Mixed)),
                    Built = JsMath.Round(a.Built),
                    Pipeline = JsMath.Round(a.Pipeline),
                    Fill = JsMath.Round(JsMath.Or0(a.Fill) * 100) / 100,
                    Riders = JsMath.Round(JsMath.Or0(a.Riders)),
                    Home = JsMath.Round(JsMath.Or0(a.Home)),
                    Work = JsMath.Round(JsMath.Or0(a.Work)),
                    Homes = JsMath.Round(JsMath.Or0(a.Homes)),
                    Jobs = JsMath.Round(JsMath.Or0(a.Jobs)),
                    Won = JsMath.Round(JsMath.Or0(a.Grown)),
                    Gain = JsMath.Round(JsMath.Or0(a.Gain)),
                    Reach = JsMath.Round(JsMath.Or0(a.Reach)),
                });
            return output;
        }
    }
}
