using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using RightOfWay.Sim;
using Xunit;
using Xunit.Abstractions;

namespace RightOfWay.Sim.Tests
{
    public class ThreadingTests
    {
        readonly ITestOutputHelper log;
        public ThreadingTests(ITestOutputHelper log) => this.log = log;

        static (IReadOnlyList<Line> Lines, IReadOnlyList<LineStats> Stats) Grid(int size)
        {
            var g = Network.Input.TestGrid(size);
            return (g.Lines, g.Stats);
        }

        [Fact]
        public void Routing_on_every_core_matches_one_core_exactly()
        {
            var (lines, stats) = Grid(24);
            var sw = Stopwatch.StartNew();
            var one = Network.Build(lines, stats, null, 1);
            double t1 = sw.Elapsed.TotalMilliseconds;
            sw.Restart();
            var all = Network.Build(lines, stats);
            double tn = sw.Elapsed.TotalMilliseconds;
            Assert.Equal(one.Time, all.Time);
            Assert.Equal(one.Ride, all.Ride);
            Assert.Equal(one.From, all.From);
            log.WriteLine($"{one.N} stops: one core {t1:F0} ms, {Environment.ProcessorCount} cores {tn:F0} ms");
        }

        [Fact]
        public void Simulation_thread_keeps_only_the_newest_request()
        {
            int runs = 0;
            using var sim = new SimulationThread<int, string>(n =>
            {
                Interlocked.Increment(ref runs);
                Thread.Sleep(30);
                return "result " + n;
            });
            long last = 0;
            for (int i = 1; i <= 20; i++) last = sim.Post(i);
            var r = sim.WaitFor(last, 5000);
            Assert.Equal("result 20", r);
            Assert.True(runs < 20, $"stale requests were dropped ({runs} of 20 ran)");
            Assert.True(sim.TryGetLatest(out var got, out var id));
            Assert.Equal(last, id);
            Assert.Equal("result 20", got);
        }

        [Fact]
        public void Simulation_thread_runs_off_the_calling_thread()
        {
            int caller = Environment.CurrentManagedThreadId, worker = 0;
            using var sim = new SimulationThread<int, object>(_ => { worker = Environment.CurrentManagedThreadId; return new object(); });
            sim.WaitFor(sim.Post(1), 5000);
            Assert.NotEqual(caller, worker);
        }

        [Fact]
        public void A_failed_request_reports_its_error()
        {
            using var sim = new SimulationThread<int, object>(_ => throw new ArgumentException("bad save"));
            var id = sim.Post(1);
            var e = Assert.Throws<InvalidOperationException>(() => sim.WaitFor(id, 5000));
            Assert.IsType<ArgumentException>(e.InnerException);
        }
    }
}
