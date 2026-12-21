import { inside, tile } from "./engine.mjs";
export const colors = [
  "#ed5027",
  "#2365cf",
  "#008268",
  "#b83693",
  "#784ccc",
  "#d28700",
];
export const places = [
  ["Austin", 0, 0],
  ["Round Rock", 6200, -26700],
  ["Kyle", -12900, 30700],
  ["San Marcos", -19200, 42500],
  ["New Braunfels", -36700, 62700],
  ["San Antonio", -72200, 93500],
];
const labels = [
  ["Downtown", -10, -300],
  ["UT Austin", 500, -2050],
  ["East Austin", 2560, 80],
  ["South Congress", -850, 2410],
  ["Zilker", -2900, 690],
  ["Bouldin Creek", -1650, 1800],
  ["West Campus", -450, -2450],
  ["Mueller", 3950, -3450],
  ["Holly", 3030, 1450],
  ["Clarksville", -1550, -900],
  ["Hyde Park", 1500, -4670],
  ["Barton Hills", -3700, 2750],
  ["Riverside", 3400, 3060],
  ["Airport", 7180, 7790],
  ["The Domain", 2300, -14900],
  ["Buda", -9400, 20200],
  ["Schertz", -51600, 78700],
  ["Pflugerville", 12100, -19200],
];
export function createMap(canvas, geo, data, s, ui) {
  const c = canvas.getContext("2d");
  let w,
    h,
    cx,
    cy,
    z = 1,
    x = 0,
    y = 0,
    dirty = false;
  const screen = ([a, b]) => [cx + (a - x) * z, cy + (b - y) * z];
  const world = ([a, b]) => [x + (a - cx) / z, y + (b - cy) / z];
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const d = Math.min(2, devicePixelRatio);
    canvas.width = w * d;
    canvas.height = h * d;
    c.setTransform(d, 0, 0, d, 0, 0);
    cx = w <= 760 ? w / 2 : (w + 320) / 2;
    cy = h * (w <= 760 ? 0.37 : 0.5);
    render();
  }
  function go(index) {
    const dest = places[index];
    x = dest ? dest[1] : -31500;
    y = dest ? dest[2] : 42000;
    z = dest
      ? Math.min((w <= 760 ? w * 0.94 : w - 340) / 8800, h / 8500)
      : Math.min(
          (w <= 760 ? w : w - 330) / 130000,
          h / (w <= 760 ? 310000 : 160000),
        );
    render();
  }
  function pan(dx, dy) {
    x = Math.max(-103000, Math.min(30000, x - dx / z));
    y = Math.max(-35000, Math.min(120000, y - dy / z));
    render();
  }
  function zoom(f, p = [cx, cy]) {
    const a = world(p);
    z = Math.max(0.001, Math.min(4, z * f));
    x = a[0] - (p[0] - cx) / z;
    y = a[1] - (p[1] - cy) / z;
    pan(0, 0);
  }
  function render() {
    if (!dirty) {
      dirty = true;
      requestAnimationFrame(paint);
    }
  }
  // Areas whose commuters would switch from driving to the line being drawn.
  function switching() {
    const v = ui.shift,
      [l, t] = world([0, 0]),
      [r, b] = world([canvas.clientWidth, canvas.clientHeight]),
      size = 500 * (screen([1, 0])[0] - screen([0, 0])[0]);
    c.fillStyle = "#18a46f";
    for (let i = 0; i < v.length; i++) {
      if (v[i] < 0.004) continue;
      const [a, y] = data.zones[i];
      if (a < l - 250 || a > r + 250 || y < t - 250 || y > b + 250) continue;
      const [sx, sy] = screen([a - 250, y - 250]);
      c.globalAlpha = Math.min(0.6, 0.15 + v[i] * 4);
      c.fillRect(sx, sy, size, size);
    }
    c.globalAlpha = 1;
  }
  function dot(p, r, fill, stroke, width = 1) {
    c.beginPath();
    c.arc(...screen(p), r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  function path(points, color, width) {
    c.beginPath();
    for (const p of points) c.lineTo(...screen(p));
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function text(t, p, size, color = "#445456") {
    c.font = "bold " + size + "px system-ui";
    c.textAlign = "center";
    c.lineWidth = 3;
    c.strokeStyle = "#fffff0cd";
    c.strokeText(t, ...screen(p));
    c.fillStyle = color;
    c.fillText(t, ...screen(p));
  }
  const layers = {};
  for (const [key, groups] of Object.entries(geo)) {
    layers[key] = Object.values(groups).map((lines) => {
      const path = new Path2D();
      let l = Infinity,
        r = -Infinity,
        t = Infinity,
        b = -Infinity;
      for (const line of lines) {
        path.moveTo(line[0], line[1]);
        for (let i = 0; i < line.length; i += 2) {
          const a = line[i],
            v = line[i + 1];
          l = Math.min(l, a);
          r = Math.max(r, a);
          t = Math.min(t, v);
          b = Math.max(b, v);
          path.lineTo(a, v);
        }
      }
      return { l, r, t, b, path };
    });
  }
  const buildingCache = new Map();
  function roofs(left, top, right, bottom) {
    if (z < 0.072) return;
    if (buildingCache.size > 180) buildingCache.clear();
    c.fillStyle = z > 0.16 ? "#c8bfb1" : "#d3cbbf";
    c.strokeStyle = "#b3ab9b";
    c.lineWidth = 0.6 / z;
    for (let x = Math.floor(left / 1000); x <= Math.floor(right / 1000); x++)
      for (
        let y = Math.floor(top / 1000);
        y <= Math.floor(bottom / 1000);
        y++
      ) {
        const k = [x, y].join(",");
        if (!buildingCache.has(k)) {
          const path = new Path2D();
          ui.db.query(
            [1000 * x, 1000 * y, 1000 * x + 999, 1000 * y + 999],
            ({ ring, id }) => {
              if (ui.cleared.has(id)) return;
              path.moveTo(...ring[0]);
              for (let i = 1; i < ring.length; i++) path.lineTo(...ring[i]);
              path.closePath();
            },
            0,
          );
          buildingCache.set(k, path);
        }
        const path = buildingCache.get(k);
        c.fill(path);
        if (z > 0.35) c.stroke(path);
      }
  }
  function polygon(points, fill, stroke, width = 1) {
    if (!points.length) return;
    c.beginPath();
    c.moveTo(...screen(points[0]));
    for (let i = 1; i < points.length; i++) c.lineTo(...screen(points[i]));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  function clearance() {
    const a = ui.animation;
    if (!a) return;
    const progress = (performance.now() - a.time) / 1650;
    if (progress >= 1) {
      ui.animation = null;
      return;
    }
    c.save();
    if (!a.hits.length) {
      c.globalAlpha = 1 - progress;
      polygon(a.ring, "#ffd381", "#ea8825", 3);
    }
    for (const { id, ring } of a.hits) {
      const t = Math.max(0, Math.min(1, (progress - (id % 101) / 350) * 1.4));
      const [u, v] = screen(ring[0]);
      if (u < -400 || v < -400 || u > w + 400 || v > h + 400) continue;
      c.globalAlpha = 1 - t;
      c.save();
      c.translate(u, v);
      c.scale(1 - 0.8 * t * t, 1 - t * t);
      c.translate(-u, -v);
      polygon(ring, "#be7954", "#864222");
      c.restore();
      if (t > 0)
        for (let j = 0; j < 6; j++) {
          const ang = id + j * 2.4,
            range = (8 + ((id + j) % 13)) * t;
          c.fillStyle = j % 2 ? "#f8e0ba" : "#bf9870";
          c.globalAlpha = Math.sin(Math.PI * t) * 0.55;
          c.beginPath();
          c.arc(
            u + Math.cos(ang) * range,
            v + Math.sin(ang) * range - 18 * t * t,
            2 + 8 * t,
            0,
            Math.PI * 2,
          );
          c.fill();
        }
    }
    c.restore();
    render();
  }

  let demolished = ui.cleared.size;
  function paint() {
    dirty = false;
    const [left, top] = world([0, 0]),
      [right, bottom] = world([w, h]);
    c.fillStyle = "#e7e5dc";
    c.fillRect(0, 0, w, h);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.save();
    c.translate(cx - x * z, cy - y * z);
    c.scale(z, z);
    function layer(k, color, width) {
      c.strokeStyle = c.fillStyle = color;
      if (width) c.lineWidth = width / z;
      for (const g of layers[k] || [])
        if (g.r >= left && g.l <= right && g.t <= bottom && g.b >= top) {
          if (width) c.stroke(g.path);
          else c.fill(g.path, "evenodd");
        }
    }
    layer("park", "#b9d8b5");
    if (demolished !== ui.cleared.size) {
      buildingCache.clear();
      demolished = ui.cleared.size;
    }
    roofs(left, top, right, bottom);
    if (z > 0.014)
      layer("road", "#fffefa", Math.max(0.65, Math.min(34 * z, 4 + 8 * z)));
    layer("water", "#89c9dc");
    if (z > 0.04) layer("main", "#d1c7ab", Math.max(3, 59 * z));
    layer("main", "#fffef5", Math.max(1, 46 * z));
    layer("hwy", "#c9b784", Math.max(2, 80 * z));
    layer("hwy", "#ffe1a0", Math.max(1, 60 * z));
    if (ui.heat) {
      const values = data[ui.heat];
      data.zones.forEach(([a, b], i) => {
        if (
          a < left - 250 ||
          a > right + 250 ||
          b < top - 250 ||
          b > bottom + 250 ||
          !values[i]
        )
          return;
        c.globalAlpha = Math.min(
          0.85,
          Math.sqrt(values[i] / (ui.heat === "home" ? 1100 : 2600)),
        );
        c.fillStyle = ui.heat === "home" ? "#087d85" : "#c54a18";
        c.fillRect(a - 250, b - 250, 500, 500);
      });
      c.globalAlpha = 1;
    }
    if (ui.actual) {
      c.globalAlpha = ui.opacity;
      layer("bus", "#354bbc", 2.7);
      layer("rail", "#b81254", 4);
      c.globalAlpha = 1;
    }
    const cells = ui.grid || ui.tab === 2;
    for (let a = Math.floor(left / 4000); a <= Math.floor(right / 4000); a++)
      for (
        let b = Math.floor(top / 4000);
        b <= Math.floor(bottom / 4000);
        b++
      ) {
        const key = [a, b].join(","),
          open = s.owned.includes(key),
          valid = inside([a * 4000 + 2000, b * 4000 + 2000]);
        if (!open) {
          c.fillStyle = valid ? "#42596622" : "#42596642";
          c.fillRect(a * 4000, b * 4000, 4000, 4000);
        }
        if (cells && (z > 0.009 || open) && valid) {
          c.strokeStyle = open ? "#277477aa" : "#3e54594a";
          c.lineWidth = (open ? 1.4 : 0.8) / z;
          c.setLineDash([5 / z, 4 / z]);
          c.strokeRect(a * 4000, b * 4000, 4000, 4000);
        }
        if (ui.tab === 2 && key === ui.selected) {
          c.fillStyle = "#ffa12845";
          c.fillRect(a * 4000, b * 4000, 4000, 4000);
        }
      }
    c.restore();
    if (z > 0.06) {
      for (const [name, a, b, angle] of [
        ["Lady Bird Lake", 1250, 1090, 0.6],
        ["Colorado River", -3040, -1900, 1.09],
      ]) {
        c.save();
        c.translate(...screen([a, b]));
        c.rotate(angle);
        c.textAlign = "center";
        c.fillStyle = "#29607b";
        c.font = "italic 12px Georgia";
        c.fillText(name, 0, 0);
        c.restore();
      }
    }
    if (z > 0.042) {
      for (const [t, a, b] of labels)
        if (
          z > 0.077 ||
          !["West Campus", "Bouldin Creek", "Holly", "Clarksville"].includes(t)
        )
          text(t, [a, b], z > 0.09 ? 14 : 11);
    }
    for (const [t, a, b] of places)
      if (z <= 0.042 || t !== "Austin")
        text(t.toUpperCase(), [a, b], z < 0.006 ? 10 : 14, "#173b49");
    for (const site of s.sites) {
      const open = site.phase === "open",
        building = site.phase === "building";
      polygon(
        site.ring,
        open ? "#15977880" : building ? "#f4b74b99" : "#dca56c88",
        site === ui.site && ui.tab === 3 ? "#dc491f" : "#20504d",
        2,
      );
      if ((open || building) && z > 0.25) {
        const size = Math.sqrt(site.plan.coverage / 100);
        c.save();
        c.clip();
        const pad = site.ring.map((p) =>
          p.map((v, i) => site.p[i] + (v - site.p[i]) * size),
        );
        polygon(pad, "#294751", "#fff");
        const h = Math.min(42, site.plan.stories * z * 2);
        polygon(
          pad.map(([x, y]) => [x, y - h / z]),
          open ? "#63c8ac" : "#f6d67c",
          "#fff",
        );
        c.restore();
      }
      if (z < 0.22) dot(site.p, 4, open ? "#007758" : "#b47120", "white", 1);
    }
    if (ui.tab === 3) {
      const outline = ui.drawing
        ? ui.ring
        : ui.site?.phase === "listed"
          ? ui.site.ring
          : [];
      polygon(outline, "#ffad383d", "#c35018", 2);
      outline.forEach((p) => dot(p, 4, "white", "#c35018", 2));
    }
    const draft = ui.draft;
    if (ui.tab === 0 || ui.tab === 3) {
      for (const l of ui.tab === 0 ? [draft] : s.lines) {
        const r = ui.tab === 3 ? 900 : [800, 950, 1100, 2200, 3000][l.mode];
        for (const p of l.points) dot(p, r * z, "#00877b16", "#00877b66");
      }
    }
    if (ui.tab === 0 && ui.shift) switching();
    if (ui.tab === 0 && ui.hovered && ui.draft.points.length) {
      c.setLineDash([6, 6]);
      path([ui.draft.points.at(-1), ui.hovered.p], "#18a46f", 4);
      c.setLineDash([]);
    }
    for (const [i, l] of [...s.lines, draft].entries()) {
      if (!l.points.length) continue;
      const col = colors[i % colors.length];
      const route = l.legs?.length ? l.legs.flat() : l.points;
      if (l.mode >= 2 && l.method === "surface")
        path(route, "#a84b2955", Math.max(10, 20 * z));
      if (l.mode >= 2 && l.method === "elevated") {
        c.save();
        c.shadowOffsetY = 6;
        c.shadowBlur = 4;
        c.shadowColor = "#1b283785";
        path(route, "#294246", 10);
        c.restore();
      }
      path(route, "#fff", 8);
      if (l === draft) c.setLineDash([9, 5]);
      else if (l.mode >= 2 && ["cut", "deep"].includes(l.method))
        c.setLineDash(l.method === "cut" ? [14, 3] : [3, 4]);
      path(route, col, 5);
      c.setLineDash([]);
      l.points.forEach((p) => dot(p, 5, "white", col, 3));
    }
    if (ui.tab === 0)
      for (const [i, v] of s.stations.entries()) {
        const selected = draft.points.some(
          (p) => p[0] === v.p[0] && p[1] === v.p[1],
        );
        dot(v.p, 8, selected ? "#dc491f" : "#173f50", "white", 2);
        const [a, b] = screen(v.p);
        c.font = "bold 10px system-ui";
        c.textAlign = "center";
        c.fillStyle = "white";
        c.fillText(i + 1, a, b + 3);
      }
    for (const site of s.sites) {
      if (!["building", "open"].includes(site.phase)) continue;
      const [a, b] = screen(site.p);
      const park = site.spaces;
      dot(
        site.p,
        10,
        site.phase === "building" ? "#995719" : park ? "#135aa3" : "#134e45",
        "white",
        2,
      );
      c.textAlign = "center";
      c.font = "bold 13px system-ui";
      c.fillStyle = "#fff";
      c.fillText(["⌂", "▥", "$", "M", "P"][site.plan.use] || "·", a, b + 4);
    }
    if (ui.review)
      for (const v of ui.review.hits) polygon(v.ring, "#f0652bbe", "#a1330d");
    clearance();
    if (ui.ink) {
      c.globalAlpha = 0.78;
      for (const [color, ...points] of s.drawings) {
        if (points.length === 1) dot(points[0], 2.5, color);
        else path(points, color, 5);
      }
      c.globalAlpha = 1;
    }
    const scale = document.querySelector("#scale"),
      m =
        [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find(
          (n) => n * z > 47,
        ) || 50000;
    scale.style.width = m * z + "px";
    scale.textContent = m >= 1000 ? m / 1000 + " km" : m + " m";
  }
  resize();
  go(0);
  new ResizeObserver(resize).observe(canvas);
  function focus(points) {
    x = points[0][0];
    y = points[0][1];
    z = points.length === 1 ? 0.52 : 0.08;
    render();
  }
  function water([x, y]) {
    c.save();
    c.resetTransform();
    const found = layers.water.some(
      (g) =>
        g.r >= x &&
        g.l <= x &&
        g.t <= y &&
        g.b >= y &&
        c.isPointInPath(g.path, x, y, "evenodd"),
    );
    c.restore();
    return found;
  }
  return { go, pan, zoom, world, screen, render, focus, water };
}
