// The Stations tab: every station's riders, changes, walks, how full its
// vehicles leave, waits, people nearby and land value. Cards on phones, a
// table on computers. game.mjs passes in its helpers.
import { area } from "./area.mjs";
import { stationRadius } from "./service-rules.mjs";
import { nearby } from "./engine.mjs";
import { uplift } from "./economy.mjs";
import { landRate, sqft } from "./land.mjs";
import { region } from "./region.mjs";

// Names for stations: the nearest of these places.
const names = area
  ? [["Downtown", 0, 0], ...(area.labels || [])]
  : [
  ["Downtown", -10, -300],
  ["UT Austin", 500, -2050],
  ["East Austin", 2560, 80],
  ["South Congress", -850, 2410],
  ["Zilker", -2900, 690],
  ["Bouldin Creek", -1650, 1800],
  ["West Campus", -450, -2450],
  ["Mueller", 3950, -3450],
  ["Holly", 3030, 1450],
  ["Clarksville", -1550, -900],
  ["Hyde Park", 1500, -4670],
  ["Barton Hills", -3700, 2750],
  ["Riverside", 3400, 3060],
  ["Airport", 7180, 7790],
  ["The Domain", 2300, -14900],
  ["Buda", -9400, 20200],
  ["Schertz", -51600, 78700],
  ["Pflugerville", 12100, -19200],
  ["Round Rock", 6200, -26700],
  ["Kyle", -12900, 30700],
  ["San Marcos", -19200, 42500],
  ["New Braunfels", -36700, 62700],
  ["San Antonio", -72200, 93500],
];
// Towns of the wider metro (2020 census) that the list above does not already cover.
for (const [n, x, y] of region.towns)
  if (!names.some(([m, a, b]) => m === n || Math.hypot(x - a, y - b) < 2500))
    names.push([n, x, y]);
// The nearest named place to a point (watch names its lines by route).
export function placeName(p) {
  let best = Infinity,
    name = "";
  for (const [n, x, y] of names) {
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < best) (best = d), (name = n);
  }
  return name;
}
export const keyOf = (p) => p[0] + "," + p[1];
// Nearest place for each station; the closest station keeps the plain name,
// the next ones get 2, 3, … by distance.
export function nameAll(stations) {
  const groups = new Map();
  for (const st of stations) {
    let best = Infinity,
      name = "";
    for (const [n, x, y] of names) {
      const d = Math.hypot(st.p[0] - x, st.p[1] - y);
      if (d < best) {
        best = d;
        name = n;
      }
    }
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push([best, st]);
  }
  const out = new Map();
  for (const [name, list] of groups) {
    list.sort((a, b) => a[0] - b[0]);
    list.forEach(([, st], k) => out.set(keyOf(st.p), k ? name + " " + (k + 1) : name));
  }
  return out;
}

// Columns: key, heading, tooltip, value for sorting.
export const columns = [
  ["on", "On", "Weekday riders getting on here, changes included", (st) => st.on],
  ["off", "Off", "Weekday riders getting off here, changes included", (st) => st.off],
  ["change", "Change", "Riders changing lines here", (st) => st.change],
  ["walk", "Walk", "Riders walking to or from a nearby station to change lines", (st) => st.walk],
  ["full", "Full", "How full the busiest vehicles leaving here are. Over 100%, riders are left behind", (st) => st.full],
  ["wait", "Wait", "Average wait for the most frequent line here, in minutes", (st) => -st.wait],
  ["people", "People", "Residents and jobs within walking distance", (st) => st.people],
  ["land", "Land", "Land value per square metre, and the gain from the station", (st) => st.land],
];

const fullClass = (f) => (f > 1 ? "no" : f > 0.85 ? "part" : "");

export function createStations(ctx) {
  const { ui, $, num, money, button, on, lineName, ink } = ctx;
  ui.stations ??= { sort: "on", all: false };

  // Add what the forecast doesn't know: people nearby and land value.
  function enrich(list, s) {
    const data = ctx.data();
    return list.map((st) => {
      const r = Math.max(...st.lines.map((i) => stationRadius(s.lines[i], st.p))),
        n = data ? nearby(data, st.p, r) : { home: 0, work: 0 },
        gain = uplift(st.p, s.lines, s.month) - 1;
      return {
        ...st,
        home: n.home,
        work: n.work,
        people: n.home + n.work,
        land: landRate(st.p) * sqft,
        gain,
      };
    });
  }

  function cell(label, value, css = "", title = "") {
    return (
      '<span class="m ' +
      css +
      '" data-k="' +
      label +
      '"' +
      (title ? ' title="' + title + '"' : "") +
      ">" +
      value +
      "</span>"
    );
  }

  function rowOf(st, name, s, open) {
    const dots = st.lines
      .map((i) => s.lines[i])
      .filter(Boolean)
      .map((l) => '<i style="color:' + ink(l) + '" title="' + lineName(l) + '">●</i>')
      .join("");
    return (
      '<button class="stn' +
      (open ? " open" : "") +
      '" data-key="' +
      keyOf(st.p) +
      '"><span class="nm">' +
      dots +
      "<b>" +
      name +
      "</b></span>" +
      '<span class="ms">' +
      cell("On", num(st.on)) +
      cell("Off", num(st.off)) +
      cell("Change", num(st.change)) +
      cell("Walk", num(st.walk)) +
      cell("Full", Math.round(st.full * 100) + "%", fullClass(st.full)) +
      cell("Wait", Math.round(st.wait * 10) / 10 + "′") +
      cell("People", num(st.people)) +
      cell(
        "Land",
        "$" + num(st.land) + (st.gain >= 0.005 ? ' <em class="pos">+' + Math.round(st.gain * 100) + "%</em>" : ""),
        "",
        "Per square metre" + (st.gain >= 0.005 ? ", up " + Math.round(st.gain * 100) + "% from the station" : ""),
      ) +
      "</span></button>" +
      (open ? detail(st, s) : "")
    );
  }

  // The open station: each line there with its vehicles, and who lives and works nearby.
  function detail(st, s) {
    const r = ctx.now();
    return (
      '<div class="stnmore">' +
      st.lines
        .map((i) => {
          const l = s.lines[i],
            t = r.stats[i];
          if (!l || !t) return "";
          return ctx.row(
            '<i style="color:' + ink(l) + '">●</i> ' + lineName(l),
            num(t.fleet) + " vehicles · every " + Math.round(t.every * 10) / 10 + " min",
          );
        })
        .join("") +
      ctx.row("Live nearby · work nearby", num(st.home) + " · " + num(st.work)) +
      '<div class="row">' +
      button("stnShow", "Locate") +
      "</div></div>"
    );
  }

  function render() {
    const s = ctx.s(),
      r = ctx.now(),
      v = ui.stations;
    if (!r.stations) {
      // A preview landed without station numbers: ask for a full forecast.
      $("panel").innerHTML = "<h2>Stations</h2><p>Counting riders…</p>";
      ctx.refreshLater(false);
      return;
    }
    if (!r.stations.length) {
      $("panel").innerHTML = "<h2>Stations</h2><p>Open a line in Build to see its stations here.</p>";
      return;
    }
    const list = enrich(r.stations, s),
      named = nameAll(list),
      col = columns.find((c) => c[0] === v.sort) || columns[0];
    list.sort((a, b) => col[3](b) - col[3](a));
    const total = (k) => list.reduce((a, st) => a + st[k], 0),
      crowded = list.filter((st) => st.full > 0.85).length,
      shown = v.all ? list : list.slice(0, 40);
    const tile = (label, value, css = "", title = "") =>
      '<div class="tile ' + css + '" title="' + title + '"><b>' + value + "</b><small>" + label + "</small></div>";
    $("panel").innerHTML =
      "<h2>Stations</h2>" +
      '<div class="tiles">' +
      tile("stations", num(list.length)) +
      tile("get on", num(total("on")), "", "Weekday boardings, changes included") +
      tile("change", num(total("change")), "", "Weekday changes between lines") +
      tile(
        "crowded",
        num(crowded),
        crowded ? "neg" : "",
        "Stations where the busiest vehicles leave over 85% full",
      ) +
      "</div>" +
      '<div class="seg stnsort">' +
      columns
        .map(([k, n, t]) => button("ss" + k, n, v.sort === k ? "active" : ""))
        .join("") +
      "</div>" +
      '<div class="stns"><div class="stn head"><span class="nm">Station</span><span class="ms">' +
      columns.map(([k, n, t]) => '<span class="m" title="' + t + '">' + n + "</span>").join("") +
      "</span></div>" +
      shown.map((st) => rowOf(st, named.get(keyOf(st.p)), s, ui.station === keyOf(st.p))).join("") +
      "</div>" +
      (list.length > shown.length || v.all
        ? '<div class="row">' + button("stnAll", v.all ? "Busiest 40" : "All " + list.length) + "</div>"
        : "");
    for (const [k, , t] of columns) {
      on("ss" + k, () => ((v.sort = k), ctx.panel()));
      $("ss" + k).title = "Sort: " + t;
    }
    if ($("stnAll")) on("stnAll", () => ((v.all = !v.all), ctx.panel()));
    document.querySelectorAll("button.stn").forEach((el) => {
      el.onclick = () => {
        const k = el.dataset.key;
        ui.station = ui.station === k ? null : k;
        ctx.panel();
      };
    });
    const open = list.find((st) => keyOf(st.p) === ui.station);
    if (open && $("stnShow")) on("stnShow", () => ctx.focus([open.p]));
  }

  // A tap on the map opens the nearest station within reach.
  // dist(p): screen distance from the tap to a station.
  function pick(dist, reach) {
    const r = ctx.now();
    let best = reach,
      key = null;
    for (const st of r.stations || []) {
      const d = dist(st.p);
      if (d < best) {
        best = d;
        key = keyOf(st.p);
      }
    }
    if (!key) return false;
    ui.station = key;
    // Keep it in the list even when it isn't among the busiest 40.
    ui.stations.all = true;
    ctx.panel();
    document.querySelector("button.stn.open")?.scrollIntoView({ block: "nearest" });
    return true;
  }
  return { render, pick };
}
