import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  codeFiles,
  hash,
  makeUpdateWatcher,
} from "../right-of-way/updates.mjs";

const page = "https://lab.test/right-of-way/";
function server(files) {
  const calls = [];
  const fetcher = async (url, opts = {}) => {
    const path = new URL(url).pathname;
    calls.push([opts.method || "GET", path]);
    if (files.offline) throw new TypeError("offline");
    const f = files[path];
    if (!f) return { ok: false, headers: new Map() };
    return {
      ok: true,
      headers: new Map(f.etag ? [["etag", f.etag]] : []),
      text: async () => f.body,
    };
  };
  return { fetcher, calls };
}

test("code files: page, same-folder scripts and styles, never map data or other folders", () => {
  const list = codeFiles({
    page: page + "?x=1",
    entries: [
      { name: page + "game.mjs?v=2" },
      { name: page + "style.css" },
      { name: page + "buildings.bin" },
      { name: page + "zones.json" },
      { name: "https://lab.test/lab/favicon.svg" },
      { name: "https://other.test/right-of-way/game.mjs" },
    ],
    extra: ["map.mjs"],
  });
  assert.deepEqual(list, [
    page,
    page + "game.mjs",
    page + "map.mjs",
    page + "style.css",
  ]);
});

test("first check is the baseline; a changed ETag offers a reload once", async () => {
  const files = {
    "/right-of-way/": { etag: '"a"' },
    "/right-of-way/game.mjs": { etag: 'W/"b"' },
  };
  const { fetcher, calls } = server(files);
  let clock = 0,
    updates = 0;
  const w = makeUpdateWatcher({
    files: () => [page, page + "game.mjs"],
    fetcher,
    now: () => clock,
    onUpdate: () => updates++,
  });
  assert.equal(await w.check({ force: true }), null);
  assert.ok(
    calls.every(([m]) => m === "HEAD"),
    "ETags avoid downloading files",
  );
  // Same build, weak and strong forms of one tag: no popup.
  files["/right-of-way/game.mjs"].etag = '"b"';
  clock += 60000;
  assert.equal(await w.check(), null);
  // Too soon: skipped without a request.
  const n = calls.length;
  clock += 1000;
  assert.equal(await w.check(), null);
  assert.equal(calls.length, n);
  files["/right-of-way/game.mjs"].etag = '"c"';
  clock += 60000;
  assert.ok(await w.check());
  assert.equal(updates, 1);
  clock += 60000;
  assert.equal(await w.check(), null, "the same new build is announced once");
  assert.equal(updates, 1);
});

test("without ETags the file is fetched and hashed", async () => {
  const files = { "/right-of-way/": { body: "<p>1</p>" } };
  const { fetcher, calls } = server(files);
  let updates = 0;
  const w = makeUpdateWatcher({
    files: () => [page],
    fetcher,
    onUpdate: () => updates++,
    minGap: 0,
  });
  await w.check();
  assert.deepEqual(
    calls.map(([m]) => m),
    ["HEAD", "GET"],
  );
  files["/right-of-way/"].body = ["<p>", "1", "</p>"].join("");
  await w.check();
  assert.equal(updates, 0);
  files["/right-of-way/"].body = "<p>2</p>";
  await w.check();
  assert.equal(updates, 1);
  assert.equal(hash("a\r\nb".replace(/\r\n/g, "\n")), hash("a\nb"));
});

test("offline, errors and missing files are silent and keep the baseline", async () => {
  const files = { "/right-of-way/": { etag: '"a"' } };
  const { fetcher } = server(files);
  let updates = 0;
  const w = makeUpdateWatcher({
    files: () => [page],
    fetcher,
    onUpdate: () => updates++,
    minGap: 0,
  });
  files.offline = true;
  assert.equal(await w.check(), null);
  assert.equal(w.base, null);
  files.offline = false;
  await w.check();
  const base = w.base;
  delete files["/right-of-way/"];
  assert.equal(await w.check(), null);
  assert.equal(w.base, base);
  assert.equal(updates, 0);
});

test("a script first seen later (lazy load) is not an update", async () => {
  const files = {
    "/right-of-way/": { etag: '"a"' },
    "/right-of-way/worker.mjs": { etag: '"w"' },
  };
  const { fetcher } = server(files);
  let list = [page],
    updates = 0;
  const w = makeUpdateWatcher({
    files: () => list,
    fetcher,
    onUpdate: () => updates++,
    minGap: 0,
  });
  await w.check();
  list = [page, page + "worker.mjs"];
  await w.check();
  assert.equal(updates, 0);
  files["/right-of-way/worker.mjs"].etag = '"w2"';
  await w.check();
  assert.equal(updates, 1);
});

test("the game wires the popup and saves before reloading", () => {
  const html = readFileSync(
    new URL("../right-of-way/index.html", import.meta.url),
    "utf8",
  );
  const game = readFileSync(
    new URL("../right-of-way/game.mjs", import.meta.url),
    "utf8",
  );
  assert.match(html, /id="update"[^>]*hidden/);
  assert.match(html, /id="reload"/);
  assert.match(
    game,
    /on\("reload", \(\) => \{\s*save\(\);\s*location\.reload\(\);/,
  );
  assert.match(game, /addEventListener\("pagehide", save\)/);
  assert.match(
    game,
    /resetting = true;\s*localStorage\.removeItem\(key\)/,
    "a reset must not be re-saved by pagehide",
  );
});
