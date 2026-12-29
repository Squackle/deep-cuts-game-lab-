namespace RightOfWay.Sim
{
    /// <summary>
    /// Player settings from the main menu (settings.mjs). "Real" is the default.
    /// The game sets them once when a city starts; the simulation thread only
    /// reads them.
    /// </summary>
    public sealed class Tune
    {
        public double Cost = 1, Cash = 850, Riders = 1, Grants = 1, Time = 1;
        public string Prices = "eu";

        public static Tune Real => new Tune();
        public static Tune Easy => new Tune { Cost = 0.75, Cash = 1200, Riders = 1.25, Grants = 1.5, Time = 0.5 };
        public static Tune Hard => new Tune { Cost = 1, Prices = "us", Cash = 600, Riders = 0.8, Grants = 0.5, Time = 1.5 };
    }

    public static class Settings
    {
        /// <summary>The settings the engine reads right now.</summary>
        public static Tune Tune = new Tune();
    }
}
