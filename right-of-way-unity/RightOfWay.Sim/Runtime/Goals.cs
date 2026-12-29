using System;

namespace RightOfWay.Sim
{
    public static class Goals
    {
        /// <summary>
        /// Share of a line's mature ridership it carries `age` months after opening:
        /// 40% on day one, ~87% after a year, ~97% after two.
        /// </summary>
        public static double Ramp(double age) =>
            !double.IsNaN(age) && !double.IsInfinity(age) && age >= 0 ? 1 - 0.6 * Math.Exp(-age / 8) : 1;
        public const double RampMonths = 30;
    }
}
