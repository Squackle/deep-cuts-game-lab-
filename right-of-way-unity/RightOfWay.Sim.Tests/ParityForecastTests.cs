using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using RightOfWay.Sim;
using Xunit;
using Xunit.Abstractions;

namespace RightOfWay.Sim.Tests
{
    // engine.mjs census() and forecast() against the web game (tools/export-forecast.mjs):
    // the crash save on real Austin homes and jobs, with and without the trip
    // survey and the street walk, and two made-up states (sites, parking, a
    // campus, feeders and platform upgrades; distance and zone fares, a real
    // line on its accounts, a service cut). quote() is ported elsewhere, so
    // each line's quote, aged and delayed, comes from the web game.
    [Collection(MapState.Name)]
    public class ParityForecastTests
    {
        readonly ITestOutputHelper log;
        public ParityForecastTests(ITestOutputHelper log)
        {
            this.log = log;
            Settings.Tune = new Tune();
            Area.Set(null);
            Corridors.SetOld(null);
            Corridors.SetBought(null);
        }

        static byte[] Bytes(string name) => File.ReadAllBytes(Path.Combine(Fixture.Root, "fixtures", name));

        static Vec2[] zonesCache;
        static Vec2[] Zones() => zonesCache ??= Fixture.Load("forecast-zones").EnumerateArray().Select(z => z.Pt()).ToArray();

        static ushort[] Flows(byte[] b)
        {
            var f = new ushort[b.Length / 2];
            Buffer.BlockCopy(b, 0, f, 0, f.Length * 2);
            return f;
        }

        static RegionData Data(bool trips, bool walk, ushort[] flows = null)
        {
            var d = Forecasts.Census(Zones(), flows ?? Flows(Bytes("forecast-commutes.bin")), trips ? Bytes("forecast-trips.bin") : null);
            if (walk) d.Walk = Sim.Walk.Graph(Bytes("walk-streets.bin"), Bytes("walk-flags.bin"));
            return d;
        }

        static Line ToLine(JsonElement e)
        {
            var l = ParityQuoteTests.ToLine(e);
            l.Feeders = e.Bool("feeders");
            l.ReserveFleet = e.Bool("reserveFleet");
            if (e.Has("observed"))
            {
                var o = e.Get("observed");
                l.Observed = new ObservedAccounts
                {
                    Hours = o.Num("hours"), Hourly = o.Num("hourly"), Collected = o.Num("collected"),
                    AnnualBoardings = o.NumOrNull("annualBoardings"), Every = o.NumOrNull("every"), Stops = o.NumOrNull("stops"),
                };
            }
            if (e.Has("platforms"))
                foreach (var p in e.Get("platforms").EnumerateObject())
                    if (p.Value.Has("crossings"))
                        l.Platforms[p.Name].Crossings = p.Value.Get("crossings").EnumerateArray()
                            .Select(c => new Crossing { To = c.Get("to").Pt(), Kind = c.Str("kind") }).ToList();
            return l;
        }

        static Site ToSite(JsonElement e)
        {
            var s = Fixture.ToSite(e);
            s.Fee = e.Num("fee");
            s.Shared = e.Bool("shared");
            return s;
        }

        static LineStats ToQuote(JsonElement e) => new LineStats
        {
            Km = e.Num("km"), Highway = e.Num("highway"), Rate = e.Num("rate"), Station = e.Num("station"),
            Times = e.Get("times").Nums(), Rights = e.Num("rights"), Locked = e.Num("locked"), Old = e.Num("old"),
            Saved = e.Num("saved"), Spare = e.Num("spare"),
            Carried = e.Get("carried").EnumerateArray().Select(c => new KeyValuePair<string, double>(c[0].GetString(), c[1].Num())).ToList(),
            Freight = e.Num("freight"), Night = e.Num("night"), Portals = e.Num("portals"), Earth = e.Num("earth"),
            Viaduct = e.Num("viaduct"), Bored = e.Num("bored"), Cost = e.Num("cost"), Us = e.Num("us"), Eu = e.Num("eu"),
            Expense = e.Num("expense"), Capacity = e.Num("capacity"), Limit = e.Num("limit"), Cycle = e.Num("cycle"),
            Every = e.Num("every"), Fleet = e.Num("fleet"), Curves = e.Num("curves"), Condition = e.NumOrNull("condition"),
        };

        static ForecastState ToState(JsonElement s) => new ForecastState
        {
            Lines = s.Get("lines").EnumerateArray().Select(ToLine).ToList(),
            Sites = s.Has("sites") ? s.Get("sites").EnumerateArray().Select(ToSite).ToList() : new List<Site>(),
            Owned = s.Get("owned").EnumerateArray().Select(x => x.GetString()).ToList(),
            Month = s.Num("month"),
            Cut = s.Bool("cut"),
            Manager = s.Bool("manager"),
            Sandbox = s.Bool("sandbox"),
            Detail = s.Bool("detail"),
            Traffic = s.Has("traffic") ? s.Get("traffic").EnumerateObject().ToDictionary(p => p.Name, p => p.Value.Num()) : null,
            Debt = s.Num("debt"),
            Cash = s.Num("cash"),
            Levy = s.Num("levy"),
            Overhead = s.Num("overhead"),
            Won = s.Has("won") ? s.Get("won").EnumerateArray().Select(w => w.Nums()).ToList() : null,
            Campuses = s.Has("campuses")
                ? s.Get("campuses").EnumerateArray().Select(c => new Campus { P = c.Get("p").Pt(), Jobs = c.Num("jobs"), Opens = c.Num("opens") }).ToList()
                : null,
        };

        static Func<Line, LineStats> Injected(ForecastState state, JsonElement quotes)
        {
            var q = quotes.EnumerateArray().ToArray();
            var index = new Dictionary<Line, int>(ReferenceEqualityComparer.Instance);
            for (int i = 0; i < state.Lines.Count; i++) index[state.Lines[i]] = i;
            return l => ToQuote(q[index[l]]);
        }

        static void Opt(JsonElement e, string k, double? got, string what)
        {
            if (e.Has(k)) { Assert.True(got.HasValue, what + ": web game has a value, C# none"); Near.Eq(e.Get(k), got.Value, what); }
            else Assert.False(got.HasValue, what + ": web game has none, C# " + got);
        }

        int checks;
        void Eq(JsonElement e, double got, string what) { Near.Eq(e, got, what); checks++; }
        void Eq(double want, double got, string what) { Near.Eq(want, got, what); checks++; }

        void Same(JsonElement want, ForecastState state, ForecastResult got, string name)
        {
            var stats = want.Get("stats").EnumerateArray().ToArray();
            Assert.Equal(stats.Length, got.Stats.Length);
            for (int i = 0; i < stats.Length; i++)
            {
                var w = stats[i];
                var t = got.Stats[i];
                string at = name + " line " + i + " ";
                Near.Eq(w.Get("times").Nums(), t.Times, at + "times");
                foreach (var (k, v) in new (string, double)[]
                {
                    ("rides", t.Rides), ("market", t.Market), ("transfers", t.Transfers), ("potential", t.Potential.Value),
                    ("demand", t.Demand.Value), ("top", t.Top), ("late", t.Late), ("breakdowns", t.Breakdowns),
                    ("repairs", t.Repairs), ("revenue", t.Revenue), ("grant", t.Grant), ("recovery", t.Recovery),
                    ("build", t.Build), ("expense", t.Expense.Value), ("every", t.Every.Value), ("cycle", t.Cycle),
                    ("fleet", t.Fleet), ("limit", t.Limit), ("capacity", t.Capacity), ("night", t.Night),
                    ("intercity", t.Intercity),
                })
                    Eq(w.Num(k), v, at + k);
                Opt(w, "air", t.Air, at + "air");
                Opt(w, "park", t.Park, at + "park");
                Near.Eq(w.Get("rush").Nums(), t.Rush, at + "rush");
                checks += 2 + t.Rush.Length + t.Times.Length;
            }
            foreach (var (k, v) in new (string, double)[]
            {
                ("rides", got.Rides), ("trips", got.Trips), ("settled", got.Settled), ("cars", got.Cars),
                ("farebox", got.Farebox), ("ops", got.Ops), ("rent", got.Rent), ("upkeep", got.Upkeep), ("tax", got.Tax),
                ("market", got.Market), ("grant", got.Grant), ("build", got.Build), ("interest", got.Interest),
                ("fee", got.Fee), ("parkingNet", got.ParkingNet), ("freight", got.Freight), ("levy", got.Levy),
                ("overhead", got.Overhead), ("net", got.Net),
            })
                Eq(want.Get(k), v, name + " " + k);
            if (want.Has("commute"))
            {
                var c = want.Get("commute");
                Assert.NotNull(got.Commute);
                Eq(c.Get("share"), got.Commute.Share, name + " commute share");
                Eq(c.Get("km"), got.Commute.Km, name + " commute km");
                Opt(c, "without", got.Commute.Without, name + " commute without");
            }
            else Assert.Null(got.Commute);
            var traffic = want.Get("traffic").EnumerateObject().ToArray();
            Assert.Equal(traffic.Select(p => p.Name), got.Traffic.Keys);
            foreach (var p in traffic) Eq(p.Value, got.Traffic[p.Name], name + " traffic " + p.Name);
            var zt = want.Get("zoneTrips").Nums();
            Assert.Equal(zt.Length, got.ZoneTrips.Length);
            for (int z = 0; z < zt.Length; z++) Eq(zt[z], got.ZoneTrips[z], name + " zoneTrips " + z);
            var walks = want.Get("walks").EnumerateArray().ToArray();
            Assert.Equal(walks.Length, got.Walks.Count);
            for (int i = 0; i < walks.Length; i++) { Near.Eq(walks[i].Nums(), got.Walks[i], name + " walk " + i); checks += 5; }
            if (want.Has("stations"))
            {
                var st = want.Get("stations").EnumerateArray().ToArray();
                Assert.Equal(st.Length, got.Stations.Count);
                for (int i = 0; i < st.Length; i++)
                {
                    var s = got.Stations[i];
                    string at = name + " station " + i + " ";
                    Assert.Equal(st[i].Get("p").Pt(), s.P);
                    Assert.Equal(st[i].Get("lines").EnumerateArray().Select(x => (int)x.Num()), s.Lines);
                    Eq(st[i].Get("on"), s.On, at + "on");
                    Eq(st[i].Get("off"), s.Off, at + "off");
                    Eq(st[i].Get("change"), s.Change, at + "change");
                    Eq(st[i].Get("walk"), s.Walk, at + "walk");
                    Eq(st[i].Get("full"), s.Full, at + "full");
                    Eq(st[i].Get("wait"), s.Wait, at + "wait");
                }
            }
            else Assert.Null(got.Stations);
            var ports = want.Get("airports").EnumerateArray().ToArray();
            Assert.Equal(ports.Length, got.Airports.Count);
            for (int i = 0; i < ports.Length; i++)
            {
                Assert.Equal(ports[i].Str("code"), got.Airports[i].Code);
                Eq(ports[i].Get("trips"), got.Airports[i].Trips, name + " air trips " + i);
                Eq(ports[i].Get("riders"), got.Airports[i].Riders, name + " air riders " + i);
            }
            var markets = want.Get("markets").EnumerateArray().ToArray();
            Assert.Equal(markets.Length, got.Markets.Length);
            for (int i = 0; i < markets.Length; i++)
            {
                var m = got.Markets[i];
                if (markets[i].ValueKind == JsonValueKind.Null) { Assert.Null(m); continue; }
                string at = name + " market " + i + " ";
                Assert.Equal((int)markets[i].Num("area"), m.Area);
                foreach (var (k, v) in new (string, double)[]
                {
                    ("room", m.Room), ("built", m.Built), ("pipeline", m.Pipeline), ("used", m.Used), ("base", m.Base),
                    ("homes", m.Homes), ("jobs", m.Jobs), ("shops", m.Shops), ("cap", m.Cap), ("level", m.Level),
                })
                    Eq(markets[i].Num(k), v, at + k);
            }
            var areas = want.Get("areas").EnumerateArray().ToArray();
            Assert.Equal(areas.Length, got.Areas.Count);
            for (int i = 0; i < areas.Length; i++)
            {
                var a = got.Areas[i];
                string at = name + " area " + i + " ";
                Assert.Equal(areas[i].Get("p").Pt(), a.P);
                foreach (var (k, v) in new (string, double)[]
                {
                    ("room", a.Room), ("built", a.Built), ("pipeline", a.Pipeline), ("fill", a.Fill), ("riders", a.Riders),
                    ("home", a.Home), ("work", a.Work), ("homes", a.Homes), ("jobs", a.Jobs), ("won", a.Won),
                    ("gain", a.Gain), ("reach", a.Reach),
                })
                    Eq(areas[i].Num(k), v, at + k);
            }
            var lots = want.Get("lots").EnumerateArray().ToArray();
            Assert.Equal(lots.Length, got.Lots.Count);
            for (int i = 0; i < lots.Length; i++)
            {
                var lot = got.Lots[i];
                var w = lots[i][1];
                string at = name + " lot " + i + " ";
                Assert.Equal((int)lots[i][0].Num(), state.Sites.ToList().IndexOf(lot.Site));
                Assert.Equal((int)w.Num("line"), lot.Line);
                Assert.Equal((int)w.Num("stop"), lot.Stop);
                Eq(w.Get("cars"), lot.Cars, at + "cars");
                Eq(w.Get("permits"), lot.Permits, at + "permits");
                Eq(w.Get("net"), lot.Net, at + "net");
            }
        }

        [Fact]
        public void Forecast_matches_the_web_game()
        {
            var f = Fixture.Load("forecast");
            var data = new Dictionary<string, RegionData>();
            foreach (var c in f.Get("cases").EnumerateArray())
            {
                string name = c.Str("name");
                bool trips = c.Bool("trips"), walk = c.Bool("walk");
                string key = (trips ? "t" : "") + (walk ? "w" : "");
                if (!data.TryGetValue(key, out var d)) data[key] = d = Data(trips, walk);
                var state = ToState(c.Get("state"));
                var quote = Injected(state, c.Get("quotes"));
                int before = checks;
                var sw = Stopwatch.StartNew();
                var got = Forecasts.Forecast(state, d, quote);
                double first = sw.Elapsed.TotalMilliseconds;
                Same(c.Get("result"), state, got, name);
                // Again on fresh states: caches warm, same numbers.
                sw.Restart();
                var fresh = ToState(c.Get("state"));
                var again = Forecasts.Forecast(fresh, d, Injected(fresh, c.Get("quotes")));
                double warm = sw.Elapsed.TotalMilliseconds;
                Assert.Equal(got.Net, again.Net);
                Assert.Equal(got.Rides, again.Rides);
                log.WriteLine($"{name}: {checks - before} numbers match; C# {first:F0} ms first, {warm:F0} ms warm " +
                              $"(web game {c.Num("ms"):F0} ms), {got.Stats.Length} lines, net {got.Net:F3}, rides {got.Rides}");
            }
        }

        [Fact]
        public void Census_and_nearby()
        {
            var f = Fixture.Load("forecast");
            var d = Data(true, false);
            var census = f.Get("census");
            Assert.Equal((int)census.Num("zones"), d.Zones.Length);
            Near.Eq(census.Get("total"), d.Total, "total");
            Near.Eq(census.Get("noCarWorkers"), d.NoCarWorkers, "noCarWorkers");
            foreach (var n in f.Get("nearby").EnumerateArray())
            {
                var (h, w) = Forecasts.Nearby(d, n[0].Pt(), n[1].Num());
                Near.Eq(n[2].Get("home"), h, "nearby home");
                Near.Eq(n[2].Get("work"), w, "nearby work");
            }
            // The packed form gives the same census.
            var p = Forecasts.Census(d.Zones, d.Packed, Bytes("forecast-trips.bin"));
            Near.Eq(d.Home, p.Home, "packed home");
            Near.Eq(d.Work, p.Work, "packed work");
            Assert.Equal(d.Total, p.Total);
            Assert.Equal(d.NoCarWorkers, p.NoCarWorkers);
            var t = Forecasts.DecodeTrips(Bytes("forecast-trips.bin"), d.Zones.Length);
            Assert.Null(Forecasts.DecodeTrips(new byte[3], d.Zones.Length));
            Assert.Equal(d.Zones.Length, t.NoCar.Length);
            var b = Bytes("forecast-trips.bin");
            Assert.Equal((float)(b[4] / 255.0), t.NoCar[1]);
            Assert.Equal((float)(b[7] / 60.0), t.Draw[1]);
        }

        [Fact]
        public void Forecast_with_its_own_quotes_matches_the_web_game()
        {
            // End to end: the C# quote, aged and delayed feed the C# forecast,
            // with the flat ground and no old corridors the export ran on.
            Area.Set(null);
            Terrain.SetTerrain(null, null);
            Corridors.SetOld(null);
            Corridors.SetBought(null);
            var f = Fixture.Load("forecast");
            var data = new Dictionary<string, RegionData>();
            foreach (var c in f.Get("cases").EnumerateArray())
            {
                string name = c.Str("name");
                bool trips = c.Bool("trips"), walk = c.Bool("walk");
                string key = (trips ? "t" : "") + (walk ? "w" : "");
                if (!data.TryGetValue(key, out var d)) data[key] = d = Data(trips, walk);
                var state = ToState(c.Get("state"));
                int before = checks;
                var got = Forecasts.Forecast(state, d);
                Same(c.Get("result"), state, got, name + " (own quotes)");
                log.WriteLine($"{name}, own quotes: {checks - before} numbers match");
            }
        }

        // The full commutes.bin (8 MB) stays in the Lab checkout: ROW_LAB, a sibling deep-cuts-game-lab-, or /home/user/deep-cuts-game-lab-.
        [Fact]
        public void Real_commutes_give_the_same_census_and_forecast()
        {
            string lab = Environment.GetEnvironmentVariable("ROW_LAB");
            if (string.IsNullOrEmpty(lab))
                lab = new[] { Path.Combine(Fixture.Root, "..", "deep-cuts-game-lab-"), "/home/user/deep-cuts-game-lab-" }
                    .FirstOrDefault(Directory.Exists) ?? "../deep-cuts-game-lab-";
            string file = Path.Combine(lab, "right-of-way", "commutes.bin");
            if (!File.Exists(file))
            {
                log.WriteLine("Skipped: " + file + " not found (set ROW_LAB to a deep-cuts-game-lab- checkout).");
                return;
            }
            var sw = Stopwatch.StartNew();
            var full = Data(true, true, Flows(File.ReadAllBytes(file)));
            double ms = sw.Elapsed.TotalMilliseconds;
            var small = Data(true, true);
            Near.Eq(small.Home, full.Home, "home");
            Near.Eq(small.Work, full.Work, "work");
            Assert.Equal(small.Total, full.Total);
            var f = Fixture.Load("forecast");
            var c = f.Get("cases").EnumerateArray().First(x => x.Str("name") == "crash");
            var state = ToState(c.Get("state"));
            var got = Forecasts.Forecast(state, full, Injected(state, c.Get("quotes")));
            Same(c.Get("result"), state, got, "crash on real commutes");
            log.WriteLine($"census of {full.LinkTo.Length} home-work pairs in {ms:F0} ms; crash forecast on them matches");
        }
    }

    /// <summary>Tests that touch the drawn area, corridors or tune run one at a time.</summary>
    [CollectionDefinition(Name)]
    public class MapState { public const string Name = "Map state"; }
}
