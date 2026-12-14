// Sculpted figure surfaces: signed-distance primitives blended with a smooth union
// and meshed with surface nets, so a figure's parts flow into each other like a
// hand-sculpted miniature instead of meeting as separate balls and tubes.
// Pure math with no three.js or DOM: it returns flat typed arrays that the
// figure builder wraps in geometry. Deterministic, so the same recipe always
// gives the same mesh.

// ----- small vector helpers -----
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const len2 = (x, y) => Math.sqrt(x * x + y * y);
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

// Euler XYZ (three.js default order) to a 3x3 rotation matrix, row-major.
function rotation([ax, ay, az]) {
  const a = Math.cos(ax), b = Math.sin(ax), c = Math.cos(ay), d = Math.sin(ay), e = Math.cos(az), f = Math.sin(az);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [
    c * e, -c * f, d,
    af + be * d, ae - bf * d, -b * c,
    bf - ae * d, be + af * d, a * c,
  ];
}

// ----- primitive distance functions, in the primitive's own space -----
// Shapes follow three.js geometry conventions so a part sculpts where its mesh
// version would have been drawn.
function sdCappedCone(px, py, pz, h, r1, r2) {
  // Cone along y from y=-h (radius r1) to y=+h (radius r2). Inigo Quilez's formula.
  const qx = len2(px, pz), qy = py;
  const k1x = r2, k1y = h, k2x = r2 - r1, k2y = 2 * h;
  const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - h;
  const k2d = k2x * k2x + k2y * k2y;
  const t = clamp(((k1x - qx) * k2x + (k1y - qy) * k2y) / k2d, 0, 1);
  const cbx = qx - k1x + k2x * t, cby = qy - k1y + k2y * t;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
}
function sdRoundCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2) {
  // Capsule whose radius runs from r1 at a to r2 at b. Inigo Quilez's formula.
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  if (l2 < 1e-12) return len3(px - ax, py - ay, pz - az) - Math.max(r1, r2);
  const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const y = pax * bax + pay * bay + paz * baz, z = y - l2;
  const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y;
  const x2 = xx * xx + xy * xy + xz * xz, y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
function sdPolygon2(px, py, pts) {
  // Signed distance to a closed 2D polygon (pts as flat [x0,y0,x1,y1,...]).
  const n = pts.length / 2;
  let d = (px - pts[0]) ** 2 + (py - pts[1]) ** 2, s = 1;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const vix = pts[i * 2], viy = pts[i * 2 + 1], vjx = pts[j * 2], vjy = pts[j * 2 + 1];
    const ex = vjx - vix, ey = vjy - viy, wx = px - vix, wy = py - viy;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1);
    const bx = wx - ex * t, by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = py >= viy, c2 = py < vjy, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

// Local distance for a shape descriptor. Descriptors come from the figure
// builder's primitive helpers (see figures.mjs `prim`).
export function shapeDistance(shape, x, y, z) {
  switch (shape.kind) {
    case 'sphere': return len3(x, y, z) - shape.r;
    case 'capsule': { const h = shape.len / 2; const cy = clamp(y, -h, h); return len3(x, y - cy, z) - shape.r; }
    case 'cyl': return sdCappedCone(x, y, z, shape.h / 2, shape.rb, shape.rt) - shape.round;
    case 'cone': return sdCappedCone(x, y, z, shape.h / 2, shape.r, shape.r * .04);
    case 'box': {
      const rr = shape.round;
      const qx = Math.abs(x) - shape.w / 2 + rr, qy = Math.abs(y) - shape.h / 2 + rr, qz = Math.abs(z) - shape.d / 2 + rr;
      return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - rr;
    }
    case 'dome': return Math.max(len3(x, y, z) - shape.r, shape.cut - y);
    case 'lathe': return sdPolygon2(len2(x, z), y, shape.poly);
    case 'torus': return len2(len2(x, y) - shape.r, z) - shape.t;
    case 'gem': return (Math.abs(x) + Math.abs(y) + Math.abs(z) - shape.r) * .57735;
    case 'tube': {
      const p = shape.path; let d = Infinity;
      for (let i = 0; i + 4 < p.length; i += 4) d = Math.min(d, sdRoundCone(x, y, z, p[i], p[i + 1], p[i + 2], p[i + 4], p[i + 5], p[i + 6], p[i + 3], p[i + 7]));
      return d;
    }
  }
  return Infinity;
}

// Rough size of a shape: radius of a sphere around its local origin that holds it,
// and its thinnest dimension (thin parts are drawn as plain meshes instead).
export function shapeExtent(shape) {
  switch (shape.kind) {
    case 'sphere': return { reach: shape.r, thin: shape.r };
    case 'capsule': return { reach: shape.len / 2 + shape.r, thin: shape.r };
    case 'cyl': { const r = Math.max(shape.rt, shape.rb); return { reach: len2(r, shape.h / 2) + shape.round, thin: Math.min(Math.max(shape.rt, shape.rb), shape.h / 2) }; }
    case 'cone': return { reach: len2(shape.r, shape.h / 2), thin: Math.min(shape.r, shape.h / 2) * .7 };
    case 'box': return { reach: len3(shape.w, shape.h, shape.d) / 2, thin: Math.min(shape.w, shape.h, shape.d) / 2 };
    case 'dome': return { reach: shape.r, thin: Math.min(shape.r, (shape.r - shape.cut) / 2) };
    case 'lathe': { let reach = 0, wide = 0; for (let i = 0; i < shape.poly.length; i += 2) { reach = Math.max(reach, len2(shape.poly[i], shape.poly[i + 1])); wide = Math.max(wide, shape.poly[i]); } return { reach, thin: wide }; }
    case 'torus': return { reach: shape.r + shape.t, thin: shape.t };
    case 'gem': return { reach: shape.r, thin: shape.r * .5 };
    case 'tube': { let reach = 0, thin = Infinity; const p = shape.path; for (let i = 0; i < p.length; i += 4) { reach = Math.max(reach, len3(p[i], p[i + 1], p[i + 2]) + p[i + 3]); thin = Math.min(thin, Math.max(p[i + 3], .001)); } return { reach, thin: Math.max(thin, p[3] * .6) }; }
  }
  return { reach: 1, thin: 0 };
}

// A placed part: shape, transform (position, Euler rotation, scale), and paint.
export function placePart(shape, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], color = [1, 1, 1], grade = .22, blend = null, shine = 0 } = {}) {
  const sc = typeof s === 'number' ? [s, s, s] : s;
  const m = rotation(r);
  const ext = shapeExtent(shape);
  const maxS = Math.max(sc[0], sc[1], sc[2]), minS = Math.min(sc[0], sc[1], sc[2]);
  return {
    shape, m, p, s: sc, minS, color, grade, shine, blend,
    reach: ext.reach * maxS, thin: ext.thin * minS,
    low: Infinity, high: -Infinity,
  };
}

// Distance from a bone-space point to a placed part.
function partDistance(part, x, y, z) {
  const dx = x - part.p[0], dy = y - part.p[1], dz = z - part.p[2];
  const m = part.m;
  // Inverse rotation = transpose; then undo scale.
  const lx = (m[0] * dx + m[3] * dy + m[6] * dz) / part.s[0];
  const ly = (m[1] * dx + m[4] * dy + m[7] * dz) / part.s[1];
  const lz = (m[2] * dx + m[5] * dy + m[8] * dz) / part.s[2];
  return shapeDistance(part.shape, lx, ly, lz) * part.minS;
}

// Ambient occlusion probes along the normal (world units, weight).
const AO_STEPS = [[.015, 1], [.035, .8], [.07, .55]];

// Polynomial smooth minimum: blends two surfaces over a band of width k.
function smin(a, b, k) {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * .25;
}

// The blended surface's distance at a point (exact, no grid).
export function fieldAt(parts, x, y, z, blend = .035) {
  let f = 1e3;
  for (const part of parts) f = smin(f, partDistance(part, x, y, z), part.blend ?? blend);
  return f;
}

// Where a ray from (x, y, far in front) first meets the surface: the z of the
// face at that point, so painted-on details (eyes, brows, mouths) sit on the
// sculpted skin however the face was shaped. Null if the ray misses.
export function surfaceZ(parts, x, y, { from = 1, to = -1, blend = .035 } = {}) {
  let z = from;
  for (let i = 0; i < 96 && z > to; i++) {
    const d = fieldAt(parts, x, y, z, blend);
    if (d < 1e-4) return z;
    z -= Math.max(d * .9, 1e-4);
  }
  return null;
}

// Mesh one bone's parts. Returns flat arrays (positions, normals, colors, indices)
// in bone space, or null if nothing is solid.
//   voxel: grid spacing; blend: default smooth-union width.
// offset grows every part by that distance; shell returns positions and faces only
// (used for the ink outline and shadow caster, which need no normals or paint).
export function sculpt(parts, { voxel = .014, blend = .035, maxCells = 96, offset = 0, shell = false, occlusion = .5, edges = .1 } = {}) {
  if (!parts.length) return null;
  // Bounds.
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const part of parts) {
    const k = part.blend ?? blend;
    const pad = part.reach + k + offset;
    x0 = Math.min(x0, part.p[0] - pad); x1 = Math.max(x1, part.p[0] + pad);
    y0 = Math.min(y0, part.p[1] - pad); y1 = Math.max(y1, part.p[1] + pad);
    z0 = Math.min(z0, part.p[2] - pad); z1 = Math.max(z1, part.p[2] + pad);
  }
  let v = voxel;
  const span = Math.max(x1 - x0, y1 - y0, z1 - z0);
  if (span / v > maxCells) v = span / maxCells;
  x0 -= v * 1.5; y0 -= v * 1.5; z0 -= v * 1.5; x1 += v * 1.5; y1 += v * 1.5; z1 += v * 1.5;
  const nx = Math.ceil((x1 - x0) / v) + 1, ny = Math.ceil((y1 - y0) / v) + 1, nz = Math.ceil((z1 - z0) / v) + 1;
  const field = new Float32Array(nx * ny * nz).fill(1e3);
  const at = (i, j, k) => i + nx * (j + ny * k);
  // Splat every part into the voxels its bounds touch.
  for (const part of parts) {
    const k = part.blend ?? blend;
    const pad = part.reach + k + v + offset;
    const i0 = Math.max(0, Math.floor((part.p[0] - pad - x0) / v)), i1 = Math.min(nx - 1, Math.ceil((part.p[0] + pad - x0) / v));
    const j0 = Math.max(0, Math.floor((part.p[1] - pad - y0) / v)), j1 = Math.min(ny - 1, Math.ceil((part.p[1] + pad - y0) / v));
    const k0 = Math.max(0, Math.floor((part.p[2] - pad - z0) / v)), k1 = Math.min(nz - 1, Math.ceil((part.p[2] + pad - z0) / v));
    for (let kk = k0; kk <= k1; kk++) {
      const z = z0 + kk * v;
      for (let jj = j0; jj <= j1; jj++) {
        const y = y0 + jj * v;
        let idx = at(i0, jj, kk);
        const ddy = y - part.p[1], ddz = z - part.p[2], dyz = ddy * ddy + ddz * ddz;
        for (let ii = i0; ii <= i1; ii++, idx++) {
          const f = field[idx];
          const ddx = x0 + ii * v - part.p[0];
          // Cheap bound first: the part's bounding sphere.
          const lower = Math.sqrt(ddx * ddx + dyz) - part.reach - offset;
          if (lower > f + k || lower > k + v * 2 && f < 1e2 && lower > f) continue;
          const d = partDistance(part, x0 + ii * v, y, z) - offset;
          if (d > f + k) continue;
          field[idx] = smin(f, d, k);
        }
      }
    }
  }
  // Surface nets: one vertex per cell that straddles the surface.
  const cellIndex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cat = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const corner = new Float32Array(8);
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const OFF = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const total = nx * ny * nz;
  const ins = new Uint8Array(total);
  for (let q = 0; q < total; q++) ins[q] = field[q] < 0 ? 1 : 0;
  const sy = nx, sz = nx * ny;
  const cornerOffset = OFF.map(o => o[0] + o[1] * sy + o[2] * sz);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) {
    const row = at(0, j, k);
    for (let i = 0; i < nx - 1; i++) {
    const base = row + i;
    const inside = ins[base] + ins[base + 1] + ins[base + sy] + ins[base + sy + 1] + ins[base + sz] + ins[base + sz + 1] + ins[base + sy + sz] + ins[base + sy + sz + 1];
    if (inside === 0 || inside === 8) continue;
    for (let c = 0; c < 8; c++) corner[c] = field[base + cornerOffset[c]];
    let ax = 0, ay = 0, az = 0, n = 0;
    for (const [a, b] of EDGES) {
      const da = corner[a], db = corner[b];
      if ((da < 0) === (db < 0)) continue;
      const t = da / (da - db);
      const oa = OFF[a], ob = OFF[b];
      ax += oa[0] + (ob[0] - oa[0]) * t; ay += oa[1] + (ob[1] - oa[1]) * t; az += oa[2] + (ob[2] - oa[2]) * t; n++;
    }
    cellIndex[cat(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + ax / n) * v, y0 + (j + ay / n) * v, z0 + (k + az / n) * v);
  } }
  if (!pos.length) return null;
  // Faces: every grid edge that crosses the surface joins the four cells around it.
  const index = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // Split along the shorter diagonal for smoother shading.
    const dac = (pos[a * 3] - pos[c * 3]) ** 2 + (pos[a * 3 + 1] - pos[c * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[c * 3 + 2]) ** 2;
    const dbd = (pos[b * 3] - pos[d * 3]) ** 2 + (pos[b * 3 + 1] - pos[d * 3 + 1]) ** 2 + (pos[b * 3 + 2] - pos[d * 3 + 2]) ** 2;
    const tris = dac < dbd ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
    if (flip) for (let t = 0; t < 6; t += 3) index.push(tris[t], tris[t + 2], tris[t + 1]);
    else index.push(...tris);
  };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const base = at(i, j, k), here = ins[base];
    if (here === ins[base + 1] && here === ins[base + sy] && here === ins[base + sz]) continue;
    const inside = here === 1;
    // Edge along x from (i,j,k): cells around it share j-1..j, k-1..k.
    if (j > 0 && k > 0 && (field[at(i + 1, j, k)] < 0) !== inside) quad(cellIndex[cat(i, j - 1, k - 1)], cellIndex[cat(i, j, k - 1)], cellIndex[cat(i, j, k)], cellIndex[cat(i, j - 1, k)], !inside);
    if (i > 0 && k > 0 && (field[at(i, j + 1, k)] < 0) !== inside) quad(cellIndex[cat(i - 1, j, k - 1)], cellIndex[cat(i - 1, j, k)], cellIndex[cat(i, j, k)], cellIndex[cat(i, j, k - 1)], !inside);
    if (i > 0 && j > 0 && (field[at(i, j, k + 1)] < 0) !== inside) quad(cellIndex[cat(i - 1, j - 1, k)], cellIndex[cat(i, j - 1, k)], cellIndex[cat(i, j, k)], cellIndex[cat(i - 1, j, k)], !inside);
  }
  if (shell) return { position: new Float32Array(pos), index: new (pos.length / 3 > 65535 ? Uint32Array : Uint16Array)(index) };
  // Grade range per part (painted miniatures are a touch darker low on each part).
  for (const part of parts) { part.low = part.p[1] - part.reach; part.high = part.p[1] + part.reach; }
  // Normals from the exact field, colors from the nearest parts.
  const count = pos.length / 3;
  const normal = new Float32Array(count * 3), color = new Float32Array(count * 3), shine = new Float32Array(count);
  // Trilinear sample of the grid field, for gradients.
  const sample = (x, y, z) => {
    const fx = clamp((x - x0) / v, 0, nx - 1.001), fy = clamp((y - y0) / v, 0, ny - 1.001), fz = clamp((z - z0) / v, 0, nz - 1.001);
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, w = fy - j, t = fz - k;
    const c000 = field[at(i, j, k)], c100 = field[at(i + 1, j, k)], c010 = field[at(i, j + 1, k)], c110 = field[at(i + 1, j + 1, k)];
    const c001 = field[at(i, j, k + 1)], c101 = field[at(i + 1, j, k + 1)], c011 = field[at(i, j + 1, k + 1)], c111 = field[at(i + 1, j + 1, k + 1)];
    const a = c000 + (c100 - c000) * u, b = c010 + (c110 - c010) * u, c = c001 + (c101 - c001) * u, d = c011 + (c111 - c011) * u;
    const e0 = a + (b - a) * w, e1 = c + (d - c) * w;
    return e0 + (e1 - e0) * t;
  };
  const e = v * .75;
  const list = [], ds = [];
  for (let q = 0; q < count; q++) {
    const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    list.length = 0;
    for (const part of parts) if (len3(x - part.p[0], y - part.p[1], z - part.p[2]) - part.reach < blend + v * 3) list.push(part);
    const gx = sample(x + e, y, z) - sample(x - e, y, z);
    const gy = sample(x, y + e, z) - sample(x, y - e, z);
    const gz = sample(x, y, z + e) - sample(x, y, z - e);
    const gl = len3(gx, gy, gz) || 1;
    normal[q * 3] = gx / gl; normal[q * 3 + 1] = gy / gl; normal[q * 3 + 2] = gz / gl;
    // Paint in the order parts were added, like layers of paint: a later part
    // (hair over a skull, a belt over a tunic) covers earlier ones wherever it
    // reaches the surface, with a soft edge one voxel wide.
    let best = Infinity;
    ds.length = 0;
    for (const part of list) { const d = partDistance(part, x, y, z); if (d < best) best = d; ds.push(d); }
    let r = .8, g = .8, b = .8, sh = 0, wsum = 1;
    // The paint edge is a fixed width in world units, not a voxel: on a coarse
    // grid a voxel-wide edge let parts hidden just under the surface (a shirt
    // under a coat) paint through as blotches.
    const edge = Math.min(v * .45, .007);
    list.forEach((part, n) => {
      const cover = clamp(1 - (ds[n] - best) / edge, 0, 1);
      if (cover <= 0) return;
      const f = 1 - part.grade / 2 + part.grade * clamp((y - part.low) / Math.max(1e-4, part.high - part.low), 0, 1);
      r += (part.color[0] * f - r) * cover; g += (part.color[1] * f - g) * cover; b += (part.color[2] * f - b) * cover; sh += (part.shine - sh) * cover;
    });
    // Painted-miniature shading baked into the paint: ambient occlusion where
    // the surface folds in on itself (necks, belts, under hair and armor
    // rims), read from the distance field along the normal, and a light edge
    // highlight on tight convex forms (knuckles, brows, rims), from the field's
    // Laplacian.
    let light = 1;
    if (occlusion > 0 || edges > 0) {
      const nxq = normal[q * 3], nyq = normal[q * 3 + 1], nzq = normal[q * 3 + 2];
      const s0 = sample(x, y, z);
      let occ = 0, weight = 0;
      for (const [step, w] of AO_STEPS) {
        const d = Math.max(step, v * .8);
        const s1 = sample(x + nxq * d, y + nyq * d, z + nzq * d) - s0;
        occ += w * clamp((d - s1) / d, 0, 1);
        weight += w;
      }
      const ao = 1 - occlusion * clamp(occ / weight * 1.6, 0, 1);
      const h = v * 1.5;
      const lap = (sample(x + h, y, z) + sample(x - h, y, z) + sample(x, y + h, z) + sample(x, y - h, z) + sample(x, y, z + h) + sample(x, y, z - h) - 6 * s0) / (h * h);
      // A sphere of radius r has Laplacian 2/r: highlight forms tighter than ~6cm.
      const convex = clamp((lap - 30) / 60, 0, 1);
      light = ao * (1 + edges * convex);
    }
    color[q * 3] = Math.min(1, r / wsum * light); color[q * 3 + 1] = Math.min(1, g / wsum * light); color[q * 3 + 2] = Math.min(1, b / wsum * light); shine[q] = sh / wsum;
  }
  const IndexArray = count > 65535 ? Uint32Array : Uint16Array;
  return { position: new Float32Array(pos), normal, color, shine, index: new IndexArray(index), voxel: v };
}
