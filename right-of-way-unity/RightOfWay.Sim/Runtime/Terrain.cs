using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Runtime.CompilerServices;

namespace RightOfWay.Sim
{
    /// <summary>What the ground adds to a stretch (terrain.mjs works): $M and km.</summary>
    public sealed class GroundWorks
    {
        public double Cost, Viaduct, Tunnel, Fill, Cut;
    }

    /// <summary>One sample of a fitted profile: the point, how far along, ground and track height (m).</summary>
    public readonly struct ProfilePoint
    {
        public readonly double X, Y, Along, Ground, Track;
        public ProfilePoint(double x, double y, double along, double ground, double track)
        { X = x; Y = y; Along = along; Ground = ground; Track = track; }
    }

    /// <summary>
    /// terrain.mjs: ground height every 250 m and what it means for track.
    ///
    /// Map data: elevation.z.bin is a gzipped Int16 little-endian array of
    /// decimetres, w × h cells, rows north to south (row j is y0 + j·cell),
    /// built by region.py. Its meta [x0, y0, cell, w, h] is region.mjs
    /// region.terrain (also in an area's region). Load with
    /// SetTerrain(meta, HeightsFromGzip(bytes)). Without it the ground is flat.
    /// </summary>
    public static class Terrain
    {
        sealed class Grid
        {
            public double X0, Y0, Cell;
            public int W, H;
            public short[] V;
        }

        static Grid grid;
        static ConditionalWeakTable<Vec2[], Dictionary<string, GroundWorks>> cache = new ConditionalWeakTable<Vec2[], Dictionary<string, GroundWorks>>();

        /// <summary>meta: [x0, y0, cell, w, h]; heights: decimetres. Either null clears it.</summary>
        public static void SetTerrain(double[] meta, short[] heights)
        {
            grid = meta != null && heights != null
                ? new Grid { X0 = meta[0], Y0 = meta[1], Cell = meta[2], W = (int)meta[3], H = (int)meta[4], V = heights }
                : null;
            cache = new ConditionalWeakTable<Vec2[], Dictionary<string, GroundWorks>>();
        }

        public static bool HasTerrain() => grid != null;

        /// <summary>Little-endian Int16 bytes (elevation.z.bin once gunzipped) as heights.</summary>
        public static short[] HeightsFromBytes(byte[] bytes)
        {
            var v = new short[bytes.Length / 2];
            for (int i = 0; i < v.Length; i++) v[i] = (short)(bytes[2 * i] | (bytes[2 * i + 1] << 8));
            return v;
        }

        /// <summary>elevation.z.bin as shipped (gzip) to heights.</summary>
        public static short[] HeightsFromGzip(byte[] gz)
        {
            using var src = new GZipStream(new MemoryStream(gz), CompressionMode.Decompress);
            using var dst = new MemoryStream();
            src.CopyTo(dst);
            return HeightsFromBytes(dst.ToArray());
        }

        /// <summary>Ground height in metres at a point (bilinear), 0 off the map or with none.</summary>
        public static double Ground(double x, double y)
        {
            var g = grid;
            if (g == null) return 0;
            int w = g.W, h = g.H;
            double fx = (x - g.X0) / g.Cell,
                fy = (y - g.Y0) / g.Cell,
                i = Math.Max(0, Math.Min(w - 2, Math.Floor(fx))),
                j = Math.Max(0, Math.Min(h - 2, Math.Floor(fy))),
                u = Math.Max(0, Math.Min(1, fx - i)),
                t = Math.Max(0, Math.Min(1, fy - j));
            int k = (int)j * w + (int)i;
            var v = g.V;
            return ((v[k] * (1 - u) + v[k + 1] * u) * (1 - t) + (v[k + w] * (1 - u) + v[k + w + 1] * u) * t) / 10;
        }

        /// <summary>Steepest sustained grade by mode (depth.mjs rampGrades).</summary>
        public static double[] Grades => Depth.RampGrades;

        /// <summary>Earthworks: $ per m³ and the formation's width (m) and side slope.</summary>
        public static class Earth
        {
            public const double Fill = 18, Cut = 26, Width = 14, Slope = 1.5;
        }

        /// <summary>Fill above this height becomes a viaduct, a cut deeper than this a tunnel.</summary>
        public static class Limits
        {
            public const double Fill = 12, Cut = 15;
        }

        const double STEP = 50;

        struct Sample { public double X, Y, Along; }

        // Samples every 50 m along a path.
        static List<Sample> Samples(Vec2[] path)
        {
            var out_ = new List<Sample>();
            double along = 0;
            for (int i = 1; i < path.Length; i++)
            {
                double ax = path[i - 1].X, ay = path[i - 1].Y, bx = path[i].X, by = path[i].Y,
                    d = JsMath.Hypot(bx - ax, by - ay);
                int n = (int)Math.Max(1, Math.Ceiling(d / STEP));
                for (int k = i == 1 ? 0 : 1; k <= n; k++)
                    out_.Add(new Sample { X = ax + ((bx - ax) * k) / n, Y = ay + ((by - ay) * k) / n, Along = along + (d * k) / n });
                along += d;
            }
            return out_;
        }

        /// <summary>The track's own profile along path at grade g, as near the ground (plus offset) as the grade allows.</summary>
        public static ProfilePoint[] Fit(Vec2[] path, double g, double offset = 0)
        {
            var pts = Samples(path);
            int n = pts.Count;
            var want = new double[n];
            for (int i = 0; i < n; i++) want[i] = Ground(pts[i].X, pts[i].Y) + offset;
            var up = (double[])want.Clone();
            var down = (double[])want.Clone();
            for (int i = 1; i < n; i++)
            {
                double ds = pts[i].Along - pts[i - 1].Along;
                up[i] = Math.Max(up[i], up[i - 1] - g * ds);
                down[i] = Math.Min(down[i], down[i - 1] + g * ds);
            }
            for (int i = n - 2; i >= 0; i--)
            {
                double ds = pts[i + 1].Along - pts[i].Along;
                up[i] = Math.Max(up[i], up[i + 1] - g * ds);
                down[i] = Math.Min(down[i], down[i + 1] + g * ds);
            }
            var res = new ProfilePoint[n];
            for (int i = 0; i < n; i++) res[i] = new ProfilePoint(pts[i].X, pts[i].Y, pts[i].Along, want[i] - offset, (up[i] + down[i]) / 2);
            return res;
        }

        /// <summary>
        /// What the ground adds to a stretch built as kind, $M, beyond the flat-ground
        /// rate: fill and cuts by volume, viaducts and tunnels past the limits, taller
        /// piers. elevatedRate, deepRate: guideway $M/km. Cached per path array and
        /// (kind, mode, offset), not by rates, as in the web game. The cached object is
        /// shared: read it, don't change it.
        /// </summary>
        public static GroundWorks Works(Vec2[] path, string kind, int mode, double elevatedRate, double deepRate, double? offset = null)
        {
            double off = offset ?? (kind == "elevated" ? 8 : 0);
            if (grid == null || mode < 2 || path == null || path.Length < 2 || (kind != "surface" && kind != "elevated")) return new GroundWorks();
            string key = kind + mode + ":" + JsMath.Str(off);
            var byKind = cache.GetOrCreateValue(path);
            lock (byKind)
                if (byKind.TryGetValue(key, out var hit)) return hit;
            var prof = Fit(path, Grades[mode], off);
            var o = new GroundWorks();
            const double fill = Earth.Fill, cut = Earth.Cut, width = Earth.Width, slope = Earth.Slope;
            for (int i = 1; i < prof.Length; i++)
            {
                double km = (prof[i].Along - prof[i - 1].Along) / 1000,
                    e = (prof[i].Track + prof[i - 1].Track) / 2 - (prof[i].Ground + prof[i - 1].Ground) / 2;
                if (kind == "elevated")
                {
                    if (e > 8) o.Cost += km * elevatedRate * 0.03 * (e - 8);
                    else if (e < 3) o.Cost += km * 1000 * (width * (3 - e)) * fill * 1e-6;
                    if (e < -Limits.Cut) { o.Tunnel += km; o.Cost += km * deepRate; }
                    continue;
                }
                if (e > Limits.Fill) { o.Viaduct += km; o.Cost += km * elevatedRate * (1 + 0.03 * Math.Max(0, e - 8)); }
                else if (e > 0.5) { o.Fill += km; o.Cost += km * 1000 * (width * e + slope * e * e) * fill * 1e-6; }
                else if (e < -Limits.Cut) { o.Tunnel += km; o.Cost += km * deepRate; }
                else if (e < -0.5) { o.Cut += km; o.Cost += km * 1000 * (width * -e + slope * e * e) * cut * 1e-6; }
            }
            lock (byKind)
            {
                if (byKind.TryGetValue(key, out var raced)) return raced;
                byKind[key] = o;
            }
            return o;
        }

        /// <summary>Steepest the ground makes a stretch between two stations at one level: rise over run.</summary>
        public static double Steepest(Vec2[] path)
        {
            if (grid == null || path == null || path.Length < 2) return 0;
            var pts = Samples(path);
            double first = Ground(pts[0].X, pts[0].Y), last = Ground(pts[pts.Count - 1].X, pts[pts.Count - 1].Y),
                span = pts[pts.Count - 1].Along;
            if (!JsMath.Truthy(span)) span = 1;
            return Math.Abs(last - first) / span;
        }
    }
}
