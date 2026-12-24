export const labels = [
  "Apartments",
  "Offices",
  "Retail",
  "Mixed use",
  "Park & ride",
  ...kinds.map((k) => k.name),
];
import { rentRoll, reserved } from "./market.mjs";
import { kinds } from "./kinds.mjs";
// Net monthly income after upkeep and property tax. m: the site's station
// area from the forecast (results.markets).
export function income(site, uplift = 1, m = null, month = 0) {
  return rentRoll(site, uplift, m, month).net;
}
export function lease(site, action) {
  if (action === "renew") {
    site.occupancy = Math.max(
      0.3,
      (site.occupancy ?? 1) - Math.max(0, (site.price ?? 1) - 1) * 0.4,
    );
    site.term = 12;
  } else if (action === "market") {
    site.occupancy = Math.min(1, (site.occupancy ?? 1) + 0.18);
  } else site.price = action;
}
// cap: share of tenants the station area's demand supports (1 = all).
export function advance(site, manager, cap = 1) {
  if (site.phase !== "open" || site.spaces) return false;
  const before = site.occupancy ?? 1;
  site.term = (site.term ?? 12) - 1;
  if (manager) {
    site.price = before < 0.8 * (cap ?? 1) ? 0.95 : 1;
    if (site.term <= 2) lease(site, "renew");
  }
  if (site.term <= 0) {
    site.occupancy = before * 0.75;
    site.term = 12;
  }
  const guaranteed = reserved(site);
  const target = guaranteed +
    (1 - guaranteed) * Math.min(1, 0.94 - ((site.price ?? 1) - 1) * 1.65) * (cap ?? 1);
  site.occupancy =
    Math.round(
      Math.max(
        0.1,
        Math.min(
          1,
          (site.occupancy ?? before) +
            Math.max(
              -0.05,
              Math.min(
                manager ? 0.1 : 0.04,
                target - (site.occupancy ?? before),
              ),
            ),
        ),
      ) * 100,
    ) / 100;
  if (guaranteed) site.occupancy = Math.max(guaranteed, site.occupancy);
  return before !== site.occupancy;
}
export function parking(sites, lines, stats) {
  const lots = new Map();
  // Shared garages can lease to nearby occupied workplaces. One in five
  // jobs will take a $60 monthly permit. Never lease the same job twice.
  let tenants;
  for (const lot of sites) {
    if (!lot.spaces || lot.phase !== "open") continue;
    let permits = 0;
    if (lot.shared) {
      tenants ??= sites.filter(v => v.phase === "open" && v.jobs > 0)
        .map(v => ({ p: v.p, left: Math.floor(v.jobs * (v.occupancy ?? 1) / 5) }));
      const allowance = Math.floor(lot.spaces / 3);
      for (const employer of tenants) {
        if (permits === allowance) break;
        if (!employer.left || Math.hypot(lot.p[0] - employer.p[0], lot.p[1] - employer.p[1]) > 400) continue;
        const n = Math.min(allowance - permits, employer.left);
        permits += n;
        employer.left -= n;
      }
    }
    let best = 0,
      line = -1,
      stop = -1;
    lines.forEach((l, i) =>
      l.points.forEach(([x, y], k) => {
        const d = Math.hypot(x - lot.p[0], y - lot.p[1]);
        if (d > 900) return;
        const share =
          (1840 / 12192) *
          Math.exp(
            (250 - d) / 650 - (l.fare - 1.25) * 0.11 - (lot.fee || 0) * 0.14,
          );
        if (share > best) {
          best = share;
          line = i;
          stop = k;
        }
      }),
    );
    let cars = 0;
    if (line >= 0) {
      const r = stats[line];
      cars = Math.max(
        0,
        Math.min(
          Math.round(best * (lot.spaces - permits)),
          lot.spaces - permits,
          Math.floor((r.limit - r.rides) / 2),
        ),
      );
      r.rides += 2 * cars;
      r.park = (r.park || 0) + 2 * cars;
    }
    lots.set(lot, {
      line,
      stop,
      cars,
      permits,
      net: (cars * (lot.fee || 0) * 22 + permits * 60 - lot.spaces * 6) / 1e6,
    });
  }
  return lots;
}
