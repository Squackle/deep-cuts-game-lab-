// Origin sampling runs in the simulation worker, never in the map render loop.
// Use the forecast's choice model before line adoption and capacity limits.
import {
  carMinutes,
  commuteNetwork,
  distance,
  modes,
  others,
  change,
} from "./engine.mjs";

function trip(a, b, data, graph, lines) {
  const { zones, work } = data;
  const { area, jam, net, access, price } = graph;
  const A = access[a],
    E = access[b];
  const sample = {
    from: zones[a],
    to: zones[b],
    car: carMinutes(zones[a], zones[b], work[b], jam[area.of[b]]),
  };
  if (!A || !E)
    return { ...sample, reason: !A ? "No origin stop" : "No destination stop" };
  let best = Infinity,
    start,
    end,
    first,
    last;
  for (let i = 0; i < A.length; i += 3)
    for (let j = 0; j < E.length; j += 3) {
      const key = A[i] * net.n + E[j];
      if (!(net.ride[key] > 0)) continue;
      const t = A[i + 1] + net.time[key] + E[j + 2];
      if (t >= best) continue;
      best = t;
      start = A[i];
      end = E[j];
      first = A[i + 2];
      last = E[j + 2];
    }
  if (!Number.isFinite(best)) return { ...sample, reason: "No linked ride" };
  // Reconstruct each boarding using the same fare ladder and transfer credits
  // as routes(). Time includes walking and waiting but excludes fare and the
  // two-minute transfer preference penalty.
  const path = net.legs(start, end, []),
    legs = [];
  let fare = 0,
    transfer = 0,
    previous = 0;
  for (let k = 0; k < path.length; k += 2) {
    const u = path[k],
      v = path[k + 1],
      line = net.line[u];
    const { ladder, base } = price[line];
    const from = net.stop[u],
      to = net.stop[v],
      l = lines[line];
    fare += Math.max(0, base - previous) + Math.abs(ladder[to] - ladder[from]);
    previous = base;
    if (k) transfer += distance(l.points[from], legs.at(-1).to) / change.pace;
    legs.push({
      route: l.route || modes[l.mode][0] + " " + (line + 1),
      from: l.points[from],
      to: l.points[to],
      minutes: Math.abs(
        graph.stats[line].times[to] - graph.stats[line].times[from],
      ),
    });
  }
  const ride = net.ride[start * net.n + end];
  const penalty = (legs.length - 1) * change.penalty;
  const minutes = best - fare * 3 - penalty;
  const wait = Math.max(0, minutes - first - last - ride - transfer);
  // Largest component when transit loses on generalized cost. This diagnoses
  // likely opportunities, not observed individual reasons for not riding.
  const parts = [
    ["Station access", first + last],
    ["Transfers", transfer + penalty],
    ["Waiting", wait],
    ["Fare", fare * 3],
    ["On-board time", ride],
  ];
  const reason =
    best <= sample.car
      ? "Competitive trip"
      : parts.sort((a, b) => b[1] - a[1])[0][0];
  return {
    ...sample,
    legs,
    fare,
    first,
    last,
    wait,
    transfer,
    minutes,
    best,
    reason,
  };
}

export function demand(state, data, origin) {
  const graph = commuteNetwork(state, data),
    T = data.trips;
  const buckets = new Map();
  function add(key, id, sample, n, lost) {
    if (!(n > 0)) return;
    let section = buckets.get(key);
    if (!section) {
      section = { n: 0, lost: 0, reasons: {}, cells: new Map() };
      buckets.set(key, section);
    }
    section.n += n;
    section.lost += lost;
    section.reasons[sample.reason] =
      (section.reasons[sample.reason] || 0) + lost;
    const r = section.cells.get(id) || { n: 0, lost: 0, weight: -1 };
    r.n += n;
    r.lost += lost;
    // One concrete journey per destination, from its largest missed flow.
    if (lost > r.weight) {
      r.sample = sample;
      r.p = sample.to;
      r.weight = lost;
    }
    section.cells.set(id, r);
  }
  data.zones.forEach((p, a) => {
    if (distance(p, origin) > 1500) return;
    const links = data.links[a];
    for (let j = 0; j < links.length; j += 2) {
      const b = links[j];
      if (a === b) continue;
      const sample = trip(a, b, data, graph, state.lines);
      const id = sample.to.map((v) => Math.floor(v / 2000)).join(",");
      const gap = sample.legs ? sample.best - sample.car : Infinity;
      const skip = 1 / (1 + Math.exp(-gap / 10));
      const free = 1 / (1 + Math.exp((others.nocar - gap) / 10));
      const n = links[j + 1] * 1.6;
      const noCar = n * (T?.noCar[a] || 0);
      const lost = (n - noCar) * skip + noCar * free;
      add("Work", id, sample, n, lost);
      if (!sample.legs) add("No ride", id, sample, n, lost);
      if (sample.minutes > 45) add("Over 45 min", id, sample, n, lost);
      if (T) {
        add("Car-free work", id, sample, noCar, noCar * free);
        const errands = n * others.errands * T.rate[a] * T.draw[b];
        add(
          "Errands",
          id,
          sample,
          errands,
          errands * ((1 - T.homes[a]) * skip + T.homes[a] * free),
        );
      }
    }
  });
  const result = {};
  for (const [key, { n, lost, reasons, cells }] of buckets) {
    const rows = [...cells.values()]
      .sort((a, b) => b.lost - a.lost)
      .slice(0, 10);
    result[key] = {
      n,
      lost,
      rows,
      reasons: Object.entries(reasons).sort((a, b) => b[1] - a[1]),
    };
  }
  return result;
}
