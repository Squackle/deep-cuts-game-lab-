using System;
using System.Collections.Generic;
using System.Linq;

namespace RightOfWay.Sim
{
    /// <summary>Where track changes level at a station (depth.mjs changes).</summary>
    public sealed class LevelChange
    {
        public int At;
        public string From, To;
        public bool Portal;
        public double Cost;
    }

    /// <summary>A ramp between levels (depth.mjs ramps), metres; Leg is the stretch it is in.</summary>
    public sealed class Ramp
    {
        public int At, Leg;
        public double Need, Have;
        public bool Ok;
        public string From, To;
    }

    /// <summary>depth.mjs: how rail track is built along a line, stretch by stretch.</summary>
    public static class Depth
    {
        /// <summary>Track level in metres, relative to the street.</summary>
        public static readonly IReadOnlyDictionary<string, double> Levels = new Dictionary<string, double>
        {
            ["surface"] = 0, ["elevated"] = 8, ["cut"] = -10, ["deep"] = -28, ["road"] = 0,
        };

        public static readonly IReadOnlyDictionary<string, string> Names = new Dictionary<string, string>
        {
            ["surface"] = "Ground level", ["elevated"] = "Elevated", ["cut"] = "Cut & cover",
            ["deep"] = "Deep tunnel", ["road"] = "Street",
        };

        /// <summary>levels[k], NaN for a kind the table lacks (undefined in JS).</summary>
        public static double Level(string k) => k != null && Levels.TryGetValue(k, out var v) ? v : double.NaN;

        public static bool Below(string k) => k == "cut" || k == "deep";

        /// <summary>Construction of leg i (station i to i + 1).</summary>
        public static string KindAt(Line r, int i)
        {
            if (r.Mode < 2) return "road";
            var k = r.Kinds != null && i >= 0 && i < r.Kinds.Length ? r.Kinds[i] : null;
            if (!string.IsNullOrEmpty(k)) return k;
            if (!string.IsNullOrEmpty(r.Method)) return r.Method;
            return "surface";
        }

        static int LegCount(Line r) => Math.Max(0, (r.Points?.Length ?? 0) - 1);

        public static string[] KindsOf(Line r)
        {
            var o = new string[LegCount(r)];
            for (int i = 0; i < o.Length; i++) o[i] = KindAt(r, i);
            return o;
        }

        /// <summary>Key by the two stations, so reversing or extending doesn't move a design.</summary>
        public static string DesignKey(Vec2 a, Vec2 b)
        {
            string x = JsMath.Str(a.X) + "," + JsMath.Str(a.Y), y = JsMath.Str(b.X) + "," + JsMath.Str(b.Y);
            return string.CompareOrdinal(x, y) <= 0 ? x + "|" + y : y + "|" + x;
        }

        public static void PutDesign(Line line, Vec2 a, Vec2 b, LegDesign value)
        {
            (line.Design ??= new Dictionary<string, LegDesign>())[DesignKey(a, b)] = value;
        }

        public static LegDesign DesignAt(Line line, int i)
        {
            if (line.Design == null) return null;
            return line.Design.TryGetValue(DesignKey(line.Points[i], line.Points[i + 1]), out var d) ? d : null;
        }

        /// <summary>Heights a player may set per kind, metres.</summary>
        public static readonly IReadOnlyDictionary<string, (double Lo, double Hi)> RangeOf = new Dictionary<string, (double, double)>
        {
            ["surface"] = (0, 0), ["elevated"] = (4, 40), ["cut"] = (-16, -4), ["deep"] = (-60, -17),
        };

        public static double HeightAt(Line line, int i)
        {
            var k = KindAt(line, i);
            var spec = DesignAt(line, i);
            return spec != null && spec.Kind == k && spec.Height.HasValue && !double.IsNaN(spec.Height.Value) && !double.IsInfinity(spec.Height.Value)
                ? spec.Height.Value
                : Level(k);
        }

        static readonly Dictionary<string, double> costs = new Dictionary<string, double>
        {
            ["surface|cut"] = 9, ["surface|deep"] = 22, ["elevated|cut"] = 14,
            ["elevated|deep"] = 28, ["cut|deep"] = 12, ["surface|elevated"] = 4,
        };
        static readonly double[] scale = { 0, 0, 1, 1.3, 1.6 };

        /// <summary>Portal and ramp structures, $M, where track changes level at a station.</summary>
        public static double PortalCost(string a, string b, int mode)
        {
            if (mode < 2 || a == b) return 0;
            if (!costs.TryGetValue(a + "|" + b, out var c) && !costs.TryGetValue(b + "|" + a, out c)) c = 0;
            return c * (mode >= 0 && mode < scale.Length ? scale[mode] : 1);
        }

        // undefined === undefined in JS: two missing levels count as the same.
        static bool SameHeight(double a, double b) => a == b || (double.IsNaN(a) && double.IsNaN(b));

        /// <summary>Every change of level along a route: at stop i, from the leg before to the leg after.</summary>
        public static List<LevelChange> Changes(Line r)
        {
            var o = new List<LevelChange>();
            if (r.Mode < 2) return o;
            int n = LegCount(r);
            for (int i = 1; i < n; i++)
            {
                string a = KindAt(r, i - 1), b = KindAt(r, i);
                if (a != b || !SameHeight(HeightAt(r, i - 1), HeightAt(r, i)))
                    o.Add(new LevelChange { At = i, From = a, To = b, Portal = Below(a) != Below(b), Cost = PortalCost(a, b, r.Mode) });
            }
            return o;
        }

        /// <summary>Steepest sustained grade by mode: light rail 5%, regional 2.5%, high speed 3.5%.</summary>
        public static readonly double[] RampGrades = { 0, 0, 0.05, 0.025, 0.035 };
        public const double PlatformRoom = 100;

        /// <summary>Ramps where track changes level. km(i): length of leg i in km.</summary>
        public static List<Ramp> Ramps(Line r, Func<int, double> km)
        {
            var o = new List<Ramp>();
            foreach (var c in Changes(r))
            {
                double a = HeightAt(r, c.At - 1), b = HeightAt(r, c.At);
                int leg = Math.Abs(a) <= Math.Abs(b) ? c.At - 1 : c.At;
                double need = Math.Abs(a - b) / RampGrades[r.Mode],
                    have = km(leg) * 1000 - PlatformRoom;
                o.Add(new Ramp { At = c.At, Need = JsMath.Round(need), Have = JsMath.Round(have), Ok = have >= need, Leg = leg, From = c.From, To = c.To });
            }
            for (int i = 1; i < o.Count; i++)
            {
                Ramp a = o[i - 1], b = o[i];
                if (a.Leg == b.Leg && a.Need + b.Need > a.Have) a.Ok = b.Ok = false;
            }
            return o;
        }

        /// <summary>Keeps a line's kinds tidy: none on roads, none when every leg is built the same.</summary>
        public static Line Tidy(Line r)
        {
            if (r.Mode < 2)
            {
                r.Kinds = null;
                return r;
            }
            var k = KindsOf(r);
            if (k.Length > 0 && k.All(v => v == k[0]))
            {
                r.Method = k[0];
                r.Kinds = null;
            }
            else if (k.Length > 0) r.Kinds = k;
            return r;
        }

        /// <summary>The kinds on a line, most track first.</summary>
        public static string[] Summary(Line r, Func<int, double> km = null)
        {
            km ??= _ => 1;
            var by = new Dictionary<string, double>();
            var order = new List<string>();
            var kinds = KindsOf(r);
            for (int i = 0; i < kinds.Length; i++)
            {
                if (!by.TryGetValue(kinds[i], out var v)) { order.Add(kinds[i]); v = 0; }
                by[kinds[i]] = JsMath.Or0(v) + km(i);
            }
            return order.OrderByDescending(k => by[k]).ToArray();
        }
    }
}
