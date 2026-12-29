// Helper workers for the forecast's zone-to-zone trips (engine.mjs pairTrip).
// The forecast worker splits a month's trips into equal runs, works one run
// itself and hands the rest to helpers through shared memory, waits for them,
// then adds everything up in the usual order: the same numbers as on one
// thread, sooner. Needs a page that can share memory (crossOriginIsolated:
// _headers sets it for /right-of-way/); anywhere else the forecast simply
// stays on one thread.
import { pairTrip } from "./engine.mjs";

// How many helpers a computer gets: one per core beyond the page and the
// forecast worker, up to six.
export function helperCount(g = globalThis) {
  if (!g.crossOriginIsolated || typeof SharedArrayBuffer === "undefined" || typeof Worker === "undefined") return 0;
  const cores = g.navigator?.hardwareConcurrency || 2;
  return Math.max(0, Math.min(6, cores - 2));
}

const shared = (Type, n) => new Type(new SharedArrayBuffer(Math.max(1, n) * Type.BYTES_PER_ELEMENT));
const copy = (Type, src) => {
  const out = shared(Type, src.length);
  out.set(src);
  return out;
};

// spawn(): a new helper worker (pairs-worker.mjs). area: the drawn play area
// (globalThis.__rowArea), so helpers price car trips the same way.
export function createPairs(spawn, size, { area = null, least = 20000, wait = 4000 } = {}) {
  let helpers = [];
  for (let i = 0; i < size; i++) {
    try {
      const w = spawn(),
        h = { w, sent: {}, ready: false };
      // A helper takes work once it has loaded the engine and says so.
      w.onmessage = ({ data }) => {
        if (data?.kind === "ready") h.ready = true;
      };
      w.onerror = () => {
        helpers = helpers.filter((x) => x !== h);
      };
      w.postMessage({ kind: "init", area });
      helpers.push(h);
    } catch {
      break;
    }
  }
  const one = new Float64Array(6);
  function work(c, jobs, keys, out, from, to) {
    for (let q = from; q < to; q++) {
      const key = pairTrip(c, jobs[4 * q], jobs[4 * q + 1], jobs[4 * q + 2], jobs[4 * q + 3] === 1, one);
      keys[q] = key;
      if (key >= 0) out.set(one, 6 * q);
    }
  }
  return {
    least,
    ready: () => helpers.some((h) => h.ready),
    // Helpers that are loaded and taking work.
    get size() {
      return helpers.filter((h) => h.ready).length;
    },
    // c: engine.mjs pairContext; jobs: [a, b, n, census pass] per trip.
    // Returns { keys, vals } in the order of jobs.
    run(c, jobs, J) {
      const team = helpers.filter((h) => h.ready),
        H = team.length,
        parts = H + 1,
        bounds = [];
      for (let p = 0; p <= parts; p++) bounds.push(Math.round((J * p) / parts));
      const time = copy(Float32Array, c.time),
        ride = copy(Float32Array, c.ride),
        start = copy(Int32Array, c.start),
        vals = copy(Float64Array, c.vals),
        list = copy(Float64Array, jobs.subarray(0, 4 * J)),
        keys = shared(Int32Array, J),
        out = shared(Float64Array, 6 * J),
        ctl = shared(Int32Array, 1 + parts);
      team.forEach((h, i) => {
        const m = { kind: "run", part: i + 1, from: bounds[i + 1], to: bounds[i + 2], N: c.N, time, ride, start, vals, jobs: list, keys, out, ctl, jam: Array.from(c.jam) };
        // The zones and the census only change with a new map: send them once.
        for (const k of ["zones", "work", "of", "T"])
          if (h.sent[k] !== c[k]) {
            m[k] = c[k] && k === "T" ? { noCar: c.T.noCar, homes: c.T.homes, rate: c.T.rate, draw: c.T.draw } : c[k];
            m["has" + k] = true;
            h.sent[k] = c[k];
          }
        try {
          h.w.postMessage(m);
        } catch {
          h.sent = {};
        }
      });
      work(c, jobs, keys, out, bounds[0], bounds[1]);
      const until = Date.now() + wait;
      for (let seen; (seen = Atomics.load(ctl, 0)) < H && Date.now() < until; ) Atomics.wait(ctl, 0, seen, 50);
      // Any run a helper didn't finish is done here, and that helper retires.
      for (let p = 1; p < parts; p++)
        if (Atomics.load(ctl, p) !== 1) {
          work(c, jobs, keys, out, bounds[p], bounds[p + 1]);
          const h = team[p - 1];
          helpers = helpers.filter((x) => x !== h);
          try {
            h.w.terminate();
          } catch {}
        }
      return { keys, vals: out };
    },
    close() {
      for (const h of helpers) h.w.terminate();
      helpers = [];
    },
  };
}
