// Runs in a browser worker for scripts/right-of-way-pairs-browser.mjs: the
// crash save's forecast on one thread, then with real helper workers
// (right-of-way/pairs.mjs), and reports whether they match and how long each took.
import { census, forecast, setPairs } from "../right-of-way/engine.mjs";
import { createPairs, helperCount } from "../right-of-way/pairs.mjs";
const get = (u) => fetch(new URL(u, import.meta.url));
const zones = await (await get("../right-of-way/zones.json")).json();
const od = new Uint16Array(await (await get("../right-of-way/commutes.bin")).arrayBuffer());
const save = await (await get("../tests/fixtures/right-of-way-crash-save.json")).json();
const data = census(zones, od);
const time = (n) => {
  const t = [];
  let r;
  for (let i = 0; i < n; i++) {
    const a = performance.now();
    r = forecast(structuredClone(save), data);
    t.push(performance.now() - a);
  }
  t.sort((x, y) => x - y);
  return [t[Math.floor(n / 2)], JSON.stringify({ net: r.net, rides: r.rides, stats: r.stats })];
};
const isolated = self.crossOriginIsolated;
time(3);
const [alone, a] = time(15);
const pairs = createPairs(() => new Worker(new URL("../right-of-way/pairs-worker.mjs", import.meta.url), { type: "module" }), 2, { least: 0 });
for (const end = Date.now() + 20000; pairs.size < 2 && Date.now() < end; ) await new Promise((r) => setTimeout(r, 50));
setPairs(pairs);
time(2);
const [shared, b] = time(15);
self.postMessage({ isolated, cores: navigator.hardwareConcurrency, count: helperCount(self), helpers: pairs.size, same: a === b, alone, shared });
