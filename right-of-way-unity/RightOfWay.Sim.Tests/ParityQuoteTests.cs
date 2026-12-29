using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using RightOfWay.Sim;
using Xunit;
using Xunit.Abstractions;

namespace RightOfWay.Sim.Tests
{
    // engine.mjs quote(), aged(), delayed(), carMinutes, parkingAt, tile,
    // corridor, metro and inside against the web game (tools/export-quote.mjs).
    // Quotes read the terrain, the old corridors and the drawn area, module state
    // the track and map rule checks also set, so all three share a collection.
    [Collection("Map state")]
    public class ParityQuoteTests
    {
        readonly ITestOutputHelper log;
        public ParityQuoteTests(ITestOutputHelper log) { this.log = log; }

        static readonly JsonElement F = Fixture.Load("quote");

        internal static Line ToLine(JsonElement e)
        {
            var l = Fixture.ToLine(e);
            if (e.Has("kinds")) l.Kinds = e.Get("kinds").EnumerateArray().Select(k => k.ValueKind == JsonValueKind.String ? k.GetString() : null).ToArray();
            l.Method = e.Str("method");
            if (e.Has("design"))
            {
                l.Design = new Dictionary<string, LegDesign>();
                foreach (var p in e.Get("design").EnumerateObject())
                    l.Design[p.Name] = new LegDesign { Kind = p.Value.Str("kind"), Height = p.Value.NumOrNull("height"), Highway = p.Value.NumOrNull("highway") };
            }
            l.Renewed = e.NumOrNull("renewed");
            l.Worn = e.Bool("worn");
            l.Vintage = e.NumOrNull("vintage");
            l.Buses = e.NumOrNull("buses");
            l.Terminals = e.NumOrNull("terminals");
            l.ExistingTrack = e.Bool("existingTrack");
            l.NoFreight = e.Bool("nofreight");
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
            return l;
        }

        static string[] Strings(JsonElement e) => e.EnumerateArray().Select(x => x.GetString()).ToArray();

        static Tune ToTune(JsonElement c)
        {
            var t = new Tune();
            if (!c.Has("tune")) return t;
            var u = c.Get("tune");
            if (u.Has("prices")) t.Prices = u.Str("prices");
            if (u.Has("cost")) t.Cost = u.Num("cost");
            return t;
        }

        static void SetMap()
        {
            Area.Set(null);
            Terrain.SetTerrain(F.Get("meta").Nums(), Terrain.HeightsFromGzip(Convert.FromBase64String(F.Get("gz").GetString())));
            Corridors.SetOld(F.Get("old").EnumerateArray().Select(l => (IReadOnlyList<double>)l.Nums()).ToList());
            Corridors.SetBought(Strings(F.Get("bought")));
        }

        static void ClearMap()
        {
            Area.Set(null);
            Terrain.SetTerrain(null, null);
            Corridors.SetOld(null);
            Corridors.SetBought(null);
        }

        /// <summary>Every field quote() returns.</summary>
        static int Same(JsonElement e, LineStats q, string w)
        {
            int n = 0;
            void Eq(string k, double got) { Near.Eq(e.Get(k), got, w + " " + k); n++; }
            Eq("km", q.Km); Eq("highway", q.Highway); Eq("rate", q.Rate); Eq("station", q.Station);
            Near.Eq(e.Get("times").Nums(), q.Times, w + " times"); n++;
            Eq("rights", q.Rights); Eq("locked", q.Locked); Eq("old", q.Old); Eq("saved", q.Saved); Eq("spare", q.Spare);
            var carried = e.Get("carried").EnumerateObject().ToArray();
            Assert.NotNull(q.Carried);
            Assert.True(carried.Length == q.Carried.Count, $"{w} carried: {carried.Length} corridors vs {q.Carried.Count}");
            for (int i = 0; i < carried.Length; i++)
            {
                Assert.Equal(carried[i].Name, q.Carried[i].Key);
                Near.Eq(carried[i].Value, q.Carried[i].Value, w + " carried " + carried[i].Name);
            }
            n++;
            Eq("freight", q.Freight); Eq("night", q.Night); Eq("portals", q.Portals);
            var levels = e.Get("levels").EnumerateArray().ToArray();
            Assert.True(levels.Length == q.Levels.Count, $"{w} levels: {levels.Length} vs {q.Levels.Count}");
            for (int i = 0; i < levels.Length; i++)
            {
                var v = levels[i];
                var g = q.Levels[i];
                Assert.Equal((int)v.Num("at"), g.At);
                Assert.Equal(v.Str("from"), g.From);
                Assert.Equal(v.Str("to"), g.To);
                Assert.Equal(v.Bool("portal"), g.Portal);
                Near.Eq(v.Get("cost"), g.Cost, w + " level cost");
            }
            n++;
            var steep = e.Get("steep").EnumerateArray().ToArray();
            Assert.True(steep.Length == q.Steep.Count, $"{w} steep: {steep.Length} vs {q.Steep.Count}");
            for (int i = 0; i < steep.Length; i++)
            {
                var v = steep[i];
                var g = q.Steep[i];
                Assert.Equal((int)v.Num("at"), g.At);
                Assert.Equal((int)v.Num("leg"), g.Leg);
                Near.Eq(v.Get("need"), g.Need, w + " steep need");
                Near.Eq(v.Get("have"), g.Have, w + " steep have");
                Assert.Equal(v.Bool("ok"), g.Ok);
                Assert.Equal(v.Str("from"), g.From);
                Assert.Equal(v.Str("to"), g.To);
            }
            n++;
            Eq("earth", q.Earth); Eq("viaduct", q.Viaduct); Eq("bored", q.Bored);
            Eq("cost", q.Cost); Eq("us", q.Us); Eq("eu", q.Eu);
            Assert.True(q.Expense.HasValue, w + " expense");
            Eq("expense", q.Expense.Value);
            Eq("capacity", q.Capacity); Eq("limit", q.Limit); Eq("cycle", q.Cycle);
            Assert.True(q.Every.HasValue, w + " every");
            Eq("every", q.Every.Value);
            Eq("fleet", q.Fleet); Eq("curves", q.Curves);
            Assert.Null(q.Condition);
            Assert.Equal(29, e.EnumerateObject().Count());
            return n;
        }

        [Fact]
        public void Quote_matches()
        {
            try
            {
                SetMap();
                var owned = Strings(F.Get("owned"));
                int cases = 0, fields = 0, crash = 0, nan = 0;
                foreach (var c in F.Get("cases").EnumerateArray())
                {
                    string name = c.Str("name");
                    if (c.Bool("flat")) Terrain.SetTerrain(null, null);
                    else if (!Terrain.HasTerrain()) Terrain.SetTerrain(F.Get("meta").Nums(), Terrain.HeightsFromGzip(Convert.FromBase64String(F.Get("gz").GetString())));
                    var own = c.Has("owned") ? Strings(c.Get("owned")) : owned;
                    var line = ToLine(c.Get("line"));
                    var q = Quotes.Quote(line, own, ToTune(c));
                    fields += Same(c.Get("q"), q, name);
                    // The same line again gives the same quote (terrain and curve caches).
                    Near.Eq(q.Cost, Quotes.Quote(line, own, ToTune(c)).Cost, name + " again");
                    if (double.IsNaN(q.Us)) nan++;
                    if (name.StartsWith("crash")) crash++;
                    cases++;
                }
                Assert.True(crash >= 28 && cases > 100, $"{cases} cases");
                log.WriteLine($"quote: {cases} quotes ({crash} on the crash save), {fields} fields match; {nan} have no US price (rail legs marked road)");
            }
            finally { ClearMap(); }
        }

        [Fact]
        public void Default_settings_quote()
        {
            try
            {
                SetMap();
                var c = F.Get("cases").EnumerateArray().First(x => x.Str("name") == "crash 1");
                var q = Quotes.Quote(ToLine(c.Get("line")), Strings(F.Get("owned")));
                Near.Eq(c.Get("q").Get("cost"), q.Cost, "default tune");
            }
            finally { ClearMap(); }
        }

        [Fact]
        public void Aged_and_delayed()
        {
            try
            {
                SetMap();
                var lines = ToFixtureLines();
                var owned = Strings(F.Get("owned"));
                int n = 0;
                foreach (var r in F.Get("wear").EnumerateArray())
                {
                    var line = lines[(int)r.Num("line")];
                    line.Late = r.Num("late");
                    string w = $"line {line.Id} month {r.Num("month")}";
                    var ew = r.Get("wear");
                    var lw = Renewal.LineWear(line, r.Num("month"), r.Bool("off"));
                    Near.Eq(ew.Get("condition"), lw.Condition, w + " condition");
                    Near.Eq(ew.Get("cost"), lw.Cost, w + " wear cost");
                    Near.Eq(ew.Get("slow"), lw.Slow, w + " slow");
                    var wear = new LineWear(ew.Num("condition"), ew.Num("cost"), ew.Num("slow"));
                    var a = Quotes.Aged(Quotes.Quote(line, owned, new Tune()), wear);
                    var ea = r.Get("aged");
                    Near.Eq(ea.Get("condition"), a.Condition.Value, w + " aged condition");
                    Near.Eq(ea.Get("expense"), a.Expense.Value, w + " aged expense");
                    Near.Eq(ea.Get("times").Nums(), a.Times, w + " aged times");
                    var d = Quotes.Delayed(a, line);
                    var ed = r.Get("delayed");
                    Near.Eq(ed.Get("expense"), d.Expense.Value, w + " delayed expense");
                    Near.Eq(ed.Get("times").Nums(), d.Times, w + " delayed times");
                    Near.Eq(ed.Get("cycle"), d.Cycle, w + " delayed cycle");
                    Near.Eq(ed.Get("fleet"), d.Fleet, w + " delayed fleet");
                    n++;
                }
                foreach (var r in F.Get("delays").EnumerateArray())
                {
                    var e = r[0];
                    var q = new LineStats
                    {
                        Times = e.Get("times").Nums(), Expense = e.Num("expense"), Every = e.Num("every"),
                        Fleet = e.Num("fleet"), Cycle = e.Num("cycle"),
                    };
                    var d = Quotes.Delayed(q, new Line { Late = r[1].Num("late") });
                    var x = r[2];
                    Near.Eq(x.Get("times").Nums(), d.Times, "delays times");
                    Near.Eq(x.Get("expense"), d.Expense.Value, "delays expense");
                    Near.Eq(x.Get("cycle"), d.Cycle, "delays cycle");
                    Near.Eq(x.Get("fleet"), d.Fleet, "delays fleet");
                    n++;
                }
                log.WriteLine($"aged/delayed: {n} quotes match");
            }
            finally { ClearMap(); }
        }

        static List<Line> ToFixtureLines()
        {
            var lines = new List<Line>();
            foreach (var c in F.Get("cases").EnumerateArray())
            {
                string name = c.Str("name");
                if (name.StartsWith("crash") && !name.EndsWith(" us")) lines.Add(ToLine(c.Get("line")));
            }
            return lines;
        }

        [Fact]
        public void Tables_match()
        {
            var t = F.Get("tables");
            foreach (var p in t.Get("guideway").EnumerateObject()) Near.Eq(p.Value, Quotes.Guideway[p.Name], "guideway " + p.Name);
            Assert.Equal(t.Get("guideway").EnumerateObject().Count(), Quotes.Guideway.Count);
            foreach (var p in t.Get("platform").EnumerateObject()) Near.Eq(p.Value, Quotes.PlatformCost[p.Name], "platform " + p.Name);
            Assert.Equal(t.Get("platform").EnumerateObject().Count(), Quotes.PlatformCost.Count);
            foreach (var p in t.Get("memo").EnumerateObject()) Near.Eq(p.Value, Quotes.Memo[p.Name], "memo " + p.Name);
            var us = t.Get("usToday");
            Near.Eq(us.Get("road").Nums(), Quotes.UsToday.Road, "usToday road");
            Near.Eq(us.Get("surface"), Quotes.UsToday.Surface, "usToday");
            Near.Eq(us.Get("cut"), Quotes.UsToday.Cut, "usToday");
            Near.Eq(us.Get("elevated"), Quotes.UsToday.Elevated, "usToday");
            Near.Eq(us.Get("deep"), Quotes.UsToday.Deep, "usToday");
            Near.Eq(us.Get("portal"), Quotes.UsToday.Portal, "usToday");
            Near.Eq(us.Get("fleet"), Quotes.UsToday.Fleet, "usToday");
            Assert.Equal(us.Get("regional").EnumerateObject().Count(), Quotes.UsToday.Regional.Count);
            foreach (var p in us.Get("regional").EnumerateObject()) Near.Eq(p.Value, Quotes.UsToday.Regional[p.Name], "regional " + p.Name);
            // usToday.road is an array: rail marked "road" gets it, and any price times it is NaN.
            foreach (var r in t.Get("usOf").EnumerateArray())
                Near.Eq(r[2].ValueKind == JsonValueKind.Array ? double.NaN : r[2].Num(), Quotes.UsTrackOf((int)r[0].Num(), r[1].GetString()), $"usTrackOf {r[0].Num()} {r[1].GetString()}");
            var d = t.Get("drive");
            Near.Eq(d.Get("detour"), Quotes.Drive.Detour, "drive");
            Near.Eq(d.Get("near"), Quotes.Drive.Near, "drive");
            Near.Eq(d.Get("town"), Quotes.Drive.Town, "drive");
            Near.Eq(d.Get("open"), Quotes.Drive.Open, "drive");
            Near.Eq(d.Get("start"), Quotes.Drive.Start, "drive");
            Near.Eq(d.Get("busy").Get("per"), Quotes.Drive.BusyPer, "drive");
            Near.Eq(d.Get("busy").Get("most"), Quotes.Drive.BusyMost, "drive");
            Near.Eq(d.Get("fuel"), Quotes.Drive.Fuel, "drive");
            Near.Eq(d.Get("minutesPerDollar"), Quotes.Drive.MinutesPerDollar, "drive");
            SameParking(d.Get("parking"));
        }

        static void SameParking(JsonElement e)
        {
            var want = e.EnumerateArray().ToArray();
            var got = Quotes.Drive.Parking;
            Assert.Equal(want.Length, got.Count);
            for (int i = 0; i < want.Length; i++)
            {
                Assert.Equal(want[i].Str("name"), got[i].Name);
                Assert.Equal(want[i].Get("p").Pt(), got[i].P);
                Near.Eq(want[i].Get("r"), got[i].R, "parking r");
                Near.Eq(want[i].Get("edge"), got[i].Edge, "parking edge");
                Near.Eq(want[i].Get("trip"), got[i].Trip, "parking trip");
            }
        }

        [Fact]
        public void Car_trips_and_the_map()
        {
            Area.Set(null);
            int n = 0;
            foreach (var r in F.Get("places").EnumerateArray()) { Near.Eq(r[1], Quotes.ParkingAt(r[0].Pt()), "parkingAt " + r[0]); n++; }
            foreach (var r in F.Get("car").EnumerateArray())
            {
                var a = r[0].Pt();
                var b = r[1].Pt();
                double got = r[2].ValueKind == JsonValueKind.Null ? Quotes.CarMinutes(a, b) : Quotes.CarMinutes(a, b, r[2].Num(), r[3].Num());
                Near.Eq(r[4], got, $"carMinutes {a} {b}");
                n++;
            }
            int map = 0;
            foreach (var r in F.Get("map").EnumerateArray())
            {
                var p = r[0].Pt();
                Assert.Equal(r[1].GetString(), Quotes.Tile(p));
                Assert.True(r[2].GetBoolean() == Quotes.Corridor(p), "corridor " + p);
                Assert.True(r[3].GetBoolean() == Quotes.Metro(p), "metro " + p);
                Assert.True(r[4].GetBoolean() == Quotes.Inside(p), "inside " + p);
                map++;
            }
            log.WriteLine($"car: {n} parking and car trips match; map: {map} tile/corridor/metro/inside points match");
        }

        [Fact]
        public void Drawn_area()
        {
            var g = F.Get("area");
            var a = g.Get("area");
            var r = a.Get("region");
            var area = new AreaData
            {
                Id = a.Str("id"), Name = a.Str("name"), Stamp = a.Str("stamp"), Home = a.Get("home").Pt(),
                Region = new RegionInfo
                {
                    Counties = Strings(r.Get("counties")),
                    Bounds = r.Get("bounds").Nums(),
                    Towns = r.Get("towns").EnumerateArray().Select(t => new Town(t[0].GetString(), t[1].Num(), t[2].Num(), t[3].Num())).ToArray(),
                    Buildings = Strings(r.Get("buildings")),
                    Rings = r.Get("rings").EnumerateArray().Select(x => x.Nums()).ToArray(),
                    Terrain = r.Get("terrain").Nums(),
                },
                Downtowns = a.Get("downtowns").EnumerateArray().Select(d => new Downtown
                {
                    Name = d.Str("name"), P = d.Get("p").Pt(), R = d.Num("r"), Edge = d.Num("edge"), Trip = d.Num("trip"),
                }).ToArray(),
            };
            try
            {
                ClearMap();
                Area.Set(area);
                SameParking(g.Get("parking"));
                int n = 0;
                foreach (var x in g.Get("places").EnumerateArray())
                {
                    var p = x[0].Pt();
                    Near.Eq(x[1], Quotes.ParkingAt(p), "area parkingAt " + p);
                    Assert.Equal(x[2].GetString(), Quotes.Tile(p));
                    Assert.True(x[3].GetBoolean() == Quotes.Corridor(p), "area corridor " + p);
                    Assert.True(x[4].GetBoolean() == Quotes.Metro(p), "area metro " + p);
                    Assert.True(x[5].GetBoolean() == Quotes.Inside(p), "area inside " + p);
                    n++;
                }
                foreach (var x in g.Get("car").EnumerateArray()) Near.Eq(x[4], Quotes.CarMinutes(x[0].Pt(), x[1].Pt(), x[2].Num(), x[3].Num()), "area carMinutes");
                foreach (var c in g.Get("quotes").EnumerateArray())
                    Same(c.Get("q"), Quotes.Quote(ToLine(c.Get("line")), Strings(c.Get("owned")), new Tune()), "area line");
                // Back to Austin: metro follows the region again.
                Area.Set(null);
                var back = F.Get("map").EnumerateArray().First(m => m[3].GetBoolean());
                Assert.True(Quotes.Metro(back[0].Pt()));
                log.WriteLine($"drawn area: {n} places match");
            }
            finally { ClearMap(); }
        }
    }
}
