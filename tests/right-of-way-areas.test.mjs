// The drawn-area build queue (functions/api/right-of-way/areas.mjs) on a fake D1.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanRing, handle, km2, FILE, MAX_KM2, BUILDS } from "../functions/api/right-of-way/areas.mjs";
import * as limits from "../right-of-way/limits.mjs";

function fakeDb() {
  const rows = new Map();
  const db = {
    rows,
    prepare(sql) {
      let args = [];
      const st = {
        bind: (...a) => ((args = a), st),
        async run() {
          if (sql.startsWith("INSERT")) {
            const [id, ring, name, anchors, created, who, region] = args;
            rows.set(id, { id, ring, name, anchors, created, tries: 1, state: sql.includes("'cut'") ? "cut" : "queued", who, region });
          } else if (sql.includes("SET state = 'ready'")) rows.get(args[0]).state = "ready";
          else if (sql.includes("SET state = 'failed'")) rows.get(args[0]).state = "failed";
          else if (sql.includes("tries = tries + 1")) Object.assign(rows.get(args[1]), { tries: rows.get(args[1]).tries + 1, state: "queued", created: args[0], sent: null });
          else if (sql.includes("SET sent")) rows.get(args[1]).sent = args[0];
          else if (sql.includes("region = NULL")) Object.assign(rows.get(args[1]), { state: "queued", region: null, created: args[0] });
        },
        async first() {
          if (sql.includes("WHERE id = ?")) return rows.get(args[0]) || null;
          if (sql.includes("WHERE who = ?")) return { n: [...rows.values()].filter((r) => r.who === args[0] && !(sql.includes("!= 'cut'") && r.state === "cut")).length };
          if (sql.includes("created < ?")) return { n: [...rows.values()].filter((r) => r.state === "queued" && r.created < args[0]).length };
          return { n: [...rows.values()].filter((r) => r.state === "queued").length };
        },
        async all() {
          return { results: [...rows.values()].filter((r) => r.state === "queued" && !(r.sent >= args[1])).sort((a, b) => a.created - b.created) };
        },
      };
      return st;
    },
  };
  return db;
}
const github = (files) => async (url) => {
  const name = url.split("/").pop();
  return name in files ? new Response(JSON.stringify(files[name])) : new Response("no", { status: 404 });
};
const post = (body, ip = "1.2.3.4") =>
  new Request("https://lab.test/api/right-of-way/areas", { method: "POST", body: JSON.stringify(body), headers: { "cf-connecting-ip": ip } });
const portland = [[-122.85, 45.38], [-122.45, 45.38], [-122.45, 45.62], [-122.85, 45.62]];

test("areas are sized in km² and cleaned to the lower 48", () => {
  assert.ok(Math.abs(km2(portland) - 31.3 * 26.6) < 30);
  assert.equal(cleanRing([[0, 0], [1, 1], [2, 0]]), null);
  assert.deepEqual(cleanRing([[-97.12345, 30.1], [-97, 30.2], [-96.9, 30]])[0], [-97.123, 30.1]);
  assert.ok(FILE.test("buildings-3.bin") && FILE.test("area.json") && !FILE.test("../x.json"));
});

test("a drawn area queues, builds and reads as ready", async () => {
  const db = fakeDb();
  const env = { MANA_DB: db };
  let res = await handle(post({ ring: portland, name: "Portland" }), env, github({}));
  assert.equal(res.status, 201);
  const st = await res.json();
  assert.equal(st.state, "queued");
  assert.match(st.id, /^[a-f0-9]{16}$/);
  const q = await (await handle(new Request("https://lab.test/api/right-of-way/areas?queue=1"), env, github({}))).json();
  assert.equal(q.length, 1);
  assert.deepEqual(q[0].ring, portland);
  // Same drawing again: the same id, no second row.
  res = await handle(post({ ring: portland }), env, github({}));
  assert.equal((await res.json()).id, st.id);
  assert.equal(db.rows.size, 1);
  const building = await (await handle(new Request("https://lab.test/x?id=" + st.id), env, github({ "progress.json": { step: "commutes", done: 1, of: 9 } }))).json();
  assert.equal(building.state, "building");
  assert.equal(building.done, 1);
  const ready = await (await handle(new Request("https://lab.test/x?id=" + st.id), env, github({ "manifest.json": { name: "Portland", km2: 830, sizes: {} } }))).json();
  assert.equal(ready.state, "ready");
  assert.equal(db.rows.get(st.id).state, "ready");
});

test("the queue leaves out areas already built", async () => {
  const db = fakeDb();
  const env = { MANA_DB: db };
  await handle(post({ ring: portland }), env, github({}));
  const q = await (await handle(new Request("https://lab.test/x?queue=1"), env, github({ "manifest.json": { name: "Portland" } }))).json();
  assert.deepEqual(q, []);
  assert.equal([...db.rows.values()][0].state, "ready");
});

test("too big, too many and failed areas", async () => {
  const db = fakeDb();
  const env = { MANA_DB: db };
  const huge = [[-110, 30], [-100, 30], [-100, 40], [-110, 40]];
  assert.equal((await handle(post({ ring: huge }), env, github({}))).status, 400);
  for (let i = 0; i < 6; i++) {
    const r = portland.map(([a, b]) => [a + i * 0.5, b]);
    assert.equal((await handle(post({ ring: r }), env, github({}))).status, 201);
  }
  assert.equal((await handle(post({ ring: portland.map(([a, b]) => [a + 4, b]) }), env, github({}))).status, 429);
  const id = [...db.rows.keys()][0];
  const failed = await (await handle(new Request("https://lab.test/x?id=" + id), env, github({ "progress.json": { failed: "too many cells", try: 1 } }))).json();
  assert.equal(failed.state, "failed");
  const again = await handle(post({ ring: JSON.parse(db.rows.get(id).ring), retry: true }, "9.9.9.9"), env, github({ "progress.json": { failed: "x", try: 1 } }));
  assert.equal(db.rows.get(id).tries, 2);
  assert.equal((await again.json()).state, "queued");
});

// A box of about km² square kilometres around lon, lat.
const square = (lon, lat, km) => {
  const h = Math.sqrt(km) / 2, dy = h / 110.9, dx = h / (111.32 * Math.cos((lat * Math.PI) / 180));
  return [[lon - dx, lat - dy], [lon + dx, lat - dy], [lon + dx, lat + dy], [lon - dx, lat + dy]];
};

test("one size limit for Draw, the Lab queue and the builder", async () => {
  const draw = readFileSync(new URL("../right-of-way/draw.mjs", import.meta.url), "utf8");
  assert.match(draw, /from "\.\/limits\.mjs"/);
  assert.doesNotMatch(draw, /MAX_KM2 = \d/);
  assert.equal(MAX_KM2, limits.MAX_KM2);
  const py = readFileSync(new URL("../right-of-way/area.py", import.meta.url), "utf8");
  assert.match(py, /MAX_KM2 = _limit\('MAX_KM2'\)/);
  assert.doesNotMatch(py, /^MAX_KM2 = \d/m);
  // A 140,000 km² drawing (like the Gulf Coast one that hit an old 30,000 cap) queues.
  const big = square(-90.5, 30.3, 140000);
  assert.ok(Math.abs(km2(big) - 140000) < 1500);
  const db = fakeDb();
  const res = await handle(post({ ring: big, name: "New Orleans area" }), { MANA_DB: db }, github({}));
  assert.equal(res.status, 201);
  assert.equal((await res.json()).state, "queued");
  assert.equal((await handle(post({ ring: square(-90.5, 30.3, 160000) }), { MANA_DB: db }, github({}))).status, 400);
});

// GitHub's Actions API as the Lab sees it, counting what was asked.
function actions(busy = 0, ok = true) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url, init });
    const u = new URL(url);
    if (u.host === "api.github.com" && u.pathname.endsWith("/runs")) return new Response(JSON.stringify({ total_count: u.searchParams.get("status") === "in_progress" ? busy : 0 }));
    if (u.host === "api.github.com" && u.pathname.endsWith("/dispatches")) return new Response(null, { status: ok ? 204 : 403 });
    return new Response("no", { status: 404 });
  };
  return { calls, fetcher, sent: () => calls.filter((c) => c.url.endsWith("/dispatches")) };
}

test("with a token the Lab starts each area's build at once", async () => {
  const db = fakeDb();
  const gh = actions(1);
  const env = { MANA_DB: db, ROW_BUILD_TOKEN: "t" };
  const st = await (await handle(post({ ring: portland, name: "Portland" }), env, gh.fetcher)).json();
  assert.equal(gh.sent().length, 1);
  const call = gh.sent()[0];
  assert.equal(call.init.headers.authorization, "Bearer t");
  const body = JSON.parse(call.init.body);
  assert.equal(body.ref, "main");
  const area = JSON.parse(body.inputs.area);
  assert.deepEqual([area.id, area.name, area.tries], [st.id, "Portland", 1]);
  assert.deepEqual(area.ring, portland);
  // The poller leaves it alone for a while, so it isn't built twice.
  assert.ok(db.rows.get(st.id).sent > 0);
  const q = await (await handle(new Request("https://lab.test/x?queue=1"), env, github({}))).json();
  assert.deepEqual(q, []);
  // Without a token, past the cap or when GitHub says no, the poller gets it.
  for (const [e, g] of [[{ MANA_DB: fakeDb() }, actions(0)], [{ MANA_DB: fakeDb(), ROW_BUILD_TOKEN: "t" }, actions(BUILDS + 1)], [{ MANA_DB: fakeDb(), ROW_BUILD_TOKEN: "t" }, actions(0, false)]]) {
    await handle(post({ ring: portland }), e, g.fetcher);
    const left = await (await handle(new Request("https://lab.test/x?queue=1"), e, github({}))).json();
    assert.equal(left.length, 1);
  }
});

test("a retried area is started again", async () => {
  const db = fakeDb();
  const gh = actions(0);
  const env = { MANA_DB: db, ROW_BUILD_TOKEN: "t" };
  const st = await (await handle(post({ ring: portland }), env, gh.fetcher)).json();
  db.rows.get(st.id).state = "failed";
  await handle(post({ ring: portland, retry: true }), env, gh.fetcher);
  assert.equal(gh.sent().length, 2);
  assert.equal(JSON.parse(JSON.parse(gh.sent()[1].init.body).inputs.area).tries, 2);
});

test("a shape inside a rail region is cut, not built", async () => {
  const db = fakeDb();
  const gh = actions(0);
  const env = { MANA_DB: db, ROW_BUILD_TOKEN: "t" };
  const res = await handle(post({ ring: portland, name: "Portland", region: "hsrcascadia" }), env, gh.fetcher);
  assert.equal(res.status, 201);
  const st = await res.json();
  assert.deepEqual([st.state, st.cut, st.name], ["ready", "hsrcascadia", "Portland"]);
  assert.deepEqual(st.ring, portland);
  assert.equal(gh.sent().length, 0);
  // Nothing for the builder, and cuts don't use up the day's builds.
  assert.deepEqual(await (await handle(new Request("https://lab.test/x?queue=1"), env, github({}))).json(), []);
  for (let i = 1; i < 7; i++) assert.equal((await handle(post({ ring: portland.map(([a, b]) => [a + i * 0.5, b]) }), { MANA_DB: db }, github({}))).status, 201);
  // A bad region name is just a build.
  const odd = await (await handle(post({ ring: portland.map(([a, b]) => [a, b + 1]), region: "../x" }, "5.5.5.5"), { MANA_DB: db }, github({}))).json();
  assert.equal(odd.state, "queued");
  // If the game finds it reaches past the region, it is built after all.
  const again = await (await handle(post({ ring: portland, build: true }), env, gh.fetcher)).json();
  assert.equal(again.state, "queued");
  assert.equal(gh.sent().length, 1);
});
