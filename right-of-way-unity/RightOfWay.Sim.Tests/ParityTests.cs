using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using RightOfWay.Sim;
using Xunit;
using Xunit.Abstractions;

namespace RightOfWay.Sim.Tests
{
    // Each test runs the C# port on the inputs a fixture holds and checks every
    // number the web game produced on the same inputs (tools/export-fixtures.mjs).
    public class ParityTests
    {
        readonly ITestOutputHelper log;
        public ParityTests(ITestOutputHelper log) { this.log = log; Settings.Tune = new Tune(); }

        static (List<Line> Lines, List<LineStats> Stats) CrashSave()
        {
            var f = Fixture.Load("fleet").Get("crash");
            return (f.Get("lines").EnumerateArray().Select(Fixture.ToLine).ToList(),
                    f.Get("stats").EnumerateArray().Select(Fixture.ToStats).ToList());
        }

        [Fact]
        public void Works_and_ramp()
        {
            var f = Fixture.Load("works");
            foreach (var r in f.Get("ramp").EnumerateArray()) Near.Eq(r[1], Goals.Ramp(r[0].Num()), "ramp " + r[0]);
            int n = 0;
            foreach (var r in f.Get("months").EnumerateArray())
            {
                int mode = (int)r[0].Num();
                double got = r[1].ValueKind == JsonValueKind.String
                    ? Works.BuildMonths(mode, r[1].GetString(), r[2].Num(), r[3].Num())
                    : Works.BuildMonths(mode, null, r[2].Num(), r[3].Num(), r[1].Num());
                Near.Eq(r[4], got, $"buildMonths {r}");
                n++;
            }
            foreach (var r in f.Get("progress").EnumerateArray())
            {
                var w = new Work { Start = r[0].Num("start"), Months = r[0].Num("months"), Ready = r[0].Bool("ready") };
                Near.Eq(r[3], Works.Progress(w, r[1].Num(), r[2].Num()), "progress");
            }
            log.WriteLine($"works: {n} build times match");
        }

        [Fact]
        public void Economy()
        {
            var f = Fixture.Load("economy");
            foreach (var r in f.Get("ride").EnumerateArray())
            {
                Near.Eq(r[3], Sim.Economy.RideGrant(r[0].Num(), r[1].Num(), r[2].Num()), "rideGrant " + r);
                Near.Eq(r[4], Sim.Economy.GrantShare(r[0].Num(), r[1].Num()), "grantShare " + r);
            }
            var (lines, stats) = CrashSave();
            var g = Sim.Economy.Grants(lines, stats);
            Near.Eq(f.Get("grants").Get("totals").Get("ride"), g.Ride, "ride grants");
            Near.Eq(f.Get("grants").Get("totals").Get("build"), g.Build, "build grants");
            int i = 0;
            foreach (var p in f.Get("grants").Get("per").EnumerateArray())
            {
                Near.Eq(p.Get("grant"), stats[i].Grant, "grant " + i);
                Near.Eq(p.Get("recovery"), stats[i].Recovery, "recovery " + i);
                Near.Eq(p.Get("build"), stats[i].Build, "build " + i);
                i++;
            }
            foreach (var r in f.Get("interest").EnumerateArray())
                Near.Eq(r[2], Sim.Economy.Interest(r[0].Num(), r[1].Num()), "interest");
            foreach (var r in f.Get("credit").EnumerateArray())
            {
                MonthResults res = r[1].ValueKind == JsonValueKind.Null ? null
                    : new MonthResults { Net = r[1].Num("net"), Interest = r[1].Num("interest"), Build = r[1].Num("build") };
                Near.Eq(r[2], Sim.Economy.Credit(new GameState { Debt = r[0].Num() }, res), "credit");
            }
            int months = 0;
            foreach (var seq in f.Get("settle").EnumerateArray())
            {
                var b0 = seq[0].Get("before");
                var s = new GameState
                {
                    Cash = b0.Num("cash"), Debt = b0.Num("debt"),
                    Lines = b0.Get("lines").EnumerateArray().Select(x => new Line { Granted = x.Num("granted") }).ToList(),
                };
                foreach (var step in seq.EnumerateArray())
                {
                    var r = step.Get("results");
                    var res = new MonthResults
                    {
                        Net = r.Num("net"), Interest = r.Num("interest"), Build = r.Num("build"),
                        Stats = r.Get("stats").EnumerateArray().Select(x => new LineStats { Build = x.Num("build") }).ToArray(),
                    };
                    var notes = Sim.Economy.Settle(s, res);
                    var a = step.Get("after");
                    Near.Eq(a.Get("cash"), s.Cash, "settle cash");
                    Near.Eq(a.Num("debt"), s.Debt, "settle debt");
                    Assert.Equal((int)a.Num("red"), s.Red);
                    Assert.Equal(a.Bool("cut"), s.Cut);
                    Assert.Equal(a.Bool("warned"), s.Warned);
                    for (int k = 0; k < s.Lines.Count; k++) Near.Eq(a.Get("lines")[k].Num("granted"), s.Lines[k].Granted, "granted");
                    Assert.Equal(step.Get("notes").EnumerateArray().Select(x => x.GetString()).ToArray(), notes.ToArray());
                    months++;
                }
            }
            foreach (var r in f.Get("uplift").EnumerateArray())
                Near.Eq(r[2], Sim.Economy.Uplift(r[0].Pt(), lines, r[1].Num()), "uplift");
            var ic = f.Get("intercity");
            var il = ic.Get("lines").EnumerateArray().Select(Fixture.ToLine).ToList();
            var data = new RegionData { Zones = ic.Get("data").Get("zones").Pts(), Home = ic.Get("data").Get("home").Nums(), Work = ic.Get("data").Get("work").Nums() };
            List<LineStats> Fresh() => ic.Get("stats").EnumerateArray().Select(Fixture.ToStats).ToList();
            var plain = Fresh();
            Sim.Economy.Intercity(il, plain, data, ic.Get("scale").Nums());
            var pricedLines = il.Select((l, k) => k == 0 ? new Line { Mode = l.Mode, Fare = l.Fare, Points = l.Points, FareKind = "km", PerKm = 0.08 } : l).ToList();
            var priced = Fresh();
            Sim.Economy.Intercity(il, priced, data, null, Fares.Prices(pricedLines));
            for (int k = 0; k < plain.Count; k++)
            {
                var p = ic.Get("plain")[k];
                Near.Eq(p.Get("rides"), plain[k].Rides, "intercity rides " + k);
                Near.Eq(p.Num("intercity"), plain[k].Intercity, "intercity " + k);
                var q = ic.Get("priced")[k];
                Near.Eq(q.Get("rides"), priced[k].Rides, "priced rides " + k);
                Near.Eq(q.Num("extra"), priced[k].Extra, "priced extra " + k);
            }
            foreach (var r in f.Get("cover").EnumerateArray())
                Assert.Equal(r[1].GetBoolean(), Sim.Economy.CoversFares(r[0].Num("farebox"), r[0].Num("ops")));
            log.WriteLine($"economy: {months} months of settle, grants on {stats.Count} lines, intercity on {il.Count} lines match");
        }

        [Fact]
        public void Rush_hour()
        {
            var f = Fixture.Load("rush");
            var (lines, _) = CrashSave();
            int n = 0;
            foreach (var c in f.Get("cases").EnumerateArray())
            {
                var l = lines[(int)c.Num("line")];
                double seats = Fleet.Seats[l.Mode];
                var d = Rush.Crowd(l, seats, c.Num("minutes"), c.Num("want"), c.Num("cut"));
                var e = c.Get("crowd");
                Near.Eq(e.Get("rides"), d.Rides, "crowd rides");
                Near.Eq(e.Get("top"), d.Top, "crowd top");
                Near.Eq(e.Get("late"), d.Late, "crowd late");
                Near.Eq(e.Get("fill").Nums(), d.Fill, "crowd fill");
                Near.Eq(c.Get("full"), Rush.Full(l, seats, c.Num("minutes"), c.Num("cut")), "full");
                n++;
            }
            int i = 0;
            foreach (var s in f.Get("shares").EnumerateArray())
            {
                Near.Eq(s[0].Nums(), Rush.Shares(lines[i], 0), "shares");
                Near.Eq(s[1].Nums(), Rush.Shares(lines[i], 1), "shares cut");
                i++;
            }
            foreach (var b in f.Get("breaks").EnumerateArray())
            {
                var r = Rush.Breaks((int)b[0].Num(), b[1].Num(), b[2].Num(), b[3].Num());
                Near.Eq(b[4].Get("n"), r.N, "breaks");
                Near.Eq(b[4].Get("cost"), r.Cost, "breaks cost");
                Near.Eq(b[4].Get("late"), r.Late, "breaks late");
            }
            foreach (var c in f.Get("clocks").EnumerateArray())
            {
                var h = Rush.HourOf(c[0].Num());
                Assert.Equal((int)c[1].Num("h"), h.H);
                Near.Eq(c[1].Get("minutes"), h.Minutes, "clock minutes");
                Near.Eq(c[1].Get("day"), h.Day, "clock day");
            }
            foreach (var s in f.Get("stalls").EnumerateArray())
            {
                var r = Rush.Stall((int)s[0].Num(), s[1].Num(), s[2].Num(), s[3].Num());
                if (s[4].ValueKind == JsonValueKind.Null) Assert.Null(r);
                else Near.Eq(s[4].Nums(), r, "stall");
            }
            log.WriteLine($"rush: {n} crowd days match");
        }

        [Fact]
        public void Fares_by_line()
        {
            var f = Fixture.Load("fares");
            Assert.Equal(f.Get("centers").Pts(), Fares.ZoneCenters);
            int n = 0;
            foreach (var p in f.Get("per").EnumerateArray())
            {
                var l = Fixture.ToLine(p.Get("line"));
                Near.Eq(p.Get("mult"), Fares.Mult(l), "mult");
                Near.Eq(p.Get("relief"), Fares.Relief(l), "relief");
                Near.Eq(p.Get("ladder").Nums(), Fares.Ladder(l), "ladder");
                var pr = Fares.PriceOf(l);
                Near.Eq(p.Get("price").Get("base"), pr.Base, "base");
                Near.Eq(p.Get("price").Get("ladder").Nums(), pr.Ladder, "priced ladder");
                Assert.Equal(p.Get("price").Get("flat").GetBoolean(), pr.Flat);
                var z = Fares.ZoneSpan(l);
                Assert.Equal((int)p.Get("zones")[0].Num(), z.Lo);
                Assert.Equal((int)p.Get("zones")[1].Num(), z.Hi);
                Near.Eq(p.Get("first"), Fares.Price(l, 0, l.Points.Length - 1), "price end to end");
                n++;
            }
            foreach (var z in f.Get("zones").EnumerateArray()) Assert.Equal((int)z[1].Num(), Fares.ZoneOf(z[0].Pt()));
            log.WriteLine($"fares: {n} lines' fare ladders match");
        }

        [Fact]
        public void Fleet_scaler()
        {
            var f = Fixture.Load("fleet");
            int n = 0, moved = 0;
            foreach (var p in f.Get("per").EnumerateArray())
            {
                var l = Fixture.ToLine(p.Get("line"));
                var t = Fixture.ToStats(p.Get("stats"));
                Near.Eq(p.Get("every"), Fleet.Every(l), "every");
                foreach (var e in p.Get("estimate").EnumerateArray())
                {
                    var v = Fleet.EstimateAt(l, t, e.Num("every"));
                    Near.Eq(e.Get("vehicles"), v.Vehicles, "vehicles");
                    Near.Eq(e.Get("riders"), v.Riders, "riders");
                    Near.Eq(e.Get("fares"), v.Fares, "fares");
                    Near.Eq(e.Get("grant"), v.Grant, "grant");
                    Near.Eq(e.Get("build"), v.Build, "build");
                    Near.Eq(e.Get("costs"), v.Costs, "costs");
                    Near.Eq(e.Get("net"), v.Net, "net");
                    n++;
                }
                Near.Eq(p.Get("plan"), Fleet.Plan(l, t), "plan");
                if (p.Get("plan").Num() != Fleet.Every(l)) moved++;
                Near.Eq(p.Get("planHeld"), Fleet.Plan(l, t, true), "plan held");
                var st = Fleet.Settled(l, t);
                Near.Eq(p.Get("settled").Get("every"), st.Every, "settled every");
                Near.Eq(p.Get("settled").Get("net"), st.Net, "settled net");
                Assert.Equal(p.Get("full").GetBoolean(), Fleet.Full(t));
            }
            var a = f.Get("adjust");
            var stats = f.Get("crash").Get("stats").EnumerateArray().Select(Fixture.ToStats).ToArray();
            var s = new GameState
            {
                Month = a.Get("before").Num("month"),
                Cut = a.Get("before").Bool("cut"),
                Lines = a.Get("before").Get("lines").EnumerateArray().Select(Fixture.ToLine).ToList(),
            };
            var changed = Fleet.Adjust(s, new MonthResults { Stats = stats });
            var want = a.Get("changed").EnumerateArray().Select(c => ((int)c.Num("line"), c.Num("added"))).ToArray();
            Assert.Equal(want, changed.Select(c => (c.Line, c.Added)).ToArray());
            int k = 0;
            foreach (var after in a.Get("after").EnumerateArray())
            {
                var l = s.Lines[k++];
                Assert.Equal(after.NumOrNull("every"), l.Every);
                Assert.Equal(after.NumOrNull("hold"), l.Hold);
                Assert.Equal(after.Has("trial"), l.Trial != null);
                if (l.Trial != null) Near.Eq(after.Get("trial").Get("net"), l.Trial.Net, "trial net");
            }
            foreach (var r in f.Get("tight").EnumerateArray())
                Near.Eq(r[3], Fleet.Tightest(r[0].Num(), r[1].Num(), (int)r[2].Num()), "tightest");
            log.WriteLine($"fleet: {n} service estimates, plan ({moved} lines change service), settled and a month of adjust match ({changed.Count} lines changed)");
        }

        [Theory]
        [InlineData("crash")]
        [InlineData("grid")]
        public void Routes(string which)
        {
            var f = Fixture.Load("routes").Get(which);
            var lines = f.Get("lines").EnumerateArray().Select(Fixture.ToLine).ToList();
            var stats = f.Get("stats").EnumerateArray().Select(Fixture.ToStats).ToList();
            var net = Network.Build(lines, stats);
            Assert.Equal((int)f.Num("n"), net.N);
            Assert.Equal(f.Get("base").Nums().Select(x => (int)x), net.Base);
            Near.Eq(f.Get("wait").Nums(), net.Wait, "wait");
            var time = f.Get("time").Nums();
            var ride = f.Get("ride").Nums();
            int exact = 0;
            double worst = 0;
            for (int i = 0; i < time.Length; i++)
            {
                // Both sides store float32, so these should match bit for bit.
                if ((float)time[i] == net.Time[i]) exact++;
                else worst = Math.Max(worst, Math.Abs(time[i] - net.Time[i]));
                Assert.True((float)ride[i] == net.Ride[i] || Near.Same(ride[i], net.Ride[i], 1e-6, 1e-6), $"ride[{i}] {ride[i]} vs {net.Ride[i]}");
            }
            int paths = 0;
            foreach (var p in f.Get("pairs").EnumerateArray())
            {
                int s = (int)p.Num("s"), e = (int)p.Num("e");
                var b = net.Path(s, e);
                Assert.Equal(p.Get("path").Nums().Select(x => (int)x), b.Lines);
                Assert.Equal(p.Get("walks").Nums().Select(x => (int)x), b.Walks);
                Assert.Equal(p.Get("legs").Nums().Select(x => (int)x), net.Legs(s, e));
                paths++;
            }
            log.WriteLine($"routes ({which}): {net.N} stops, {exact}/{time.Length} travel times bit-identical, worst gap {worst}, {paths} sampled paths identical");
            Assert.Equal(time.Length, exact);
        }

        [Fact]
        public void Property_market()
        {
            var f = Fixture.Load("market");
            int n = 0;
            foreach (var p in f.Get("per").EnumerateArray())
            {
                var s = Fixture.ToSite(p.Get("site"));
                double m = p.Num("month");
                Near.Eq(p.Get("condition"), Sim.Market.Condition(s, m), "condition");
                Near.Eq(p.Get("refit"), Sim.Market.RefitCost(s, m), "refit");
                Near.Eq(p.Get("rebuild"), Sim.Market.RebuildCost(s), "rebuild");
                Near.Eq(p.Get("pastLife"), Sim.Market.PastLife(s, m), "pastLife");
                Near.Eq(p.Get("reserved"), Sim.Market.Reserved(s), "reserved");
                Near.Eq(p.Get("shopJobs"), Sim.Market.ShopJobs(s), "shopJobs");
                var r = Sim.Market.RentRoll(s, 1.12, 0.8, m);
                foreach (var (key, v) in new[] { ("gross", r.Gross), ("upkeep", r.Upkeep), ("tax", r.Tax), ("net", r.Net) })
                    Near.Eq(p.Get("roll").Get(key), v, "rentRoll " + key);
                var e = Sim.Market.RentRoll(s, 1, null, m);
                Near.Eq(p.Get("rollEmpty").Get("net"), e.Net, "rentRoll net (no area)");
                n++;
            }
            foreach (var r in f.Get("fit").EnumerateArray())
            {
                var v = Sim.Market.Fit(r[0].Num());
                Near.Eq(r[1].Get("cap"), v.Cap, "fit cap");
                Near.Eq(r[1].Get("level"), v.Level, "fit level");
            }
            foreach (var r in f.Get("cycle").EnumerateArray()) Near.Eq(r[1], Sim.Market.Cycle(r[0].Num()), "cycle");
            foreach (var r in f.Get("mix").EnumerateArray()) Near.Eq(r[1], Sim.Market.MixRoom(r[0][0].Num(), r[0][1].Num(), r[0][2].Num()), "mixRoom");

            var a = f.Get("areas");
            var zones = a.Get("zones").Pts();
            var people = a.Get("people").EnumerateArray().Select(x => (x[0].Num(), x[1].Num())).ToArray();
            Sim.Market.Near near = (p, r, visit) =>
            {
                for (int i = 0; i < zones.Length; i++)
                {
                    double d = JsMath.Hypot(zones[i].X - p.X, zones[i].Y - p.Y);
                    if (d < r) visit(i, d);
                }
            };
            var al = a.Get("lines").EnumerateArray().Select(Fixture.ToLine).ToList();
            var use = a.Get("use").Nums();
            var list = Sim.Market.Areas(al, use, near, z => people[z].Item1 + people[z].Item2, new Sim.Market.AreaOptions { Month = 240, Split = z => people[z] });
            CheckAreas(a.Get("list"), list);
            var won = new List<double[]> { new double[] { 0, 0, 500, 40, 9000 }, new double[] { 1000, 2000, 80, 5, 1200 } };
            var listWon = Sim.Market.Areas(al, use, near, z => people[z].Item1 + people[z].Item2, new Sim.Market.AreaOptions { Month = 240, Won = won });
            CheckAreas(a.Get("listWon"), listWon);
            var sites = a.Get("sites").EnumerateArray().Select(Fixture.ToSite).ToList();
            var sm = Sim.Market.SiteMarkets(sites, list);
            int k = 0;
            foreach (var e in a.Get("siteMarkets").EnumerateArray())
            {
                var v = sm[k++];
                if (e.ValueKind == JsonValueKind.Null) { Assert.Null(v); continue; }
                Assert.Equal((int)e.Num("area"), v.Area);
                foreach (var (key, got) in new[] { ("room", v.Room), ("built", v.Built), ("pipeline", v.Pipeline), ("used", v.Used), ("base", v.Base), ("homes", v.Homes), ("jobs", v.Jobs), ("shops", v.Shops), ("cap", v.Cap), ("level", v.Level) })
                    Near.Eq(e.Get(key), got, "siteMarkets " + key);
            }
            CheckAreas(a.Get("after"), list);
            log.WriteLine($"market: {n} site months, {list.Count} station areas and {sites.Count} site markets match");
        }

        static void CheckAreas(JsonElement want, List<StationArea> got)
        {
            Assert.Equal(want.GetArrayLength(), got.Count);
            int i = 0;
            foreach (var w in want.EnumerateArray())
            {
                var g = got[i++];
                Assert.Equal(w.Get("p").Pt(), g.P);
                foreach (var (key, v) in new[] { ("riders", g.Riders), ("since", g.Since), ("people", g.People), ("home", g.Home), ("work", g.Work), ("built", g.Built), ("pipeline", g.Pipeline), ("grown", g.Grown), ("room", g.Room) })
                    Near.Eq(w.Num(key), v, "area " + key);
                if (w.Has("mixed")) Near.Eq(w.Num("mixed"), g.Mixed, "area mixed");
                if (w.Has("fill")) Near.Eq(w.Num("fill"), g.Fill, "area fill");
                if (w.Has("gain")) Near.Eq(w.Num("gain"), g.Gain, "area gain");
            }
        }

        [Fact]
        public void Platform_rules()
        {
            var f = Fixture.Load("service");
            var l = Fixture.ToLine(f.Get("line"));
            Near.Eq(f.Get("radius")[0], ServiceRules.StationRadius(l, new Vec2(0, 0)), "radius");
            Near.Eq(f.Get("radius")[1], ServiceRules.StationRadius(l, new Vec2(10, 10)), "radius");
            Near.Eq(f.Get("radius")[2], ServiceRules.StationRadius(l, new Vec2(5, 5), 4), "radius");
            Near.Eq(f.Get("wait")[0], ServiceRules.TransferWait(l, new Vec2(10, 10), 7, 100), "wait");
            Near.Eq(f.Get("wait")[1], ServiceRules.TransferWait(l, new Vec2(10, 10), 7, 200), "wait");
            Near.Eq(f.Get("wait")[2], ServiceRules.TransferWait(l, new Vec2(0, 0), 7, 10), "wait");
            Assert.Equal(f.Get("long").GetBoolean(), ServiceRules.LongFleet(l));
            foreach (var r in f.Get("standby").EnumerateArray()) Near.Eq(r[2], ServiceRules.StandbyCost(r[0].Num(), r[1].Num()), "standby");
        }
    }
}
