using System;

namespace RightOfWay.Sim
{
    /// <summary>What wear does to a line this month (renewal.mjs lineWear).</summary>
    public readonly struct LineWear
    {
        public readonly double Condition, Cost, Slow;
        public LineWear(double condition, double cost, double slow) { Condition = condition; Cost = cost; Slow = slow; }
    }

    /// <summary>renewal.mjs: lines run like new for some years, then wear until renewed.</summary>
    public static class Renewal
    {
        /// <summary>Years like new, by mode.</summary>
        public static readonly double[] Life = { 12, 15, 25, 30, 25 };
        /// <summary>Condition lost a year after that.</summary>
        public const double Wear = 0.04;
        /// <summary>Lowest condition.</summary>
        public const double Worn = 0.5;
        /// <summary>A full renewal's share of today's build cost, by mode.</summary>
        public static readonly double[] Share = { 0.85, 0.6, 0.5, 0.5, 0.5 };
        /// <summary>Running costs up to this much higher, and trips this much slower, when fully worn.</summary>
        public const double CostRise = 0.6, SlowRise = 0.2;

        /// <summary>Month the line's clock started.</summary>
        public static double Since(Line l, double month = 0) => l.Renewed ?? l.Opened ?? month;

        /// <summary>1 while like new, then down 4% a year to 50%.</summary>
        public static double LineCondition(Line l, double month = 0)
        {
            double years = (month - Since(l, month)) / 12 - Life[l.Mode];
            return years <= 0 ? 1 : Math.Max(Worn, 1 - Wear * years);
        }

        /// <summary>What wear does to a line this month. off: the sandbox, where nothing ages.</summary>
        public static LineWear LineWear(Line l, double month = 0, bool off = false)
        {
            double c = off ? 1 : LineCondition(l, month),
                w = (1 - c) / (1 - Worn);
            return new LineWear(c, 1 + CostRise * w, 1 + SlowRise * w);
        }

        /// <summary>Cost to renew: the share of the line's life used. cost, rights: the line's quote (null when missing).</summary>
        public static double RenewCost(Line l, double? cost, double? rights, double month = 0)
        {
            double years = (month - Since(l, month)) / 12,
                used = Math.Min(1, Math.Max(0, years / Life[l.Mode])),
                value = Math.Max(0, JsMath.Or0(cost) - 2 * JsMath.Or0(rights));
            return Share[l.Mode] * value * used;
        }

        public static void Renew(Line l, double month = 0)
        {
            l.Renewed = month;
            l.Worn = false;
        }
    }
}
