using System;
using System.Collections.Generic;

namespace RightOfWay.Sim
{
    /// <summary>
    /// operations.mjs parking(): park &amp; ride garages fill from the nearest good
    /// stop, and shared garages lease permits to nearby workplaces.
    /// </summary>
    public static class Operations
    {
        /// <summary>One garage's month (operations.mjs lots map values).</summary>
        public sealed class Lot
        {
            public Site Site;
            /// <summary>Index of the line it feeds and the stop on it, or −1.</summary>
            public int Line = -1, Stop = -1;
            public double Cars, Permits;
            /// <summary>$M a month after upkeep.</summary>
            public double Net;
        }

        sealed class Tenant { public Vec2 P; public double Left; }

        /// <summary>
        /// Each open garage (site.spaces) in sites order. Adds 2 rides a car to the
        /// line's stats (rides and park). fee: the lot's $ a car (lot.fee);
        /// shared: whether it leases permits (lot.shared). Site has no such
        /// fields yet, so the caller supplies them.
        /// </summary>
        public static List<Lot> Parking(IReadOnlyList<Site> sites, IReadOnlyList<Line> lines, IReadOnlyList<LineStats> stats,
            Func<Site, double> fee = null, Func<Site, bool> shared = null)
        {
            var lots = new List<Lot>();
            List<Tenant> tenants = null;
            foreach (var lot in sites)
            {
                if (!JsMath.Truthy(lot.Spaces) || lot.Phase != "open") continue;
                var lp = lot.P.Value;
                double lotFee = fee == null ? 0 : JsMath.Or0(fee(lot));
                double permits = 0;
                if (shared != null && shared(lot))
                {
                    if (tenants == null)
                    {
                        tenants = new List<Tenant>();
                        foreach (var v in sites)
                            if (v.Phase == "open" && v.Jobs > 0)
                                tenants.Add(new Tenant { P = v.P.Value, Left = Math.Floor(v.Jobs * (v.Occupancy ?? 1) / 5) });
                    }
                    double allowance = Math.Floor(lot.Spaces / 3);
                    foreach (var employer in tenants)
                    {
                        if (permits == allowance) break;
                        if (!JsMath.Truthy(employer.Left) || JsMath.Hypot(lp.X - employer.P.X, lp.Y - employer.P.Y) > 400) continue;
                        double n = Math.Min(allowance - permits, employer.Left);
                        permits += n;
                        employer.Left -= n;
                    }
                }
                double best = 0;
                int line = -1, stop = -1;
                for (int i = 0; i < lines.Count; i++)
                {
                    var l = lines[i];
                    for (int k = 0; k < l.Points.Length; k++)
                    {
                        double d = JsMath.Hypot(l.Points[k].X - lp.X, l.Points[k].Y - lp.Y);
                        if (d > 900) continue;
                        double share = (1840.0 / 12192) * Math.Exp((250 - d) / 650 - (l.Fare - 1.25) * 0.11 - lotFee * 0.14);
                        if (share > best)
                        {
                            best = share;
                            line = i;
                            stop = k;
                        }
                    }
                }
                double cars = 0;
                if (line >= 0)
                {
                    var r = stats[line];
                    cars = Math.Max(0, Math.Min(Math.Min(JsMath.Round(best * (lot.Spaces - permits)), lot.Spaces - permits),
                        Math.Floor((r.Limit - r.Rides) / 2)));
                    r.Rides += 2 * cars;
                    r.Park = JsMath.Or0(r.Park) + 2 * cars;
                }
                lots.Add(new Lot
                {
                    Site = lot, Line = line, Stop = stop, Cars = cars, Permits = permits,
                    Net = (cars * lotFee * 22 + permits * 60 - lot.Spaces * 6) / 1e6,
                });
            }
            return lots;
        }
    }
}
