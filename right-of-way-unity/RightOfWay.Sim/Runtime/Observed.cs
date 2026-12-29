using System;
using System.Collections.Generic;

namespace RightOfWay.Sim
{
    /// <summary>observed.mjs: real lines run on their agency's reported accounts until changed.</summary>
    public static class Observed
    {
        /// <summary>Spread an agency's reported revenue hours over its routes by fleet share.</summary>
        public static void Timetable(IList<Line> lines, AgencyAccounts accounts, IList<double> fleet)
        {
            double total = 0;
            for (int i = 0; i < fleet.Count; i++) total += fleet[i];
            for (int i = 0; i < lines.Count; i++)
            {
                var line = lines[i];
                line.Observed = new ObservedAccounts
                {
                    Hours = (accounts.Hours * fleet[i]) / total / 12,
                    Hourly = accounts.Hour * (309.698 / 300.42),
                    Collected = accounts.Fares / accounts.Boardings / line.Fare,
                    AnnualBoardings = accounts.Boardings,
                    Every = line.Every,
                    Stops = line.Points.Length,
                };
            }
        }

        /// <summary>All-in cost of a real US project, $M, or null to use the ordinary price book.</summary>
        public static double? HistoricalCost(Line line, double km, double fleet)
        {
            if (!JsMath.Truthy(line.Vintage) || !line.Real) return null;
            if (line.Mode == 1 && line.Method == "road" && JsMath.Truthy(line.Buses))
            {
                double street = (km * 0.41) / 1.609344 + line.Buses.Value * 0.59;
                return (street * 337.196) / 235.288 + (JsMath.Or0(line.Terminals) * 9.948836 * 337.196) / 227.842;
            }
            if (line.Mode == 3 && line.ExistingTrack)
                return km * 0.805 + line.Points.Length * 3.33 + fleet * 9 * 1.3;
            if (line.Mode == 2 && line.Method == "surface")
                return km * (45.04 + 0.736 * (Math.Max(1986, Math.Min(line.Vintage.Value, 2013)) - 2000));
            return null;
        }

        /// <summary>The accounts while they still describe the line: same stops and timetable.</summary>
        public static ObservedAccounts ObservedFor(Line line)
        {
            var o = line.Observed;
            if (o == null || !line.Kept) return null;
            if (o.Every.HasValue && !(line.Every.HasValue && line.Every.Value == o.Every.Value)) return null;
            if (o.Stops.HasValue && o.Stops.Value != line.Points.Length) return null;
            return o;
        }

        /// <summary>Freeze each agency mode's fare yield against the opening forecast's riders.</summary>
        public static void AnchorReceipts(IList<Line> lines, IList<LineStats> stats)
        {
            string Group(Line l) => l.Mode < 2 ? "bus" : l.Mode.ToString();
            var totals = new Dictionary<string, double>();
            for (int i = 0; i < lines.Count; i++)
            {
                var l = lines[i];
                if (!JsMath.Truthy(ObservedFor(l)?.AnnualBoardings)) continue;
                var k = Group(l);
                totals[k] = (totals.TryGetValue(k, out var v) ? JsMath.Or0(v) : 0) + stats[i].Rides;
            }
            foreach (var l in lines)
            {
                var o = ObservedFor(l);
                if (o == null || !JsMath.Truthy(o.AnnualBoardings)) continue;
                double model = totals[Group(l)] * 22 * 12, annual = o.AnnualBoardings.Value;
                if (model > annual) o.Collected = Math.Min(1, o.Collected * annual / model);
                else o.Collected = Math.Min(1, o.Collected);
                o.AnnualBoardings = null;
            }
        }
    }
}
