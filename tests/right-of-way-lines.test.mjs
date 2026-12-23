import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  palette,
  nextColor,
  migrate,
  create,
  insertion,
  addStop,
  removeStop,
  editCost,
  withoutStation,
  drawn,
  splitLeg,
  track,
  joined as join,
} from "../right-of-way/lines.mjs";
import { quote } from "../right-of-way/engine.mjs";
import { streets } from "../right-of-way/streets.mjs";

const straight = (a, b) => [a, b];
const route = (points) => ({
  points,
  legs: points.slice(1).map((p, i) => straight(points[i], p)),
});
const joined = ({ points, legs }) => {
  assert.equal(legs.length, points.length - 1);
  legs.forEach((l, i) => {
    assert.deepEqual(l[0], points[i]);
    assert.deepEqual(l.at(-1), points[i + 1]);
  });
};

test("retiring a line keeps every other line's number and colour", () => {
  const s = { lines: [] };
  for (let i = 0; i < 4; i++) s.lines.push(create(s, { mode: 0, points: [] }));
  assert.deepEqual(
    s.lines.map((l) => l.id),
    [1, 2, 3, 4],
  );
  const before = s.lines.map((l) => [l.id, l.color]);
  s.lines.splice(1, 1);
  assert.deepEqual(
    s.lines.map((l) => [l.id, l.color]),
    before.filter((_, i) => i !== 1),
  );
  const next = create(s, { mode: 0, points: [] });
  assert.equal(next.id, 5, "numbers are never reused");
  assert.equal(next.color, before[1][1], "the freed colour is reused");
});

test("colours stay distinct past six lines", () => {
  const s = { lines: [] };
  for (let i = 0; i < 20; i++) s.lines.push(create(s, { mode: 0, points: [] }));
  assert.equal(new Set(s.lines.map((l) => l.color)).size, 20);
  assert.deepEqual(
    s.lines.slice(0, 12).map((l) => l.color),
    palette,
  );
  assert.equal(nextColor([]), palette[0]);
});

test("older saves keep the numbers and colours they showed", () => {
  const s = {
    lines: [
      { mode: 0 },
      { mode: 1 },
      { mode: 2 },
      { mode: 0 },
      { mode: 0 },
      { mode: 0 },
      { mode: 0 },
    ],
  };
  migrate(s);
  assert.deepEqual(
    s.lines.map((l) => l.id),
    [1, 2, 3, 4, 5, 6, 7],
  );
  assert.deepEqual(
    s.lines.slice(0, 6).map((l) => l.color),
    palette.slice(0, 6),
  );
  assert.equal(
    new Set(s.lines.map((l) => l.color)).size,
    7,
    "line 7 no longer repeats line 1",
  );
  const bad = migrate({
    lines: [{ mode: 0, color: '"><img src=x onerror=alert(1)>' }],
  });
  assert.equal(bad.lines[0].color, palette[0], "only colour syntax is kept");
  assert.equal(s.nextLine, 8);
  migrate(s);
  assert.equal(s.nextLine, 8, "migration is idempotent");
});

test("a new stop goes where it adds the least track, ends included", () => {
  const pts = [
    [0, 0],
    [1000, 0],
    [2000, 0],
  ];
  assert.equal(insertion(pts, [-800, 0]), 0);
  assert.equal(insertion(pts, [500, 100]), 1);
  assert.equal(insertion(pts, [1500, -100]), 2);
  assert.equal(insertion(pts, [3000, 0]), 3);
  assert.equal(insertion([], [5, 5]), 0);
});

test("adding and removing stops keeps legs joined stop to stop", () => {
  let r = route([
    [0, 0],
    [1000, 0],
    [2000, 0],
  ]);
  for (const p of [
    [-800, 0],
    [3000, 0],
    [500, 100],
  ]) {
    r = addStop(r, p, insertion(r.points, p), straight);
    joined(r);
  }
  assert.deepEqual(r.points, [
    [-800, 0],
    [0, 0],
    [500, 100],
    [1000, 0],
    [2000, 0],
    [3000, 0],
  ]);
  for (const k of [0, 4, 1]) {
    r = removeStop(r, k, straight);
    joined(r);
  }
  assert.deepEqual(r.points, [
    [0, 0],
    [1000, 0],
    [2000, 0],
  ]);
  assert.equal(
    removeStop(
      route([
        [0, 0],
        [500, 0],
      ]),
      0,
      straight,
    ),
    "A line needs at least 2 stops.",
  );
});

test("edits respect spacing and unreachable stops", () => {
  const r = route([
    [0, 0],
    [1000, 0],
  ]);
  assert.match(addStop(r, [1100, 0], 2, straight), /150 m/);
  assert.match(
    addStop(r, [5000, 0], 2, () => null),
    /No connected path/,
  );
  assert.match(
    removeStop(
      route([
        [0, 0],
        [100, 0],
        [140, 0],
      ]),
      1,
      straight,
    ),
    /150 m/,
  );
  assert.equal(r.points.length, 2, "a refused edit changes nothing");
});

test("editing a real bus route through the road graph", () => {
  const bytes = readFileSync(
    new URL("../right-of-way/streets.bin", import.meta.url),
  );
  const road = streets(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
  );
  const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
  const at = (p) => road.point(road.snap(p, 180, owned));
  const leg = (a, b) => road.route(road.snap(a, 0), road.snap(b, 0), owned);
  const stops = [
    [-850, 2410],
    [-10, -300],
    [500, -2050],
  ].map(at);
  let r = { points: [stops[0], stops[1]], legs: [leg(stops[0], stops[1])] };
  const line = { mode: 0, fare: 1.25, method: "road", ...r };
  r = addStop(r, stops[2], insertion(r.points, stops[2]), leg);
  joined(r);
  const longer = { ...line, ...r };
  assert.ok(
    editCost(quote(line, owned), quote(longer, owned)) > 0,
    "an extension costs money",
  );
  const back = removeStop(r, 2, leg);
  assert.equal(
    editCost(quote(longer, owned), quote({ ...line, ...back }, owned)),
    0,
    "shortening refunds nothing",
  );
});

test("the game numbers lines by id and offers editing", () => {
  const game = readFileSync(
    new URL("../right-of-way/game.mjs", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(game, /colors\[i % 6\]/);
  assert.match(game, /on\("edit" \+ i, \(\) => editLine\(l\)\)/);
  assert.match(
    game,
    /on\("help", \(\) => \{\n    play\(0\);\n    document\.querySelector\("dialog"\)\.showModal\(\);/,
    "the full guide stays behind the help button",
  );
  assert.doesNotMatch(
    game,
    /if \(fresh\) document\.querySelector\("dialog"\)\.showModal\(\)/,
    "first visit uses the map tutorial, not the full guide",
  );
  assert.match(
    game,
    /if \(ui\.heat\) inspect\(point\(e\)\);\s*click/,
    "a tap reads the heatmap",
  );
});

test("deleting a station joins the track either side and keeps bends", () => {
  const a = [0, 0],
    b = [1000, 0],
    c = [2000, 0];
  const line = {
    points: [a, b, c],
    legs: [
      [a, [500, 400], b],
      [b, [1500, -300], c],
    ],
  };
  const mid = withoutStation(line, b);
  assert.deepEqual(mid.points, [a, c]);
  assert.deepEqual(mid.legs, [[a, [500, 400], b, [1500, -300], c]]);
  joined(mid);
  const end = withoutStation(line, c);
  assert.deepEqual(end.points, [a, b]);
  assert.deepEqual(end.legs, [line.legs[0]]);
  const start = withoutStation(line, a);
  assert.deepEqual(start.legs, [line.legs[1]]);
  // Down to one stop: the caller retires the line.
  const short = withoutStation(route([a, b]), a);
  assert.deepEqual(short, { points: [b], legs: [] });
  // A route that doesn't stop there is unchanged.
  assert.deepEqual(withoutStation(line, [7, 7]).points, line.points);
  // Older saves without legs still work.
  assert.deepEqual(withoutStation({ points: [a, b, c] }, b).legs, [[a, b, c]]);
  // The original isn't touched.
  assert.equal(line.points.length, 3);
  assert.equal(line.legs.length, 2);
});

test("removing a stop from a deep tunnel keeps its drawn bends", () => {
  const a = [0, 0],
    b = [1000, 0],
    c = [2000, 0];
  const line = {
    points: [a, b, c],
    legs: [drawn(a, [[500, 400]], b), drawn(b, [], c)],
  };
  const kept = removeStop(line, 1, straight, true);
  assert.deepEqual(kept.legs, [[a, [500, 400], b, c]]);
  assert.deepEqual(removeStop(line, 1, straight).legs, [[a, c]]);
});

test("a drawn tunnel costs and takes time along its path, not the straight line", () => {
  const a = [0, 0],
    b = [4000, 0],
    tunnel = (via) => ({
      points: [a, b],
      legs: [drawn(a, via, b)],
      mode: 2,
      method: "deep",
    });
  const direct = quote(tunnel([]), null),
    bent = quote(tunnel([[2000, 1500]]), null);
  assert.equal(direct.km.toFixed(2), "4.00");
  // The bend is rounded into a curve, a little shorter than the corner.
  assert.ok(bent.km > 4.9 && bent.km < 5, String(bent.km));
  assert.ok(bent.cost > direct.cost);
  assert.ok(bent.times[1] > direct.times[1]);
});

test("a new stop on a bent leg splits it and keeps the bends either side", () => {
  const a = [0, 0],
    b = [2000, 0],
    leg = drawn(
      a,
      [
        [500, 600],
        [1500, 600],
      ],
      b,
    );
  const [first, second] = splitLeg(leg, [1000, 650]);
  assert.deepEqual(first, [a, [500, 600], [1000, 650]]);
  assert.deepEqual(second, [[1000, 650], [1500, 600], b]);
  const line = { points: [a, b], legs: [leg] };
  const next = addStop(line, [1000, 650], 1, straight, true);
  assert.deepEqual(next.points, [a, [1000, 650], b]);
  assert.deepEqual(next.legs, [first, second]);
  // Without split the leg is replaced by straight track.
  assert.deepEqual(addStop(line, [1000, 650], 1, straight).legs, [
    [a, [1000, 650]],
    [[1000, 650], b],
  ]);
  // A stop at an end adds a new leg either way.
  assert.deepEqual(addStop(line, [3000, 0], 2, straight, true).legs, [
    leg,
    [b, [3000, 0]],
  ]);
});

test("a route's track runs through its bends; road pieces join end to end", () => {
  const a = [0, 0],
    b = [1000, 0],
    c = [2000, 0];
  assert.deepEqual(
    track({ points: [a, b, c], legs: [drawn(a, [[500, 300]], b), [b, c]] }),
    [a, [500, 300], b, c],
  );
  assert.deepEqual(track({ points: [a, b] }), [a, b]);
  assert.deepEqual(track({ points: [a], legs: [] }), [a]);
  assert.deepEqual(
    join([
      [a, [100, 50], b],
      [b, [1500, 50], c],
    ]),
    [a, [100, 50], b, [1500, 50], c],
  );
});
