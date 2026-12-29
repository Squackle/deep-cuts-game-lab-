using System.Collections.Generic;

namespace RightOfWay.Sim
{
    /// <summary>
    /// What engine.mjs quote() works out for a line (cost, times, running
    /// costs), carried into the forecast's stats. Shared by Engine.Quote and
    /// Engine.Forecast: add fields here, don't redeclare them elsewhere.
    /// </summary>
    public sealed partial class LineStats
    {
        public double Km, Highway, Rate, Station, Rights, Locked, Old, Saved, Spare, Freight;
        public double Portals, Earth, Viaduct, Bored, Cost, Us, Eu, Capacity, Curves;
        /// <summary>Fleet condition, 1 = like new (null before aging).</summary>
        public double? Condition;
        public List<LevelChange> Levels = new List<LevelChange>();
        public List<Ramp> Steep = new List<Ramp>();
    }
}
