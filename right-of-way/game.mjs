import {
  modes,
  quote,
  census,
  forecast,
  tile,
  distance,
  inside,
} from "./engine.mjs";
import { createMap, colors } from "./map.mjs";
const $ = (id) => document.getElementById(id);
const key = "right-of-way.tx.1",
  num = (n) => Math.round(n).toLocaleString("en-US");
const money = (n) =>
  (n < 0 ? "−" : "") +
  "$" +
  (Math.abs(n) < 1
    ? num(Math.abs(n) * 1000) + "k"
    : Math.abs(n).toFixed(2) + "M");
const row = (a, b) =>
  '<div class="row"><span>' + a + "</span><b>" + b + "</b></div>";
const button = (id, label, css = "", disabled = false) =>
  '<button id="' +
  id +
  '" class="' +
  css +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  label +
  "</button>";
const on = (id, f) => ($(id).onclick = f);
const icon = (d) =>
  '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  d +
  '"/></svg>';
let message;
function notify(t) {
  clearTimeout(message);
  $("notice").textContent = t;
  $("notice").hidden = false;
  message = setTimeout(() => ($("notice").hidden = true), 3400);
}
const initial = {
  cash: 850,
  owned: ["-1,-1", "0,-1", "-1,0", "0,0"],
  lines: [],
  sites: [],
  drawings: [],
  month: 0,
  bonus: false,
};
let s = initial;
try {
  s = JSON.parse(localStorage.getItem(key)) || initial;
} catch {}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(s));
  } catch {
    notify("Storage unavailable. Progress cannot be saved.");
  }
}
const ui = {
  tab: 0,
  selected: "",
  draft: { points: [], mode: 0, fare: 1.25 },
  grid: true,
  ink: true,
  opacity: 0.3,
  heat: "",
  actual: false,
  marker: -1,
  site: null,
};
const d = ui.draft;
let speed = 0,
  results,
  data,
  map,
  collapsed = false;
const canvas = $("map");
async function file(path) {
  const res = await fetch(path);
  if (!res.ok) throw Error(path);
  return path.endsWith(".bin")
    ? new Uint16Array(await res.arrayBuffer())
    : res.json();
}
async function start() {
  const [base, roads, zones, od] = await Promise.all(
    ["base.json", "road.json", "zones.json", "commutes.bin"].map(file),
  );
  data = census(zones, od);
  $("source").innerHTML =
    '<a href="https://lehd.ces.census.gov/data/">US Census LODES 8</a> · Texas 2022 JT01 primary jobs. ' +
    num(data.total) +
    " home–work links aggregated to 500 m cells between Round Rock and San Antonio.";
  map = createMap(canvas, { ...base, ...roads }, data, s, ui);
  $("notice").hidden = true;
  setup();
  refresh();
}
function status() {
  $("cash").textContent = money(s.cash);
  $("rides").textContent = num(results.rides);
  $("net").textContent = (results.net >= 0 ? "+" : "") + money(results.net);
  $("net").style.color = results.net >= 0 ? "#82e2bc" : "#ff9678";
  $("date").textContent = new Date(2026, s.month, 1).toLocaleDateString(
    "en-US",
    { month: "short", year: "numeric" },
  );
}
function refresh() {
  results = forecast(s, data);
  if (results.rides >= 10000 && !s.bonus) {
    s.cash += 500;
    s.bonus = true;
    notify("10,000 rides! Regional grant awarded · $500M");
  }
  status();
  panel();
  map.render();
  save();
}
function month() {
  s.month++;
  s.cash += results.net;
  let change = false;
  for (const lot of s.sites)
    if (lot.phase === "building" && lot.opens <= s.month) {
      lot.phase = "open";
      change = true;
      notify(lot.name + " opened");
    }
  if (change) refresh();
  else {
    status();
    save();
    if (ui.tab === 3 && ui.site?.phase === "building") panel();
  }
}
function play(n) {
  speed = n;
  $("speed").innerHTML = [
    icon("M8 5v14M16 5v14"),
    icon("M7 4l12 8-12 8z"),
    icon("M2 6l9 6-9 6zM12 6l9 6-9 6z"),
  ]
    .map((t, i) => button("sp" + i, t, i === speed ? "active" : ""))
    .join("");
  ["Pause", "One month every 5 seconds", "One month per second"].forEach(
    (name, i) => {
      $("sp" + i).title = name;
      on("sp" + i, () => play(i));
    },
  );
}
function pay(cost, action) {
  if (s.cash < cost)
    return notify(
      "Insufficient funds · need " + money(cost - s.cash) + " more",
    );
  s.cash -= cost;
  action();
  refresh();
}
function fare(l, id) {
  return row(
    "Single ticket · USD",
    '<input aria-label="Ticket price in dollars" type="number" min="0" max="250" step=".25" id="' +
      id +
      '" value="' +
      l.fare.toFixed(2) +
      '">',
  );
}
function readFare(id, l) {
  const n = $(id).valueAsNumber;
  if (!Number.isFinite(n) || n < 0 || n > 250) {
    notify("Choose a fare between $0 and $250");
    $(id).value = l.fare;
    return false;
  }
  l.fare = Math.round(n * 100) / 100;
  return true;
}
function build() {
  const q = quote(d, s.owned),
    ready = d.points.length >= 2;
  const f = ready ? forecast({ ...s, lines: [...s.lines, d] }, data) : null;
  const estimate = f?.stats.at(-1);
  $("panel").innerHTML =
    '<h2>Build a line</h2><small>Service type</small><div class="modes">' +
    modes
      .map(([name, , rate], i) =>
        button(
          "mode" + i,
          name + "<span>" + money(rate).replace(".00", "") + " / km</span>",
          d.mode === i ? "active" : "",
        ),
      )
      .join("") +
    "</div>" +
    fare(d, "ticket") +
    row("Stops · " + q.km.toFixed(1) + " km", d.points.length) +
    (ready
      ? row("Forecast rides / weekday", num(estimate.rides)) +
        row("Farebox / month", money(estimate.revenue)) +
        row("Operations / month", money(q.expense)) +
        (q.rights ? row("Included corridor rights", money(q.rights * 2)) : "")
      : "") +
    (d.points.length
      ? '<div class="row">' +
        button("undoStop", "Undo stop") +
        button("cancel", "Clear route") +
        "</div>"
      : "") +
    button(
      "open",
      ready
        ? "Open line · " + money(q.cost)
        : "Place " +
            (2 - d.points.length) +
            " stop" +
            (d.points.length ? "" : "s"),
      "primary",
      !ready,
    ) +
    '<div class="hint">' +
    (ready
      ? "Dashed line is your preview. Cost includes stops and vehicles."
      : d.points.length
        ? "Choose another stop at least 150 m away."
        : "Click the map to place stops. Try South Congress → Downtown → UT Austin. Drag to pan and scroll to zoom.") +
    "</div>";
  modes.forEach((m, i) =>
    on("mode" + i, () => {
      if (i < 3 && quote({ ...d, mode: i }, s.owned).rights)
        return notify("Local lines need unlocked tiles along the whole route.");
      d.mode = i;
      d.fare = [1.25, 2, 2.5, 6, 25][i];
      panel();
      map.render();
    }),
  );
  $("ticket").oninput = () => {
    const n = $("ticket").valueAsNumber;
    if (Number.isFinite(n) && n >= 0 && n <= 250) {
      d.fare = Math.round(n * 100) / 100;
      if (ready) {
        const t = forecast({ ...s, lines: [...s.lines, d] }, data).stats.at(-1);
        const fields = $("panel").querySelectorAll(".row b");
        fields[2].textContent = num(t.rides);
        fields[3].textContent = money(t.revenue);
      }
    }
  };
  $("ticket").onchange = () => readFare("ticket", d);
  if (d.points.length) {
    on("undoStop", () => {
      d.points.pop();
      panel();
      map.render();
    });
    on("cancel", () => {
      d.points = [];
      panel();
      map.render();
    });
  }
  on(
    "open",
    () =>
      readFare("ticket", d) &&
      pay(q.cost, () => {
        s.lines.push({ ...d });
        d.points = [];
        ui.tab = 1;
        notify("Line " + s.lines.length + " open · press play to advance time");
      }),
  );
}
function network() {
  const r = results;
  $("panel").innerHTML =
    "<h2>My network</h2><small>Monthly ledger</small>" +
    row("Transit grants", money(r.grant)) +
    row("Fare revenue", money(r.farebox)) +
    row("Net rental income", money(r.rent)) +
    row("Operating costs", money(-r.ops)) +
    '<div class="hint">' +
    (s.bonus
      ? "Regional grant earned · $500M"
      : num(r.rides) +
        " / " +
        (r.rides < 1000
          ? "1,000 weekday rides"
          : "10,000 rides for a $500M grant")) +
    "</div>" +
    (s.lines.length
      ? ""
      : "<p>Start a line in Build. Change fares here once it opens.</p>") +
    s.lines
      .map((l, i) => {
        const t = r.stats[i];
        return (
          '<hr><h3><span style="color:' +
          colors[i % 6] +
          '">●</span> ' +
          modes[l.mode][0] +
          " " +
          (i + 1) +
          " · " +
          t.km.toFixed(1) +
          " km</h3>" +
          fare(l, "fare" + i) +
          row("Potential commuters", num(t.market)) +
          row("Weekday rides", num(t.rides)) +
          row("Monthly farebox", money(t.revenue)) +
          row("Monthly operations", money(t.expense)) +
          '<div class="row">' +
          button("show" + i, "Locate") +
          button("close" + i, "Retire line") +
          "</div>"
        );
      })
      .join("");
  s.lines.forEach((l, i) => {
    $("fare" + i).onchange = () => {
      if (readFare("fare" + i, l)) refresh();
    };
    on("show" + i, () => map.focus(l.points));
    on("close" + i, () => {
      if (confirm("Retire this line permanently? No refund.")) {
        s.lines.splice(i, 1);
        refresh();
      }
    });
  });
}
const districts = {};
function district(k) {
  if (districts[k]) return districts[k];
  let h = 0,
    w = 0;
  data.zones.forEach((p, i) => {
    if (tile(p) === k) {
      h += data.home[i];
      w += data.work[i];
    }
  });
  return (districts[k] = {
    h,
    w,
    cost: Math.min(75, 1 + Math.round((h + w) / 1400)),
  });
}
function appendPanel(markup) {
  $("panel").insertAdjacentHTML("beforeend", markup);
}
function expand() {
  const k = ui.selected,
    open = s.owned.includes(k);
  $("panel").innerHTML =
    "<h2>Expand territory</h2>" +
    row("Owned districts", s.owned.length) +
    "<p>Click a 4 × 4 km tile anywhere in the corridor. Use the city list to jump between metros. Darker land lies outside the study area.</p>";
  if (k) {
    const { h, w, cost } = district(k);
    appendPanel(
      '<hr><small id="districtName"></small>' +
        row("Resident workers", num(h)) +
        row("Jobs", num(w)) +
        button(
          "unlock",
          open ? "Already unlocked" : "Unlock · " + money(cost),
          "primary",
          open,
        ),
    );
  }
  appendPanel(
    '<div class="hint">Regional and high-speed lines can cross locked tiles with corridor rights. Unlock both station areas.</div>',
  );
  if (k) $("districtName").textContent = "District " + k;
  if (k && !open)
    on("unlock", () => pay(district(k).cost, () => s.owned.push(k)));
}
const projects = [
  ["Townhomes", 8.2, 28, 0, 0.044, 10],
  ["Apartments", 27, 145, 0, 0.165, 16],
  ["Mixed use", 48, 210, 110, 0.31, 22],
  ["Offices", 38, 0, 520, 0.24, 18],
];
function land() {
  const lot = ui.site;
  $("panel").innerHTML =
    "<h2>Station development</h2><p>Click within 900 m of an open stop to inspect a simulated 2-acre lot. Zoom in to select nearby sites.</p>";
  if (!lot) return;
  const { phase, cost, occupied } = lot;
  appendPanel(
    "<hr><small>" +
      (occupied ? "Redevelopment" : "Greenfield") +
      ' · <span id="phase"></span></small>' +
      row("Nearby workers at home", num(lot.h)) +
      row("Nearby jobs", num(lot.w)),
  );
  $("phase").textContent = phase;
  if (phase === "listed") {
    appendPanel(
      row(occupied ? "Owner buyout" : "Land purchase", money(cost)) +
        row(occupied ? "Demolition" : "Site utilities", money(lot.clear)) +
        button("buy", "Acquire · " + money(cost), "primary"),
    );
    on("buy", () =>
      pay(cost, () => {
        lot.phase = "owned";
        s.sites.push(lot);
      }),
    );
  } else if (phase === "owned") {
    appendPanel(
      button(
        "clear",
        (occupied ? "Demolish" : "Add utilities") + " · " + money(lot.clear),
        "primary",
      ),
    );
    on("clear", () => pay(lot.clear, () => (lot.phase = "ready")));
  } else if (phase === "ready") {
    appendPanel(
      projects
        .map(
          ([name, c, r, j, rent, time], i) =>
            button("p" + i, name + " · " + money(c), "primary") +
            "<p>" +
            r +
            " workers · " +
            j +
            " jobs · " +
            time +
            " months<br>" +
            money(rent) +
            " net rent / month</p>",
        )
        .join(""),
    );
    projects.forEach(([name, c, residents, jobs, rent, time], i) =>
      on("p" + i, () =>
        pay(c, () =>
          Object.assign(lot, {
            name,
            residents,
            jobs,
            rent,
            opens: s.month + time,
            phase: "building",
          }),
        ),
      ),
    );
  } else {
    appendPanel(
      '<h3 id="projectName"></h3>' +
        row("Workers · jobs", num(lot.residents) + " · " + num(lot.jobs)) +
        row(
          phase === "open" ? "Net rent / month" : "Time to open",
          phase === "open" ? money(lot.rent) : lot.opens - s.month + " months",
        ),
    );
    $("projectName").textContent = lot.name;
  }
}
function panel() {
  for (let i = 0; i < 4; i++)
    $("tab" + i).classList.toggle("active", ui.tab === i && !collapsed);
  if (collapsed) {
    $("panel").innerHTML = "";
    return;
  }
  const pos = $("panel").scrollTop,
    outer = $("tabs").parentNode.scrollTop;
  [build, network, expand, land][ui.tab]();
  $("panel").scrollTop = pos;
  $("tabs").parentNode.scrollTop = outer;
}
function click(p) {
  if (collapsed) return;
  const k = tile(p),
    mid = k.split(",").map((v) => v * 4000 + 2000);
  if (!inside(mid)) return notify("Outside the Texas study area");
  if ((ui.tab === 0 || ui.tab === 3) && map.water(p))
    return notify("Choose a site on dry land");
  if (ui.tab === 2) ui.selected = k;
  else if (ui.tab === 1) return;
  else if (!s.owned.includes(k))
    return notify("Locked tile · use Expand to purchase it");
  else if (ui.tab === 0) {
    if (d.points.length && distance(d.points.at(-1), p) < 150)
      return notify("Stops must be 150 m apart");
    d.points.push(p);
    if (d.mode < 3 && quote(d, s.owned).rights) {
      d.points.pop();
      return notify("Unlock the tiles between stops first");
    }
  } else {
    const point = p.map((v) => Math.floor(v / 100) * 100 + 50);
    if (map.water(point)) return notify("This lot overlaps water");
    const existing =
      s.sites.find((a) => distance(point, a.p) < 1) ||
      s.sites.find((a) => distance(map.screen(a.p), map.screen(p)) < 9);
    if (existing) ui.site = existing;
    else {
      if (!s.lines.some((l) => l.points.some((a) => distance(a, point) <= 900)))
        return notify("Select land within the shaded station area");
      let h = 0,
        w = 0;
      data.zones.forEach((z, i) => {
        if (distance(point, z) < 400) {
          h += data.home[i];
          w += data.work[i];
        }
      });
      const occupied = h + w > 180;
      ui.site = {
        p: point,
        occupied,
        h,
        w,
        cost: occupied ? Math.min(40, 3 + (h + w) * 0.004) : 0.65,
        clear: occupied ? 1.1 : 1.8,
        phase: "listed",
      };
    }
  }
  panel();
  map.render();
}
const inks = ["#ea3c39", "#2367e0", "#098552", "#ffb600", "#9136c6"];
const history = [];
function remember() {
  history.push(structuredClone(s.drawings));
  if (history.length > 20) history.shift();
}
function marker(i) {
  ui.marker = i;
  for (let j = 0; j <= 5; j++) $("pen" + j).classList.toggle("active", j === i);
  canvas.style.cursor = i >= 0 ? "crosshair" : "grab";
  if (i >= 0) ui.ink = $("ink").checked = true;
  map.render();
}
function draw(p) {
  const a = map.world(p);
  if (ui.marker === 5) {
    const next = [];
    for (const [color, ...points] of s.drawings) {
      let part = [];
      for (const v of points) {
        if (distance(p, map.screen(v)) < 15) {
          if (part.length) next.push([color, ...part]);
          part = [];
        } else part.push(v);
      }
      if (part.length) next.push([color, ...part]);
    }
    s.drawings = next;
  } else {
    const path = s.drawings.at(-1);
    if (path.length === 1 || distance(p, map.screen(path.at(-1))) > 1)
      path.push(a);
  }
  map.render();
}
function pointers() {
  let start, last, moved, painting;
  const touches = new Map();
  const point = (e) => [
    e.clientX,
    e.clientY - canvas.getBoundingClientRect().top,
  ];
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    start = last = point(e);
    touches.set(e.pointerId, last);
    moved = touches.size > 1;
    painting = ui.marker >= 0 && !moved && e.button === 0;
    if (painting) {
      remember();
      if (ui.marker < 5) s.drawings.push([inks[ui.marker]]);
      draw(last);
    }
  };
  canvas.onpointermove = (e) => {
    if (!touches.has(e.pointerId)) {
      if (ui.heat) {
        const [x, y] = map
          .world(point(e))
          .map((v) => Math.floor(v / 500) * 500 + 250);
        const id = data.zones.findIndex((z) => z[0] === x && z[1] === y);
        $("inspect").textContent =
          num(data.home[id] || 0) +
          " resident workers · " +
          num(data.work[id] || 0) +
          " jobs";
      }
      return;
    }
    const p = point(e);
    if (touches.size === 2) {
      const other = [...touches.keys()].find((k) => k !== e.pointerId),
        o = touches.get(other);
      map.zoom(
        distance(p, o) / Math.max(1, distance(touches.get(e.pointerId), o)),
        o,
      );
    } else if (painting) {
      const n = Math.ceil(distance(p, last) / 4);
      for (let j = 1; j <= n; j++)
        draw(p.map((v, k) => last[k] + ((v - last[k]) * j) / n));
    } else if (moved || distance(start, p) > 4) {
      moved = true;
      map.pan(p[0] - last[0], p[1] - last[1]);
    }
    touches.set(e.pointerId, p);
    last = p;
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    touches.delete(e.pointerId);
    if (painting) save();
    else if (!moved && e.type === "pointerup" && e.button === 0)
      click(map.world(point(e)));
    if (touches.size) last = [...touches.values()][0];
    painting = false;
    moved = true;
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    map.zoom(Math.exp(-Math.sign(e.deltaY) * 0.2), point(e));
  };
}
function setup() {
  const shapes = [
    "M4 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M4 8v6q0 5 5 5h6M16 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
    "M3 6h18M3 12h18M3 18h18M7 3v6M16 9v6M10 15v6",
    "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17h7m-3.5-3.5v7",
    "M2 21h20M4 20V8h6v12M10 20V3h9v17M14 7h1m-1 4h1m-1 4h1",
  ];
  $("tabs").innerHTML = ["Build", "Lines", "Expand", "Develop"]
    .map((n, i) => button("tab" + i, icon(shapes[i]) + n))
    .join("");
  shapes.forEach((_, i) =>
    on("tab" + i, () => {
      collapsed = ui.tab === i && !collapsed;
      ui.tab = i;
      marker(-1);
      panel();
      $("panel").scrollTop = 0;
      $("tabs").parentNode.scrollTop = 0;
    }),
  );
  $("markers").innerHTML =
    inks
      .map((col, i) => button("pen" + i, '<i style="--c:' + col + '"></i>'))
      .join("") +
    button("pen5", icon("M3 15 15 3l7 7-11 11H8zM7 11l8 8M10 21h12")) +
    button("undo", icon("M9 4 3 10l6 6M3 10h12a5 5 0 0 1 0 10h-3")) +
    button("wipe", "Clear all");
  ["Red", "Blue", "Green", "Yellow", "Purple", "Eraser"].forEach((name, i) => {
    $("pen" + i).title = i === 5 ? name : name + " marker";
    $("pen" + i).setAttribute("aria-label", $("pen" + i).title);
    on("pen" + i, () => marker(ui.marker === i ? -1 : i));
  });
  $("undo").title = "Undo drawing";
  on("undo", () => {
    if (history.length) {
      s.drawings = history.pop();
      save();
      map.render();
    }
  });
  on("wipe", () => {
    if (confirm("Clear all planning drawings?")) {
      remember();
      s.drawings = [];
      save();
      map.render();
    }
  });
  on("plus", () => map.zoom(1.5));
  on("minus", () => map.zoom(1 / 1.5));
  on("center", () => {
    map.go(0);
    $("city").selectedIndex = 0;
  });
  $("city").onchange = () => map.go($("city").selectedIndex);
  $("layers").innerHTML =
    icon("M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5") + "Layers";
  on("layers", () => ($("legend").hidden = !$("legend").hidden));
  for (const name of ["grid", "ink", "actual", "opacity", "heat"])
    $(name).oninput = (e) => {
      ui[name] =
        name === "opacity"
          ? e.target.value / 100
          : name === "heat"
            ? e.target.value
            : e.target.checked;
      if (!ui.ink) marker(-1);
      $("inspect").hidden = !ui.heat;
      map.render();
    };
  on("help", () => {
    play(0);
    document.querySelector("dialog").showModal();
  });
  on("close", () => document.querySelector("dialog").close());
  on("reset", () => {
    if (confirm("Delete your local Right of Way save and start again?")) {
      localStorage.removeItem(key);
      location.reload();
    }
  });
  pointers();
  play(0);
  let elapsed = 0;
  setInterval(() => {
    if (speed && ++elapsed >= (speed === 1 ? 5 : 1)) {
      elapsed = 0;
      month();
    }
  }, 1000);
}
start().catch((e) => {
  console.error(e);
  $("notice").textContent = "Could not load the regional map. Reload to retry.";
});
