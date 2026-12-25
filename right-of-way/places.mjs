// Real places for challenges: named towns and neighbourhoods, the airports and
// the Colorado River through Austin. Pure; imports only airports.mjs, so
// goals.mjs can use it and the forecast worker never loads anything more.
import { area } from "./area.mjs";
import { airports } from "./airports.mjs";
import { region } from "./region.mjs";

// Towns, campuses and neighbourhoods a challenge may name (the same points
// the Stations tab names stations after, plus the wider metro's towns). The
// airports have goals of their own.
export const places = (area
  ? [["Downtown", ...(area.home || [0, 0])], ...(area.labels || []).slice(0, 40)]
  : [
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
  ["The Domain", 2300, -14900],
  ["Buda", -9400, 20200],
  ["Schertz", -51600, 78700],
  ["Pflugerville", 12100, -19200],
  ["Round Rock", 6200, -26700],
  ["Kyle", -12900, 30700],
  ["San Marcos", -19200, 42500],
  ["New Braunfels", -36700, 62700],
  ["San Antonio", -72200, 93500],
  ]).map(([name, x, y]) => ({ name, p: [x, y] }));
// Towns of the wider metro (2020 census) not already covered, as stations.mjs.
for (const [name, x, y] of region.towns)
  if (
    !places.some(
      (v) => v.name === name || Math.hypot(x - v.p[0], y - v.p[1]) < 2500,
    )
  )
    places.push({ name, p: [x, y] });

// Metres. A place is served by a stop within `served`; goals only name places
// and airports within `town` / `airport` of the network, and the river only
// once the network is within `river` of Downtown Austin.
export const near = { served: 600, town: 15000, airport: 25000, river: 25000 };
export const austin = [-10, -300];
// Where the map goes when the river goal is tapped: Lady Bird Lake downtown.
export const lake = [-300, 650];

// The Colorado River (Lake Austin, Lady Bird Lake and on east past the
// airport) as one ring of x, y pairs: the largest water outline in base.json,
// simplified to 30 m.
export const river = [
  -18539, -7718, -17485, -9016, -17170, -9283, -16853, -9653, -16491, -10591,
  -16626, -12055, -16533, -12054, -16548, -13062, -16445, -13445, -16386,
  -13409, -16507, -12800, -16448, -11415, -16358, -10567, -16463, -9906, -18408,
  -7620, -18371, -7187, -18143, -6935, -17817, -6710, -17352, -6570, -16866,
  -6677, -16076, -7187, -15489, -7783, -15336, -8006, -14981, -8269, -14372,
  -8451, -13385, -8572, -13036, -8689, -12574, -8941, -11780, -9590, -11314,
  -9816, -10884, -9771, -10594, -9604, -10254, -9295, -10086, -9055, -9947,
  -8730, -9803, -8101, -9687, -6993, -9560, -6636, -9412, -6460, -9253, -6387,
  -8991, -6353, -8768, -6400, -8530, -6470, -7978, -6963, -7596, -7530, -6800,
  -8551, -6407, -9252, -6287, -9386, -5982, -9555, -5647, -9517, -5405, -9424,
  -4699, -8973, -4244, -8565, -4141, -8262, -3865, -7836, -3351, -6814, -3276,
  -6847, -3448, -7259, -3209, -6763, -3266, -6828, -3347, -6788, -3067, -5512,
  -3096, -5113, -3183, -4836, -3144, -4769, -3048, -4947, -2797, -4980, -2720,
  -4880, -2821, -4948, -2998, -4871, -2903, -4814, -3019, -4670, -3202, -4747,
  -3270, -4614, -3178, -4426, -3637, -4004, -3916, -3583, -3858, -3483, -3926,
  -3472, -3974, -3383, -4091, -2730, -4090, -2330, -3820, -1831, -2611, -724,
  -2553, -662, -2552, -574, -2380, -447, -1289, 75, -388, 390, -180, 498, 104,
  757, 175, 760, 117, 802, 113, 908, 161, 929, 350, 1394, 368, 1363, 517, 1595,
  705, 1753, 1111, 1840, 1179, 1940, 1671, 2195, 1710, 2106, 1430, 1984, 1449,
  1940, 1565, 1918, 1768, 1973, 1710, 2206, 2250, 2006, 2434, 1740, 3401, 1751,
  3843, 1784, 4113, 1906, 4152, 2128, 4297, 2261, 4431, 2239, 4230, 2039, 4366,
  1995, 4424, 2117, 4636, 2194, 4579, 2316, 4521, 2328, 4599, 2372, 5082, 2295,
  5662, 2302, 6244, 2104, 6575, 1900, 6843, 1607, 6881, 1370, 7760, 637, 7932,
  557, 7897, 523, 8040, 576, 8102, 568, 8118, 481, 8674, 488, 9358, 379, 9707,
  457, 9841, 549, 9970, 1075, 10646, 1200, 11197, 1206, 11284, 1296, 11313,
  1410, 11353, 1323, 11364, 1987, 10759, 2963, 10280, 3190, 9253, 3448, 8963,
  3588, 8677, 3824, 8322, 4234, 8190, 4470, 8195, 4635, 8638, 5388, 9294, 6142,
  10146, 6512, 10586, 6584, 11310, 6312, 11897, 6199, 12320, 5915, 12545, 5851,
  12669, 5732, 13120, 5574, 13226, 5476, 13296, 5015, 13399, 4841, 13396, 4657,
  13477, 4479, 13984, 4348, 14077, 4256, 14356, 4296, 14514, 4426, 14565, 4580,
  14563, 4868, 14324, 5118, 14264, 5263, 14251, 5528, 14318, 5617, 14378, 5870,
  14288, 6445, 14400, 6600, 14707, 6704, 14903, 6718, 15221, 6555, 15727, 5968,
  15888, 5874, 16107, 5828, 17068, 6052, 17285, 6160, 17478, 6326, 17504, 6445,
  17716, 6537, 17937, 6556, 18129, 6425, 18644, 5678, 19187, 5283, 19131, 5184,
  19188, 5232, 19210, 5189, 19247, 5274, 19311, 5230, 19278, 5033, 19347, 4712,
  19280, 4761, 19176, 4983, 19154, 4953, 19253, 4793, 19213, 4825, 19122, 4979,
  19158, 5109, 18985, 5258, 18916, 5393, 18809, 5451, 18720, 5400, 18804, 5162,
  18983, 5002, 18961, 4881, 19085, 4897, 19172, 4791, 19008, 4681, 19056, 4606,
  19260, 4556, 19256, 4618, 19182, 4663, 19222, 4721, 19429, 4531, 19622, 4464,
  19808, 4670, 19891, 5037, 20256, 5183, 20431, 5198, 20666, 5340, 21049, 5120,
  21135, 5008, 21206, 4840, 21194, 4315, 21292, 4201, 21472, 4155, 21664, 4173,
  21807, 4317, 21922, 4978, 21887, 4978, 21894, 5121, 22109, 5734, 22135, 5959,
  22192, 5950, 22195, 6278, 22122, 6579, 21869, 6760, 21657, 6781, 21464, 6676,
  21098, 6640, 20794, 6758, 20659, 6885, 20656, 6977, 20767, 7016, 21022, 7399,
  21271, 7630, 21457, 7649, 22190, 7471, 22469, 7073, 22983, 6577, 23367, 6428,
  23595, 6441, 23947, 6227, 24135, 6042, 24248, 6017, 24307, 6058, 24284, 6107,
  24225, 6040, 24166, 6060, 23754, 6490, 23068, 6570, 22541, 7105, 22178, 7551,
  21568, 7699, 21303, 7685, 21155, 7623, 20932, 7362, 20853, 7198, 20627, 7031,
  20600, 6928, 20668, 6775, 20858, 6640, 21178, 6552, 21514, 6624, 21669, 6715,
  21825, 6725, 21969, 6657, 21958, 6441, 22013, 6325, 22110, 6260, 21839, 5155,
  21765, 4290, 21684, 4220, 21473, 4193, 21288, 4269, 21230, 4413, 21253, 4897,
  21171, 5092, 20766, 5379, 20610, 5393, 20013, 5183, 19798, 5024, 19767, 4731,
  19663, 4570, 19467, 4616, 19328, 4988, 19396, 5130, 19386, 5235, 18769, 5641,
  18539, 6012, 18065, 6582, 17895, 6623, 17529, 6566, 17315, 6269, 17120, 6120,
  16402, 6016, 16458, 5952, 16099, 5881, 15814, 5962, 15613, 6159, 15456, 6442,
  15236, 6635, 14923, 6777, 14736, 6791, 14343, 6642, 14201, 6470, 14316, 5970,
  14276, 5684, 14183, 5507, 14138, 5255, 14311, 5007, 14484, 4925, 14521, 4604,
  14401, 4396, 14157, 4306, 13991, 4404, 13513, 4535, 13457, 4849, 13357, 5055,
  13308, 5485, 13056, 5749, 12764, 5814, 12463, 5975, 12388, 5952, 11871, 6289,
  11188, 6431, 10676, 6645, 10107, 6573, 9749, 6453, 9073, 6109, 8533, 5511,
  8257, 5061, 8089, 4457, 8155, 4293, 8704, 3598, 9157, 3373, 9692, 3263, 10549,
  2990, 10962, 2478, 11244, 1974, 11247, 1338, 11020, 1259, 10668, 1298, 9818,
  1203, 9734, 1082, 9720, 757, 9760, 660, 9665, 534, 9169, 465, 9015, 531, 8378,
  565, 7997, 675, 7866, 667, 7623, 912, 7233, 1202, 7014, 1422, 7016, 1477,
  6746, 1827, 6404, 2102, 5766, 2343, 5190, 2445, 5097, 2416, 4862, 2539, 4275,
  2451, 4127, 2297, 4040, 2021, 3917, 1955, 3493, 1906, 3119, 1939, 2492, 2094,
  2175, 2365, 1745, 2455, 251, 1643, 39, 1327, -17, 935, -170, 706, -1035, 286,
  -1337, 212, -2533, -394, -2786, -698, -3235, -1051, -3951, -1797, -4242,
  -2286, -4379, -2754, -4289, -2856, -4151, -2857, -4122, -2913, -4389, -3039,
  -4340, -3319, -4577, -3395, -4583, -3489, -4705, -3445, -4755, -3659, -4863,
  -3727, -4955, -3870, -4713, -3651, -4639, -3521, -4544, -3597, -4509, -3448,
  -4323, -3368, -4090, -3882, -3979, -3866, -3751, -4026, -3500, -4619, -3576,
  -4849, -3484, -4792, -3354, -5205, -3333, -5915, -3496, -5961, -3341, -5977,
  -3351, -6122, -3852, -7343, -4380, -8330, -4698, -8662, -5304, -9161, -5651,
  -9340, -5875, -9356, -6141, -9238, -6358, -9027, -6802, -8206, -7916, -6826,
  -8344, -6442, -8614, -6302, -8915, -6231, -9204, -6245, -9440, -6322, -9683,
  -6535, -9844, -6926, -9960, -8193, -10114, -8831, -10438, -9335, -10855,
  -9604, -11042, -9663, -11359, -9659, -11799, -9380, -12482, -8829, -12894,
  -8600, -13411, -8415, -14438, -8299, -14821, -8169, -15082, -8018, -16235,
  -6860, -16848, -6532, -17156, -6421, -17533, -6475, -18355, -6935, -18461,
  -7068,
];

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const stopsOf = (s) => s.lines.flatMap((l) => l.points || []);

// Metres from p to the nearest stop on an open line (Infinity with none).
export function gap(s, p) {
  let best = Infinity;
  for (const q of stopsOf(s)) best = Math.min(best, dist(p, q));
  return best;
}

// The unserved place nearest the network, if one is close enough.
export function nextTown(s) {
  let best = null,
    bestD = near.town;
  for (const place of places) {
    const d = gap(s, place.p);
    if (d > near.served && d < bestD) {
      best = place;
      bestD = d;
    }
  }
  return best;
}

// The passenger airport nearest the network, if one is close enough.
export function nearAirport(s) {
  let best = null,
    bestD = near.airport;
  for (const a of airports) {
    const d = gap(s, a.terminal);
    if (d < bestD) {
      best = a;
      bestD = d;
    }
  }
  return best;
}

// The place with most stops within 2 km: where the jobs goal measures from.
export function hubPlace(s) {
  const stops = stopsOf(s);
  if (!stops.length) return null;
  let best = null,
    most = 0,
    bestD = Infinity;
  for (const place of places) {
    let n = 0;
    for (const q of stops) if (dist(place.p, q) < 2000) n++;
    const d = dist(place.p, stops[0]);
    if (n > most || (n === most && n && d < bestD)) {
      best = place;
      most = n;
      bestD = d;
    }
  }
  return best;
}

// Does any line's track cross the river? Stops sit on dry land, so touching
// the river's outline means going over it.
function hits(ax, ay, bx, by) {
  const n = river.length;
  for (let i = 0; i < n; i += 2) {
    const cx = river[i],
      cy = river[i + 1],
      dx = river[(i + 2) % n],
      dy = river[(i + 3) % n];
    const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
      d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax),
      d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx),
      d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
    if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  }
  return false;
}
let box = null;
function inBox(ax, ay, bx, by) {
  if (!box) {
    box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < river.length; i += 2) {
      box[0] = Math.min(box[0], river[i]);
      box[1] = Math.min(box[1], river[i + 1]);
      box[2] = Math.max(box[2], river[i]);
      box[3] = Math.max(box[3], river[i + 1]);
    }
  }
  return (
    Math.max(ax, bx) >= box[0] &&
    Math.min(ax, bx) <= box[2] &&
    Math.max(ay, by) >= box[1] &&
    Math.min(ay, by) <= box[3]
  );
}
// The route a line runs: its legs (with bends) when they are complete, else
// straight from stop to stop.
function path(l) {
  const { points = [], legs } = l;
  if (
    legs?.length === points.length - 1 &&
    legs.every((leg) => leg?.length > 1)
  )
    return legs.flat();
  return points;
}
export function crossed(s) {
  return s.lines.some((l) => {
    const p = path(l);
    for (let i = 1; i < p.length; i++) {
      const [ax, ay] = p[i - 1],
        [bx, by] = p[i];
      if (inBox(ax, ay, bx, by) && hits(ax, ay, bx, by)) return true;
    }
    return false;
  });
}
