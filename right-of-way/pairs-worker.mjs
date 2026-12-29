// A helper for the forecast worker (pairs.mjs): works out its share of a
// month's zone-to-zone trips with the engine's own pairTrip and marks it done
// in shared memory. It loads the drawn area first, so car trips cost the same.
let pairTrip = null,
  loaded = null;
const keep = {},
  one = new Float64Array(6);
function run(m) {
  const { ctl, part } = m;
  try {
    for (const k of ["zones", "work", "of", "T"]) if (m["has" + k]) keep[k] = m[k];
    const c = { N: m.N, time: m.time, ride: m.ride, start: m.start, vals: m.vals, jam: m.jam, ...keep },
      { jobs, keys, out } = m;
    for (let q = m.from; q < m.to; q++) {
      const key = pairTrip(c, jobs[4 * q], jobs[4 * q + 1], jobs[4 * q + 2], jobs[4 * q + 3] === 1, one);
      keys[q] = key;
      if (key >= 0) out.set(one, 6 * q);
    }
    Atomics.store(ctl, part, 1);
  } finally {
    Atomics.add(ctl, 0, 1);
    Atomics.notify(ctl, 0);
  }
}
self.onmessage = ({ data: m }) => {
  if (m.kind === "init") {
    if (m.area) globalThis.__rowArea = m.area;
    loaded = import("./engine.mjs").then((e) => {
      pairTrip = e.pairTrip;
      self.postMessage({ kind: "ready" });
    });
    return;
  }
  if (m.kind === "run") (loaded || Promise.reject(new Error("not ready"))).then(() => run(m), () => {
    Atomics.add(m.ctl, 0, 1);
    Atomics.notify(m.ctl, 0);
  });
};
