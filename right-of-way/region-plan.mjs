// Presentation and planning helpers. Keep goal decisions on unrounded shares.
export const shareText = (n, target = 0.5) =>
  n < target && Math.round(n * 100) >= target * 100
    ? "<" + Math.round(target * 100) + "%"
    : Math.round(n * 100) + "%";

export const strategies = {
  balanced: "Balanced",
  economy: "Operating surplus",
  coverage: "Coverage",
  ridership: "Ridership",
  regional: "Regional links",
  rail: "Rail first",
  development: "Station development",
  thrift: "Low capital cost",
};
// Rank feasible alternatives only. choose() applies the same financial guardrails to every policy.
export function preference(v, policy) {
  const profit = v.o.profit,
    weight = Math.max(0.1, Math.abs(profit));
  switch (policy) {
    case "economy":
      return profit;
    case "coverage":
      return (v.c.reach || 0) + (v.c.floor ? 1e6 : 0);
    case "ridership":
      return v.o.riders;
    case "regional":
      return profit + (["regional", "hsr"].includes(v.c.kind) ? 2 * weight : 0);
    case "rail":
      return profit + (v.mode >= 2 ? 2 * weight : 0);
    case "development":
      return v.blocks || 0;
    case "thrift":
      return -v.cost;
    default:
      return profit;
  }
}

export function milestones(s, r, m) {
  const n =
    m?.cities.filter((c) => c.served >= 0.5 && c.downtown >= 0.5).length || 0;
  return [
    ["Open a local service", s.lines.some((l) => l.mode < 2)],
    ["25,000 weekday rides", r.rides >= 25000],
    ["Open passenger rail", s.lines.some((l) => l.mode >= 2)],
    ["Open a development", s.sites.some((v) => v.phase === "open")],
    ["Meet both goals in one city", n >= 1],
    ["Reach 100,000 weekday rides", r.rides >= 100000],
    ["Serve 40% of the region", m?.map >= 0.4],
    [
      "Connect a regional city pair by high-speed rail",
      !!m?.hsr.some((h) => h.ok),
    ],
    ["Complete every major city", n > 0 && n === m.cities.length],
    [
      "Run a solvent network after 50 years",
      s.month >= 600 && s.lines.length > 0 && s.cash >= 0 && r.net >= 0,
    ],
  ];
}

// Annual schematic replay. Quantize stops to 100 m and bound storage in large saves.
export function snapshot(s, r) {
  const history = (s.atlasYears ||= []);
  if (history.at(-1)?.m === s.month) return;
  const lines = s.lines.map((l) => [
    l.mode,
    ...l.points.flatMap(([x, y]) => [Math.round(x / 100), Math.round(y / 100)]),
  ]);
  const frame = { m: s.month, rides: Math.round(r.rides), cash: s.cash, lines };
  frame.bytes = JSON.stringify(frame).length;
  if (frame.bytes > 240000) return;
  history.push(frame);
  let total = history.reduce((a, f) => a + f.bytes, 0);
  while (total > 240000 || history.length > 80) total -= history.shift().bytes;
}

export function replay(el, history, money) {
  if (!history.length) {
    el.textContent = "The first network snapshot is recorded at year end.";
    return;
  }
  el.innerHTML =
    '<strong></strong><canvas width="640" height="580" style="width:100%;background:#edf3f0;border-radius:12px"></canvas><input aria-label="Network year" type="range" min="0" style="width:100%"><small>Year-end network · stops linked in order · latest snapshots within 240 kB</small>';
  const slider = el.querySelector("input"),
    g = el.querySelector("canvas").getContext("2d");
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (const f of history)
    for (const l of f.lines)
      for (let i = 1; i < l.length; i += 2) {
        x0 = Math.min(x0, l[i]);
        x1 = Math.max(x1, l[i]);
        y0 = Math.min(y0, l[i + 1]);
        y1 = Math.max(y1, l[i + 1]);
      }
  const z = Math.min(580 / Math.max(1, x1 - x0), 520 / Math.max(1, y1 - y0));
  slider.max = slider.value = history.length - 1;
  slider.value = slider.max;
  slider.oninput = () => {
    const f = history[+slider.value];
    el.querySelector("strong").textContent =
      2026 +
      Math.floor(f.m / 12) +
      " · " +
      f.lines.length +
      " lines · " +
      f.rides.toLocaleString() +
      " rides · " +
      money(f.cash);
    g.clearRect(0, 0, 640, 580);
    for (const l of f.lines) {
      g.beginPath();
      g.lineWidth = l[0] >= 2 ? 6 : 3;
      g.strokeStyle =
        ["#327987", "#159568", "#da542c", "#894491", "#223049"][l[0]] ||
        "#223049";
      for (let i = 1; i < l.length; i += 2)
        g.lineTo(
          320 + (l[i] - (x0 + x1) / 2) * z,
          290 + (l[i + 1] - (y0 + y1) / 2) * z,
        );
      g.stroke();
    }
  };
  slider.oninput();
}
export const studyColors = ["#006c68", "#cc4217", "#7637ad"];

import { renewal, renewCost, since } from "./renewal.mjs";
import { interest } from "./economy.mjs";

// Hold service and property income steady. Exclude one-off construction
// grants and re-evaluate interest if a renewal pushes the balance below zero.
export function treasury(s, r, stress = 0) {
  const debt = s.debt || 0,
    out = [],
    bills = Array(361).fill(0);
  s.lines.forEach((l, i) => {
    const life = 12 * renewal.life[l.mode];
    const first = Math.max(1, since(l, s.month) + life - s.month);
    const cost = renewCost(l, r.stats[i], since(l, s.month) + life);
    for (let t = first; t <= 360; t += life) bills[t] += cost;
  });
  const base = r.net - r.build + r.interest - stress * (r.farebox + r.rent);
  let cash = s.cash,
    service = 0,
    capital = 0,
    short = 0;
  for (let t = 1; t <= 360; t++) {
    const fee = interest({ debt, cash });
    cash += base - fee - bills[t];
    service += fee;
    capital += bills[t];
    if (!short && cash < 0) short = t;
    if ([60, 120, 360].includes(t))
      out.push({ years: t / 12, cash, service, capital, short });
    // After insolvency the unchanged-service assumption no longer holds.
    if (short) break;
  }
  return { out, short };
}
export function budgetPanel(el, s, r, money) {
  el.innerHTML =
    "<b>Network outlook</b><p>Debt " +
    money(s.debt || 0) +
    " · cash " +
    money(s.cash) +
    '</p><label>Fares and rent <select><option value="0">Current</option><option value=".1">Down 10%</option><option value=".25">Down 25%</option></select></label><div></div><small>Constant service and property income, excluding capital grants. Renew lines at the end of their useful lives. Hold debt principal fixed. Projection stops at a cash shortfall.</small>';
  const select = el.querySelector("select");
  select.onchange = () => {
    const { out, short } = treasury(s, r, Number(select.value));
    el.querySelector("div").innerHTML =
      out
        .map(
          (v) =>
            "<section><b>" +
            v.years +
            " yr · " +
            money(v.cash) +
            " cash</b><p>" +
            money(v.capital) +
            " renewals · " +
            money(v.service) +
            " interest</p></section>",
        )
        .join("") +
      (short ? "<p>Cash runs out in month " + short + ".</p>" : "");
  };
  select.onchange();
}

// Split an unbuilt study at a station. The common stop belongs to both
// phases. Build recalculates cost and demand against the current network.
export function phaseOf(line, stop, second) {
  const start = second ? stop : 0;
  const end = second ? line.points.length - 1 : stop;
  return {
    ...line,
    points: line.points.slice(start, end + 1),
    legs: line.legs.slice(start, end),
    kinds: line.kinds?.slice(start, end) || [],
    via: [],
  };
}

export function impacts(el, s, r) {
  const box = document.createElement("section");
  const add = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    box.append(node);
  };
  add("b", "Travel and land · current network");
  const pct = (x) => (100 * x).toFixed(1) + "%";
  if (r.commute) {
    const { share, without, km } = r.commute;
    add("p", "Transit share of work trips · " + pct(share));
    if (without != null)
      add("p", "Among workers without cars · " + pct(without));
    add(
      "p",
      Math.round(km * 0.621371).toLocaleString() +
        " potential car miles avoided per weekday · " +
        ((km * 0.25) / 1000).toFixed(1) +
        " t CO₂",
    );
    add(
      "small",
      "2022 commute model at full adoption, before capacity limits. Assumes car-owning switchers drove alone, straight-line distance and 250 g CO₂/km. Excludes transit emissions.",
    );
  }
  add(
    "p",
    (s.cleared?.length || 0).toLocaleString() +
      " footprints cleared · " +
      Math.round(s.removedFloor || 0).toLocaleString() +
      " ft² recorded since tracking began",
  );
  add(
    "small",
    "Floor area includes nonresidential buildings. Occupancy of demolished buildings is unknown.",
  );
  el.append(box);
}
