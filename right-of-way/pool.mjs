// Forecast workers that run side by side, for Max profit. spawn() makes a
// worker that already has the data loaded; run(state) answers with the month's
// net without build grants, the way the Money tab counts fares. Jobs queue
// until a worker is free, and close() ends them all.
export function createPool(spawn, size) {
  const free = [],
    queue = [],
    waiting = new Map();
  let id = 0,
    all = [];
  for (let i = 0; i < size; i++) {
    let w;
    try {
      w = spawn();
    } catch {
      break;
    }
    w.onmessage = ({ data: m }) => {
      const job = waiting.get(m.id);
      waiting.delete(m.id);
      if (all.includes(w)) free.push(w);
      next();
      job?.ok(m.net);
    };
    w.onerror = () => {
      // A worker that fails drops out; its job goes back on the queue.
      all = all.filter((x) => x !== w);
      for (const [k, job] of waiting)
        if (job.w === w) (waiting.delete(k), queue.unshift(job));
      next();
    };
    all.push(w);
    free.push(w);
  }
  function next() {
    while (free.length && queue.length) {
      const w = free.pop();
      if (!all.includes(w)) continue;
      const job = queue.shift();
      job.w = w;
      waiting.set(job.id, job);
      w.postMessage({ kind: "net", id: job.id, state: job.state });
    }
    if (!all.length) for (const job of queue.splice(0)) job.ok(NaN);
  }
  return {
    get size() {
      return all.length;
    },
    run: (state) =>
      new Promise((ok) => {
        queue.push({ id: ++id, state, ok });
        next();
      }),
    close() {
      for (const w of all) w.terminate();
      all = [];
      free.length = 0;
      for (const job of [...queue.splice(0), ...waiting.values()]) job.ok(NaN);
      waiting.clear();
    },
  };
}

// How many to run: one per spare core, fewer on phones short of memory, since
// each holds its own copy of the region's data (about 40 MB).
export function poolSize(nav = globalThis.navigator || {}) {
  const cores = nav.hardwareConcurrency || 2,
    cap = (nav.deviceMemory ?? 8) <= 4 ? 2 : 4;
  return Math.max(1, Math.min(cap, cores - 1));
}
