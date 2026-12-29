using System;
using System.Collections.Generic;

namespace RightOfWay.Sim
{
    // Fields engine.mjs forecast() reads or writes (Forecast.cs).

    public sealed partial class LineStats
    {
        /// <summary>Riders who board this line as part of a trip with a change.</summary>
        public double Transfers;
        /// <summary>Air passengers riding (rounded after crowding), or null when none.</summary>
        public double? Air;
        /// <summary>Each service hour's fill of the busiest direction (rush.mjs crowd).</summary>
        public double[] Rush;
        public double Breakdowns;
        /// <summary>$M a month clearing and repairing breakdowns (counted in ops).</summary>
        public double Repairs;
        /// <summary>Working value: fare not charged again on a change. The web game deletes it (and Extra) once revenue is worked out; the port sets both to 0.</summary>
        public double Discount;

        /// <summary>A shallow copy, as the web game's { ...q } spread.</summary>
        public LineStats Copy() => (LineStats)MemberwiseClone();
    }

    public sealed partial class Line
    {
        /// <summary>Rail-only scenarios: riders may reach stops by an implied feeder bus (engine.mjs feeders).</summary>
        public bool Feeders;
    }

    public sealed partial class Platform
    {
        /// <summary>Paid links from the platform onto the street (bridges or tunnels), or null.</summary>
        public List<Crossing> Crossings;
    }

    public sealed partial class Site
    {
        /// <summary>A garage's $ a car (lot.fee).</summary>
        public double Fee;
        /// <summary>A garage that leases permits to nearby workplaces (lot.shared).</summary>
        public bool Shared;
    }

    /// <summary>An employer's campus that picked a site by the stations (growth.mjs campuses).</summary>
    public sealed class Campus
    {
        public Vec2 P;
        public double Jobs, Opens;
    }

    /// <summary>Who rides besides commuters, per zone (trips.bin, engine.mjs decodeTrips). Float32 as the web game keeps them.</summary>
    public sealed class TripSurvey
    {
        /// <summary>Workers with no car at home; households with no car; errand rate; how much the zone's jobs draw errands.</summary>
        public float[] NoCar, Homes, Rate, Draw;
    }

    /// <summary>census() links in packed form: zone a's [work, count] pairs are To/Count[Start[a] .. Start[a + 1]).</summary>
    public sealed class PackedLinks
    {
        public int[] Start;
        public int[] To;
        public double[] Count;
    }

    // What census() adds to the region: links, totals, the trip survey and the street graph.
    public sealed partial class RegionData
    {
        /// <summary>Zone a's home–work links: To/Count[LinkStart[a] .. LinkStart[a + 1]), in commutes.bin order.</summary>
        public int[] LinkStart = Array.Empty<int>();
        public int[] LinkTo = Array.Empty<int>();
        public double[] LinkCount = Array.Empty<double>();
        /// <summary>All commuters.</summary>
        public double Total;
        public TripSurvey Trips;
        /// <summary>Workers with no car at home, summed over the region.</summary>
        public double NoCarWorkers;
        /// <summary>The walkable streets (walk.mjs), or null to reach stops in a straight line.</summary>
        public WalkGraph Walk;

        public PackedLinks Packed => new PackedLinks { Start = LinkStart, To = LinkTo, Count = LinkCount };

        // Caches the web game keeps in WeakMaps keyed by the zone list or the data.
        internal Dictionary<long, int[]> Grid;
        internal Forecasts.Districts District;
        internal Forecasts.Catchment[] Catchments;
        internal readonly Dictionary<int, Forecasts.Pull> Pulls = new Dictionary<int, Forecasts.Pull>();
        internal readonly Queue<int> PullOrder = new Queue<int>();
        internal readonly Dictionary<string, (double Home, double Work)> Around = new Dictionary<string, (double, double)>();
    }

    /// <summary>
    /// The parts of a save a forecast reads (engine.mjs forecast state). A snapshot:
    /// the main thread should not change it while a forecast runs.
    /// </summary>
    public sealed class ForecastState
    {
        public IReadOnlyList<Line> Lines = Array.Empty<Line>();
        public IReadOnlyList<Site> Sites = Array.Empty<Site>();
        /// <summary>Districts bought (tile keys "x,y"), for quote.</summary>
        public IReadOnlyList<string> Owned = Array.Empty<string>();
        public double Month;
        /// <summary>Service cut a quarter after three months below zero.</summary>
        public bool Cut;
        /// <summary>A property manager takes 6% of rents.</summary>
        public bool Manager;
        /// <summary>Nothing wears out.</summary>
        public bool Sandbox;
        /// <summary>Full monthly forecast: station numbers and the commute report.</summary>
        public bool Detail;
        /// <summary>Last forecast's traffic: share of each district's commuters still driving.</summary>
        public IReadOnlyDictionary<string, double> Traffic;
        public double Debt, Cash, Levy, Overhead;
        /// <summary>growth.won: [x, y, total, last year's gain, jobs within 30 min].</summary>
        public IReadOnlyList<double[]> Won;
        public IReadOnlyList<Campus> Campuses;
    }

    /// <summary>Air passengers for one airport.</summary>
    public sealed class AirportRiders
    {
        public string Code;
        public double Trips, Riders;
    }

    /// <summary>One station (stops at one spot on any line) in a detailed forecast.</summary>
    public sealed class StationLoad
    {
        public Vec2 P;
        public List<int> Lines = new List<int>();
        public double On, Off, Change, Walk, Full;
        public double Wait = double.PositiveInfinity;
    }

    /// <summary>market.mjs fullness(): a station area's room and use, rounded for the map.</summary>
    public sealed class AreaFill
    {
        public Vec2 P;
        public double Room, Built, Pipeline, Fill, Riders, Home, Work, Homes, Jobs, Won, Gain, Reach;
    }

    public sealed class CommuteReport
    {
        /// <summary>Share of commute trips that switched from driving.</summary>
        public double Share;
        /// <summary>Car km taken off the roads a day.</summary>
        public double Km;
        /// <summary>Share of car-less workers' trips transit now serves, or null without the survey.</summary>
        public double? Without;
    }

    /// <summary>What engine.mjs forecast() returns.</summary>
    public sealed class ForecastResult
    {
        public LineStats[] Stats;
        /// <summary>Boardings a weekday (a trip with a change counts twice).</summary>
        public double Rides;
        public double Trips, Settled, Cars;
        public CommuteReport Commute;
        /// <summary>District → share of its commuters still driving (only below 0.999), in district order.</summary>
        public Dictionary<string, double> Traffic;
        public float[] ZoneTrips;
        /// <summary>[from x, from y, to x, to y, riders], busiest first.</summary>
        public List<double[]> Walks;
        public List<StationLoad> Stations;
        public List<AirportRiders> Airports;
        public double Farebox, Ops, Rent, Upkeep, Tax;
        public SiteMarket[] Markets;
        public List<AreaFill> Areas;
        public double Market;
        public double Grant, Build, Interest, Fee;
        public List<Operations.Lot> Lots;
        public double ParkingNet, Freight, Levy, Overhead, Net;

        /// <summary>The month's results settle() books.</summary>
        public MonthResults ToMonth() => new MonthResults { Net = Net, Interest = Interest, Build = Build, Stats = Stats };
    }
}
