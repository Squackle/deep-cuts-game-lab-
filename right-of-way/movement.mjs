import { colors } from "./map.mjs";
import { distance, service } from "./engine.mjs";
import { curve, glide } from "./curves.mjs";
import { progress } from "./works.mjs";
import { sprites, flat } from "./sprites.mjs";
import { below, kindAt } from "./depth.mjs";
import { behind, busyness, day as serviceDay, hourOf, stall, visual } from "./rush.mjs";
import { laneAt, ribbons, SPACING } from "./ribbons.mjs";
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
    return [x + dx * f, y + dy * f, Math.atan2(dy, dx), target];
  };
}
// A work's route as one polyline with running lengths, its stops placed along it.
function survey(w) {
  const pts = [],
    cum = [],
    stops = [];
  let run = 0;
  w.legs.forEach((leg, k) => {
    stops.push({ p: w.points[k], at: run });
    curve(leg, w.mode).forEach((p, j) => {
      if (j === 0 && pts.length) return;
      if (pts.length) run += distance(pts.at(-1), p);
      pts.push(p);
      cum.push(run);
    });
  });
  stops.push({ p: w.points.at(-1), at: run });
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  return {
    w,
    pts,
    cum,
    stops,
    total: run,
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
}
export function movement(map, s, ui) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;pointer-events:none";
  document.querySelector("#map").after(canvas);
  let c = canvas.getContext("2d");
  // Vehicles and riders go on their own layer above, drawn by the graphics card.
  let fly = sprites(canvas);
  let routes = [],
    walks = [],
    clock = 0,
    last = 0,
    budget = 3000,
    version = "",
    dirty = true,
    worksShown = false,
    flyShown = false;
  const cache = new Map();
  // Construction under way and finished track waiting for a line.
  let works = [],
    worksSeen = "";
  function workSig() {
    let sig = "";
    for (const w of s.works || []) sig += w.id + (w.ready ? "r" : "b") + ",";
    return sig;
  }
  function drawWorks(w, h, ox, oy, z, t) {
    if (!works.length) return;
    const part = ui.part ? ui.part() : 0,
      pulse = 0.5 + 0.5 * Math.sin(t / 220);
    c.lineCap = "round";
    c.lineJoin = "round";
    const to = ([a, b]) => [ox + a * z, oy + b * z];
    for (const b of works) {
      const [x0, y0, x1, y1] = b.box;
      if (
        ox + x1 * z < -40 ||
        ox + x0 * z > w + 40 ||
        oy + y1 * z < -40 ||
        oy + y0 * z > h + 40
      )
        continue;
      const ready = b.w.ready,
        built = progress(b.w, s.month, part) * b.total;
      // The whole planned route, dashed.
      c.beginPath();
      for (const p of b.pts) c.lineTo(...to(p));
      c.setLineDash([7, 6]);
      c.strokeStyle = "#5f6f73b0";
      c.lineWidth = 3;
      c.stroke();
      c.setLineDash([]);
      // Track laid so far, up to the crew.
      let head = to(b.pts[0]);
      if (built > 0) {
        c.beginPath();
        c.moveTo(...head);
        for (let i = 1; i < b.pts.length; i++) {
          if (b.cum[i] <= built) {
            head = to(b.pts[i]);
            c.lineTo(...head);
            continue;
          }
          const f = (built - b.cum[i - 1]) / (b.cum[i] - b.cum[i - 1] || 1),
            [ax, ay] = b.pts[i - 1],
            [bx, by] = b.pts[i];
          head = to([ax + (bx - ax) * f, ay + (by - ay) * f]);
          c.lineTo(...head);
          break;
        }
        c.strokeStyle = "#fffefa";
        c.lineWidth = 8;
        c.stroke();
        c.strokeStyle = ready ? "#c47a14" : "#e9a23b";
        c.lineWidth = 5;
        c.stroke();
      }
      // Stations: dashed until the crew reaches them, then solid.
      for (const st of b.stops) {
        const [x, y] = to(st.p),
          done = ready || st.at <= built + 1;
        c.beginPath();
        c.arc(x, y, 6, 0, Math.PI * 2);
        c.fillStyle = "#fffefa";
        c.fill();
        if (!done) c.setLineDash([3, 2]);
        c.strokeStyle = done ? "#c47a14" : "#5f6f73";
        c.lineWidth = done ? 3 : 2;
        c.stroke();
        c.setLineDash([]);
        // A finished route glows softly at each stop until it is on a line.
        if (ready) {
          c.beginPath();
          c.arc(x, y, 9 + 5 * pulse, 0, Math.PI * 2);
          c.strokeStyle = "rgba(233,162,59," + (0.55 - 0.4 * pulse) + ")";
          c.lineWidth = 2;
          c.stroke();
        }
      }
      if (ready) continue;
      // The crew: a pulsing amber marker with a few sparks while time runs.
      const [hx, hy] = head;
      c.beginPath();
      c.arc(hx, hy, 7 + 5 * pulse, 0, Math.PI * 2);
      c.fillStyle = "rgba(233,162,59,0.22)";
      c.fill();
      c.beginPath();
      c.arc(hx, hy, 4.5, 0, Math.PI * 2);
      c.fillStyle = "#f2b233";
      c.fill();
      c.strokeStyle = "#1d2b33";
      c.lineWidth = 2;
      c.stroke();
      if (ui.speed) {
        c.fillStyle = "#ffcf5a";
        for (let i = 0; i < 4; i++) {
          const a = (t / 90 + i * 1.7) % (Math.PI * 2),
            r = 6 + ((t / 40 + i * 7) % 7);
          c.fillRect((hx + Math.cos(a) * r) | 0, (hy + Math.sin(a) * r) | 0, 2, 2);
        }
      }
    }
  }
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
      s.lines.map((l) => (l.legs?.length ? l.legs.flat() : l.points).join()).join(";"),
      s.lines.map((l) => l.method + (l.kinds || "")).join(),
      s.sites.map((v) => v.phase),
      ui.cleared.size,
    ].join("|");
    if (id !== version) {
      version = id;
      cache.clear();
      // Vehicles run on their own line's ribbon where lines share track.
      const bundle = ribbons(s.lines);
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
        // Trains pull away, slow for tight curves and brake into the next
        // stop; buses keep an even pace along the streets.
        const legs = l.points.slice(1).map((p, k) => {
          const leg = l.legs?.[k] || [l.points[k], p];
          return l.mode >= 2 ? glide(leg, service[l.mode][0]) : path(leg);
        });
        // Legs in a tunnel: trains there run dark with their windows lit.
        const dark = legs.map((_, k) => below(kindAt(l, k)));
        return { i, stops, legs, dark, rail: l.mode >= 2, color: l.color, rib: bundle.lines[i] };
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
      r.fleet = results.stats[r.i].fleet;
      // How full each hour runs, and breakdowns a month (rush.mjs).
      r.rush = results.stats[r.i].rush;
      r.breakdowns = results.stats[r.i].breakdowns;
      // Hours at the end of the day the line gives to freight (corridors.mjs).
      r.night = results.stats[r.i].night || 0;
      r.stops.forEach((a) => (a.lots = []));
      for (const [lot, v] of results.lots)
        if (v.line === r.i && v.cars) r.stops[v.stop].lots.push(lot.p);
    }
    dirty = true;
  }
  // A grey goods train of eight cars, through the line once in freight's hour.
  function goods(r, ox, oy, z, w, h) {
    const hours = serviceDay.hours,
      f = Math.min(0.999, Math.max(0, ((((clock / visual) % 1) + 1) % 1) * hours - (hours - r.night)) / r.night),
      n = r.legs.length;
    for (let car = 0; car < 8; car++) {
      const at = f * n - car * 0.035;
      if (at < 0) break;
      const k = Math.min(n - 1, Math.floor(at)),
        [px, py, angle] = r.legs[k](at - k);
      const x = ox + px * z,
        y = oy + py * z;
      if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue;
      const cos = Math.cos(angle),
        sin = Math.sin(angle);
      fly.turned(x, y, cos, sin, -7, -4, 14, 9, "#2c2f33");
      fly.turned(x, y, cos, sin, -6, -3, 12, 7, car ? "#8a5428" : "#5c6168");
    }
  }
  // Vehicles, riders and walkers for one camera, on fly.
  function moving(w, h, ox, oy, z) {
    // Fewer riders when zoomed out, where each is a speck.
    const thin = z >= 0.45 ? 1 : Math.max(0.4, (z - 0.105) / 0.345);
    let remaining = budget;
    // The time of day: more riders at the rush hours, fewer late and early.
    const { h: hour, day } = hourOf(clock),
      busy = busyness(hour);
    for (const r of routes) {
      const n = r.legs.length,
        cycle = n * 14;
      // Freight's hour on the line's own old corridor: one long goods train
      // runs end to end instead of the passenger service.
      if (r.night && hour >= serviceDay.hours - r.night) {
        goods(r, ox, oy, z, w, h);
        continue;
      }
      // As many vehicles as the line runs, up to 10 on screen.
      const vehicles = Math.max(1, Math.min(10, r.fleet || Math.ceil(n / 4)));
      // The odd breakdown: one vehicle stops a moment, then catches up.
      const stalls = [stall(r.i, day - 1, vehicles, r.breakdowns), stall(r.i, day, vehicles, r.breakdowns)],
        packed = (r.rush?.[hour] || 0) >= 0.9;
      for (let j = 0; j < vehicles; j++) {
        let lag = 0,
          stopped = false;
        for (const st of stalls)
          if (st && st[0] === j) {
            lag += behind(st, clock);
            stopped ||= clock > st[1] && clock < st[1] + st[2];
          }
        const phase = (((clock - lag + (j * cycle) / vehicles + r.i * 1.39) % cycle) + cycle) % cycle;
        const step = Math.floor(phase / 7),
          forward = step < n,
          k = forward ? step : 2 * n - step - 1;
        const time = phase % 7;
        const u = Math.max(0, (time - 2) / 5);
        const [px, py, angle, along] = r.legs[k](forward ? u : 1 - u);
        // Shifted sideways onto the line's ribbon, in screen pixels.
        const lane = r.rib?.shared ? laneAt(r.rib, k, along) * SPACING : 0;
        const x = ox + px * z - Math.sin(angle) * lane,
          y = oy + py * z + Math.cos(angle) * lane;
        if (z > 0.105 && r.rides && remaining) {
          // One batch alights at this stop while another walks toward the next departure.
          if (time < 2) {
            const at = r.stops[forward ? k : k + 1].p,
              u = ox + at[0] * z,
              v = oy + at[1] * z;
            const off = Math.ceil(Math.min(22 * busy, r.rides) * thin);
            for (let i = 0; i < off; i++) {
              const f = Math.max(0, 1 - (time - 0.55 - i * 0.035) * 2);
              if (f)
                fly.rect(
                  u + Math.cos(i * 2.4) * 13 * f,
                  v + Math.sin(i * 2.4) * 13 * f,
                  2,
                  3,
                  "#142b37",
                );
            }
          }
          const count = Math.min(
            remaining,
            Math.ceil((r.rides / (vehicles * 5)) * thin * busy),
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
              fly.rect(
                sx | 0,
                sy | 0,
                z > 0.45 ? 3 : 2,
                z > 0.45 ? 5 : 3,
                "#142b37",
              );
              remaining--;
            }
          }
        }
        if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue;
        const turn = angle + (forward ? 0 : Math.PI),
          cos = Math.cos(turn),
          sin = Math.sin(turn),
          size = r.rail ? 14 : 9,
          color = r.color || colors[r.i % colors.length];
        if (r.dark[k]) {
          // Underground: a dark car, the line colour along its roof and a
          // row of lit windows.
          fly.turned(x, y, cos, sin, -size, -5, size * 2, 11, "#050c12");
          fly.turned(x, y, cos, sin, 1 - size, -4, size * 2 - 2, 8, "#1a262e");
          fly.turned(x, y, cos, sin, 1 - size, -4, size * 2 - 2, 2, color);
          for (let wx = 3 - size; wx < size - 4; wx += 4) {
            fly.turned(x, y, cos, sin, wx, -1, 2, 3, "#ffd66b");
            if (packed) fly.turned(x, y, cos, sin, wx, 0, 2, 2, "#3a2c08");
          }
        } else {
          fly.turned(x, y, cos, sin, -size, -5, size * 2, 11, "#102a39");
          fly.turned(x, y, cos, sin, 1 - size, -4, size * 2 - 2, 8, "#fff");
          fly.turned(x, y, cos, sin, 2 - size, -3, size * 2 - 7, 6, color);
          fly.turned(x, y, cos, sin, size - 4, -3, 2, 6, "#153446");
          if (r.rail) fly.turned(x, y, cos, sin, -1, -4, 2, 8, "#153446");
          // Packed at this hour: riders standing shoulder to shoulder.
          if (packed)
            for (let wx = 4 - size; wx < size - 6; wx += 3)
              fly.turned(x, y, cos, sin, wx, -1, 2, 2, "#142b37");
        }
        // Stopped by a breakdown: a soft amber light, blinking slowly.
        if (stopped && Math.floor(clock * 1.5) % 2 === 0)
          fly.turned(x, y, cos, sin, -2, -9, 4, 4, "#f2b233");
      }
    }
    if (z > 0.105) {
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
        const count = Math.ceil(Math.min(20, Math.ceil(k.n / 8)) * thin),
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
          fly.rect(sx | 0, sy | 0, big ? 3 : 2, big ? 5 : 3, "#142b37");
          remaining--;
        }
      }
    }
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
    const sig = workSig();
    if (sig !== worksSeen) {
      worksSeen = sig;
      works = (s.works || []).filter((v) => v.legs?.length).map(survey);
      dirty = true;
    }
    // Nothing to draw and nothing left on screen: skip the frame.
    const empty = !works.length && !routes.length && !walks.length;
    if (
      (!ui.speed && !dirty && ox === oldX && oy === oldY && z === oldZ) ||
      (empty && !worksShown && !flyShown)
    ) {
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
    if (works.length || worksShown) c.clearRect(0, 0, w, h);
    drawWorks(w, h, ox, oy, z, t);
    worksShown = works.length > 0;
    fly.begin(w, h);
    moving(w, h, ox, oy, z);
    fly.end();
    flyShown = !empty;
    if (performance.now() - begin > 10)
      budget = Math.max(200, (budget * 0.75) | 0);
    else budget = Math.min(3000, budget + 10);
  }
  requestAnimationFrame(frame);
  // Construction, vehicles and riders drawn on another 2D context (scaled by
  // `ratio`) for a camera from map.snapshot, at `time` seconds of the moving
  // clock. Leaves the screen layers alone.
  sync.snapshot = (target, w, h, ratio, { ox, oy, z }, time, t = 0) => {
    const keep = [c, fly, clock, budget];
    try {
      c = target;
      fly = flat(target, ratio);
      clock = time;
      budget = 3000;
      drawWorks(w, h, ox, oy, z, t);
      moving(w, h, ox, oy, z);
    } finally {
      [c, fly, clock, budget] = keep;
    }
  };
  sync.clock = () => clock;
  return sync;
}
