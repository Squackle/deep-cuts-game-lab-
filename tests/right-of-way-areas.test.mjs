// The drawn-area build queue (functions/api/right-of-way/areas.mjs) on a fake D1.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanRing, handle, km2, FILE } from "../functions/api/right-of-way/areas.mjs";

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
            const [id, ring, name, anchors, created, who] = args;
            rows.set(id, { id, ring, name, anchors, created, tries: 1, state: "queued", who });
          } else if (sql.includes("SET state = 'ready'")) rows.get(args[0]).state = "ready";
          else if (sql.includes("SET state = 'failed'")) rows.get(args[0]).state = "failed";
          else if (sql.includes("tries = tries + 1")) Object.assign(rows.get(args[1]), { tries: rows.get(args[1]).tries + 1, state: "queued", created: args[0] });
        },
        async first() {
          if (sql.includes("WHERE id = ?")) return rows.get(args[0]) || null;
          if (sql.includes("WHERE who = ?")) return { n: [...rows.values()].filter((r) => r.who === args[0]).length };
          if (sql.includes("created < ?")) return { n: [...rows.values()].filter((r) => r.state === "queued" && r.created < args[0]).length };
          return { n: [...rows.values()].filter((r) => r.state === "queued").length };
        },
        async all() {
          return { results: [...rows.values()].filter((r) => r.state === "queued").sort((a, b) => a.created - b.created) };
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
