using System;
using System.Globalization;

namespace RightOfWay.Sim
{
    /// <summary>
    /// The few places where JavaScript arithmetic differs from .NET's. The web
    /// game is the reference, so the port rounds and measures the way V8 does.
    /// </summary>
    public static class JsMath
    {
        /// <summary>JavaScript Math.round: halves go up (2.5 → 3, −2.5 → −2).</summary>
        public static double Round(double x)
        {
            if (double.IsNaN(x) || double.IsInfinity(x)) return x;
            return Math.Floor(x + 0.5);
        }

        /// <summary>V8's Math.hypot for two values (scaled Kahan sum), bit for bit.</summary>
        public static double Hypot(double a, double b)
        {
            a = Math.Abs(a);
            b = Math.Abs(b);
            if (double.IsInfinity(a) || double.IsInfinity(b)) return double.PositiveInfinity;
            if (double.IsNaN(a) || double.IsNaN(b)) return double.NaN;
            double max = Math.Max(a, b);
            if (max == 0) return 0;
            double sum = 0, compensation = 0;
            double n = a / max, summand = n * n - compensation, preliminary = sum + summand;
            compensation = (preliminary - sum) - summand;
            sum = preliminary;
            n = b / max;
            summand = n * n - compensation;
            preliminary = sum + summand;
            sum = preliminary;
            return Math.Sqrt(sum) * max;
        }

        public static double Hypot(Vec2 a, Vec2 b) => Hypot(a.X - b.X, a.Y - b.Y);

        /// <summary>JavaScript's String(n) for the numbers the game keys on (map metres).</summary>
        public static string Str(double n)
        {
            if (n == 0) return "0";
            if (n == Math.Floor(n) && Math.Abs(n) < 1e21)
                return n.ToString("0", CultureInfo.InvariantCulture);
            return n.ToString("R", CultureInfo.InvariantCulture);
        }

        public static double Clamp(double n, double lo, double hi) => Math.Min(hi, Math.Max(lo, n));

        /// <summary>JavaScript truthiness of a number (0 and NaN are false).</summary>
        public static bool Truthy(double n) => n != 0 && !double.IsNaN(n);
        public static bool Truthy(double? n) => n.HasValue && Truthy(n.Value);
        /// <summary>n || 0</summary>
        public static double Or0(double? n) => n.HasValue && !double.IsNaN(n.Value) ? n.Value : 0;
    }
}
