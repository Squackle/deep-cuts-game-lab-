using System;
using System.Collections.Generic;

namespace RightOfWay.Sim
{
    /// <summary>A map point in metres (x east, y north of downtown Austin).</summary>
    public readonly struct Vec2 : IEquatable<Vec2>
    {
        public readonly double X, Y;
        public Vec2(double x, double y) { X = x; Y = y; }
        public bool Equals(Vec2 o) => X.Equals(o.X) && Y.Equals(o.Y);
        public override bool Equals(object obj) => obj is Vec2 v && Equals(v);
        public override int GetHashCode() => X.GetHashCode() * 397 ^ Y.GetHashCode();
        public override string ToString() => JsMath.Str(X) + "," + JsMath.Str(Y);
    }

    /// <summary>Upgrades bought at one platform (service-rules.mjs).</summary>
    public sealed partial class Platform
    {
        public bool Long, Access, Bike, Level, Pulse;
    }

    /// <summary>Vehicles added last month, judged this month (fleet.mjs adjust).</summary>
    public sealed class Trial
    {
        public double From, To, Cycle, Net, Rides;
    }

    /// <summary>
    /// One line as the save holds it. Optional fields are nullable where the web
    /// game tells "missing" apart from 0.
    /// </summary>
    public sealed partial class Line
    {
        public int Id;
        public int Mode;
        public Vec2[] Points = Array.Empty<Vec2>();
        public Vec2[][] Legs;
        public double Fare;
        public string FareKind;
        public double? PerKm, PerZone;
        public double OffPeak;
        public string Pass;
        public double? Every;
        public bool Real, Kept;
        public double Cost, Granted;
        public double? Opened;
        public double Late;
        public double? Hold;
        public Trial Trial;
        public Dictionary<string, Platform> Platforms;
    }

    /// <summary>A line's numbers from the last forecast (engine.mjs forecast stats).</summary>
    public sealed partial class LineStats
    {
        public double[] Times = Array.Empty<double>();
        public double Rides, Revenue;
        public double? Expense;
        public double? Every;
        public double Cycle, Limit;
        public double? Demand;
        public double Top, Market;
        public double? Potential;
        public double Intercity, Extra, Night, Late, Fleet;
        public double Grant, Build, Recovery;
    }

    /// <summary>A month's results that settle() books.</summary>
    public sealed class MonthResults
    {
        public double Net, Interest, Build;
        public LineStats[] Stats = Array.Empty<LineStats>();
    }

    /// <summary>The parts of a save the money and fleet rules touch.</summary>
    public sealed partial class GameState
    {
        public double Cash, Debt, Month;
        public int Red;
        public bool Cut, Warned;
        public List<Line> Lines = new List<Line>();
    }

    /// <summary>The homes, jobs and riders a region has, zone by zone.</summary>
    public sealed partial class RegionData
    {
        public Vec2[] Zones = Array.Empty<Vec2>();
        public double[] Home = Array.Empty<double>();
        public double[] Work = Array.Empty<double>();
        internal readonly Dictionary<(double, double, double), double> Mass = new Dictionary<(double, double, double), double>();
    }
}
