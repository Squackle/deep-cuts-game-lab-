using System;

namespace RightOfWay.Sim
{
    /// <summary>Platform upgrades and how far riders come to a stop (service-rules.mjs).</summary>
    public static class ServiceRules
    {
        public static readonly double[] Radius = { 800, 950, 1100, 2200, 3000 };

        public static string Key(Vec2 p) => JsMath.Str(p.X) + "," + JsMath.Str(p.Y);

        public static Platform At(Line line, Vec2 p)
        {
            if (line?.Platforms == null) return null;
            return line.Platforms.TryGetValue(Key(p), out var u) ? u : null;
        }

        public static double StationRadius(Line line, Vec2 p, int? mode = null)
        {
            int m = mode ?? line?.Mode ?? 0;
            var u = At(line, p);
            double r = m >= 0 && m < Radius.Length ? Radius[m] : 800;
            return r + (u != null && u.Access ? 200 : 0) + (u != null && u.Bike ? 350 : 0);
        }

        public static double TransferWait(Line line, Vec2 p, double wait, double distance) =>
            distance <= 150 && (At(line, p)?.Pulse ?? false) ? Math.Min(3, wait) : wait;

        public static bool LongFleet(Line line)
        {
            if (line.Platforms == null || line.Points.Length == 0) return false;
            foreach (var p in line.Points)
                if (!(At(line, p)?.Long ?? false)) return false;
            return true;
        }

        /// <summary>Lease and staff reserve vehicles for four hours a day.</summary>
        public static double StandbyCost(double fleet, double hourly) =>
            (Math.Ceiling(fleet / 10) * hourly * 120) / 1e6;
    }
}
