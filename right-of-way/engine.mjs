import { parking, income } from "./operations.mjs";
import { grants, interest, intercity, rules, uplift } from "./economy.mjs";
// Distances in metres, capital in millions USD, time in minutes.
export const modes = [
  // name, km/h including stops, $M/km, $M/stop, minutes between departures, $/vehicle hour, capacity
  ["Bus", 19, 0.4, 0.08, 15, 155, 60],
  ["BRT", 29, 16, 1, 10, 200, 105],
  ["Light rail", 36, 76, 6, 10, 550, 380],
  ["Regional", 85, 32, 12, 30, 970, 600],
  ["High speed", 205, 68, 100, 60, 2650, 740],
];
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const tile = ([x, y]) =>
  [Math.floor(x / 4000), Math.floor(y / 4000)].join(",");
export const inside = ([x, y]) =>
  y >= -32000 &&
  y < 116000 &&
  Math.abs(x + Math.min(72000, Math.max(0, y * 0.78))) < 24000;
export function quote({ points, mode, legs, method }, owned) {
  const [, speed, perKm, stop, interval, hour, capacity] = modes[mode];
  let km = 0,
    rights = 0;
  const rate =
    mode < 2
      ? perKm
      : ({
          surface: perKm,
          cut: perKm + 140,
          deep: perKm + 320,
          elevated: perKm + 85,
        }[method] ?? perKm);
  const station =
    stop + (mode < 2 ? 0 : { cut: 32, deep: 75, elevated: 16 }[method] || 0);
  const times = [0];
  for (let i = 1; i < points.length; i++) {
    const leg = legs?.[i - 1] || [points[i - 1], points[i]];
    for (let j = 1; j < leg.length; j++) {
      const a = leg[j - 1],
        b = leg[j],
        length = distance(a, b) / 1000;
      km += length;
      const n = Math.ceil(length * 50);
      for (let k = 0; k < n; k++)
        if (
          !owned.includes(
            tile(a.map((v, m) => v + ((b[m] - v) * (k + 0.5)) / n)),
          )
        )
          rights += length / n;
    }
    times.push((km * 60) / speed);
  }
  const fleet = Math.ceil(((km * 120) / speed + 10) / interval);
  return {
    km,
    rate,
    station,
    times,
    rights,
    cost:
      km * rate +
      points.length * station +
      rights * 2 +
      fleet * [0.65, 1, 5, 9, 32][mode],
    expense: (fleet * hour * 16 * 30) / 1e6,
    limit: Math.round(((capacity * 16 * 120) / interval) * 0.55),
  };
}

export function census(zones, flows) {
  const home = zones.map(() => 0),
    work = home.slice(),
    links = zones.map(() => []);
  let total = 0;
  for (let i = 0; i < flows.length; i += 3) {
    const a = flows[i],
      b = flows[i + 1],
      n = flows[i + 2];
    home[a] += n;
    work[b] += n;
    total += n;
    links[a].push(b, n);
  }
  return { zones, home, work, links, total };
}

// Choose the lowest generalized time direct ride. Each OD pair contributes once.
export function forecast(state, data) {
  const { lines, sites, owned, manager, month = 0, cut } = state;
  const { zones, home, work, links } = data;
  const stats = lines.map((l) => ({ ...quote(l, owned), rides: 0, market: 0 }));
  const served = new Map();
  lines.forEach(({ points, mode }, i) => {
    const radius = [800, 950, 1100, 2200, 3000][mode];
    zones.forEach((z, id) => {
      let near = radius,
        index = -1;
      points.forEach((p, k) => {
        const d = distance(p, z);
        if (d < near) {
          near = d;
          index = k;
        }
      });
      if (index < 0) return;
      if (!served.has(id)) served.set(id, new Map());
      served.get(id).set(i, [index, near / (mode >= 3 ? 150 : 80)]);
    });
  });
  const added = new Map();
  for (const s of sites) {
    if (s.phase !== "open") continue;
    let best = Infinity,
      id;
    zones.forEach((z, k) => {
      const d = distance(s.p, z);
      if (d < best) {
        best = d;
        id = k;
      }
    });
    const a = added.get(id) || [0, 0];
    a[0] += s.residents * (s.occupancy ?? 1);
    a[1] += s.jobs * (s.occupancy ?? 1);
    added.set(id, a);
  }
  function assign(a, b, n) {
    if (!served.has(b) || a === b) return;
    let winner = -1,
      best = Infinity;
    for (const [i, [from, walk]] of served.get(a)) {
      const end = served.get(b).get(i);
      if (!end || end[0] === from) continue;
      const { fare, mode } = lines[i],
        { times } = stats[i];
      const t =
        walk +
        end[1] +
        modes[mode][4] / 2 +
        Math.abs(times[from] - times[end[0]]) +
        fare * 3;
      if (t < best) {
        winner = i;
        best = t;
      }
    }
    if (winner < 0) return;
    const km = distance(zones[a], zones[b]) / 1000;
    const car =
      7 +
      Math.min(15, work[b] / 500) +
      Math.min(15, km) * 2.4 +
      Math.max(0, km - 15) * 0.98;
    const s = stats[winner];
    s.market += n;
    s.rides += (n * 1.6) / (1 + Math.exp((best - car) / 10));
  }
  for (const a of served.keys()) {
    const row = links[a];
    for (let j = 0; j < row.length; j += 2) assign(a, row[j], row[j + 1]);
  }
  // New projects use a separate gravity approximation, including unreachable destinations.
  for (const [id, counts] of added) {
    if (!served.has(id)) continue;
    counts.forEach((count, k) => {
      if (!count) return;
      let total = 0;
      const weights = zones.map((z, b) => {
        const w =
          (k ? home : work)[b] * Math.exp(-distance(z, zones[id]) / 11000);
        total += w;
        return w;
      });
      for (const b of served.keys())
        if (total) assign(k ? b : id, k ? id : b, (count * weights[b]) / total);
    });
  }
  intercity(lines, stats, data);
  if (cut)
    for (const t of stats) {
      t.rides *= rules.cutRides;
      t.expense *= rules.cutCost;
    }
  const lots = parking(sites, lines, stats);
  let rides = 0,
    farebox = 0,
    ops = 0;
  stats.forEach((s, i) => {
    s.rides = Math.min(s.limit, Math.round(s.rides));
    rides += s.rides;
    s.revenue = (s.rides * 22 * lines[i].fare) / 1e6;
    farebox += s.revenue;
    ops += s.expense;
  });
  const rent = sites.reduce(
    (a, s) =>
      a +
      (s.phase === "open" && !s.spaces
        ? income(s, uplift(s.p, lines, month))
        : 0),
    0,
  );
  const fee = manager ? rent * 0.06 : 0,
    parkingNet = [...lots.values()].reduce((sum, v) => sum + v.net, 0);
  const { ride: grant, build } = grants(lines, stats),
    owed = interest(state);
  return {
    stats,
    rides,
    farebox,
    ops,
    rent,
    grant,
    build,
    interest: owed,
    fee,
    lots,
    parkingNet,
    net: grant + build + farebox + rent - ops - fee + parkingNet - owed,
  };
}
