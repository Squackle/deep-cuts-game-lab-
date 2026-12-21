// Background worker for Right of Way: ridership forecasts and road routing run here so
// the map keeps panning while they compute. Same engine code as the main thread.
import { census, forecast } from "./engine.mjs";
import { streets } from "./streets.mjs";
import { forecast as planned } from "./outlook.mjs";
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
  // settle: the last line is a plan, forecast at the service it would run.
  const result = (m.settle ? planned : forecast)(m.state, data);
  // Sites travel as copies, so parking results go back keyed by position.
  result.lots = [...result.lots].map(([lot, v]) => [
    m.state.sites.indexOf(lot),
    v,
  ]);
  self.postMessage({ id: m.id, result });
};
