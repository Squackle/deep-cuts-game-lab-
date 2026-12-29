using System;
using System.Collections.Generic;
using System.Linq;

namespace RightOfWay.Sim
{
    /// <summary>A passenger airport: FAA reference point, terminal curb, yearly boardings.</summary>
    public sealed class Airport
    {
        public string Code, Name;
        public Vec2 P, Terminal;
        public double Enplaned, Year;

        public Airport Clone() => (Airport)MemberwiseClone();
    }

    /// <summary>[airport, runway, x1, y1, x2, y2, width in metres]</summary>
    public sealed class Runway
    {
        public string Code, Name;
        public double X1, Y1, X2, Y2, Width;
        public Runway(string code, string name, double x1, double y1, double x2, double y2, double width)
        {
            Code = code; Name = name; X1 = x1; Y1 = y1; X2 = x2; Y2 = y2; Width = width;
        }
    }

    /// <summary>An airport's grounds: no development on it (airports.mjs airportGrounds).</summary>
    public sealed class Grounds
    {
        public string Code;
        public Vec2[] Ring;
        /// <summary>[minX, minY, maxX, maxY]</summary>
        public double[] Box;
        public bool Mapped;
    }

    /// <summary>
    /// airports.mjs: real air passengers become trips to and from each terminal,
    /// and nothing at grade or in the air crosses a runway. A drawn area
    /// (Area.Current) brings its own airports, airfields and runways.
    ///
    /// Not ported here: the OpenStreetMap aprons and airside grids
    /// (setAeroways, buildAirside, airsideAt, apron checks, blocked, roadConflict,
    /// terminalStop, resolveEntrances), which need the street index, and the
    /// map labels.
    /// </summary>
    public static class Airports
    {
        static readonly Airport[] Austin =
        {
            new Airport { Code = "AUS", Name = "Austin-Bergstrom", P = new Vec2(7051, 8045), Terminal = new Vec2(7300, 7050), Enplaned = 10651727, Year = 2025 },
            new Airport { Code = "SAT", Name = "San Antonio International", P = new Vec2(-70054, 81327), Terminal = new Vec2(-70390, 82140), Enplaned = 5237816, Year = 2025 },
        };

        /// <summary>Air rules: catchment reach (m), minutes luggage adds, smallest share kept, walk from the doors (m).</summary>
        public static class Air
        {
            public const double Reach = 20000, Bags = 10, Min = 0.01, Walk = 400;
        }

        /// <summary>Trips a day: every boarding passenger came to the airport, and about as many leave it.</summary>
        public static double Daily(Airport a) => (a.Enplaned * 2) / 365;

        // Older map packs mark the biggest terminal-shaped footprint; use the passenger curb instead.
        static readonly Dictionary<string, double[]> PassengerCurbs = new Dictionary<string, double[]>
        {
            ["MSY"] = new[] { -90.25698, 29.99715 },
        };

        /// <summary>The airport with its terminal at the passenger curb in the map frame, where one is known.</summary>
        public static Airport PassengerAirport(Airport port, double[] origin, double kx, double ky)
        {
            if (!PassengerCurbs.TryGetValue(port.Code ?? "", out var curb) || origin == null || !JsMath.Truthy(kx) || !JsMath.Truthy(ky))
                return port;
            var p = port.Clone();
            p.Terminal = new Vec2(JsMath.Round((curb[0] - origin[0]) * kx), JsMath.Round((origin[1] - curb[1]) * ky));
            return p;
        }

        static Airport[] list;
        static Runway[] runways;
        static List<KeyValuePair<string, string>> fields;
        static Grounds[] grounds;

        /// <summary>Drop what was worked out for the last area (Area.Set calls this).</summary>
        public static void Reset() { list = null; runways = null; fields = null; grounds = null; }

        /// <summary>The passenger airports (airports.mjs airports).</summary>
        public static Airport[] List
        {
            get
            {
                if (list != null) return list;
                var a = Area.Current;
                return list = a == null ? Austin : (a.Airports ?? Array.Empty<Airport>()).Select(p => PassengerAirport(p, a.Origin, a.Kx, a.Ky)).ToArray();
            }
        }

        /// <summary>The passenger airport whose terminal is within a short walk of p (air.walk, or r if smaller).</summary>
        public static Airport ServesAirport(Vec2 p, double r = Air.Walk)
        {
            double reach = Math.Min(r, Air.Walk);
            foreach (var a in List)
                if (JsMath.Hypot(p.X - a.Terminal.X, p.Y - a.Terminal.Y) < reach) return a;
            return null;
        }

        static readonly string[,] AustinFields =
        {
            { "AUS", "Austin-Bergstrom" }, { "SAT", "San Antonio International" }, { "SSF", "Stinson" },
            { "EDC", "Austin Executive" }, { "HYI", "San Marcos Regional" }, { "BAZ", "New Braunfels National" },
            { "SKF", "Kelly Field" }, { "RND", "Randolph AFB" }, { "GTU", "Georgetown Executive" },
            { "T74", "Taylor Municipal" }, { "RYW", "Lago Vista" }, { "3R9", "Lakeway Airpark" },
            { "50R", "Lockhart Municipal" }, { "84R", "Smithville Crawford" }, { "E70", "Seguin" },
            { "5C1", "Boerne Stage Field" }, { "1T7", "Kestrel Airpark" }, { "8T8", "San Geronimo Airpark" },
            { "CVB", "Castroville Municipal" }, { "HDO", "South Texas Regional" }, { "23R", "Devine Municipal" },
            { "PEZ", "Pleasanton Municipal" },
        };

        /// <summary>Every airfield with runways drawn (code → name), JS object key order.</summary>
        public static List<KeyValuePair<string, string>> Fields
        {
            get
            {
                if (fields != null) return fields;
                var f = new List<KeyValuePair<string, string>>();
                if (Area.Current != null) f.AddRange(Area.Current.Fields ?? new List<KeyValuePair<string, string>>());
                else
                    for (int i = 0; i < AustinFields.GetLength(0); i++) f.Add(new KeyValuePair<string, string>(AustinFields[i, 0], AustinFields[i, 1]));
                // A JS object lists integer-like keys first, in numeric order.
                return fields = f.Where(kv => IsIndex(kv.Key)).OrderBy(kv => long.Parse(kv.Key)).Concat(f.Where(kv => !IsIndex(kv.Key))).ToList();
            }
        }

        static bool IsIndex(string k) => k.Length > 0 && k.All(ch => ch >= '0' && ch <= '9') && (k == "0" || k[0] != '0') && k.Length < 10;

        static readonly Runway[] AustinRunways =
        {
            new Runway("AUS", "18R/36L", 6141, 5920, 6227, 9655, 46),
            new Runway("AUS", "18L/36R", 8213, 7006, 8276, 9749, 46),
            new Runway("SAT", "4/22", -70146, 82484, -68461, 80520, 46),
            new Runway("SAT", "13R/31L", -71655, 80320, -69726, 82041, 46),
            new Runway("SAT", "13L/31R", -70898, 80591, -69647, 81709, 30),
            new Runway("SSF", "10/28", -71211, 102965, -69733, 103296, 30),
            new Runway("SSF", "14/32", -70350, 102631, -69640, 103667, 30),
            new Runway("EDC", "13/31", 16361, -15150, 17744, -13934, 30),
            new Runway("HYI", "8/26", -12939, 41609, -11013, 41537, 30),
            new Runway("HYI", "13/31", -12258, 41030, -11008, 42192, 30),
            new Runway("HYI", "17/35", -11073, 40513, -11014, 42102, 30),
            new Runway("BAZ", "13/31", -29620, 61205, -28240, 62625, 30),
            new Runway("BAZ", "17/35", -29011, 61825, -29031, 63460, 30),
            new Runway("SKF", "16/34", -81415, 96222, -80342, 99575, 46),
            new Runway("RND", "15L/33R", -51431, 80319, -50165, 82525, 61),
            new Runway("RND", "15R/33L", -53096, 81184, -51830, 83390, 61),
            new Runway("GTU", "11/29", 5481, -45957, 6562, -45325, 23),
            new Runway("GTU", "18/36", 6282, -46456, 6185, -44937, 30),
            new Runway("T74", "17/35", 28921, -34501, 28950, -33281, 23),
            new Runway("RYW", "15/33", -22040, -26228, -21664, -25130, 15),
            new Runway("3R9", "16/34", -24385, -10624, -24154, -9449, 21),
            new Runway("50R", "18/36", 6832, 45602, 6794, 46822, 23),
            new Runway("84R", "17/35", 55494, 25878, 55666, 27086, 23),
            new Runway("E70", "18/36", -23893, 73183, -23884, 74225, 15),
            new Runway("5C1", "17/35", -91905, 59546, -91746, 61064, 18),
            new Runway("1T7", "13/31", -66277, 50207, -65554, 50766, 12),
            new Runway("8T8", "17/35", -101846, 83441, -101846, 84351, 12),
            new Runway("CVB", "16/34", -107189, 101817, -106696, 103259, 23),
            new Runway("HDO", "04/22", -138999, 101085, -137841, 99921, 46),
            new Runway("HDO", "08/26", -139162, 100143, -138100, 100138, 23),
            new Runway("HDO", "13/31", -139153, 100398, -137960, 101591, 46),
            new Runway("HDO", "17/35", -137898, 99877, -137898, 101717, 30),
            new Runway("HDO", "17R/35L", -138989, 100254, -138989, 101241, 43),
            new Runway("23R", "17/35", -115751, 124652, -115645, 125672, 18),
            new Runway("PEZ", "16/34", -75154, 145002, -74807, 146177, 23),
        };

        public static Runway[] Runways =>
            runways ?? (runways = Area.Current != null ? Area.Current.Runways ?? Array.Empty<Runway>() : AustinRunways);

        // Distance from p to the segment a-b.
        static double ToSegment(double px, double py, double ax, double ay, double bx, double by)
        {
            double dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy,
                t = len != 0 ? Math.Max(0, Math.Min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
            return JsMath.Hypot(px - ax - t * dx, py - ay - t * dy);
        }

        static bool Crossing(double ax, double ay, double bx, double by, double cx, double cy, double dx, double dy)
        {
            double d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
                d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax),
                d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx),
                d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
            return d1 * d2 < 0 && d3 * d4 < 0;
        }

        /// <summary>The runway a point sits on (pad metres beyond its edge), or null.</summary>
        public static Runway RunwayAt(Vec2 p, double pad = 0)
        {
            foreach (var r in Runways)
                if (ToSegment(p.X, p.Y, r.X1, r.Y1, r.X2, r.Y2) <= r.Width / 2 + pad) return r;
            return null;
        }

        /// <summary>The first runway the segment a-b touches, or null.</summary>
        public static Runway Crosses(Vec2 a, Vec2 b, IReadOnlyList<Runway> strips = null)
        {
            strips = strips ?? Runways;
            double minX = Math.Min(a.X, b.X), maxX = Math.Max(a.X, b.X), minY = Math.Min(a.Y, b.Y), maxY = Math.Max(a.Y, b.Y);
            foreach (var r in strips)
            {
                double half = r.Width / 2;
                if (Math.Max(r.X1, r.X2) + half < minX || Math.Min(r.X1, r.X2) - half > maxX ||
                    Math.Max(r.Y1, r.Y2) + half < minY || Math.Min(r.Y1, r.Y2) - half > maxY)
                    continue;
                if (Crossing(a.X, a.Y, b.X, b.Y, r.X1, r.Y1, r.X2, r.Y2) ||
                    ToSegment(a.X, a.Y, r.X1, r.Y1, r.X2, r.Y2) <= half ||
                    ToSegment(b.X, b.Y, r.X1, r.Y1, r.X2, r.Y2) <= half ||
                    ToSegment(r.X1, r.Y1, a.X, a.Y, b.X, b.Y) <= half ||
                    ToSegment(r.X2, r.Y2, a.X, a.Y, b.X, b.Y) <= half)
                    return r;
            }
            return null;
        }

        /// <summary>Track in cut and cover or a deep tunnel passes under runways.</summary>
        public static bool Underground(int mode, string method) => mode >= 2 && (method == "cut" || method == "deep");

        /// <summary>How far an airport's drawn grounds reach past its runway ends and terminal.</summary>
        public const double GroundsPad = 450;

        static double Turn(Vec2 o, Vec2 a, Vec2 b) => (a.X - o.X) * (b.Y - o.Y) - (a.Y - o.Y) * (b.X - o.X);

        static List<Vec2> Hull(IEnumerable<Vec2> pts)
        {
            var p = pts.ToList();
            // JS sort is stable; so is OrderBy.
            p = p.OrderBy(v => v, Comparer<Vec2>.Create((a, b) => { double d = a.X - b.X; if (d == 0) d = a.Y - b.Y; return d < 0 ? -1 : d > 0 ? 1 : 0; })).ToList();
            var lo = new List<Vec2>();
            var hi = new List<Vec2>();
            foreach (var v in p)
            {
                while (lo.Count >= 2 && Turn(lo[lo.Count - 2], lo[lo.Count - 1], v) <= 0) lo.RemoveAt(lo.Count - 1);
                lo.Add(v);
            }
            for (int i = p.Count - 1; i >= 0; i--)
            {
                var v = p[i];
                while (hi.Count >= 2 && Turn(hi[hi.Count - 2], hi[hi.Count - 1], v) <= 0) hi.RemoveAt(hi.Count - 1);
                hi.Add(v);
            }
            var ring = lo.Take(Math.Max(0, lo.Count - 1)).ToList();
            ring.AddRange(hi.Take(Math.Max(0, hi.Count - 1)));
            return ring;
        }

        /// <summary>
        /// Each airfield's grounds, drawn around its runway ends and terminal
        /// (the runway outline only; OpenStreetMap outlines are not loaded here).
        /// </summary>
        public static Grounds[] AirportGrounds
        {
            get
            {
                if (grounds != null) return grounds;
                var codes = new List<string>();
                foreach (var r in Runways) if (!codes.Contains(r.Code)) codes.Add(r.Code);
                return grounds = codes.Select(code =>
                {
                    var ends = Runways.Where(r => r.Code == code).SelectMany(r => new[] { new Vec2(r.X1, r.Y1), new Vec2(r.X2, r.Y2) }).ToList();
                    var t = List.FirstOrDefault(a => a.Code == code)?.Terminal;
                    if (t.HasValue) ends.Add(t.Value);
                    var pts = new List<Vec2>();
                    foreach (var e in ends)
                        for (int k = 0; k < 12; k++)
                            pts.Add(new Vec2(JsMath.Round(e.X + GroundsPad * Math.Cos((k * Math.PI) / 6)),
                                JsMath.Round(e.Y + GroundsPad * Math.Sin((k * Math.PI) / 6))));
                    var ring = Hull(pts);
                    return new Grounds
                    {
                        Code = code,
                        Ring = ring.ToArray(),
                        Box = new[] { ring.Min(v => v.X), ring.Min(v => v.Y), ring.Max(v => v.X), ring.Max(v => v.Y) },
                    };
                }).ToArray();
            }
        }

        static bool Inside(Vec2[] ring, double x, double y)
        {
            bool yes = false;
            for (int i = 0, j = ring.Length - 1; i < ring.Length; j = i++)
            {
                double a = ring[i].X, b = ring[i].Y, c = ring[j].X, d = ring[j].Y;
                if ((b > y) != (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes;
            }
            return yes;
        }

        /// <summary>
        /// Moves the census cells on a passenger airport's grounds that hold jobs
        /// (and next to no homes) onto its terminal, in place. Jobs moved by code.
        /// </summary>
        public static Dictionary<string, double> GatherJobs(Vec2[] zones, IReadOnlyList<double> home, IReadOnlyList<double> work)
        {
            var moved = new Dictionary<string, double>();
            foreach (var a in List)
                foreach (var g in AirportGrounds)
                {
                    if (g.Code != a.Code) continue;
                    for (int i = 0; i < zones.Length; i++)
                    {
                        var z = zones[i];
                        if (work[i] < 10 || home[i] > 0.1 * work[i]) continue;
                        if (z.X < g.Box[0] || z.X > g.Box[2] || z.Y < g.Box[1] || z.Y > g.Box[3] || !Inside(g.Ring, z.X, z.Y)) continue;
                        zones[i] = a.Terminal;
                        moved[a.Code] = (moved.TryGetValue(a.Code, out var m) ? m : 0) + work[i];
                    }
                }
            return moved;
        }
    }
}
