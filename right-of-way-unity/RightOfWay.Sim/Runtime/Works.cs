using System;
using System.Collections.Generic;

namespace RightOfWay.Sim
{
    public sealed class Work
    {
        public int Id;
        public double Start, Months, Done;
        public bool Ready;
        public Vec2[] Points = Array.Empty<Vec2>();
    }

    public sealed class Station
    {
        public Vec2 P;
        public bool Plan;
    }

    /// <summary>Construction (works.mjs): a confirmed route is built over months or years.</summary>
    public static class Works
    {
        static readonly double[] BaseMonths = { 1, 9, 24, 30, 48 };
        static readonly double[] PerKm = { 0, 0.4, 1, 0.6, 0.3 };
        public const double Longest = 180;

        public static double Slower(string method)
        {
            switch (method)
            {
                case "surface": case "road": return 1;
                case "elevated": return 1.25;
                case "cut": return 1.5;
                case "deep": return 2;
                default: return 1;
            }
        }

        /// <summary>Months to build. method: a construction kind; pace: a mixed line's pace instead.</summary>
        public static double BuildMonths(int mode, string method, double km, double streetStops = 0, double? pace = null)
        {
            double work = mode == 1 && method == "road" && pace == null && streetStops > 0
                ? streetStops / 4
                : (mode >= 0 && mode < PerKm.Length ? PerKm[mode] : 0.4) * Math.Max(0, JsMath.Or0(km));
            double m = (mode >= 0 && mode < BaseMonths.Length ? BaseMonths[mode] : 2) + work;
            double k = mode < 2 ? 1 : pace ?? Slower(method);
            return Math.Max(1, JsMath.Round(Math.Min(Longest, m * k) * Settings.Tune.Time));
        }

        /// <summary>Share built, 0 to 1. part: how far into the current month time has run.</summary>
        public static double Progress(Work w, double month, double part = 0) =>
            w.Ready ? 1 : Math.Max(0, Math.Min(1, (month - w.Start + part) / w.Months));

        static bool Same(Vec2 a, Vec2 b) => Engine.Distance(a, b) < 1;

        /// <summary>Finishes every work whose time is up and builds its planned stations.</summary>
        public static List<Work> Advance(List<Work> works, List<Station> stations, double month)
        {
            var output = new List<Work>();
            foreach (var w in works)
                if (!w.Ready && month >= w.Done)
                {
                    w.Ready = true;
                    if (stations != null)
                        foreach (var v in stations)
                            if (v.Plan)
                                foreach (var p in w.Points)
                                    if (Same(p, v.P)) { v.Plan = false; break; }
                    output.Add(w);
                }
            return output;
        }
    }
}
