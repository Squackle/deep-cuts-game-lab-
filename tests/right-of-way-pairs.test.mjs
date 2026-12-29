import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { census, forecast, setPairs } from "../right-of-way/engine.mjs";
import { createPairs, helperCount } from "../right-of-way/pairs.mjs";

const load = (name) => readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const zones = JSON.parse(load("zones.json"));
const od = new Uint16Array(load("commutes.bin").buffer.slice(0));
const plain = census(zones, od);
const crash = JSON.parse(readFileSync(new URL("fixtures/right-of-way-crash-save.json", import.meta.url)));
// A browser-shaped worker on a Node thread.
const spawn = () => {
  const w = new Worker(new URL("right-of-way-pairs-helper.mjs", import.meta.url));
  return {
    postMessage: (m) => w.postMessage(m),
    terminate: () => w.terminate(),
    set onerror(f) {
      w.on("error", f);
    },
    set onmessage(f) {
      w.on("message", (data) => f({ data }));
    },
  };
};
const until = async (ok, ms = 20000) => {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 20));
};
const run = (state, data) => {
  const r = forecast(structuredClone(state), data);
  return { ...r, lots: [...r.lots.values()] };
};

test("forecasts with helper workers match one thread exactly", async () => {
  const pairs = createPairs(spawn, 3, { least: 0 });
  try {
    setPairs(pairs);
    // Still loading: the forecast runs on its own thread meanwhile.
    assert.deepEqual(run(crash, plain).net, (setPairs(null), run(crash, plain)).net);
    await until(() => pairs.size === 3);
    for (const detail of [false, true]) {
      const state = { ...crash, detail };
      setPairs(null);
      const alone = run(state, plain);
      setPairs(pairs);
      const shared = run(state, plain);
      assert.equal(pairs.size, 3, "every helper finished its share");
      assert.deepEqual(shared, alone);
    }
  } finally {
    setPairs(null);
    pairs.close();
  }
});

test("a helper that never answers is replaced by the forecast's own thread", async () => {
  // Says it's ready, then never answers.
  const silent = () => ({ postMessage() {}, terminate() {}, set onerror(f) {}, set onmessage(f) { setTimeout(() => f({ data: { kind: "ready" } })); } });
  const pairs = createPairs(silent, 2, { least: 0, wait: 50 });
  await until(() => pairs.size === 2);
  try {
    setPairs(null);
    const alone = run(crash, plain);
    setPairs(pairs);
    const shared = run(crash, plain);
    assert.deepEqual(shared, alone);
    assert.equal(pairs.size, 0);
    assert.equal(pairs.ready(), false);
  } finally {
    setPairs(null);
  }
});

test("helpers only where the page can share memory", () => {
  assert.equal(helperCount({ crossOriginIsolated: false, navigator: { hardwareConcurrency: 8 } }), 0);
  if (typeof SharedArrayBuffer !== "undefined" && typeof Worker !== "undefined")
    assert.equal(helperCount({ crossOriginIsolated: true, navigator: { hardwareConcurrency: 8 } }), 0, "Node has no browser Worker");
});
