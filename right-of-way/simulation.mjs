import { demand } from "./demand.mjs";
// Background worker for Right of Way: ridership forecasts and road routing run here so
// the map keeps panning while they compute. Same engine code as the main thread.
import { dataUrl } from "./area.mjs";
import { census, forecast, setPairs } from "./engine.mjs";
import { createPairs, helperCount } from "./pairs.mjs";
import { streets } from "./streets.mjs";
import { forecast as planned } from "./outlook.mjs";
import { compare } from "./reach.mjs";
import { setBought, setOld } from "./corridors.mjs";
import { railGraph } from "./rails.mjs";
import { track } from "./ways.mjs";
import { measure } from "./aims.mjs";
import { setTerrain } from "./terrain.mjs";
import { setAeroways, setAirside } from "./airports.mjs";
import { setTune } from "./settings.mjs";
let limits = null;
let data, roads, rails, old, pairs = null;
self.onmessage = ({ data: m }) => {
  if (m.kind === "load") {
    // The player's settings (settings.mjs), so forecasts match the page.
    setTune(m.tune);
    // Airport aprons and airsides, so tracks found here keep off them too.
    if (m.aero) setAeroways(m.aero);
    if (m.airside) setAirside(m.airside);
    data = census(m.zones, m.od, m.trips ? new Uint8Array(m.trips) : null);
    // The walkable streets, built once on the main thread (walk.mjs).
    if (m.walk) data.walk = m.walk;
    // Max profit's extra workers only forecast, so they skip the street graph.
    roads = m.graph ? streets(m.graph, m.restricted) : null;
    setOld(m.old ? { old: m.old } : null);
    // Working and old rail lines, for watch mode's track search (ways.mjs).
    rails = m.rails ? railGraph(m.rails) : null;
    old = m.old ? railGraph({ old: m.old }) : null;
    // Ground heights, so track is priced with the hills (terrain.mjs).
    setTerrain(m.terrain || null, m.heights || null);
    // Helpers on the other cores share the forecast's trips (pairs.mjs).
    // Only the page's own worker gets them: Max profit's extra workers
    // already run side by side.
    if (m.graph && !pairs) {
      const n = helperCount(self);
      if (n) {
        try {
          pairs = createPairs(() => new Worker(new URL("pairs-worker.mjs", import.meta.url), { type: "module" }), n, { area: globalThis.__rowArea || null });
          setPairs(pairs);
        } catch {
          pairs = null;
        }
      }
    }
    return;
  }
  if (m.kind === "demand")
    return self.postMessage({ id: m.id, result: demand(m.state, data, m.origin) });
  if (m.kind === "bought") return setBought(m.ids);
  // Watch mode: where a planned line's track runs (ways.mjs).
  if (m.kind === "track") {
    const done = track({ roads, rails, old, owned: m.owned, mine: m.mine }, m.mode, m.points);
    return self.postMessage({ id: m.id, track: done });
  }
  // Watch mode's goals (aims.mjs), with the city limits fetched once.
  if (m.kind === "aims") {
    const run = () => {
      let aims = null;
      try {
        aims = measure(m.lines, data, limits || null, { owned: m.owned });
      } catch {}
      self.postMessage({ id: m.id, aims, track: null });
    };
    if (limits) return run();
    return fetch(globalThis.__rowArea ? dataUrl("limits.json") : new URL("limits.json", import.meta.url))
      .then((r) => r.json())
      .then((v) => (limits = v))
      .catch(() => (limits = []))
      .then(run);
  }
  if (m.kind === "route")
    return self.postMessage({
      id: m.id,
      leg: roads.route(m.from, m.to, m.owned, m.policy),
    });
  if (m.kind === "reach")
    return self.postMessage({
      id: m.id,
      reach: compare(m.lines, m.plan, data, m.origin, m.opts),
    });
  // Max profit: only the month's net, without build grants.
  if (m.kind === "net") {
    const r = forecast(m.state, data);
    return self.postMessage({ id: m.id, net: r.net - (r.build || 0) });
  }
  // settle: the last line is a plan, forecast at the service it would run.
  const result = (m.settle ? planned : forecast)(m.state, data);
  // Sites travel as copies, so parking results go back keyed by position.
  result.lots = [...result.lots].map(([lot, v]) => [
    m.state.sites.indexOf(lot),
    v,
  ]);
  self.postMessage({ id: m.id, result });
};
