// Notices a new deploy while the game is open, without a build stamp file
// (parallel PRs would all have to rewrite one). It fingerprints the game's own
// code: the page, its scripts and its stylesheet. A HEAD request reads each
// file's ETag; where a server gives none, the file is fetched and hashed. The
// map data (.json/.bin) is never downloaded. The first fingerprint is the
// baseline; a later one that differs means the site changed under the player.
// Network errors and offline play are silent.

const CODE = /\.(m?js|css|html?)$/;

// Same-folder code files the page has loaded, plus the page itself.
export function codeFiles({
  page = globalThis.location?.href,
  entries = globalThis.performance?.getEntriesByType?.("resource") || [],
  extra = [],
} = {}) {
  const folder = new URL("./", page);
  const out = new Set([folder.href]);
  for (const name of [...extra, ...entries.map((e) => e.name)]) {
    let url;
    try {
      url = new URL(name, folder);
    } catch {
      continue;
    }
    url.search = url.hash = "";
    if (
      url.origin === folder.origin &&
      url.pathname.startsWith(folder.pathname) &&
      CODE.test(url.pathname)
    )
      out.add(url.href);
  }
  return [...out].sort();
}

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + ":" + text.length;
}

export function makeUpdateWatcher({
  files = () => codeFiles(),
  fetcher = globalThis.fetch?.bind(globalThis),
  onUpdate = () => {},
  now = () => Date.now(),
  minGap = 60000,
} = {}) {
  let base = null,
    announced = null,
    last = -Infinity,
    pending = null;

  async function one(url) {
    const bust = url + (url.includes("?") ? "&" : "?") + "v=" + now();
    const head = await fetcher(bust, { method: "HEAD", cache: "no-store" });
    if (!head?.ok) return null;
    const tag = head.headers?.get?.("etag");
    if (tag) return "e" + tag.replace(/^W\//, "");
    const body = await fetcher(bust, { cache: "no-store" });
    return body?.ok
      ? "h" + hash((await body.text()).replace(/\r\n/g, "\n"))
      : null;
  }

  async function read() {
    try {
      const list = files();
      const parts = await Promise.all(list.map(one));
      if (!list.length || parts.some((p) => !p)) return null;
      return list.map((f, i) => f + "\t" + parts[i]).join("\n");
    } catch {
      return null;
    }
  }

  async function run() {
    last = now();
    const print = await read();
    if (!print) return null;
    if (!base) {
      base = print;
      return null;
    }
    if (print === base || print === announced) return null;
    // A file seen for the first time (a lazily loaded script) is not an update.
    const was = new Map(base.split("\n").map((p) => p.split("\t")));
    const changed = print.split("\n").some((p) => {
      const [f, v] = p.split("\t");
      return was.has(f) && was.get(f) !== v;
    });
    if (!changed) {
      base = print;
      return null;
    }
    announced = print;
    onUpdate();
    return print;
  }

  return {
    // Check now. Unless forced, checks closer together than minGap are skipped.
    check({ force = false } = {}) {
      if (pending) return pending;
      if (!force && now() - last < minGap) return Promise.resolve(null);
      pending = run().finally(() => (pending = null));
      return pending;
    },
    get base() {
      return base;
    },
  };
}
