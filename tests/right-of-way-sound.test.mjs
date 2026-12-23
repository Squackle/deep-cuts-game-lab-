import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSound, limiter, recipes } from "../right-of-way/sound.mjs";

// A tiny stand-in for AudioContext that counts what gets made.
function fakeAudio() {
  const made = { contexts: 0, oscillators: 0, resumed: 0, suspended: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const node = (extra = {}) => ({
    connect: (n) => n,
    ...extra,
  });
  class Context {
    constructor() {
      made.contexts++;
      this.state = "running";
      this.currentTime = 0;
      this.destination = node();
    }
    createGain() {
      return node({ gain: param() });
    }
    createBiquadFilter() {
      return node({ frequency: param(), type: "" });
    }
    createDelay() {
      return node({ delayTime: param() });
    }
    createOscillator() {
      made.oscillators++;
      return node({ frequency: param(), type: "", start() {}, stop() {} });
    }
    resume() {
      made.resumed++;
      this.state = "running";
      return Promise.resolve();
    }
    suspend() {
      made.suspended++;
      this.state = "suspended";
      return Promise.resolve();
    }
  }
  return { Context, made };
}
function store(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, v),
    m,
  };
}

test("each sound waits for its own gap and only a few ring at once", () => {
  const allow = limiter(2);
  assert.equal(allow("place", 0.1, 0, 0.2), true);
  assert.equal(allow("place", 0.1, 0.05, 0.2), false);
  assert.equal(allow("place", 0.1, 0.12, 0.2), true);
  assert.equal(allow("open", 0.6, 0.13, 2), false, "two still ringing");
  assert.equal(allow("open", 0.6, 0.5, 2), true);
});

test("every sound is soft: quiet notes with long, gentle fades", () => {
  for (const [name, r] of Object.entries(recipes)) {
    assert.ok(r.gap > 0, name);
    for (const [f, t, length, level] of r.notes || []) {
      assert.ok(f >= 300 && f <= 1100, name + " stays in a warm range");
      assert.ok(t >= 0 && length >= 1, name + " fades slowly");
      assert.ok(level <= 1, name);
    }
  }
});

test("muted play builds nothing, and the choice is remembered", async () => {
  const { Context, made } = fakeAudio();
  const storage = store({ "right-of-way.sound": "off" });
  let t = 0;
  const sound = createSound({ storage, Context, clock: () => t });
  assert.equal(sound.muted, true);
  assert.equal(sound.play("open"), false);
  assert.equal(sound.prime(), false);
  assert.equal(made.contexts, 0);
  sound.toggle();
  assert.equal(storage.m.get("right-of-way.sound"), "on");
  assert.equal(sound.play("open"), true);
  assert.equal(made.contexts, 1);
  assert.equal(made.oscillators, 4, "two notes, each sine + quiet triangle");
  t = 0.1;
  assert.equal(sound.play("open"), false, "repeat inside the gap is skipped");
  sound.toggle();
  assert.equal(storage.m.get("right-of-way.sound"), "off");
  assert.equal(made.suspended, 1, "audio clock sleeps when muted");
  t = 5;
  assert.equal(sound.play("goal"), false);
});

test("without Web Audio or storage nothing breaks", () => {
  const sound = createSound({ storage: null, Context: undefined });
  assert.equal(sound.muted, false);
  assert.equal(sound.play("goal"), false);
  sound.toggle();
  assert.equal(sound.muted, true);
});

test("the game plays sounds at key moments and has a sound button", () => {
  const game = readFileSync(
    new URL("../right-of-way/game.mjs", import.meta.url),
    "utf8",
  );
  const page = readFileSync(
    new URL("../right-of-way/index.html", import.meta.url),
    "utf8",
  );
  for (const name of ["place", "open", "update", "built", "goal"])
    assert.match(game, new RegExp('sound\\.play\\("' + name + '"\\)'));
  assert.match(page, /<button id="sound"/);
});

test("an employer search rings a vibraphone ding-dong, its own voice", () => {
  const r = recipes.ask;
  assert.ok(r && r.vibe && r.notes.length === 2);
  const [first, second] = r.notes;
  assert.ok(second[0] < first[0], "falls, like a doorbell");
  const { Context, made } = fakeAudio();
  const sound = createSound({ storage: store(), Context, clock: () => 0 });
  assert.equal(sound.play("ask"), true);
  assert.equal(made.oscillators, 6, "two notes, each sine + triangle, and a slow swell");
  const quiet = createSound({ storage: store({ "right-of-way.sound": "off" }), Context, clock: () => 0 });
  assert.equal(quiet.play("ask"), false);
});

test("each kind of moment has a distinct voice", () => {
  const voice = (r) => r.tone || (r.vibe ? "vibe" : "bell:" + r.notes.map((n) => Math.round(n[0])).join("-"));
  const all = Object.values(recipes).map(voice);
  assert.equal(new Set(all).size, all.length, all.join(" "));
  for (const name of ["coin", "warn", "built", "update"]) assert.ok(recipes[name], name);
  const { Context } = fakeAudio();
  let t = 0;
  const sound = createSound({ storage: store(), Context, clock: () => (t += 5) });
  for (const name of Object.keys(recipes)) assert.equal(sound.play(name), true, name);
});

test("a soft jackhammer runs only while switched on, and never when muted", () => {
  const { Context } = fakeAudio();
  const sound = createSound({ storage: store(), Context, clock: () => 0 });
  assert.equal(sound.drilling, false);
  sound.drill(true);
  assert.equal(sound.drilling, true);
  sound.drill(false);
  assert.equal(sound.drilling, false);
  const game = readFileSync(new URL("../right-of-way/game.mjs", import.meta.url), "utf8");
  assert.match(game, /sound\.drill\(speed > 0 && \(s\.works \|\| \[\]\)\.some\(\(w\) => !w\.ready\)\)/);
  for (const name of ["coin", "warn", "dig", "ask"])
    assert.match(game, new RegExp('sound\\.play\\("' + name + '"\\)'));
});
