import { curve, shape, limit } from "./curves.mjs";
import { fit, grades } from "./terrain.mjs";
import { heightAt, kindAt, rangeOf, names, ramps } from "./depth.mjs";

export const signed = (n) => (n > 0 ? "+" : "") + n + " m";
export const paint = {
  deep: "#355bb9",
  cut: "#147d9b",
  surface: "#008365",
  elevated: "#8354ab",
  road: "#00775c",
};
export function tightest(legs) {
  let worst;
  for (const leg of legs)
    for (const f of shape(leg).bends) if (!worst || f.r < worst.r) worst = f;
  return worst && { r: Math.round(worst.r), speed: Math.round(limit(worst.r)) };
}

// Distance along the fitted curves. Ramps lie in the shallower stretch,
// leaving a platform length free, matching the construction quote.
export function section(line, wet = () => false) {
  let length = 0;
  const runs = line.legs.map((leg, i) => {
    const height = heightAt(line, i),
      start = length;
    const rows = fit(curve(leg, line.mode), grades[line.mode], height);
    const metres = rows.at(-1).p[2];
    length += metres;
    return { height, start, rows, metres, kind: kindAt(line, i) };
  });
  for (const r of ramps(line, (i) => runs[i].metres / 1000)) {
    const part = runs[r.leg],
      left = r.leg === r.at;
    const delta = runs[left ? r.leg - 1 : r.leg + 1].height - part.height;
    for (const row of part.rows) {
      const d = left ? row.p[2] : part.metres - row.p[2];
      row.track += delta * Math.max(0, 1 - d / Math.max(1, r.need));
    }
  }
  // Fit across station boundaries as well. A ramp superimposed on a
  // hillside can exceed the grade even when each alone is feasible.
  const samples = runs.flatMap((run) =>
    run.rows.map((row) => ({
      row,
      metres: run.start + row.p[2],
      upper: row.track,
      lower: row.track,
    })),
  );
  function constrain(a, b) {
    const rise = Math.abs(a.metres - b.metres) * grades[line.mode];
    b.upper = Math.max(b.upper, a.upper - rise);
    b.lower = Math.min(b.lower, a.lower + rise);
  }
  for (let i = 1; i < samples.length; i++)
    constrain(samples[i - 1], samples[i]);
  for (let i = samples.length - 1; i > 0; i--)
    constrain(samples[i], samples[i - 1]);
  let peak = 0;
  samples.forEach(({ row, metres, upper, lower }, i) => {
    row.track = (upper + lower) / 2;
    const prev = samples[i - 1];
    if (prev && metres - prev.metres > 0.01)
      peak = Math.max(
        peak,
        Math.abs(prev.row.track - row.track) / (metres - prev.metres),
      );
  });
  let low = Infinity,
    high = -Infinity;
  for (const run of runs)
    for (const row of run.rows) {
      row.water = wet(row.p);
      high = Math.max(high, row.ground, row.track);
      low = Math.min(low, row.ground, row.track);
    }
  return { runs, length, low, high, peak };
}
export function drawSection(svg, line, wet) {
  const { runs, length, low, high, peak } = section(line, wet);
  const scale = 72 / Math.max(40, high - low);
  const y = (h) => 90 - (h - low) * scale,
    x = (m) => 10 + (460 * m) / Math.max(length, 1);
  let html = "";
  runs.forEach(({ rows, start, kind, height }, i) => {
    const xy = (r, k) =>
      x(start + r.p[2]).toFixed(1) + "," + y(r[k]).toFixed(1);
    const a = rows[0],
      b = rows.at(-1),
      mid = rows[Math.floor(rows.length / 2)];
    const terrain = rows.map((r) => xy(r, "ground")).join(" ");
    const rail = rows.map((r) => xy(r, "track")).join(" ");
    html +=
      '<polygon points="' +
      x(start) +
      ",102 " +
      terrain +
      " " +
      x(start + b.p[2]) +
      ',102" fill="#dce6dc"/>';
    for (let k = 1; k < rows.length; k++)
      if (rows[k].water)
        html +=
          '<polyline points="' +
          xy(rows[k - 1], "ground") +
          " " +
          xy(rows[k], "ground") +
          '" stroke="#59aadd" stroke-width="4"/>';
    html +=
      '<polyline points="' +
      rail +
      '" fill="none" stroke="' +
      paint[kind] +
      '" stroke-width="3"/>';
    for (const r of [a, b])
      html +=
        '<circle cx="' +
        x(start + r.p[2]) +
        '" cy="' +
        y(r.track) +
        '" r="3" fill="#fff" stroke="#173840" stroke-width="2"/>';
    const cx = x(start + b.p[2] / 2);
    if (rangeOf[kind]?.[1] !== rangeOf[kind]?.[0])
      html +=
        '<circle data-leg="' +
        i +
        '" cx="' +
        cx +
        '" cy="' +
        y(mid.track) +
        '" r="7" stroke="white" fill="' +
        paint[kind] +
        '"><title>' +
        names[kind] +
        " · drag vertically</title></circle>";
    if (x(b.p[2]) - 10 > 50)
      html +=
        '<text x="' +
        cx +
        '" y="12" text-anchor="middle" fill="#193842" font-size="12">' +
        signed(height) +
        "</text>";
  });
  svg.innerHTML = html;
  return { scale, peak };
}
export function alignment(line, area) {
  const [lon, lat] = area?.origin || [-97.743, 30.267];
  return {
    type: "FeatureCollection",
    features: line.legs.map((leg, i) => ({
      type: "Feature",
      properties: {
        method: kindAt(line, i),
        heightMetres: heightAt(line, i),
        mode: line.mode,
      },
      geometry: {
        type: "LineString",
        coordinates: curve(leg, line.mode).map(([x, y]) => [
          lon + x / (area?.kx || 96500),
          lat - y / (area?.ky || 110900),
        ]),
      },
    })),
  };
}
