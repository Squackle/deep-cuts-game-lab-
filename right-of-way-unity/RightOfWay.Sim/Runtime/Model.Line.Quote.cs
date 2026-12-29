namespace RightOfWay.Sim
{
    // Fields quote() reads from a saved line.
    public sealed partial class Line
    {
        /// <summary>The player stopped night freight on this line (game.mjs freight button).</summary>
        public bool NoFreight;
        /// <summary>Reserve vehicles on standby (service.mjs), paid every month.</summary>
        public bool ReserveFleet;
    }
}
