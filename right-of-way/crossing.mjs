import { tile } from "./engine.mjs";
import { around, spread, crossingLength, walk, join } from "./walk.mjs";
import { stationRadius, at, key } from "./service-rules.mjs";
import { tune } from "./settings.mjs";

// Screen for walk detours on demand, only when the platform panel opens.
// Offer one substantial shortcut per octant, favoring disconnected streets.
export function shortcuts(graph, line, p, owned) {
  if (!graph || line.mode > 2 || !join(graph, p).length) return [];
  const limit = stationRadius(line, p) * walk.detour;
  const links = at(line, p)?.crossings || [];
  const before = spread(graph, p, limit, links);
  const mine = new Set(owned);
  const options = new Map();
  around(graph, p, 600, (j, span) => {
    const to = [graph.x[j], graph.y[j]];
    if (!mine.has(tile(to)) || links.some((l) => key(l.to) === key(to))) return;
    const old = before.get(j) ?? limit;
    const gain = old - crossingLength(p, { to, kind: "bridge" });
    if (gain < 80) return;
    const oct =
      (8 + Math.round((4 * Math.atan2(to[1] - p[1], to[0] - p[0])) / Math.PI)) %
      8;
    const direction = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"][oct];
    if (options.has(direction) && options.get(direction).gain >= gain) return;
    options.set(direction, {
      direction,
      to,
      span,
      old,
      gain,
      unreached: !before.has(j),
    });
  });
  return [...options.values()].sort((a, b) => b.gain - a.gain);
}

// Millions of dollars, with stairs, two lifts and approaches, at high-wage
// Europe prices. Checked against built projects:
// - Network Rail: a station footbridge with two lifts over two platforms
//   "costs £3-4 million" (about $4-5M), so ~$5M for a 30 m span here.
// - Charlotte rail trail bridge over I-277, 85 m: $16.4M (2025); ~$15.5M here
//   at US prices.
// - Santa Clara Caltrain undercrossing under three tracks, 24 m tunnel plus a
//   76 m ramp: $13.8M (2017); ~$14.5M here at US prices.
// - Long Branch NJ Transit station pedestrian tunnel: $12.3M.
// US prices run about twice Europe's for this work (a game assumption).
export function linkCost(span, kind) {
  return (
    (kind === "bridge" ? 3.5 + span * 0.05 : 5 + span * 0.09) *
    tune.cost *
    (tune.prices === "us" ? 2 : 1)
  );
}
export function crossingDesk(
  body,
  { line, p, pay, money, readonly, s, draw, graph, owned },
) {
  if (!graph || !line || !p || line.mode > 2) return;
  function add(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    body.append(node);
    return node;
  }
  add("h4", "Pedestrian crossings");
  const options = shortcuts(graph, line, p, owned);
  const links = at(line, p)?.crossings || [];
  for (const l of links)
    add(
      "small",
      "✓ " +
        l.direction +
        " " +
        l.kind +
        " · " +
        Math.round(crossingLength(p, l)) +
        " m including approaches",
    );
  if (!options.length) {
    add(
      "small",
      "No further shortcuts to walkable streets within 600 m on unlocked land.",
    );
    return;
  }
  const list = add("select", "");
  list.setAttribute("aria-label", "Crossing destination");
  options.forEach(({ direction, span, old, unreached }, i) =>
    list.add(
      new Option(
        direction +
          " · " +
          Math.round(span) +
          " m · " +
          (unreached ? "beyond walk limit" : Math.round(old) + " m walk now"),
        i,
      ),
    ),
  );
  add(
    "small",
    "Connect this platform to a street junction. Costs and ramp lengths are estimates. Land and structural constraints are assumed clear.",
  );
  const buttons = ["bridge", "tunnel"].map((kind) => ({
    kind,
    b: add("button", ""),
  }));
  function update() {
    const { to, span, direction } = options[list.selectedIndex];
    for (const { kind, b } of buttons) {
      const link = { kind, to, direction };
      const cost = linkCost(span, kind);
      b.type = "button";
      b.textContent =
        (kind === "bridge" ? "Footbridge" : "Underpass") +
        " · " +
        Math.round(crossingLength(p, link)) +
        " m walk · " +
        money(cost);
      b.disabled = readonly || s.cash < cost;
      b.onclick = () => {
        pay(cost, () => {
          const platform = ((line.platforms ??= {})[key(p)] ??= {});
          (platform.crossings ??= []).push(link);
          line.crossingCount = (line.crossingCount || 0) + 1;
        });
        draw();
      };
    }
  }
  list.onchange = update;
  update();
}
