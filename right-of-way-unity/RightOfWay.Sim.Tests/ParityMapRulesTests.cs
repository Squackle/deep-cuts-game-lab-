using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using RightOfWay.Sim;
using Xunit;
using Xunit.Abstractions;

namespace RightOfWay.Sim.Tests
{
    // walk.mjs, corridors.mjs, airports.mjs, operations.mjs, area.mjs and region.mjs
    // against the web game (tools/export-map-rules.mjs). These modules keep state
    // (the drawn area, the corridor index), so their checks share one class and
    // never run side by side.
    [Collection(MapState.Name)]
    public class ParityMapRulesTests
    {
        readonly ITestOutputHelper log;
        public ParityMapRulesTests(ITestOutputHelper log) { this.log = log; }

        static string Id(JsonElement e) => e.ValueKind == JsonValueKind.Null ? null : e.GetString();
        static byte[] Bytes(string name) => File.ReadAllBytes(Path.Combine(Fixture.Root, "fixtures", name));

        static RegionInfo ToRegion(JsonElement e) => new RegionInfo
        {
            Counties = e.Get("counties").EnumerateArray().Select(x => x.GetString()).ToArray(),
            Bounds = e.Get("bounds").Nums(),
            Towns = e.Get("towns").EnumerateArray().Select(t => new Town(t[0].GetString(), t[1].Num(), t[2].Num(), t[3].Num())).ToArray(),
            Buildings = e.Get("buildings").EnumerateArray().Select(x => x.GetString()).ToArray(),
            Rings = e.Get("rings").EnumerateArray().Select(r => r.Nums()).ToArray(),
            Terrain = e.Has("terrain") ? e.Get("terrain").Nums() : null,
        };

        static void SameRegion(JsonElement e, RegionInfo r)
        {
            Assert.Equal(e.Get("counties").EnumerateArray().Select(x => x.GetString()), r.Counties);
            Near.Eq(e.Get("bounds").Nums(), r.Bounds, "bounds");
            var towns = e.Get("towns").EnumerateArray().ToArray();
            Assert.Equal(towns.Length, r.Towns.Length);
            for (int i = 0; i < towns.Length; i++)
            {
                Assert.Equal(towns[i][0].GetString(), r.Towns[i].Name);
                Near.Eq(new[] { towns[i][1].Num(), towns[i][2].Num(), towns[i][3].Num() }, new[] { r.Towns[i].X, r.Towns[i].Y, r.Towns[i].People }, "town " + i);
            }
            Assert.Equal(e.Get("buildings").EnumerateArray().Select(x => x.GetString()), r.Buildings);
            var rings = e.Get("rings").EnumerateArray().ToArray();
            Assert.Equal(rings.Length, r.Rings.Length);
            for (int i = 0; i < rings.Length; i++) Near.Eq(rings[i].Nums(), r.Rings[i], "ring " + i);
            Near.Eq(e.Get("terrain").Nums(), r.Terrain, "terrain");
        }

        static Airport ToAirport(JsonElement a) => new Airport
        {
            Code = a.Str("code"), Name = a.Str("name"), P = a.Get("p").Pt(), Terminal = a.Get("terminal").Pt(),
            Enplaned = a.Num("enplaned"), Year = a.Num("year"),
        };

        static Runway ToRunway(JsonElement r) =>
            new Runway(r[0].GetString(), r[1].GetString(), r[2].Num(), r[3].Num(), r[4].Num(), r[5].Num(), r[6].Num());

        static void SameAirports(JsonElement f)
        {
            var ports = f.Get("airports").EnumerateArray().ToArray();
            Assert.Equal(ports.Length, Airports.List.Length);
            for (int i = 0; i < ports.Length; i++)
            {
                var a = Airports.List[i];
                Assert.Equal(ports[i].Str("code"), a.Code);
                Assert.Equal(ports[i].Str("name"), a.Name);
                Assert.Equal(ports[i].Get("terminal").Pt(), a.Terminal);
                Assert.Equal(ports[i].Get("p").Pt(), a.P);
                Near.Eq(ports[i].Get("daily"), Airports.Daily(a), "daily " + a.Code);
            }
            var fields = f.Get("fields").EnumerateArray().Select(x => x[0].GetString() + "=" + x[1].GetString());
            Assert.Equal(fields, Airports.Fields.Select(kv => kv.Key + "=" + kv.Value));
            var runways = f.Get("runways").EnumerateArray().ToArray();
            Assert.Equal(runways.Length, Airports.Runways.Length);
            for (int i = 0; i < runways.Length; i++)
            {
                Assert.Equal(runways[i][0].GetString() + " " + runways[i][1].GetString(), Airports.Runways[i].Code + " " + Airports.Runways[i].Name);
                Near.Eq(runways[i][6], Airports.Runways[i].Width, "width");
            }
        }

        [Fact]
        public void Region_and_area()
        {
            try
            {
                Area.Set(null);
                var f = Fixture.Load("region");
                Assert.Equal(JsonValueKind.Null, f.Get("area").ValueKind);
                Assert.Null(Area.Current);
                SameRegion(f.Get("region"), Region.Current);
                Assert.Equal(f.Get("homePoint").Pt(), Area.HomePoint());
                Assert.Equal(f.Str("mainTown"), Area.MainTown());
                Assert.Equal(f.Str("areaKey"), Area.AreaKey("row.city"));
                Assert.Equal(f.Str("areaMode"), Area.AreaMode("watch"));
                Assert.Equal(f.Str("dataUrl"), Area.DataUrl("zones.json"));

                // A drawn play area replaces the region, airports, airfields and runways.
                var g = Fixture.Load("area");
                var a = g.Get("area");
                var area = new AreaData
                {
                    Id = a.Str("id"), Name = a.Str("name"), Stamp = a.Str("stamp"), Home = a.Get("home").Pt(),
                    Origin = a.Get("origin").Nums(), Kx = a.Num("kx"), Ky = a.Num("ky"),
                    Region = ToRegion(a.Get("region")),
                    Downtowns = a.Get("downtowns").EnumerateArray().Select(d => new Downtown
                    {
                        Name = d.Str("name"), P = d.Get("p").Pt(), R = d.Num("r"), Edge = d.Num("edge"), Trip = d.Num("trip"),
                    }).ToArray(),
                    Airports = a.Get("airports").EnumerateArray().Select(ToAirport).ToArray(),
                    Runways = a.Get("runways").EnumerateArray().Select(ToRunway).ToArray(),
                };
                // The file's key order; JS puts integer-like keys first, so the port must too.
                foreach (var kv in new[] { ("MSY", "Test International"), ("XYZ", "Small Field"), ("12", "Twelve Strip"), ("3T", "Three T") })
                    area.Fields.Add(new KeyValuePair<string, string>(kv.Item1, kv.Item2));
                Area.Set(area);
                SameRegion(g.Get("region"), Region.Current);
                Assert.Equal(g.Get("homePoint").Pt(), Area.HomePoint());
                Assert.Equal(g.Str("mainTown"), Area.MainTown());
                Assert.Equal(g.Str("areaKey"), Area.AreaKey("row.city"));
                Assert.Equal(g.Str("areaMode"), Area.AreaMode("watch"));
                Assert.Equal(g.Str("dataUrl"), Area.DataUrl("zones.json"));
                foreach (var r in g.Get("ids").EnumerateArray()) Assert.Equal(Id(r[1]), Area.AreaIdOf(r[0].GetString()));
                SameAirports(g);
                foreach (var r in g.Get("serves").EnumerateArray()) Assert.Equal(Id(r[1]), Airports.ServesAirport(r[0].Pt())?.Code);
                foreach (var r in g.Get("runway").EnumerateArray()) Assert.Equal(Id(r[1]), Airports.RunwayAt(r[0].Pt(), 30)?.Code);
                Corridors.SetOld(g.Get("old").EnumerateArray().Select(l => (IReadOnlyList<double>)l.Nums()).ToList());
                var cs = g.Get("corridors").EnumerateArray().ToArray();
                Assert.Equal(cs.Length, Corridors.List.Count);
                for (int i = 0; i < cs.Length; i++)
                {
                    Assert.Equal(cs[i].Str("id"), Corridors.List[i].Id);
                    Assert.Equal(cs[i].Str("legacy"), Corridors.List[i].Legacy);
                    Assert.Equal(cs[i].Str("name"), Corridors.List[i].Name);
                    Near.Eq(cs[i].Get("km"), Corridors.List[i].Km, "km");
                }
                log.WriteLine($"area: {Airports.List.Length} airports, {cs.Length} corridors named from the drawn towns");
            }
            finally
            {
                Area.Set(null);
                Corridors.SetOld(null);
            }
        }

        [Fact]
        public void Walk_on_real_streets()
        {
            var f = Fixture.Load("walk");
            Near.Eq(f.Get("walk").Num("detour"), Walk.Detour, "detour");
            Near.Eq(f.Get("walk").Num("join"), Walk.JoinMetres, "join");
            Near.Eq(f.Get("walk").Num("far"), Walk.Far, "far");
            var g = Walk.Graph(Bytes("walk-streets.bin"), Bytes("walk-flags.bin"));
            var e = f.Get("graph");
            void Ints(string k, int[] got) => Assert.Equal(e.Get(k).EnumerateArray().Select(x => (int)x.Num()), got);
            Ints("x", g.X); Ints("y", g.Y); Ints("off", g.Off); Ints("to", g.To); Ints("order", g.Order);
            Assert.Equal(e.Get("len").Nums(), g.Len.Select(v => (double)v).ToArray());
            Assert.Equal(e.Get("keys").Nums(), g.Keys);

            var zones = f.Get("zones").Pts();
            void Candidates(Vec2 p, double r, Action<int, double> visit)
            {
                double r2 = r * r;
                for (int id = 0; id < zones.Length; id++)
                {
                    double dx = zones[id].X - p.X, dy = zones[id].Y - p.Y, d2 = dx * dx + dy * dy;
                    if (d2 < r2) visit(id, Math.Sqrt(d2));
                }
            }
            int stops = 0, cells = 0, spreads = 0;
            foreach (var s in f.Get("stops").EnumerateArray())
            {
                var p = s.Get("p").Pt();
                double limit = s.Num("limit");
                var crossings = s.Has("crossings")
                    ? s.Get("crossings").EnumerateArray().Select(c => new Crossing { To = c.Get("to").Pt(), Kind = c.Str("kind") }).ToList()
                    : null;
                var join = Walk.Join(g, p).SelectMany(j => new[] { (double)j.J, j.D }).ToArray();
                Near.Eq(s.Get("join").Nums(), join, "join " + p);
                for (int pass = 0; pass < 2; pass++)
                {
                    var shed = new List<double>();
                    Walk.Walkshed(g, zones, p, limit, Candidates, (id, d) => { shed.Add(id); shed.Add(d); }, crossings);
                    Near.Eq(s.Get("shed").Nums(), shed, "walkshed " + p + " " + limit);
                    if (pass == 0) cells += shed.Count / 2;
                }
                if (s.Has("spread"))
                {
                    var got = Walk.Spread(g, p, limit, crossings);
                    var want = s.Get("spread").EnumerateArray().ToArray();
                    Assert.Equal(want.Length, got.Count);
                    foreach (var w in want) Near.Eq(w[1], got[(int)w[0].Num()], "spread " + p);
                    spreads += want.Length;
                }
                stops++;
            }
            foreach (var a in f.Get("around").EnumerateArray())
            {
                var seen = new List<double>();
                Walk.Around(g, a.Get("p").Pt(), a.Num("r"), (j, d) => { seen.Add(j); seen.Add(d); });
                Near.Eq(a.Get("seen").Nums(), seen, "around");
            }
            foreach (var c in f.Get("crossingLength").EnumerateArray())
                Near.Eq(c[2], Walk.CrossingLength(c[0].Pt(), new Crossing { To = c[1].Get("to").Pt(), Kind = c[1].Str("kind") }), "crossingLength");
            log.WriteLine($"walk: {g.To.Length} street edges, {stops} stops, {cells} walkshed cells, {spreads} spread junctions match");
        }

        [Fact]
        public void Corridors_on_real_rails()
        {
            var f = Fixture.Load("corridors");
            try
            {
                Near.Eq(f.Get("reuse").Num("surface"), Corridors.Reuse.Surface, "reuse");
                Near.Eq(f.Get("reuse").Num("faster"), Corridors.Reuse.Faster, "reuse");
                Near.Eq(f.Get("reuse").Num("price"), Corridors.Reuse.Price, "reuse");
                Near.Eq(f.Get("reuse").Num("least"), Corridors.Reuse.Least, "reuse");
                Near.Eq(f.Get("freight").Num("fee"), Corridors.Freight.Fee, "freight");
                Near.Eq(f.Get("freight").Num("least"), Corridors.Freight.Least, "freight");
                Assert.Equal(f.Get("freight").Get("modes").Nums(), Corridors.Freight.Modes.Select(m => (double)m).ToArray());

                Corridors.SetBought(null);
                Corridors.SetOld(f.Get("old").EnumerateArray().Select(l => (IReadOnlyList<double>)l.Nums()).ToList());
                Assert.True(Corridors.HasOld);
                var cs = f.Get("corridors").EnumerateArray().ToArray();
                Assert.Equal(cs.Length, Corridors.List.Count);
                for (int i = 0; i < cs.Length; i++)
                {
                    var c = Corridors.List[i];
                    Assert.Equal(cs[i].Str("id"), c.Id);
                    Assert.Equal(cs[i].Str("legacy"), c.Legacy);
                    Assert.Equal(cs[i].Str("name"), c.Name);
                    Near.Eq(cs[i].Get("km"), c.Km, "km " + c.Id);
                    Near.Eq(cs[i].Get("box").Nums(), c.Box, "box " + c.Id);
                    Near.Eq(cs[i].Get("mid").Nums(), c.Mid, "mid " + c.Id);
                    Near.Eq(cs[i].Get("price"), Corridors.PriceOf(c), "price " + c.Id);
                    var lines = cs[i].Get("lines").EnumerateArray().ToArray();
                    Assert.Equal(lines.Length, c.Lines.Count);
                    for (int k = 0; k < lines.Length; k++) Near.Eq(lines[k].Nums(), c.Lines[k], "line " + c.Id);
                }
                int at = 0;
                foreach (var r in f.Get("at").EnumerateArray())
                {
                    var p = r[0].Pt();
                    Assert.Equal(Id(r[1]), Corridors.CorridorAt(p.X, p.Y)?.Id);
                    at++;
                }
                foreach (var n in f.Get("near").EnumerateArray())
                {
                    var h = Corridors.NearCorridor(n.Get("p").Pt(), n.Num("reach"), n.Bool("mine"));
                    if (!n.Has("hit")) { Assert.Null(h); continue; }
                    var w = n.Get("hit");
                    Assert.NotNull(h);
                    Assert.Equal(w.Str("id"), h.C.Id);
                    Assert.Equal(w.Get("p").Pt(), h.P);
                    Near.Eq(w.Get("d"), h.D, "near d");
                }
                Corridors.SetBought(f.Get("bought").EnumerateArray().Select(x => x.GetString()));
                var owns = f.Get("owns").EnumerateArray().Select(x => x.GetBoolean()).ToArray();
                for (int i = 0; i < owns.Length; i++) Assert.Equal(owns[i], Corridors.Owns(Corridors.List[i]));
                foreach (var r in f.Get("paths").EnumerateArray())
                {
                    var path = r[0].Pts();
                    Near.Eq(r[1], Corridors.OldAlong(path, true), "oldAlong mine");
                    Near.Eq(r[2], Corridors.OldAlong(path, false), "oldAlong any");
                }
                foreach (var r in f.Get("fees").EnumerateArray())
                {
                    var stats = r[0].EnumerateArray().Select(t => t.ValueKind == JsonValueKind.Null ? null : new LineStats
                    {
                        Carried = t.Has("carried") ? t.Get("carried").EnumerateObject().Select(p => new KeyValuePair<string, double>(p.Name, p.Value.Num())).ToList() : null,
                    }).ToList();
                    Near.Eq(r[1], Corridors.FreightFee(stats), "freightFee");
                }
                Corridors.SetBoughtAll();
                Assert.Equal(f.Get("ownsAll").GetBoolean(), Corridors.List.All(Corridors.Owns));
                var first = f.Get("at")[0][0].Pt();
                Corridors.SetOld(null);
                Assert.False(Corridors.HasOld);
                Assert.Null(Corridors.CorridorAt(first.X, first.Y));
                log.WriteLine($"corridors: {cs.Length} sections, {at} corridorAt points match");
            }
            finally
            {
                Corridors.SetOld(null);
                Corridors.SetBought(null);
            }
        }

        [Fact]
        public void Airports_austin()
        {
            Area.Set(null);
            var f = Fixture.Load("airports");
            Near.Eq(f.Get("air").Num("reach"), Airports.Air.Reach, "air");
            Near.Eq(f.Get("air").Num("bags"), Airports.Air.Bags, "air");
            Near.Eq(f.Get("air").Num("min"), Airports.Air.Min, "air");
            Near.Eq(f.Get("air").Num("walk"), Airports.Air.Walk, "air");
            SameAirports(f);
            int n = 0;
            foreach (var r in f.Get("serves").EnumerateArray()) { Assert.Equal(Id(r[2]), Airports.ServesAirport(r[0].Pt(), r[1].Num())?.Code); n++; }
            foreach (var r in f.Get("runway").EnumerateArray())
            {
                var hit = Airports.RunwayAt(r[0].Pt(), r[1].Num());
                Assert.Equal(Id(r[2]), hit == null ? null : hit.Code + " " + hit.Name);
                n++;
            }
            foreach (var r in f.Get("crosses").EnumerateArray())
            {
                var hit = Airports.Crosses(r[0].Pt(), r[1].Pt());
                Assert.Equal(Id(r[2]), hit == null ? null : hit.Code + " " + hit.Name);
                n++;
            }
            foreach (var r in f.Get("underground").EnumerateArray())
                Assert.Equal(r[2].GetBoolean(), Airports.Underground((int)r[0].Num(), r[1].GetString()));
            var grounds = f.Get("grounds").EnumerateArray().ToArray();
            Assert.Equal(grounds.Length, Airports.AirportGrounds.Length);
            for (int i = 0; i < grounds.Length; i++)
            {
                Assert.Equal(grounds[i].Str("code"), Airports.AirportGrounds[i].Code);
                Assert.Equal(grounds[i].Get("ring").Pts(), Airports.AirportGrounds[i].Ring);
                Near.Eq(grounds[i].Get("box").Nums(), Airports.AirportGrounds[i].Box, "grounds box");
            }
            var gather = f.Get("gather");
            var zones = gather.Get("zones").Pts();
            var moved = Airports.GatherJobs(zones, gather.Get("home").Nums(), gather.Get("work").Nums());
            Assert.Equal(gather.Get("after").Pts(), zones);
            var want = gather.Get("moved").EnumerateObject().ToArray();
            Assert.Equal(want.Length, moved.Count);
            foreach (var w in want) Near.Eq(w.Value, moved[w.Name], "moved " + w.Name);
            foreach (var r in f.Get("passenger").EnumerateArray())
            {
                var frame = r[1];
                var a = ToAirport(r[0]);
                var got = frame.ValueKind == JsonValueKind.Null
                    ? Airports.PassengerAirport(a, null, 0, 0)
                    : Airports.PassengerAirport(a, frame.Get("origin").Nums(), frame.Num("kx"), frame.Num("ky"));
                Assert.Equal(r[2].Pt(), got.Terminal);
            }
            log.WriteLine($"airports: {n} serve, runway and crossing checks match");
        }

        [Fact]
        public void Parking()
        {
            var f = Fixture.Load("operations");
            var lines = f.Get("lines").EnumerateArray().Select(l => new Line { Points = l.Get("points").Pts(), Fare = l.Num("fare") }).ToList();
            int lots = 0;
            foreach (var c in f.Get("cases").EnumerateArray())
            {
                var fee = new Dictionary<Site, double>();
                var shared = new Dictionary<Site, bool>();
                var sites = c.Get("sites").EnumerateArray().Select(s =>
                {
                    var site = Fixture.ToSite(s);
                    fee[site] = s.Num("fee");
                    shared[site] = s.Bool("shared");
                    return site;
                }).ToList();
                var stats = c.Get("stats").EnumerateArray().Select(s => new LineStats { Limit = s.Num("limit"), Rides = s.Num("rides") }).ToList();
                var got = Operations.Parking(sites, lines, stats, s => fee[s], s => shared[s]);
                var want = c.Get("lots").EnumerateArray().ToArray();
                Assert.Equal(want.Length, got.Count);
                for (int i = 0; i < want.Length; i++)
                {
                    var w = want[i];
                    Assert.Equal((int)w.Num("site"), sites.IndexOf(got[i].Site));
                    Assert.Equal((int)w.Num("line"), got[i].Line);
                    Assert.Equal((int)w.Num("stop"), got[i].Stop);
                    Near.Eq(w.Get("cars"), got[i].Cars, "cars");
                    Near.Eq(w.Get("permits"), got[i].Permits, "permits");
                    Near.Eq(w.Get("net"), got[i].Net, "net");
                    lots++;
                }
                var after = c.Get("after").EnumerateArray().ToArray();
                for (int i = 0; i < after.Length; i++)
                {
                    Near.Eq(after[i].Get("rides"), stats[i].Rides, "rides " + i);
                    if (after[i].Has("park")) Near.Eq(after[i].Get("park"), stats[i].Park.Value, "park " + i);
                    else Assert.Null(stats[i].Park);
                }
            }
            log.WriteLine($"parking: {lots} garages match");
        }
    }
}
