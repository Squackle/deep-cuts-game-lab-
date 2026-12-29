using System;
using System.Threading;

namespace RightOfWay.Sim
{
    /// <summary>
    /// Runs the simulation on its own thread so the frame never waits on it,
    /// the way the web game's worker (simulation.mjs) does: the newest request
    /// wins, older ones still queued are dropped, and the main thread picks up
    /// the latest finished result whenever it likes. Inside a request the work
    /// itself spreads over every core (Network.Build solves each stop's paths in
    /// parallel).
    ///
    /// TIn should be a snapshot the main thread no longer changes (copy the
    /// state before posting), and TOut a fresh object per result.
    /// </summary>
    public sealed class SimulationThread<TIn, TOut> : IDisposable where TOut : class
    {
        readonly Func<TIn, TOut> work;
        readonly Thread thread;
        readonly AutoResetEvent wake = new AutoResetEvent(false);
        readonly object gate = new object();
        bool hasPending, stopping;
        TIn pending;
        long pendingId, latestId;
        TOut latest;
        Exception failure;

        public SimulationThread(Func<TIn, TOut> work, string name = "Right of Way simulation")
        {
            this.work = work ?? throw new ArgumentNullException(nameof(work));
            thread = new Thread(Loop) { IsBackground = true, Name = name };
            thread.Start();
        }

        /// <summary>Queue a request. Returns its id; a newer request replaces one not yet started.</summary>
        public long Post(TIn input)
        {
            long id;
            lock (gate)
            {
                id = ++pendingId;
                pending = input;
                hasPending = true;
            }
            wake.Set();
            return id;
        }

        /// <summary>The newest finished result and the request id it answers. Never blocks on the work.</summary>
        public bool TryGetLatest(out TOut result, out long id)
        {
            lock (gate)
            {
                if (failure != null)
                {
                    var e = failure;
                    failure = null;
                    throw new InvalidOperationException("The simulation thread failed", e);
                }
                result = latest;
                id = latestId;
                return result != null;
            }
        }

        /// <summary>Waits until the request with this id (or a newer one) has finished. For tests and loading screens.</summary>
        public TOut WaitFor(long id, int timeoutMs = Timeout.Infinite)
        {
            var start = Environment.TickCount;
            for (;;)
            {
                lock (gate)
                {
                    if (failure != null) { var e = failure; failure = null; throw new InvalidOperationException("The simulation thread failed", e); }
                    if (latestId >= id) return latest;
                    if (timeoutMs != Timeout.Infinite && Environment.TickCount - start > timeoutMs) throw new TimeoutException();
                    Monitor.Wait(gate, 50);
                }
            }
        }

        void Loop()
        {
            for (;;)
            {
                wake.WaitOne();
                for (;;)
                {
                    TIn input;
                    long id;
                    lock (gate)
                    {
                        if (stopping) return;
                        if (!hasPending) break;
                        input = pending;
                        id = pendingId;
                        hasPending = false;
                        pending = default;
                    }
                    try
                    {
                        var result = work(input);
                        lock (gate)
                        {
                            latest = result;
                            latestId = id;
                            Monitor.PulseAll(gate);
                        }
                    }
                    catch (Exception e)
                    {
                        lock (gate) { failure = e; latestId = id; Monitor.PulseAll(gate); }
                    }
                }
            }
        }

        public void Dispose()
        {
            lock (gate) stopping = true;
            wake.Set();
            thread.Join(2000);
            wake.Dispose();
        }
    }
}
