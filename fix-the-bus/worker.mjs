// Scores networks off the main thread so the map keeps moving while it thinks.
import {prepare} from "./city.mjs";
import {evaluate, reachFrom} from "./engine.mjs";
import {plan} from "./planner.mjs";

let city = null;
self.onmessage = e => {
  const m = e.data;
  try {
    if (m.kind === "load") { city = prepare(m.json); self.postMessage({kind: "loaded", id: m.id, baseline: city.baseline}); return; }
    if (!city) return;
    if (m.kind === "score") {
      const r = evaluate(city, m.routes);
      self.postMessage({kind: "score", id: m.id, score: r.score, reach: r.reach, share: r.share, baseline: r.baseline}, [r.reach.buffer]);
    } else if (m.kind === "reach") {
      const r = reachFrom(city, m.routes, m.cell);
      self.postMessage({kind: "reach", id: m.id, times: r.times, jobs: r.jobs}, [r.times.buffer]);
    } else if (m.kind === "plan") {
      const p = plan(city, m.buses);
      self.postMessage({kind: "plan", id: m.id, routes: p.routes, score: p.score});
    }
  } catch (err) {
    self.postMessage({kind: "error", id: m.id, message: String(err && err.message || err)});
  }
};
