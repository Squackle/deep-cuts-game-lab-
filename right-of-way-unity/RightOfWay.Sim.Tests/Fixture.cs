using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using RightOfWay.Sim;
using Xunit;

namespace RightOfWay.Sim.Tests
{
    /// <summary>Reads the parity fixtures that tools/export-fixtures.mjs wrote from the web game.</summary>
    public static class Fixture
    {
        static string root;
        public static string Root
        {
            get
            {
                if (root != null) return root;
                var d = new DirectoryInfo(AppContext.BaseDirectory);
                while (d != null && !Directory.Exists(Path.Combine(d.FullName, "fixtures"))) d = d.Parent;
                return root = d?.FullName ?? throw new DirectoryNotFoundException("fixtures/ not found");
            }
        }

        public static JsonElement Load(string name)
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(Root, "fixtures", name + ".json")));
            return doc.RootElement.Clone();
        }

        public static bool Has(this JsonElement e, string k) =>
            e.ValueKind == JsonValueKind.Object && e.TryGetProperty(k, out var v) && v.ValueKind != JsonValueKind.Null;
        public static JsonElement Get(this JsonElement e, string k) => e.GetProperty(k);

        public static double Num(this JsonElement e)
        {
            switch (e.ValueKind)
            {
                case JsonValueKind.Number: return e.GetDouble();
                case JsonValueKind.String:
                    var s = e.GetString();
                    return s == "Infinity" ? double.PositiveInfinity : s == "-Infinity" ? double.NegativeInfinity : double.NaN;
                case JsonValueKind.True: return 1;
                case JsonValueKind.False: return 0;
                case JsonValueKind.Null: return double.NaN;
                default: throw new InvalidOperationException("Not a number: " + e);
            }
        }
        public static double Num(this JsonElement e, string k, double fallback = 0) => e.Has(k) ? e.GetProperty(k).Num() : fallback;
        public static double? NumOrNull(this JsonElement e, string k) => e.Has(k) ? e.GetProperty(k).Num() : (double?)null;
        public static string Str(this JsonElement e, string k) => e.Has(k) ? e.GetProperty(k).GetString() : null;
        public static bool Bool(this JsonElement e, string k) => e.Has(k) && e.GetProperty(k).ValueKind == JsonValueKind.True;
        public static double[] Nums(this JsonElement e) => e.EnumerateArray().Select(Num).ToArray();
        public static Vec2 Pt(this JsonElement e) => new Vec2(e[0].Num(), e[1].Num());
        public static Vec2[] Pts(this JsonElement e) => e.EnumerateArray().Select(Pt).ToArray();

        public static Line ToLine(JsonElement e)
        {
            var l = new Line
            {
                Id = (int)e.Num("id"),
                Mode = (int)e.Num("mode"),
                Points = e.Get("points").Pts(),
                Legs = e.Has("legs") ? e.Get("legs").EnumerateArray().Select(x => x.Pts()).ToArray() : null,
                Fare = e.Num("fare"),
                FareKind = e.Str("fareKind"),
                PerKm = e.NumOrNull("perKm"),
                PerZone = e.NumOrNull("perZone"),
                OffPeak = e.Num("offPeak"),
                Pass = e.Str("pass"),
                Every = e.NumOrNull("every"),
                Real = e.Bool("real"),
                Kept = e.Bool("kept"),
                Cost = e.Num("cost"),
                Granted = e.Num("granted"),
                Opened = e.NumOrNull("opened"),
                Late = e.Num("late"),
                Hold = e.NumOrNull("hold"),
            };
            if (e.Has("trial"))
            {
                var t = e.Get("trial");
                l.Trial = new Trial { From = t.Num("from"), To = t.Num("to"), Cycle = t.Num("cycle"), Net = t.Num("net"), Rides = t.Num("rides") };
            }
            if (e.Has("platforms"))
            {
                l.Platforms = new Dictionary<string, Platform>();
                foreach (var p in e.Get("platforms").EnumerateObject())
                    l.Platforms[p.Name] = new Platform
                    {
                        Long = p.Value.Bool("long"), Access = p.Value.Bool("access"), Bike = p.Value.Bool("bike"),
                        Level = p.Value.Bool("level"), Pulse = p.Value.Bool("pulse"),
                    };
            }
            return l;
        }

        public static LineStats ToStats(JsonElement e) => new LineStats
        {
            Times = e.Has("times") ? e.Get("times").Nums() : Array.Empty<double>(),
            Rides = e.Num("rides"),
            Revenue = e.Num("revenue"),
            Expense = e.NumOrNull("expense"),
            Every = e.NumOrNull("every"),
            Cycle = e.Num("cycle"),
            Limit = e.Num("limit"),
            Demand = e.NumOrNull("demand"),
            Top = e.Num("top"),
            Market = e.Num("market"),
            Potential = e.NumOrNull("potential"),
            Intercity = e.Num("intercity"),
            Extra = e.Num("extra"),
            Night = e.Num("night"),
            Late = e.Num("late"),
            Fleet = e.Num("fleet"),
            Build = e.Num("build"),
        };

        public static Site ToSite(JsonElement e) => new Site
        {
            P = e.Has("p") ? e.Get("p").Pt() : (Vec2?)null,
            Phase = e.Str("phase"),
            Land = e.NumOrNull("land"),
            Cost = e.Num("cost"),
            Spent = e.Num("spent"),
            Rent = e.Num("rent"),
            GroundRent = e.Num("groundRent"),
            Bridges = e.Num("bridges"),
            Occupancy = e.NumOrNull("occupancy"),
            Price = e.NumOrNull("price"),
            Draw = e.NumOrNull("draw"),
            ObstructedUntil = e.NumOrNull("obstructedUntil"),
            Efficient = e.Bool("efficient"),
            Workforce = e.Bool("workforce"),
            Worn = e.Bool("worn"),
            Old = e.Bool("old"),
            Spaces = e.Num("spaces"),
            Residents = e.Num("residents"),
            Jobs = e.Num("jobs"),
            Homes = e.Num("homes"),
            Shops = e.NumOrNull("shops"),
            Plan = e.Has("plan") ? new SitePlan { Use = (int)e.Get("plan").Num("use"), Stories = e.Get("plan").NumOrNull("stories"), Share = e.Get("plan").NumOrNull("share") } : null,
            Built = e.NumOrNull("built"),
            Opens = e.NumOrNull("opens"),
            Refit = e.NumOrNull("refit"),
            Months = e.NumOrNull("months"),
            Term = e.Num("term"),
        };
    }

    /// <summary>Number checks within a tight tolerance, the same on every machine.</summary>
    public static class Near
    {
        // Math.exp, sin and pow may differ from V8 in the last bit; nothing else should.
        public const double Rel = 1e-9, Abs = 1e-9;

        public static bool Same(double expected, double actual, double rel = Rel, double abs = Abs)
        {
            if (double.IsNaN(expected)) return double.IsNaN(actual);
            if (double.IsInfinity(expected)) return expected == actual;
            return Math.Abs(expected - actual) <= Math.Max(abs, rel * Math.Abs(expected));
        }

        public static void Eq(double expected, double actual, string what, double rel = Rel, double abs = Abs) =>
            Assert.True(Same(expected, actual, rel, abs), $"{what}: web game {expected:R}, C# {actual:R}");

        public static void Eq(JsonElement expected, double actual, string what) => Eq(expected.Num(), actual, what);

        public static void Eq(double[] expected, IReadOnlyList<double> actual, string what)
        {
            Assert.True(expected.Length == actual.Count, $"{what}: length {expected.Length} vs {actual.Count}");
            for (int i = 0; i < expected.Length; i++) Eq(expected[i], actual[i], what + "[" + i + "]");
        }
    }
}
