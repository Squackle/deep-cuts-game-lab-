using System.Collections.Generic;

namespace RightOfWay.Sim
{
    /// <summary>
    /// A leg's own design, keyed by its two stations (depth.mjs putDesign): a
    /// rail leg's height for its kind, or the km of a bus leg on a motorway.
    /// </summary>
    public sealed class LegDesign
    {
        public string Kind;
        public double? Height;
        public double? Highway;
    }

    /// <summary>A real line's reported accounts (observed.mjs timetable).</summary>
    public sealed class ObservedAccounts
    {
        public double Hours, Hourly, Collected;
        /// <summary>Cleared by anchorReceipts once the yield is frozen.</summary>
        public double? AnnualBoardings;
        public double? Every, Stops;
    }

    /// <summary>An agency's annual NTD accounts for one mode group (scenario.mjs).</summary>
    public sealed class AgencyAccounts
    {
        public double Boardings, Fares, Hours, Hour;
    }

    // Fields depth, renewal and observed read from a saved line.
    public sealed partial class Line
    {
        /// <summary>Construction per leg (depth.mjs), null when every leg is built as Method.</summary>
        public string[] Kinds;
        /// <summary>"surface", "elevated", "cut", "deep" or "road".</summary>
        public string Method;
        /// <summary>depth.mjs designKey → design.</summary>
        public Dictionary<string, LegDesign> Design;
        /// <summary>Month last renewed (renewal.mjs).</summary>
        public double? Renewed;
        public bool Worn;
        /// <summary>Opening year of a real project (observed.mjs historicalCost).</summary>
        public double? Vintage;
        public double? Buses, Terminals;
        public bool ExistingTrack;
        public ObservedAccounts Observed;
    }
}
