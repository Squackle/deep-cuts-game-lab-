using System;

namespace RightOfWay.Sim
{
    /// <summary>
    /// Mode tables and small helpers from engine.mjs. Distances in metres,
    /// capital in millions USD, time in minutes. Build costs follow high-wage
    /// Europe (the Nordic countries and Switzerland); see costs.md in the web game.
    /// </summary>
    public static class Engine
    {
        public struct ModeInfo
        {
            public string Name;
            public double KmH, PerKm, PerStop, Every, Hourly, Capacity;
        }

        // name, km/h including stops, $M/km, $M/stop, minutes between departures, $/vehicle hour, capacity
        public static readonly ModeInfo[] Modes =
        {
            new ModeInfo { Name = "Bus", KmH = 19, PerKm = 0.4, PerStop = 0.08, Every = 15, Hourly = 155, Capacity = 60 },
            new ModeInfo { Name = "BRT", KmH = 29, PerKm = 9, PerStop = 0.8, Every = 10, Hourly = 200, Capacity = 105 },
            new ModeInfo { Name = "Light rail", KmH = 36, PerKm = 30, PerStop = 3, Every = 10, Hourly = 550, Capacity = 380 },
            new ModeInfo { Name = "Regional", KmH = 85, PerKm = 22, PerStop = 10, Every = 30, Hourly = 970, Capacity = 600 },
            new ModeInfo { Name = "High speed", KmH = 205, PerKm = 35, PerStop = 60, Every = 60, Hourly = 2650, Capacity = 740 },
        };

        /// <summary>Running speed between stops (km/h) and minutes each stop adds.</summary>
        public static readonly (double Speed, double Dwell)[] Service =
        {
            (26, 0.6), (40, 0.7), (55, 0.75), (120, 1.5), (280, 4),
        };

        /// <summary>Changing lines: reach (m), walking pace (m/min), penalty (min), one-stop distance (m).</summary>
        public static class Change
        {
            public const double Reach = 800, Pace = 80, Penalty = 2, Apart = 25;
        }

        public static bool Walked(int mode) => mode < 3;

        public static double Distance(Vec2 a, Vec2 b) => JsMath.Hypot(a.X - b.X, a.Y - b.Y);

        /// <summary>Share of mature riders a line has `month` months in.</summary>
        public static double Adoption(Line line, double month) =>
            Goals.Ramp(month - (line.Opened ?? -1e3));
    }
}
