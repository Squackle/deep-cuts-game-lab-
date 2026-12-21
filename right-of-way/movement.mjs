import { colors } from "./map.mjs";
import { distance } from "./engine.mjs";
// Precompute paths and entrances once. Each train repeats a round trip on a visual clock.
function path(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]));
  return (u) => {
    const target = u * lengths.at(-1);
    let l = 0,
      h = points.length - 1;
    while (h - l > 1) {
      const m = (h + l) >> 1;
      if (lengths[m] < target) l = m;
      else h = m;
    }
    const f = (target - lengths[l]) / (lengths[h] - lengths[l] || 1);
    const [x, y] = points[l],
      dx = points[h][0] - x,
      dy = points[h][1] - y;
    return [x + dx * f, y + dy * f, Math.atan2(dy, dx)];
  };
}
export function movement(map, s, ui) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;pointer-events:none";
  document.querySelector("#map").after(canvas);
  const c = canvas.getContext("2d");
  let routes = [],
    walks = [],
    clock = 0,
    last = 0,
    budget = 3000,
    version = "",
    dirty = true;
  const cache = new Map();
  function entrances(p) {
    const key = p.join(",");
    if (cache.has(key)) return cache.get(key);
    const [x, y] = p,
      out = [];
    ui.db.query(
      [x - 320, y - 320, x + 320, y + 320],
      (v) => {
        if (ui.cleared.has(v.id)) return;
        const a = v.ring[0],
          d = distance(p, a);
        if (d < 320 && d > 30) out.push(a);
      },
      100,
    );
    cache.set(key, out);
    return out;
  }
  function sync(results) {
    const id = [
      s.lines.map((l) => l.points.join()).join(";"),
      s.sites.map((v) => v.phase),
      ui.cleared.size,
    ].join("|");
    if (id !== version) {
      version = id;
      cache.clear();
      routes = s.lines.map((l, i) => {
        const stops = l.points.map((p) => ({
          p,
          doors: entrances(p),
          sites: s.sites
            .filter(
              (v) => v.phase === "open" && !v.spaces && distance(v.p, p) < 500,
            )
            .map((v) => v.p),
        }));
        const legs = l.points
          .slice(1)
          .map((p, k) => path(l.legs?.[k] || [l.points[k], p]));
        return { i, stops, legs, rail: l.mode >= 2, color: l.color };
      });
    }
    // Riders walking between nearby stations to change lines; the busiest 60 paths.
    walks = (results.walks || []).slice(0, 60).map(([ax, ay, bx, by, n]) => ({
      a: [ax, ay],
      b: [bx, by],
      n,
      long: Math.hypot(bx - ax, by - ay),
    }));
    for (const r of routes) {
      r.rides = results.stats[r.i].rides;
      r.stops.forEach((a) => (a.lots = []));
      for (const [lot, v] of results.lots)
        if (v.line === r.i && v.cars) r.stops[v.stop].lots.push(lot.p);
    }
    dirty = true;
  }
  let oldX, oldY, oldZ;
  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const [ox, oy] = map.screen([0, 0]),
      z = map.screen([1, 0])[0] - ox;
    // Follow the camera every frame while it moves; animate at about 30 FPS otherwise.
    const still = ox === oldX && oy === oldY && z === oldZ;
    if (still && t - last < 32) return;
    const base = document.querySelector("#map");
    const w = base.clientWidth,
      h = base.clientHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      dirty = true;
    }
    if (!ui.speed && !dirty && ox === oldX && oy === oldY && z === oldZ) {
      last = t;
      return;
    }
    dirty = false;
    oldX = ox;
    oldY = oy;
    oldZ = z;
    clock += (Math.min(80, t - last) * (ui.speed || 0)) / 1000;
    last = t;
    const begin = performance.now();
    c.clearRect(0, 0, w, h);
    let remaining = budget;
    for (const r of routes) {
      const n = r.legs.length,
        cycle = n * 14;
      const vehicles = Math.max(1, Math.min(8, Math.ceil(n / 4)));
      for (let j = 0; j < vehicles; j++) {
        const phase = (clock + (j * cycle) / vehicles + r.i * 1.39) % cycle;
        const step = Math.floor(phase / 7),
          forward = step < n,
          k = forward ? step : 2 * n - step - 1;
        const time = phase % 7;
        const u = Math.max(0, (time - 2) / 5);
        const [px, py, angle] = r.legs[k](forward ? u : 1 - u);
        const x = ox + px * z,
          y = oy + py * z;
        if (z > 0.105 && r.rides && remaining) {
          // One batch alights at this stop while another walks toward the next departure.
          if (time < 2) {
            const [u, v] = map.screen(r.stops[forward ? k : k + 1].p);
            c.fillStyle = "#142b37";
            for (let i = 0; i < Math.min(22, r.rides); i++) {
              const f = Math.max(0, 1 - (time - 0.55 - i * 0.035) * 2);
              if (f)
                c.fillRect(
                  u + Math.cos(i * 2.4) * 13 * f,
                  v + Math.sin(i * 2.4) * 13 * f,
                  2,
                  3,
                );
            }
          }
          const count = Math.min(
            remaining,
            Math.ceil(r.rides / (vehicles * 5)),
            600,
          );
          for (let side = 0; side < 2; side++) {
            const stop = r.stops[k + (forward ? side : 1 - side)];
            const a = ox + stop.p[0] * z,
              b = oy + stop.p[1] * z;
            if (
              a < -900 * z ||
              a > w + 900 * z ||
              b < -900 * z ||
              b > h + 900 * z
            )
              continue;
            for (let i = 0; i < count && remaining; i++) {
              const seed = i * 137 + step * 37 + j * 13;
              const pool =
                stop.lots.length && i % 4 === 0
                  ? stop.lots
                  : stop.sites.length && i % 3 === 0
                    ? stop.sites
                    : stop.doors;
              if (!pool.length) continue;
              const door = pool[seed % pool.length];
              const delay = (seed % 97) / 97;
              // Walk in before arrival, queue, then converge on the vehicle as its doors close.
              let f = side
                ? 1 - (time - delay * 2) / 4
                : (time - delay * 0.8) / 5;
              if ((side && f > 1) || (!side && (f < 0 || f >= 1))) continue;
              f = Math.max(0.025, f);
              const jitter = ((seed % 11) - 5) * 0.85;
              const dx = (door[0] - stop.p[0]) * z,
                dy = (door[1] - stop.p[1]) * z;
              const sx = a + dx * f + jitter,
                sy = b + dy * f + ((seed % 17) - 8) * 0.6;
              if (sx < 0 || sy < 0 || sx > w || sy > h) continue;
              c.fillStyle = "#142b37";
              c.fillRect(sx | 0, sy | 0, z > 0.45 ? 3 : 2, z > 0.45 ? 5 : 3);
              remaining--;
            }
          }
        }
        if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue;
        c.save();
        c.translate(x, y);
        c.rotate(angle + (forward ? 0 : Math.PI));
        const size = r.rail ? 14 : 9;
        c.fillStyle = "#102a39";
        c.fillRect(-size, -5, size * 2, 11);
        c.fillStyle = "#fff";
        c.fillRect(1 - size, -4, size * 2 - 2, 8);
        c.fillStyle = r.color || colors[r.i % colors.length];
        c.fillRect(2 - size, -3, size * 2 - 7, 6);
        c.fillStyle = "#153446";
        c.fillRect(size - 4, -3, 2, 6);
        if (r.rail) c.fillRect(-1, -4, 2, 8);
        c.restore();
      }
    }
    if (z > 0.105) {
      c.fillStyle = "#142b37";
      const big = z > 0.45;
      for (const k of walks) {
        if (!remaining) break;
        const [ax, ay] = k.a,
          dx = (k.b[0] - ax) * z,
          dy = (k.b[1] - ay) * z,
          a = ox + ax * z,
          b = oy + ay * z;
        if (
          Math.max(a, a + dx) < 0 ||
          Math.min(a, a + dx) > w ||
          Math.max(b, b + dy) < 0 ||
          Math.min(b, b + dy) > h
        )
          continue;
        // A steady stream, about one walker for every 8 riders, at walking pace.
        const count = Math.min(20, Math.ceil(k.n / 8)),
          span = 1 + k.long / 120,
          len = Math.hypot(dx, dy) || 1,
          nx = -dy / len,
          ny = dx / len;
        for (let i = 0; i < count && remaining; i++) {
          const f = (clock / span + i / count + (i * 0.618) % 0.1) % 1,
            side = ((i * 7) % 5) - 2;
          const sx = a + dx * f + nx * side * 1.6,
            sy = b + dy * f + ny * side * 1.6;
          if (sx < 0 || sy < 0 || sx > w || sy > h) continue;
          c.fillRect(sx | 0, sy | 0, big ? 3 : 2, big ? 5 : 3);
          remaining--;
        }
      }
    }
    if (performance.now() - begin > 10)
      budget = Math.max(200, (budget * 0.75) | 0);
    else budget = Math.min(3000, budget + 10);
  }
  requestAnimationFrame(frame);
  return sync;
}
