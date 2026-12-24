import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const json = (name) => JSON.parse(readFileSync(join(here, name)));
export const { systems } = json("benchmarks.json");
export const key = (b) => b.id + "/" + b.route;
const assets = [
  "area.json",
  "zones.json",
  "commutes.z.bin",
  "trips.bin",
  "streets.z.bin",
  "walk.bin",
];
export function packDir(b, packs, download) {
  if (!b.pack) return resolve(here, "..");
  const dir = resolve(packs, b.pack);
  const missing = assets.filter((f) => !existsSync(join(dir, f)));
  if (download && missing.length) {
    mkdirSync(dir, { recursive: true });
    execFileSync(
      "gh",
      [
        "release",
        "download",
        "row-area-" + b.pack,
        "--repo",
        "Squackle/deep-cuts-game-lab-",
        "-D",
        dir,
        ...missing.flatMap((f) => ["-p", f]),
      ],
      { stdio: "inherit" },
    );
  }
  const hash = createHash("sha256");
  for (const f of assets) hash.update(readFileSync(join(dir, f)));
  if (hash.digest("hex") !== json("packs.json")[b.pack])
    throw Error("Unexpected map data for " + b.pack);
  return dir;
}
export function simulate(id, dir = resolve(here, ".."), months = 120) {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [join(here, "simulate.mjs"), id, dir, String(months)],
      { encoding: "utf8" },
    ),
  );
}
export function compare(b, game) {
  if (game?.id !== key(b)) throw Error("Missing result for " + key(b));
  const targets = {
    rides: b.weekday[2024],
    cost: b.project.usd2026,
    months: b.project.months,
    recovery: b.accounts2024.recovery,
    hour: b.accounts2024.hour,
  };
  return Object.entries(targets).map(([metric, real]) => {
    if (b.capitalOnly && !["cost", "months"].includes(metric)) return null;
    const value = game[metric];
    if (!Number.isFinite(value) || !(real > 0))
      throw Error("Invalid " + metric + " for " + key(b));
    return { metric, value, real, error: 100 * (value / real - 1) };
  });
}
const fmt = (x) => x.toFixed(2).replace(/\.00$/, "");
const percent = (e) => (e > 0 ? "+" : "") + e.toFixed(1) + "%";
export function report(results) {
  const before = json("before.json");
  const text = [
    "# Right of Way calibration",
    "",
    "Each cell shows **game / observed (signed error)**. Construction uses the named segment. Operations use the entire agency mode. See scope and sources below.",
    "",
    "|Project | Weekday boardings | Capital $M 2026 | Months | Farebox % | $/vehicle-hour |",
    "|---|---:|---:|---:|---:|---:|",
  ];
  const deltas = [
    "",
    "## Before → after, signed error",
    "",
    "|Project | Boardings | Capital | Months | Recovery | Operating rate |",
    "|---|---:|---:|---:|---:|---:|",
  ];
  const errors = [];
  for (const b of systems) {
    const find = (rows) =>
      compare(
        b,
        rows.find((r) => r.id === key(b)),
      );
    const a = find(before),
      z = find(results);
    const row = (cells) => "|" + [b.name, ...cells].join("|") + "|";
    text.push(
      row(
        z.map((v, i) =>
          v
            ? fmt(v.value) + " / " + fmt(v.real) + " (" + percent(v.error) + ")"
            : b.capitalOnly
              ? "shared"
              : "unverified",
        ),
      ),
    );
    deltas.push(
      row(
        z.map((v, i) =>
          v ? percent(a[i].error) + " → " + percent(v.error) : "—",
        ),
      ),
    );
    errors.push(...z.filter(Boolean).map((v) => Math.abs(v.error)));
  }
  const good = errors.filter((v) => v <= 25).length,
    bad = errors.filter((v) => v > 50).length;
  text.splice(
    2,
    0,
    good +
      " of " +
      errors.length +
      " comparisons within 25%. " +
      bad +
      " beyond 50%. Largest absolute error " +
      percent(Math.max(...errors)).slice(1) +
      ".",
    "",
  );
  return {
    markdown: [
      ...text,
      ...deltas,
      "",
      readFileSync(join(here, "METHODS.md"), "utf8"),
    ].join("\n"),
    bad,
    good,
    count: errors.length,
  };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const packs =
    process.argv.slice(2).find((a) => !a.startsWith("--")) ||
    resolve(here, "../../../row-packs");
  const results = [];
  for (const id of new Set(systems.map((b) => b.id))) {
    const b = systems.find((v) => v.id === id);
    console.error(id);
    results.push(
      ...simulate(id, packDir(b, packs, process.argv.includes("--download"))),
    );
  }
  const r = report(results);
  writeFileSync(join(here, "REPORT.md"), r.markdown);
  writeFileSync(
    join(here, "results.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log(r.markdown.split("\n")[2]);
  if (r.bad || r.good <= r.count / 2) process.exitCode = 1;
}
