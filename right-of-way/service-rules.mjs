// Improvements are specific to one line's platform. Index by coordinate so
// an extension at either end doesn't shift work to a different station.
export const radius = [800, 950, 1100, 2200, 3000];
export const upgrades = {
  long: [
    "Long platform",
    2.2,
    "Extend all platforms to run longer vehicles · 40% more capacity · 19% higher running costs",
  ],
  access: ["Second entrance", 1.4, "200 m more effective reach"],
  bike: ["Bike hub", 0.28, "350 m more reach via bike access"],
  level: [
    "Quick boarding",
    0.85,
    "Level platform and fare gates cut stop time by 30%",
  ],
  pulse: [
    "Timed connection",
    0.42,
    "Dispatchers limit average transfer wait to 3 min within 150 m · $6k/month",
  ],
};
export const key = (p) => p[0] + "," + p[1];
export const at = (line, p) => line?.platforms?.[key(p)];
export function stationRadius(line, p, mode = line?.mode) {
  const u = at(line, p);
  return (
    (radius[mode] ?? 800) + (u?.access ? 200 : 0) + (u?.bike ? 350 : 0)
  );
}
export function transferWait(line, p, wait, distance) {
  return distance <= 150 && at(line, p)?.pulse ? Math.min(3, wait) : wait;
}
export function install(line, p, item) {
  if (
    !Object.hasOwn(upgrades, item) ||
    !line.points.some((q) => key(q) === key(p))
  )
    return;
  const table = (line.platforms ??= {});
  (table[key(p)] ??= {})[item] = true;
}

// Buy enough long platforms for the current line. A later extension needs
// the same work at new stops before longer vehicles can use it.
export function longFleet(line) {
  return (
    !!line.platforms &&
    !!line.points.length &&
    line.points.every((p) => at(line, p)?.long)
  );
}
export function standbyCost(fleet, hourly) {
  // Lease and staff reserve vehicles for four hours a day.
  return (Math.ceil(fleet / 10) * hourly * 120) / 1e6;
}
