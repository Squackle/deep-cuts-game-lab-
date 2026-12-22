// Background worker for Right of Way: ridership forecasts and road routing run here so
// the map keeps panning while they compute. Same engine code as the main thread.
import { census, forecast } from "./engine.mjs";
import { streets } from "./streets.mjs";
import { forecast as planned } from "./outlook.mjs";
import { compare } from "./reach.mjs";
import { setBought, setOld } from "./corridors.mjs";
let data, roads;
self.onmessage = ({ data: m }) => {
  if (m.kind === "load") {
    data = census(m.zones, m.od);
    roads = streets(m.graph);
    setOld(m.old ? { old: m.old } : null);
    return;
  }
  if (m.kind === "bought") return setBought(m.ids);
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
  // settle: the last line is a plan, forecast at the service it would run.
  const result = (m.settle ? planned : forecast)(m.state, data);
  // Sites travel as copies, so parking results go back keyed by position.
  result.lots = [...result.lots].map(([lot, v]) => [
    m.state.sites.indexOf(lot),
    v,
  ]);
  self.postMessage({ id: m.id, result });
};
