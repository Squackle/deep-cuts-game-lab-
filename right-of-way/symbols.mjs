// A small symbol for each kind of development, drawn white on its map badge
// and in currentColor on cards. Paths sit on a 24 x 24 grid; w is the stroke
// width there (the hospital's cross is drawn bold).
export const symbols = {
  // Developments you build (land.mjs uses, in order).
  home: { d: "M4 12.5 12 5l8 7.5M7 10.5V20h10v-9.5" },
  office: { d: "M4 21h16M6 21V3h12v18M10 7h.5M14 7h.5M10 11h.5M14 11h.5M10 15h.5M14 15h.5" },
  shop: { d: "M5 9h14l-1.5 11h-11zM9 9V7a3 3 0 0 1 6 0v2" },
  mixed: { d: "M3 20h18M4 20v-7l4.5-4 4.5 4v7M14 20V5h6v15" },
  parking: { d: "M9 20V4h5a4.5 4.5 0 0 1 0 9H9", w: 3 },
  // Employer campuses (growth.mjs employers.kinds).
  tech: { d: "M4 5h16v11H4zM9 20h6M12 16v4" },
  chip: { d: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" },
  hq: { d: "M4 21h16M7 21V12h10v9M12 12V3l5 2.5-5 2.5" },
  hospital: { d: "M12 5v14M5 12h14", w: 5 },
  battery: { d: "M3 8h15v8H3zM18 10.5h2.5v3H18M11.5 9.5 9 12h4l-2.5 2.5" },
  film: { d: "M3 7h12v10H3zM15 11l6-3.5v9L15 13" },
  // Fill in Develop: a zone split into lots.
  lots: { d: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" },
  // Any other campus.
  campus: { d: "M5 5h14v14H5zM5 12h14M12 5v14" },
};

// Development use index (land.mjs uses) to its symbol.
const byUse = ["home", "office", "shop", "mixed", "parking"];
export const useSymbol = (use) => byUse[use] || "home";

// Employer kind (growth.mjs) to its symbol.
const byKind = {
  "Tech campus": "tech",
  "Chip plant": "chip",
  Headquarters: "hq",
  Hospital: "hospital",
  "Battery plant": "battery",
  "Film studio": "film",
};
export const kindSymbol = (kind) => byKind[kind] || "campus";

const paths = new Map();
// Draw a symbol size px across, centred on x, y.
export function drawSymbol(g, name, x, y, size, color = "#fff") {
  const s = symbols[name] || symbols.campus;
  let p = paths.get(name);
  if (!p) paths.set(name, (p = new Path2D(s.d)));
  const k = size / 24;
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(k, k);
  g.strokeStyle = color;
  g.lineWidth = s.w || 2.6;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.stroke(p);
  g.restore();
}

// The same symbol as inline SVG for HTML (inherits the text colour).
export function symbolSvg(name, size = 16) {
  const s = symbols[name] || symbols.campus;
  return (
    '<svg class="sym" aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (s.w || 2.2) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    s.d +
    '"/></svg>'
  );
}
