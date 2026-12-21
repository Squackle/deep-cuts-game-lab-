// Background worker for Right of Way: ridership forecasts and road routing run here so
// the map keeps panning while they compute. Same engine code as the main thread.
import { census, forecast } from "./engine.mjs";
import { streets } from "./streets.mjs";
import { compare } from "./reach.mjs";
let data, roads;
self.onmessage = ({ data: m }) => {
  if (m.kind === "load") {
    data = census(m.zones, m.od);
    roads = streets(m.graph);
    return;
  }
  if (m.kind === "route")
    return self.postMessage({
      id: m.id,
      leg: roads.route(m.from, m.to, m.owned),
    });
  if (m.kind === "reach")
    return self.postMessage({
      id: m.id,
      reach: compare(m.lines, m.plan, data, m.origin, m.opts),
    });
  const result = forecast(m.state, data);
  // Sites travel as copies, so parking results go back keyed by position.
  result.lots = [...result.lots].map(([lot, v]) => [
    m.state.sites.indexOf(lot),
    v,
  ]);
  self.postMessage({ id: m.id, result });
};
