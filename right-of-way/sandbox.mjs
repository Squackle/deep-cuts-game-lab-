// Sandbox: design with no budget. It lives in its own save slot, so the
// career save is never read or written while it is open. Every district is
// open, money never runs out, and milestones, grants and challenges are off.
// Pure helpers, so node tests can run them without a page.
import { inside } from "./engine.mjs";
import { region } from "./region.mjs";

export const careerKey = "right-of-way.tx.1";
export const sandboxKey = "right-of-way.sandbox.1";
// Cash is held here ($M), far above any network's cost, so no check fails.
export const plenty = 1e6;

// The address flag that opens the sandbox: ?sandbox.
export const sandboxOn = (search = "") =>
  new URLSearchParams(search).has("sandbox");

// The same page in the other mode, keeping any other address flags.
export function switchTo(href, on) {
  const url = new URL(href);
  if (on) url.searchParams.set("sandbox", "");
  else url.searchParams.delete("sandbox");
  return (
    url.pathname + url.search.replace(/sandbox=(&|$)/, "sandbox$1") + url.hash
  );
}

// Every 4 km district in the study area.
let every;
export function allDistricts() {
  if (every) return every;
  every = [];
  const [l, t, r, b] = region.bounds.map((v) => Math.floor(v / 4000));
  for (let y = Math.min(t, -8); y <= Math.max(b, 28); y++)
    for (let x = Math.min(l, -30); x <= Math.max(r, 7); x++)
      if (inside([x * 4000 + 2000, y * 4000 + 2000])) every.push(x + "," + y);
  return every;
}

export function sandboxState() {
  return prepare({
    cash: plenty,
    owned: [],
    lines: [],
    sites: [],
    drawings: [],
    month: 0,
    bonus: false,
  });
}

// Marks a state as a sandbox, opens every district and resets money.
// Safe to run on every load, so new districts in later versions open too.
export function prepare(s) {
  s.sandbox = true;
  s.coached = true;
  s.instant ??= true;
  const owned = new Set(s.owned || []);
  for (const k of allDistricts()) owned.add(k);
  s.owned = [...owned];
  delete s.goal;
  return pin(s);
}

// Money never runs out: cash back to plenty, no debt, no cuts or warnings.
export function pin(s) {
  if (!s.sandbox) return s;
  s.cash = plenty;
  s.debt = 0;
  s.cut = false;
  s.red = 0;
  s.warned = false;
  return s;
}
