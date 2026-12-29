using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using RightOfWay.Sim;
using Xunit;
using Xunit.Abstractions;

namespace RightOfWay.Sim.Tests
{
    // terrain, depth, curves, renewal and observed against the web game
    // (tools/export-track.mjs).
    [Collection("Map state")]
    public class ParityTrackTests
    {
        readonly ITestOutputHelper log;
        public ParityTrackTests(ITestOutputHelper log) { this.log = log; }

        static Line ToLine(JsonElement e)
        {
            var l = Fixture.ToLine(e);
            if (e.Has("kinds")) l.Kinds = e.Get("kinds").EnumerateArray().Select(k => k.ValueKind == JsonValueKind.String ? k.GetString() : null).ToArray();
            l.Method = e.Str("method");
            if (e.Has("design"))
            {
                l.Design = new Dictionary<string, LegDesign>();
                foreach (var p in e.Get("design").EnumerateObject()) l.Design[p.Name] = ToDesign(p.Value);
            }
            l.Renewed = e.NumOrNull("renewed");
            l.Worn = e.Bool("worn");
            l.Vintage = e.NumOrNull("vintage");
            l.Buses = e.NumOrNull("buses");
            l.Terminals = e.NumOrNull("terminals");
            l.ExistingTrack = e.Bool("existingTrack");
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

        static readonly JsonElement Null = JsonDocument.Parse("null").RootElement.Clone();

        static LegDesign ToDesign(JsonElement d) => new LegDesign { Kind = d.Str("kind"), Height = d.NumOrNull("height"), Highway = d.NumOrNull("highway") };

        static void Pt(JsonElement e, Vec2 p, string what)
        {
            Near.Eq(e[0], p.X, what + ".x");
            Near.Eq(e[1], p.Y, what + ".y");
        }

        static void Obs(JsonElement e, ObservedAccounts o, string what)
        {
            if (e.ValueKind == JsonValueKind.Null) { Assert.True(o == null, what + ": expected none"); return; }
            Assert.True(o != null, what + ": expected accounts");
            Near.Eq(e.Get("hours"), o.Hours, what + " hours");
            Near.Eq(e.Get("hourly"), o.Hourly, what + " hourly");
            Near.Eq(e.Get("collected"), o.Collected, what + " collected");
            Assert.Equal(e.NumOrNull("annualBoardings"), o.AnnualBoardings);
            Assert.Equal(e.NumOrNull("every"), o.Every);
            Assert.Equal(e.NumOrNull("stops"), o.Stops);
        }

        static string Steps(Vec2[] path)
        {
            var sb = new System.Text.StringBuilder();
            for (int i = 1; i < path.Length; i++)
                sb.Append(Math.Min(60, Math.Max(1, Math.Ceiling(JsMath.Hypot(path[i].X - path[i - 1].X, path[i].Y - path[i - 1].Y) / 40)))).Append(',');
            return sb.ToString();
        }

        [Fact]
        public void Curves_match()
        {
            var f = Fixture.Load("curves");
            int legs = 0, bends = 0, points = 0, glides = 0, edge = 0;
            foreach (var row in f.Get("rows").EnumerateArray())
            {
                var leg = row.Get("leg").Pts();
                string w = "leg " + legs;
                var fl = Curves.Fillets(leg);
                var ef = row.Get("fillets").EnumerateArray().ToArray();
                Assert.True(ef.Length == fl.Length, $"{w}: {ef.Length} bends vs {fl.Length}");
                for (int i = 0; i < fl.Length; i++)
                {
                    Assert.Equal((int)ef[i].Num("k"), fl[i].K);
                    Near.Eq(ef[i].Get("r"), fl[i].R, w + " r");
                    Near.Eq(ef[i].Get("turn"), fl[i].Turn, w + " turn");
                    Pt(ef[i].Get("p"), fl[i].P, w + " p");
                    Pt(ef[i].Get("from"), fl[i].From, w + " from");
                    Pt(ef[i].Get("to"), fl[i].To, w + " to");
                    Pt(ef[i].Get("o"), fl[i].O, w + " o");
                    bends++;
                }
                var sh = Curves.Shape(leg);
                Assert.Same(sh, Curves.Shape(leg));
                Assert.Same(sh.Path, Curves.Curve(leg, 3));
                Assert.Same(leg, Curves.Curve(leg, 1));
                var ep = row.Get("path").EnumerateArray().ToArray();
                Assert.True(ep.Length == sh.Path.Length, $"{w}: path {ep.Length} vs {sh.Path.Length}");
                for (int i = 0; i < ep.Length; i++) { Pt(ep[i], sh.Path[i], w + " path"); points++; }
                Near.Eq(row.Get("caps").Nums(), sh.Caps, w + " caps");
                foreach (var s in row.Get("slowdown").EnumerateArray())
                {
                    var got = Curves.Slowdown(leg, s[0].Num());
                    Near.Eq(s[1].Get("length"), got.Length, w + " length");
                    Near.Eq(s[1].Get("lost"), got.Lost, w + " lost");
                }
                foreach (var s in row.Get("slow").EnumerateArray())
                {
                    var got = Curves.Slow(leg, s[0].Num());
                    var e = s[1].EnumerateArray().ToArray();
                    Assert.Equal(e.Length, got.Count);
                    for (int i = 0; i < e.Length; i++)
                    {
                        Pt(e[i].Get("p"), got[i].P, w + " slow p");
                        Near.Eq(e[i].Get("r"), got[i].R, w + " slow r");
                        Near.Eq(e[i].Get("kmh"), got[i].Kmh, w + " slow kmh");
                        Pt(e[i].Get("mid"), got[i].Mid, w + " slow mid");
                    }
                }
                var gl = row.Get("glide");
                // Glide cuts each stretch into ceil(L / 40) steps. Where a curve's end
                // lands exactly on a step boundary, a last-bit difference between V8's
                // Math.cos and .NET's moves it by one step; the path itself still matches.
                if (Steps(ep.Select(p => p.Pt()).ToArray()) != Steps(sh.Path)) { edge++; legs++; continue; }
                var fn = Curves.Glide(leg, gl[0].Num());
                foreach (var u in gl[1].EnumerateArray())
                {
                    var got = fn(u[0].Num());
                    Near.Eq(u[1][0], got.X, w + " glide x");
                    Near.Eq(u[1][1], got.Y, w + " glide y");
                    Near.Eq(u[1][2], got.Heading, w + " glide heading");
                    Near.Eq(u[1][3], got.Along, w + " glide along");
                    glides++;
                }
                legs++;
            }
            int moved = 0;
            foreach (var m in f.Get("moved").EnumerateArray())
            {
                Near.Eq(m[2], Curves.Moved(m[0].Pts(), m[1].Pts()), "moved " + moved);
                moved++;
            }
            var near = Curves.Beside(f.Get("beside").Get("index").EnumerateArray().Select(p => p.Pts()).ToList());
            foreach (var p in f.Get("beside").Get("probes").EnumerateArray()) Near.Eq(p[1], near(p[0].Pts()), "beside");
            foreach (var r in f.Get("limit").EnumerateArray()) Near.Eq(r[1], Curves.Limit(r[0].Num()), "limit");
            log.WriteLine($"curves: {legs} legs, {bends} bends, {points} path points, {glides} glide samples ({edge} legs skipped at a libm step boundary), {moved} realignments match");
        }

        [Fact]
        public void Terrain_matches()
        {
            var f = Fixture.Load("terrain");
            var meta = f.Get("meta").Nums();
            try
            {
                Terrain.SetTerrain(meta, Terrain.HeightsFromGzip(Convert.FromBase64String(f.Get("gz").GetString())));
                Assert.True(Terrain.HasTerrain());
                int n = 0;
                foreach (var g in f.Get("ground").EnumerateArray()) { Near.Eq(g[2], Terrain.Ground(g[0].Num(), g[1].Num()), "ground " + n); n++; }
                var paths = f.Get("paths").EnumerateArray().Select(p => p.Pts()).ToArray();
                int works = 0;
                foreach (var r in f.Get("works").EnumerateArray())
                {
                    int i = (int)r[0].Num();
                    var path = (Vec2[])paths[i].Clone();
                    double? off = r[4].ValueKind == JsonValueKind.Null ? (double?)null : r[4].Num();
                    var got = Terrain.Works(path, r[1].GetString(), (int)r[2].Num(), r[3].Num("elevated"), r[3].Num("deep"), off);
                    string w = $"works path {i} {r[1].GetString()} mode {r[2].Num()} offset {off}";
                    var e = r[5];
                    Near.Eq(e.Get("cost"), got.Cost, w + " cost");
                    Near.Eq(e.Get("viaduct"), got.Viaduct, w + " viaduct");
                    Near.Eq(e.Get("tunnel"), got.Tunnel, w + " tunnel");
                    Near.Eq(e.Get("fill"), got.Fill, w + " fill");
                    Near.Eq(e.Get("cut"), got.Cut, w + " cut");
                    if (got.Cost > 0) Assert.Same(got, Terrain.Works(path, r[1].GetString(), (int)r[2].Num(), r[3].Num("elevated"), r[3].Num("deep"), off));
                    works++;
                }
                int samples = 0;
                foreach (var r in f.Get("fit").EnumerateArray())
                {
                    var got = Terrain.Fit(paths[(int)r[0].Num()], r[1].Num(), r[2].Num());
                    var e = r[3].EnumerateArray().ToArray();
                    Assert.Equal(e.Length, got.Length);
                    for (int i = 0; i < e.Length; i++)
                    {
                        Near.Eq(e[i][0], got[i].Along, "fit along");
                        Near.Eq(e[i][1], got[i].Ground, "fit ground");
                        Near.Eq(e[i][2], got[i].Track, "fit track");
                        samples++;
                    }
                }
                var st = f.Get("steepest").Nums();
                for (int i = 0; i < st.Length; i++) Near.Eq(st[i], Terrain.Steepest(paths[i]), "steepest " + i);

                Terrain.SetTerrain(null, null);
                var flat = f.Get("flat");
                Assert.Equal(flat.Bool("has"), Terrain.HasTerrain());
                Near.Eq(flat.Get("ground"), Terrain.Ground(1000, 2000), "flat ground");
                Near.Eq(flat.Get("works").Get("cost"), Terrain.Works(paths[0], "surface", 3, 35, 115).Cost, "flat works");
                Near.Eq(flat.Get("steepest"), Terrain.Steepest(paths[0]), "flat steepest");
                Near.Eq(f.Get("earth").Get("fill"), Terrain.Earth.Fill, "earth");
                Near.Eq(f.Get("earth").Get("cut"), Terrain.Earth.Cut, "earth");
                Near.Eq(f.Get("limits").Get("cut"), Terrain.Limits.Cut, "limits");
                log.WriteLine($"terrain: {n} heights, {works} ground works, {samples} profile samples, {st.Length} grades match");
            }
            finally { Terrain.SetTerrain(null, null); }
        }

        [Fact]
        public void Depth_matches()
        {
            var f = Fixture.Load("depth");
            int lines = 0, changes = 0, ramps = 0;
            foreach (var row in f.Get("rows").EnumerateArray())
            {
                var l = ToLine(row.Get("line"));
                string w = "line " + lines;
                var kinds = row.Get("kindAt").EnumerateArray().Select(k => k.GetString()).ToArray();
                for (int i = 0; i < kinds.Length; i++) Assert.Equal(kinds[i], Depth.KindAt(l, i));
                Assert.Equal(row.Get("kindsOf").EnumerateArray().Select(k => k.GetString()), Depth.KindsOf(l));
                Near.Eq(row.Get("heightAt").Nums(), Enumerable.Range(0, kinds.Length).Select(i => Depth.HeightAt(l, i)).ToList(), w + " heightAt");
                int d = 0;
                foreach (var e in row.Get("design").EnumerateArray())
                {
                    var got = Depth.DesignAt(l, d);
                    if (e.ValueKind == JsonValueKind.Null) Assert.Null(got);
                    else
                    {
                        Assert.NotNull(got);
                        Assert.Equal(e.Str("kind"), got.Kind);
                        Assert.Equal(e.NumOrNull("height"), got.Height);
                        Assert.Equal(e.NumOrNull("highway"), got.Highway);
                    }
                    d++;
                }
                var ch = Depth.Changes(l);
                var ech = row.Get("changes").EnumerateArray().ToArray();
                Assert.Equal(ech.Length, ch.Count);
                for (int i = 0; i < ech.Length; i++)
                {
                    Assert.Equal((int)ech[i].Num("at"), ch[i].At);
                    Assert.Equal(ech[i].Str("from"), ch[i].From);
                    Assert.Equal(ech[i].Str("to"), ch[i].To);
                    Assert.Equal(ech[i].Bool("portal"), ch[i].Portal);
                    Near.Eq(ech[i].Get("cost"), ch[i].Cost, w + " portal cost");
                    changes++;
                }
                var legKm = row.Get("legKm").Nums();
                var rp = Depth.Ramps(l, i => i < legKm.Length ? JsMath.Or0(legKm[i]) : 0);
                var erp = row.Get("ramps").EnumerateArray().ToArray();
                Assert.Equal(erp.Length, rp.Count);
                for (int i = 0; i < erp.Length; i++)
                {
                    Assert.Equal((int)erp[i].Num("at"), rp[i].At);
                    Assert.Equal((int)erp[i].Num("leg"), rp[i].Leg);
                    Near.Eq(erp[i].Get("need"), rp[i].Need, w + " need");
                    Near.Eq(erp[i].Get("have"), rp[i].Have, w + " have");
                    Assert.True(erp[i].Bool("ok") == rp[i].Ok, $"{w} ramp {i} ok");
                    Assert.Equal(erp[i].Str("from"), rp[i].From);
                    Assert.Equal(erp[i].Str("to"), rp[i].To);
                    ramps++;
                }
                var t = Depth.Tidy(ToLine(row.Get("line")));
                var et = row.Get("tidy");
                if (et.Has("kinds")) Assert.Equal(et.Get("kinds").EnumerateArray().Select(k => k.GetString()), t.Kinds);
                else Assert.Null(t.Kinds);
                Assert.Equal(et.Str("method"), t.Method);
                Assert.Equal(row.Get("summary").EnumerateArray().Select(k => k.GetString()), Depth.Summary(l));
                Assert.Equal(row.Get("summaryKm").EnumerateArray().Select(k => k.GetString()),
                    Depth.Summary(l, i => i < legKm.Length ? JsMath.Or0(legKm[i]) : 0));
                lines++;
            }
            int portals = 0;
            foreach (var r in f.Get("portal").EnumerateArray())
            {
                Near.Eq(r[3], Depth.PortalCost(r[0].GetString(), r[1].GetString(), (int)r[2].Num()), $"portalCost {r}");
                portals++;
            }
            foreach (var r in f.Get("keys").EnumerateArray()) Assert.Equal(r[2].GetString(), Depth.DesignKey(r[0].Pt(), r[1].Pt()));
            log.WriteLine($"depth: {lines} lines, {changes} level changes, {ramps} ramps, {portals} portal costs match");
        }

        [Fact]
        public void Renewal_matches()
        {
            var f = Fixture.Load("renewal");
            int n = 0;
            foreach (var r in f.Get("rows").EnumerateArray())
            {
                var e = r.Get("l");
                var l = new Line { Mode = (int)e.Num("mode"), Renewed = e.NumOrNull("renewed"), Opened = e.NumOrNull("opened") };
                double month = r.Num("month");
                var q = r.Get("q");
                double? cost = q.ValueKind == JsonValueKind.Null ? null : q.NumOrNull("cost"),
                    rights = q.ValueKind == JsonValueKind.Null ? null : q.NumOrNull("rights");
                Near.Eq(r.Get("since"), Renewal.Since(l, month), "since");
                Near.Eq(r.Get("condition"), Renewal.LineCondition(l, month), "condition");
                var w = Renewal.LineWear(l, month);
                Near.Eq(r.Get("wear").Get("condition"), w.Condition, "wear condition");
                Near.Eq(r.Get("wear").Get("cost"), w.Cost, "wear cost");
                Near.Eq(r.Get("wear").Get("slow"), w.Slow, "wear slow");
                var off = Renewal.LineWear(l, month, true);
                Near.Eq(r.Get("off").Get("cost"), off.Cost, "sandbox cost");
                Near.Eq(r.Get("off").Get("slow"), off.Slow, "sandbox slow");
                Near.Eq(r.Get("cost"), Renewal.RenewCost(l, cost, rights, month), "renewCost");
                n++;
            }
            var rl = new Line { Mode = 3, Worn = true };
            Renewal.Renew(rl, 77);
            Assert.Equal(f.Get("renewed").NumOrNull("renewed"), rl.Renewed);
            Assert.Equal(f.Get("renewed").Bool("worn"), rl.Worn);
            log.WriteLine($"renewal: {n} line-months match");
        }

        [Fact]
        public void Observed_matches()
        {
            var f = Fixture.Load("observed");
            AgencyAccounts Acc(JsonElement e) => new AgencyAccounts { Boardings = e.Num("boardings"), Fares = e.Num("fares"), Hours = e.Num("hours"), Hour = e.Num("hour") };
            var lines = f.Get("input").EnumerateArray().Select(ToLine).ToList();
            Observed.Timetable(lines.Where(l => l.Mode < 2).ToList(), Acc(f.Get("accBus")), f.Get("fleetBus").Nums());
            Observed.Timetable(lines.Where(l => l.Mode == 3).ToList(), Acc(f.Get("accRail")), f.Get("fleetRail").Nums());
            var tt = f.Get("timetabled").EnumerateArray().ToArray();
            for (int i = 0; i < lines.Count; i++)
                Obs(tt[i].Has("observed") ? tt[i].Get("observed") : Null, lines[i].Observed, "timetable " + i);

            var changed = f.Get("changed").EnumerateArray().Select(ToLine).ToList();
            var of = f.Get("observedFor").EnumerateArray().ToArray();
            for (int i = 0; i < changed.Count; i++) Obs(of[i], Observed.ObservedFor(changed[i]), "observedFor " + i);
            var stats = f.Get("stats").EnumerateArray().Select(s => new LineStats { Rides = s.Num("rides") }).ToList();
            Observed.AnchorReceipts(changed, stats);
            var an = f.Get("anchored").EnumerateArray().ToArray();
            for (int i = 0; i < changed.Count; i++) Obs(an[i], changed[i].Observed, "anchored " + i);

            var again = f.Get("timetabled").EnumerateArray().Select(ToLine).ToList();
            Observed.AnchorReceipts(again, f.Get("stats2").EnumerateArray().Select(s => new LineStats { Rides = s.Num("rides") }).ToList());
            var an2 = f.Get("anchored2").EnumerateArray().ToArray();
            for (int i = 0; i < again.Count; i++) Obs(an2[i], again[i].Observed, "anchored2 " + i);

            int n = 0;
            foreach (var r in f.Get("hist").EnumerateArray())
            {
                var got = Observed.HistoricalCost(ToLine(r[0]), r[1].Num(), r[2].Num());
                if (r[3].ValueKind == JsonValueKind.Null) Assert.True(got == null, $"historicalCost {r}: expected null, got {got}");
                else { Assert.True(got.HasValue, $"historicalCost {r}"); Near.Eq(r[3], got.Value, "historicalCost " + r); }
                n++;
            }
            log.WriteLine($"observed: {lines.Count} timetabled lines, {n} historical costs match");
        }
    }
}
