import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { forecast, census, inside, radius } from "../right-of-way/engine.mjs";
import {
  airports,
  apronAt,
  blocked,
  gatherJobs,
  setAeroways,
  air,
  crosses,
  daily,
  fieldLabels,
  runwayAt,
  runways,
  servesAirport,
  underground,
  why,
} from "../right-of-way/airports.mjs";
import { streets } from "../right-of-way/streets.mjs";
const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
setAeroways(JSON.parse(load("aeroways.json")));
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
// As the game does: the jobs on airport grounds sit at the terminal.
const gathered = gatherJobs(data.zones, data.home, data.work);
const owned = [];
for (let i = -3; i <= 3; i++)
  for (let j = -2; j <= 3; j++) owned.push(i + "," + j);
// Downtown to the Austin airport terminal, bored under the 18R runway.
const toAUS = {
  mode: 2,
  fare: 2.5,
  method: "deep",
  points: [
    [-300, -2050],
    [-10, -300],
    [2560, 80],
    [3400, 3060],
    [5500, 5600],
    [7300, 7150],
  ],
};

test("FAA 2025 boardings become trips a day at AUS and SAT", () => {
  const aus = airports.find((a) => a.code === "AUS"),
    sat = airports.find((a) => a.code === "SAT");
  assert.equal(aus.enplaned, 10651727);
  assert.equal(sat.enplaned, 5237816);
  assert.equal(Math.round(daily(aus)), 58366);
  assert.equal(Math.round(daily(sat)), 28700);
});

test("every runway is in the study area at about its published length", () => {
  // Published lengths in metres (FAA via AirNav and OurAirports), in table order.
  const lengths = [
    3734, 2743, 2592, 2591, 1682, 1524, 1258, 1836, 1929, 1707, 1589, 1982,
    1635, 3520, 2545, 2546,
    // Wider metro airfields (published lengths, feet x 0.3048).
    1249, 1525, 1219, 1161, 1198, 1220, 1219, 1041, 1526, 914, 914, 1524, 1646,
    1052, 1690, 1829, 983, 1036, 1219,
  ];
  assert.equal(runways.length, lengths.length);
  runways.forEach((r, i) => {
    assert.ok(inside([r[2], r[3]]) && inside([r[4], r[5]]), r[0] + r[1]);
    const m = Math.hypot(r[4] - r[2], r[5] - r[3]);
    assert.ok(
      // The map's flat projection stretches east-west distances about 1% at
      // the southern edge (Atascosa County), so allow 1.5%.
      Math.abs(m - lengths[i]) / lengths[i] < 0.015,
      r[0] + r[1] + " " + m,
    );
  });
  for (const a of airports)
    assert.ok(
      runways.some((r) => r[0] === a.code),
      a.code + " has runways",
    );
});

test("ground and elevated track, buses and stations stay off runways; tunnels go under", () => {
  const across = [
      [
        [4800, 7600],
        [9500, 7600],
      ],
    ],
    beside = [
      [
        [4800, 4000],
        [9500, 4000],
      ],
    ];
  for (const method of ["surface", "elevated"]) {
    const r = blocked(across, 2, method);
    assert.equal(r?.[0], "AUS");
    assert.match(why(r, 2), /Cut & cover or Deep tunnel/);
  }
  assert.ok(blocked(across, 0, "road"), "buses");
  assert.match(why(blocked(across, 0, "road"), 0), /Roads don't cross/);
  for (const method of ["cut", "deep"]) {
    assert.ok(underground(2, method));
    assert.equal(blocked(across, 2, method), null);
  }
  assert.equal(blocked(beside, 2, "surface"), null);
  // A bend sitting on a runway, and track along it, count too.
  assert.ok(
    blocked(
      [
        [
          [5000, 7000],
          [6180, 7500],
          [5000, 8000],
        ],
      ],
      3,
      "surface",
    ),
  );
  assert.ok(crosses([6180, 6500], [6200, 9000]));
  assert.equal(runwayAt([6180, 7500])[1], "18R/36L");
  assert.equal(
    runwayAt([7200, 7500]),
    null,
    "the terminal area between runways is free",
  );
  assert.equal(runwayAt([6210, 7500]), null);
  assert.ok(runwayAt([6210, 7500], 20), "a station needs a little clearance");
});

test("no mapped road crosses a runway, so bus routes never meet one", () => {
  const buf = load("streets.bin");
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
    view = new DataView(ab);
  let hits = 0;
  for (let k = 4; k < ab.byteLength; ) {
    const n = view.getUint32(k + 8, true);
    let x = view.getInt32(k + 12, true),
      y = view.getInt32(k + 16, true);
    k += 20;
    for (let j = 1; j < n; j++) {
      const nx = x + view.getInt8(k++),
        ny = y + view.getInt8(k++);
      if (crosses([x, y], [nx, ny])) hits++;
      x = nx;
      y = ny;
    }
  }
  assert.equal(hits, 0);
  assert.ok(streets(ab));
});

test("a line to the terminal carries air passengers; one that misses it carries none", () => {
  const none = forecast({ lines: [], sites: [], owned }, data);
  assert.deepEqual(
    none.airports.map((a) => [a.code, a.trips, a.riders]),
    [
      ["AUS", 58366, 0],
      ["SAT", 28700, 0],
    ],
  );
  const r = forecast({ lines: [toAUS], sites: [], owned, month: 24 }, data);
  const aus = r.airports.find((a) => a.code === "AUS");
  assert.ok(
    aus.riders > 500 && aus.riders < aus.trips * 0.2,
    aus.riders + " of " + aus.trips,
  );
  assert.equal(r.stats[0].air, aus.riders, "line counts its air riders");
  assert.equal(r.airports.find((a) => a.code === "SAT").riders, 0);
  const short = { ...toAUS, points: toAUS.points.slice(0, 4) };
  const s = forecast({ lines: [short], sites: [], owned, month: 24 }, data);
  assert.equal(s.airports.find((a) => a.code === "AUS").riders, 0);
  assert.ok(!s.stats[0].air);
  assert.ok(r.rides > s.rides + aus.riders * 0.5);
});

test("air passengers add to the network's rides", () => {
  const port = airports.splice(0);
  let without;
  try {
    without = forecast(
      { lines: [toAUS], sites: [], owned, month: 24 },
      data,
    ).rides;
  } finally {
    airports.push(...port);
  }
  const r = forecast({ lines: [toAUS], sites: [], owned, month: 24 }, data);
  const air = r.airports[0].riders;
  assert.ok(
    Math.abs(r.rides - without - air) <= 2,
    r.rides + " " + without + " " + air,
  );
});

test("every airfield with a runway has a map label; only AUS and SAT show trips", () => {
  const labels = fieldLabels();
  for (const code of new Set(runways.map((r) => r[0]))) {
    const label = labels.find(([name]) => name.startsWith("✈ " + code + " "));
    assert.ok(label, code + " labelled");
    assert.ok(inside([label[1], label[2]]), code + " label in the study area");
    if (airports.some((a) => a.code === code))
      assert.match(label[0], /k\/day$/);
    else assert.doesNotMatch(label[0], /day/);
  }
});

// Logan: airport jobs belong by the terminal and its name tag, so one station
// inside the airport's built footprint serves both workers and travellers.
test("airport jobs gather at the terminal buildings, labelled just above", () => {
  const labels = fieldLabels();
  for (const a of airports) {
    const here = data.zones.reduce((n, z, i) => n + (z[0] === a.terminal[0] && z[1] === a.terminal[1] ? data.work[i] : 0), 0);
    assert.ok(gathered[a.code] >= 1000 && here === gathered[a.code], a.code + " jobs at the terminal: " + here);
    assert.ok(Math.hypot(a.terminal[0] - a.p[0], a.terminal[1] - a.p[1]) < 1500, a.code + " terminal near the airport");
    assert.ok(!runwayAt(a.terminal, 30), a.code + " terminal off the runways");
    assert.ok(!apronAt(a.terminal, 10), a.code + " terminal off the aprons");
    const [, x, y] = labels.find(([n]) => n.startsWith("✈ " + a.code + " "));
    assert.equal(x, a.terminal[0]);
    assert.ok(y < a.terminal[1] - 250 && y > a.terminal[1] - 500);
  }
  // Homes and the jobs off the grounds stay where the census has them.
  assert.ok(data.zones.some((z, i) => data.work[i] > 500 && Math.hypot(z[0] - 7300, z[1] - 7050) > 3000));
});

test("aprons are closed to surface and elevated track, like runways", () => {
  const sat = airports[1];
  // Straight across SAT's terminal apron, north of Terminals A and B.
  const legs = [[[sat.terminal[0], sat.terminal[1] + 200], [sat.terminal[0], sat.terminal[1] - 700]]];
  const r = blocked(legs, 2, "elevated");
  assert.ok(r, "blocked");
  assert.equal(blocked(legs, 2, "deep"), null, "tunnels pass under");
  assert.match(why(r, 2), /SAT (apron|runway)/);
});

test("one station on the jobs cell picks up air passengers at AUS and SAT", () => {
  const end = (p) => ({ ...toAUS, points: [...toAUS.points.slice(0, 5), p] });
  const [aus, sat] = airports;
  const toSAT = {
    mode: 0,
    fare: 2,
    method: "surface",
    points: [[-72200, 93500], [-71500, 88000], [-70500, 84000], sat.terminal],
  };
  const on = forecast(
    { lines: [end(aus.terminal)], sites: [], owned, month: 24 },
    data,
  );
  const s = forecast({ lines: [toSAT], sites: [], owned, month: 24 }, data);
  assert.ok(on.airports[0].riders > 1500, "AUS " + on.airports[0].riders);
  assert.ok(s.airports[1].riders > 100, "SAT " + s.airports[1].riders);
  // The old pickup cell at AUS, 500 m north, now loses to the jobs cell.
  const off = forecast(
    { lines: [end([7250, 8250])], sites: [], owned, month: 24 },
    data,
  );
  assert.ok(on.airports[0].riders > off.airports[0].riders);
});

// Logan: an airplane badge marks a station that serves an airport, and the
// planner shades where one must go. Both use servesAirport, so it must agree
// with the forecast: a stop within a short walk of the terminal (air.walk)
// carries air riders, one past it carries none, for every service (Logan,
// Dec 23 2026: a station 1 km away doesn't serve the airport).
test("the airplane badge rule matches who carries air riders", () => {
  const [aus] = airports;
  for (const mode of [0, 2, 3]) {
    const r = radius[mode],
      w = Math.min(r, air.walk);
    for (const [off, serves] of [
      [w - 60, true],
      [w + 60, false],
    ]) {
      const p = [aus.terminal[0], aus.terminal[1] - off];
      assert.equal(!!servesAirport(p, r), serves, mode + " " + off);
      const line = {
        ...toAUS,
        mode,
        method: mode >= 2 ? "deep" : "surface",
        points: [...toAUS.points.slice(0, 4), p],
      };
      const f = forecast({ lines: [line], sites: [], owned, month: 24 }, data);
      const riders = f.airports.find((a) => a.code === "AUS").riders;
      assert.equal(riders > 0, serves, mode + " " + off + " " + riders);
    }
  }
});

test("airport grounds take no developments; stations by the terminal still serve it", async () => {
  const { airportGrounds, onGrounds, servesAirport, airports } = await import("../right-of-way/airports.mjs");
  const aus = airportGrounds.find((g) => g.code === "AUS");
  const sq = ([x, y], h = 25) => [
    [x - h, y - h],
    [x + h, y - h],
    [x + h, y + h],
    [x - h, y + h],
  ];
  // The shops the watch planner built by the AUS terminal.
  assert.equal(onGrounds(sq([7300, 7650])), "AUS");
  assert.equal(onGrounds(sq([7250, 7750], 2000)), "AUS", "a big lot around the grounds touches them");
  assert.equal(onGrounds(sq([0, 0])), null, "downtown is free");
  assert.ok(aus.box[0] < 6141 && aus.box[2] > 8276, "both runways inside");
  assert.equal(servesAirport(airports[0].terminal)?.code, "AUS");
});

test("mapped airport outlines replace the drawn grounds; buildings and aprons load", async () => {
  const m = await import("../right-of-way/airports.mjs");
  const before = m.airportGrounds.length;
  m.setAeroways({
    grounds: [{ code: "AUS", ring: [6000, 5000, 9000, 5000, 9000, 10500, 6000, 10500] }],
    buildings: [[7200, 7700, 7300, 7700, 7300, 7760, 7200, 7760]],
    aprons: [[7100, 7600, 7400, 7600, 7400, 7650]],
  });
  const aus = m.airportGrounds.filter((g) => g.code === "AUS");
  assert.equal(aus.length, 1);
  assert.equal(aus[0].mapped, true);
  assert.deepEqual(aus[0].box, [6000, 5000, 9000, 10500]);
  assert.equal(m.airportGrounds.length, before);
  assert.equal(m.aeroways.buildings.length, 1);
  assert.equal(m.aeroways.aprons[0].ring.length, 3);
  assert.equal(m.onGrounds([[8500, 10000], [8600, 10000], [8600, 10100]]), "AUS");
});

// Logan: the watch computer laid light rail straight across the AUS
// airfield with stations by a runway. The whole airfield is airside now.
test("the airfield is airside: no surface or elevated track or station on it, the terminal stays reachable", async () => {
  const { buildAirside, airsideAt } = await import("../right-of-way/airports.mjs");
  const base = JSON.parse(load("base.json")),
    road = JSON.parse(load("road.json")).road,
    cells = new Map();
  for (const layer of [base.main, base.hwy, road])
    for (const list of Object.values(layer))
      for (const l of list)
        for (let i = 2; i < l.length; i += 2) {
          const seg = [l[i - 2], l[i - 1], l[i], l[i + 1]],
            k = Math.floor((seg[0] + seg[2]) / 2 / 1000) + "," + Math.floor((seg[1] + seg[3]) / 2 / 1000);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(seg);
        }
  const near = (p, r) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const [ax, ay, bx, by] of cells.get(Math.floor(p[0] / 1000) + i + "," + (Math.floor(p[1] / 1000) + j)) || []) {
          const dx = bx - ax, dy = by - ay,
            t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
          if (Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy) < r) return true;
        }
    return false;
  };
  buildAirside(near);
  const [aus, sat] = airports;
  for (const a of airports) assert.equal(airsideAt(a.terminal), null, a.code + " terminal is landside");
  // Between the AUS runways, south of the terminal: airside.
  assert.equal(airsideAt([7200, 9500]), "AUS");
  assert.equal(airsideAt([6300, 7500]), "AUS", "beside runway 18R");
  // Downtown: no airfield.
  assert.equal(airsideAt([0, 0]), null);
  // Straight from the west across runway 18R's side to the terminal, on a
  // viaduct: refused; in a deep tunnel: fine.
  const across = [[[4500, 7100], aus.terminal]];
  const r = blocked(across, 2, "elevated");
  assert.ok(r, "elevated over the airfield's tarmac is refused");
  assert.equal(blocked(across, 2, "deep"), null);
  // Logan: viaducts may cross the airfield's grass and roads, not its tarmac
  // or buildings. Somewhere airside but off the tarmac, a viaduct passes and
  // track on the ground doesn't.
  const { aeroways, AIRSIDE, TARMAC } = await import("../right-of-way/airports.mjs");
  const f = aeroways.airside.find((v) => v.code === "AUS");
  const k = f.air.findIndex((v) => (v & AIRSIDE) && !(v & TARMAC) && true);
  assert.ok(k >= 0, "AUS has airside grass");
  const g = [f.x0 + ((k % f.w) + 0.5) * f.cell, f.y0 + (Math.floor(k / f.w) + 0.5) * f.cell];
  const step = [[g, [g[0] + 1, g[1] + 1]]];
  assert.ok(blocked(step, 2, "surface"), "ground track stays off the airside");
  assert.equal(blocked(step, 2, "elevated"), null, "a viaduct may pass over grass");
  assert.ok(airsideAt([6300, 7500], TARMAC), "runway side is tarmac");
  // From the north, down the terminal road, it reaches the doors.
  assert.equal(blocked([[[aus.terminal[0], aus.terminal[1] - 900], aus.terminal]], 2, "surface"), null, "north approach is landside");
  assert.equal(airsideAt([sat.terminal[0], sat.terminal[1] - 1200]), "SAT", "SAT runways' side");
});
