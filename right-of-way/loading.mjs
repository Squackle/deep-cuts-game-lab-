// The wait while a drawn map builds (draw.mjs) or a big map loads (boot.mjs):
// a little scene, a train crossing a viaduct past a skyline, and a light line
// that changes every few seconds. No imports, so it shows before the game loads.

export const lines = [
  "Laying track",
  "Asking every commuter where they work",
  "Untangling the interchanges",
  "Counting the buildings, twice",
  "Teaching the buses to wait",
  "Finding the old rail yards",
  "Looking for parking. There isn't any",
  "Measuring the hills",
  "Sweeping the platforms",
  "Drawing the city limits in pencil",
  "Checking the timetable",
  "Waving at the freight trains",
  "Mapping every cul-de-sac",
  "Warming up the rush hour",
  "Painting the station signs",
];

// Original art: hills, a skyline, a viaduct and a train that loops across.
export const art = () =>
  '<svg class="lscene" viewBox="0 0 320 120" aria-hidden="true">' +
  '<circle class="lsun" cx="252" cy="34" r="16"/>' +
  '<path class="lhill2" d="M0 92 Q60 64 120 84 T240 78 T320 82 V120 H0z"/>' +
  '<g class="lcity">' +
  [
    [96, 52, 14],
    [112, 40, 12],
    [126, 58, 10],
    [138, 30, 14],
    [154, 48, 12],
    [168, 62, 10],
    [180, 44, 16],
    [198, 56, 10],
  ]
    .map(([x, y, w]) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + (96 - y) + '" rx="1"/>')
    .join("") +
  "</g>" +
  '<path class="lhill" d="M0 104 Q80 86 160 100 T320 98 V120 H0z"/>' +
  '<g class="lbridge"><rect x="0" y="88" width="320" height="4"/>' +
  Array.from({ length: 9 }, (_, i) => '<rect x="' + (14 + i * 36) + '" y="92" width="4" height="22"/>').join("") +
  "</g>" +
  '<g class="ltrain"><rect x="0" y="78" width="26" height="10" rx="3"/><rect x="28" y="78" width="26" height="10" rx="2"/><rect x="56" y="78" width="26" height="10" rx="2"/>' +
  '<rect class="lwin" x="5" y="80" width="16" height="3" rx="1"/><rect class="lwin" x="31" y="80" width="20" height="3" rx="1"/><rect class="lwin" x="59" y="80" width="20" height="3" rx="1"/></g>' +
  "</svg>";

// Rotate the line in el every few seconds; returns a stop function.
export function rotate(el, every = 3200, start = Math.floor(Math.random() * lines.length)) {
  let i = start;
  const show = () => (el.textContent = lines[i++ % lines.length] + "…");
  show();
  const t = setInterval(show, every);
  return () => clearInterval(t);
}
