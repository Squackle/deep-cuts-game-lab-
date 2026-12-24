import { quote, usToday, usTrackOf, distance, modes } from "./engine.mjs";
import { crossingDesk } from "./crossing.mjs";
import { every, rangeOf } from "./fleet.mjs";
import {
  standbyCost,
  at,
  key,
  stationRadius,
  install,
  upgrades,
} from "./service-rules.mjs";
import { placeName } from "./stations.mjs";
import { joined, create } from "./lines.mjs";
import { kindAt } from "./depth.mjs";
import { headways } from "./economy.mjs";
import { fareOf, mult, price } from "./fares.mjs";
import { tune } from "./settings.mjs";

// Run a second fleet on the existing alignment, retaining every bend. Never
// bypass a portal. Rail overlays need passing loops on the local line.
export function limited(line, step, month, owned) {
  const { mode, method, points, legs } = line;
  const draft = {
    mode,
    method,
    points: [points[0]],
    legs: [],
    fare: line.fare,
    ...fareOf(line),
    expressOf: line.id,
    opened: month,
    route: line.id + "X",
    nofreight: true,
  };
  if (mode >= 2) draft.kinds = [];
  let section = [];
  for (let i = 1; i < points.length; i++) {
    section.push(
      legs?.[i - 1]?.length > 1 ? legs[i - 1] : [points[i - 1], points[i]],
    );
    if (
      i < points.length - 1 &&
      i % step &&
      (mode < 2 || kindAt(line, i - 1) === kindAt(line, i))
    )
      continue;
    if (distance(points[i], draft.points.at(-1)) < 150) return null;
    draft.points.push(points[i]);
    draft.legs.push(joined(section));
    draft.kinds?.push(kindAt(line, i - 1));
    section = [];
  }
  if (draft.points.length === points.length) return null;
  const stats = quote(draft, owned);
  draft.cost =
    stats.fleet *
    [0.65, 1, 5, 9, 32][mode] *
    tune.cost *
    (tune.prices === "us" ? usToday.fleet : 1);
  // Plan one passing loop per four skipped rail stops, centered in
  // each group. Reuse an existing loop anywhere within the group.
  const loops = [];
  if (mode >= 2) {
    const calls = new Set(draft.points);
    const skipped = points.filter((p) => !calls.has(p));
    for (let j = 0; j < skipped.length; j += 4) {
      const group = skipped.slice(j, j + 4);
      if (!group.some((p) => at(line, p)?.loop))
        loops.push(group[Math.floor(group.length / 2)]);
    }
  }
  const loopCost = loops.reduce((sum, p) => {
    const method = kindAt(line, points.indexOf(p) - 1);
    const factor = { cut: 2, elevated: 2, deep: 3 }[method] ?? 1;
    return (
      sum +
      [0, 0, 5, 9, 22][mode] *
        factor *
        tune.cost *
        (tune.prices === "us" ? usTrackOf(mode, method) : 1)
    );
  }, 0);
  return { draft, stats, loops, loopCost };
}

const count = (x) => Math.round(x || 0).toLocaleString("en-US");
export function serviceDesk(
  el,
  { s, getStats, getStations, pay, refresh, money, readonly, lineName, graph },
) {
  let i = 0,
    j = 0,
    step = 2;
  const body = document.createElement("div");
  body.className = "service-desk";
  el.replaceChildren(body);
  const add = (tag, text, host = body) => {
    const node = document.createElement(tag);
    node.textContent = text;
    host.append(node);
    return node;
  };
  function choose(label, options, value, change, locked = false) {
    const box = add("label", label);
    const menu = add("select", "", box);
    options.forEach(([id, title]) => menu.add(new Option(title, id)));
    menu.value = String(value);
    menu.disabled = locked;
    menu.onchange = () => {
      change(menu.value);
      draw();
    };
  }
  function buy(label, cost, action, disabled = false) {
    const b = add("button", label + (disabled ? "  ✓" : " · " + money(cost)));
    b.type = "button";
    b.disabled = readonly || disabled || s.cash < cost;
    b.onclick = () => {
      pay(cost, action);
      draw();
    };
  }
  function draw() {
    body.replaceChildren();
    if (!s.lines.length) {
      add(
        "p",
        "Open a line to add station upgrades, passes and express trains.",
      );
      return;
    }
    if (readonly) add("small", "Service settings are read-only in this mode.");
    else add("small", "Available cash · " + money(s.cash));
    choose(
      "Line",
      s.lines.map((l, n) => [
        n,
        lineName?.(l) ?? modes[l.mode][0] + " " + l.id,
      ]),
      i,
      (v) => {
        i = +v;
        j = 0;
      },
    );
    const line = s.lines[i];
    const p = line.points[j],
      t = getStats?.()?.[i],
      stations = getStations?.() || [];
    const st = stations.find((v) => key(v.p) === key(p));
    if (t) {
      const gap = Math.max(0, t.demand - t.rides);
      add(
        "strong",
        count(t.rides) + " rides · " + count(gap) + " lost to crowding/day",
      );
      const meter = add("meter", "Peak load");
      meter.max = 1.2;
      meter.low = 0.85;
      meter.high = 1;
      meter.optimum = 0.7;
      meter.value = t.top || 0;
      meter.setAttribute("aria-label", "Peak load");
      add(
        "small",
        count(100 * t.top) +
          "% peak load · " +
          (t.late || 0) +
          " min delay · " +
          count(t.transfers) +
          " transfer rides",
      );
    }
    if (t && line.mode >= 3) {
      const km = distance(line.points[0], line.points.at(-1)) / 1000;
      const time = t.times.at(-1) + 14 + Math.min(15, headways[line.mode] / 2);
      add("h4", "Intercity · end to end");
      add(
        "strong",
        Math.round(time) +
          " min with access and wait · " +
          Math.round(20 + (km * 60) / 95) +
          " min driving",
      );
      add(
        "small",
        "$" +
          price(line, 0, line.points.length - 1).toFixed(2) +
          " peak fare · " +
          count(t.intercity) +
          " daily intercity rides on this line",
      );
    }
    choose(
      "Pass program",
      [
        ["", "Standard tickets"],
        ["monthly", "Monthly · 25% off for 40%"],
        ["student", "Student · 50% off for 30%"],
      ],
      line.pass || "",
      (v) => {
        if (v) line.pass = v;
        else delete line.pass;
        refresh();
      },
      readonly,
    );
    add(
      "small",
      "Modeled as an average discount. Including off-peak fares, riders pay " +
        count(mult(line) * 100) +
        "% of the listed fare.",
    );
    add("h4", "Fleet & reliability");
    const [lo, hi] = rangeOf(line);
    const minsNow = every(line);
    const options = [...new Set([lo, 5, 10, 15, 20, 30, 45, hi, minsNow])]
      .filter((v) => v >= lo && v <= hi)
      .sort((a, b) => a - b);
    choose(
      "Dispatch",
      [
        ["auto", "Automatic · follow demand"],
        ...options.map((v) => [v, "Hold every " + +v.toFixed(2) + " min"]),
      ],
      line.kept ? minsNow : "auto",
      (v) => {
        if (v === "auto") delete line.kept;
        else {
          line.kept = true;
          line.every = Number(v);
        }
        delete line.trial;
        delete line.hold;
        refresh();
      },
      readonly,
    );
    if (t) {
      add(
        "strong",
        t.fleet +
          " vehicles · " +
          t.capacity +
          " places each · " +
          money(t.expense) +
          "/month",
      );
      add(
        "small",
        (t.breakdowns || 0) +
          " failures/month · " +
          money(t.repairs || 0) +
          " repairs",
      );
      choose(
        "Reserve fleet",
        [
          ["off", "No standby"],
          [
            "on",
            "Lease " +
              Math.ceil(t.fleet / 10) +
              " spare · ~" +
              money(standbyCost(t.fleet, modes[line.mode][5])) +
              "/mo",
          ],
        ],
        line.reserveFleet ? "on" : "off",
        (v) => {
          line.reserveFleet = v === "on";
          refresh();
        },
        readonly,
      );
      add(
        "small",
        "Standby cuts breakdown delays by 75%. Repairs and crowding delays remain.",
      );
    }
    const short = line.points.filter((q) => !at(line, q)?.long);
    if (short.length > 1)
      buy(
        "Extend all " + short.length + " short platforms",
        upgrades.long[1] * short.length * tune.cost * (line.mode < 2 ? 0.5 : 1),
        () => short.forEach((q) => install(line, q, "long")),
      );
    add("small", upgrades.long[2]);
    add("h4", "Station improvements");
    choose(
      "Platform",
      line.points.map((q, n) => [
        n,
        n + 1 + " · " + placeName(q) + (at(line, q) ? " ✓" : ""),
      ]),
      j,
      (v) => {
        j = +v;
      },
    );
    add("strong", count(stationRadius(line, p)) + " m effective reach");
    if (st)
      add(
        "small",
        count(st.on) +
          " on · " +
          count(st.off) +
          " off · " +
          count(st.change) +
          " changes · " +
          count(st.full * 100) +
          "% load across lines",
      );
    const linked = s.lines.some(
      (l) => l !== line && l.points.some((q) => distance(q, p) <= 150),
    );
    for (const [id, [name, base, desc]] of Object.entries(upgrades)) {
      const built = at(line, p)?.[id];
      if (id === "pulse" && !linked && !built) {
        add(
          "small",
          "Time connections here once another line stops within 150 m.",
        );
        continue;
      }
      buy(
        name,
        base * tune.cost * (line.mode < 2 ? 0.5 : 1),
        () => install(line, p, id),
        built,
      );
      add("small", desc);
    }
    add(
      "small",
      "Upgrades apply only to this line at this stop. Access improvements extend catchments in the ridership forecast.",
    );
    crossingDesk(body, {
      line,
      p,
      pay,
      money,
      readonly,
      s,
      draw,
      graph,
      owned: s.owned,
    });
    if (line.expressOf != null || s.lines.some((l) => l.expressOf === line.id))
      return;
    add("h4", "Express overlay");
    if (line.points.length < 3)
      return void add(
        "small",
        "Add a third stop to offer limited-stop service.",
      );
    choose(
      "Stopping pattern",
      [
        [2, "Every second stop"],
        [3, "Every third stop"],
        [99999, "Terminals only"],
      ],
      step,
      (v) => {
        step = +v;
      },
    );
    const plan = limited(line, step, s.month, s.owned);
    if (!plan)
      return void add("small", "No eligible stops to skip with this pattern.");
    const { draft, stats, loops, loopCost } = plan;
    const mins = quote(line, s.owned).times.at(-1) - stats.times.at(-1);
    add(
      "strong",
      draft.points.length +
        " stops · " +
        mins.toFixed(1) +
        " min saved one way",
    );
    add("small", draft.points.map(placeName).join(" → "));
    add(
      "small",
      "Keeps local service and all portal stops. " +
        stats.fleet +
        " vehicles · " +
        money(stats.expense) +
        "/month to run.",
    );
    if (mins > 0 && loops.length) {
      add(
        "small",
        "Passing loops required at stops " +
          loops.map((q) => line.points.indexOf(q) + 1).join(", ") +
          " · one per four skipped stops",
      );
      buy("Build passing loops", loopCost, () => {
        const table = (line.platforms ??= {});
        for (const q of loops) (table[key(q)] ??= {}).loop = true;
      });
    } else if (mins > 0) {
      buy("Launch express", draft.cost, () => s.lines.push(create(s, draft)));
    }
  }
  draw();
}
