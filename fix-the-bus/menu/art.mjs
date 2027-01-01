import { ledWidth, pixelPath } from './led.mjs';

// Title-card art, built as SVG strings. Static layers are drawn once; only the small bus moves.

// Ids stay unique if a page ever draws two menus.
let uid = 0;
const id = name => `ftb${++uid}-${name}`;

// The logo: an amber LED headsign reading FIX THE / BUS.
export function logoSvg() {
  const pitch = 4, top = ['FIX THE', 2], bottom = ['BUS', 3];
  const w1 = ledWidth(top[0], top[1]), w2 = ledWidth(bottom[0], bottom[1]);
  const cols = Math.max(w1, w2) + 6, rows = 1 + 7 * top[1] + 3 + 7 * bottom[1] + 2;
  const shape = pixelPath(top[0], top[1], Math.floor((cols - w1) / 2), 1, pitch) +
    pixelPath(bottom[0], bottom[1], Math.floor((cols - w2) / 2), 1 + 7 * top[1] + 3, pitch);
  const W = cols * pitch, H = rows * pitch, pad = 10;
  const dim = id('dim'), lit = id('lit'), mask = id('mask'), glow = id('glow'), glass = id('glass');
  const dots = (pid, r, fill) => `<pattern id="${pid}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse"><circle cx="${pitch / 2}" cy="${pitch / 2}" r="${r}" fill="${fill}"/></pattern>`;
  return `<svg class="ftb-logo-svg" viewBox="${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}" role="img" aria-label="Fix the Bus">` +
    `<defs>${dots(dim, pitch * 0.34, '#2b2519')}${dots(lit, pitch * 0.4, '#ffc24a')}<mask id="${mask}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><path d="${shape}" fill="#fff"/></mask>` +
    `<filter id="${glow}" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="${pitch * 1.1}"/></filter>` +
    `<linearGradient id="${glass}" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".09"/><stop offset=".45" stop-color="#fff" stop-opacity=".02"/><stop offset=".46" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
    `<rect x="${-pad}" y="${-pad}" width="${W + 2 * pad}" height="${H + 2 * pad}" rx="12" fill="#2f3747"/>` +
    `<rect x="${-pad + 3}" y="${-pad + 3}" width="${W + 2 * pad - 6}" height="${H + 2 * pad - 6}" rx="9" fill="#0a0d12"/>` +
    `<rect width="${W}" height="${H}" fill="url(#${dim})"/>` +
    `<g class="ftb-lit"><path d="${shape}" fill="#ff8f12" filter="url(#${glow})" opacity=".5"/><rect width="${W}" height="${H}" fill="url(#${lit})" mask="url(#${mask})"/></g>` +
    `<rect x="${-pad + 3}" y="${-pad + 3}" width="${W + 2 * pad - 6}" height="${H + 2 * pad - 6}" rx="9" fill="url(#${glass})"/>` +
    `<circle cx="${-pad + 6.5}" cy="${H / 2}" r="1.6" fill="#59647a"/><circle cx="${W + pad - 6.5}" cy="${H / 2}" r="1.6" fill="#59647a"/></svg>`;
}

// A small seeded random number generator so the skyline is the same every visit.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Blue-hour sky and a generic skyline (the city changes daily, so no real landmarks here).
export function skySvg() {
  const W = 1400, H = 480, r = rng(27);
  const sky = id('sky'), haze = id('haze'), win = id('win');
  let far = '', near = '', lights = '', stars = '', trees = '';
  for (let i = 0; i < 46; i++) stars += `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * H * 0.42).toFixed(0)}" r="${(0.6 + r() * 1.1).toFixed(1)}" fill="#fff" opacity="${(0.25 + r() * 0.6).toFixed(2)}"/>`;
  for (let x = -20; x < W;) { // far row: soft blue blocks
    const w = 34 + r() * 60, h = 90 + r() * 150;
    far += `M${x.toFixed(0)} ${H}V${(H - h).toFixed(0)}h${w.toFixed(0)}V${H}z`;
    if (r() < 0.18) far += `M${(x + w / 2 - 2).toFixed(0)} ${(H - h).toFixed(0)}v-${(18 + r() * 26).toFixed(0)}h4V${(H - h).toFixed(0)}z`;
    x += w + r() * 6;
  }
  for (let x = -30; x < W;) { // near row: darker towers with lit windows
    const w = 46 + r() * 80, h = 60 + r() * (r() < 0.2 ? 250 : 140), y = H - h;
    const cap = r();
    near += `M${x.toFixed(0)} ${H}V${y.toFixed(0)}` + (cap < 0.25 ? `l${(w / 2).toFixed(0)} -${(10 + r() * 14).toFixed(0)}L${(x + w).toFixed(0)} ${y.toFixed(0)}` : `h${w.toFixed(0)}`) + `V${H}z`;
    for (let wy = y + 12; wy < H - 14; wy += 13) for (let wx = x + 8; wx < x + w - 10; wx += 11)
      if (r() < 0.24) lights += `M${wx.toFixed(0)} ${wy.toFixed(0)}h5v6h-5z`;
    x += w + 4 + r() * 10;
  }
  for (let x = 30; x < W; x += 150 + r() * 120) { // street trees at the curb
    const s = 0.8 + r() * 0.5;
    trees += `<g transform="translate(${x.toFixed(0)} ${H}) scale(${s.toFixed(2)})"><rect x="-2" y="-30" width="4" height="30" fill="#1a2a2c"/><ellipse cx="0" cy="-44" rx="20" ry="22" fill="#1f4a46"/><ellipse cx="-6" cy="-50" rx="11" ry="12" fill="#2a5e57"/></g>`;
  }
  let lamps = '';
  for (let x = 110; x < W; x += 260) lamps += `<g transform="translate(${x} ${H})"><rect x="-1.5" y="-96" width="3" height="96" fill="#2c3646"/><path d="M0 -96h14" stroke="#2c3646" stroke-width="3"/><circle cx="14" cy="-93" r="9" fill="#ffd489" opacity=".22"/><circle cx="14" cy="-93" r="3.2" fill="#ffe2a8"/></g>`;
  return `<svg class="ftb-sky" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">` +
    `<defs><linearGradient id="${sky}" x2="0" y2="1"><stop offset="0" stop-color="#0c1630"/><stop offset=".45" stop-color="#1f3766"/><stop offset=".78" stop-color="#6b5a86"/><stop offset="1" stop-color="#f09a72"/></linearGradient>` +
    `<linearGradient id="${haze}" x2="0" y2="1"><stop offset="0" stop-color="#f09a72" stop-opacity="0"/><stop offset="1" stop-color="#f7b486" stop-opacity=".35"/></linearGradient>` +
    `<linearGradient id="${win}" x2="0" y2="1"><stop offset="0" stop-color="#ffd98f"/><stop offset="1" stop-color="#f4a95d"/></linearGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#${sky})"/>${stars}` +
    `<path d="M1040 92a30 30 0 1 0 22 52a24 24 0 1 1 -22 -52z" fill="#ffe9c2" opacity=".9"/>` +
    `<path d="${far}" fill="#3a4f7e"/><rect y="${H - 160}" width="${W}" height="160" fill="url(#${haze})"/>` +
    `<path d="${near}" fill="#18233d"/><path d="${lights}" fill="url(#${win})" opacity=".85"/>${lamps}${trees}</svg>`;
}

// The bus, facing right, with a side sign in LED dots. Wheels and doors animate with CSS.
export function busSvg(sign = 'DAY 1') {
  const text = String(sign).toUpperCase().slice(0, 13);
  const pitch = Math.min(1.25, 66 / ledWidth(text)), sw = ledWidth(text) * pitch, sx = 64 - sw / 2, sy = 8 + (1.25 - pitch) * 3.5;
  const glass = id('bglass'), cone = id('cone');
  const wheel = cx => `<g class="ftb-wheel" style="transform-origin:${cx}px 66px"><circle cx="${cx}" cy="66" r="11.5" fill="#15171c"/><circle cx="${cx}" cy="66" r="5.6" fill="#a7b0bb"/>` +
    `<path d="M${cx} 61.2v9.6M${cx - 4.2} 63.6l8.4 4.8M${cx - 4.2} 68.4l8.4 -4.8" stroke="#4e5663" stroke-width="1.6" stroke-linecap="round"/></g>`;
  return `<svg class="ftb-bus" viewBox="0 0 220 80" aria-hidden="true">` +
    `<defs><linearGradient id="${glass}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34506b"/><stop offset=".55" stop-color="#1a2838"/><stop offset="1" stop-color="#121c28"/></linearGradient>` +
    `<linearGradient id="${cone}"><stop offset="0" stop-color="#ffe9b0" stop-opacity=".55"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></linearGradient>` +
    `</defs>` +
    `<path d="M165 53l44 -6v18l-44 -5z" fill="url(#${cone})" opacity=".8"/>` +
    `<ellipse cx="84" cy="77" rx="84" ry="3.2" fill="#000" opacity=".35"/>` +
    `<rect x="102" y="1" width="42" height="7" rx="2.5" fill="#cfc7b6"/>` +
    `<path d="M2 14q0 -8 8 -8h140q7 0 9 6l7 30v22q0 4 -4 4H6q-4 0 -4 -4z" fill="#f3ede0"/>` +
    `<path d="M2 50h164v14q0 4 -4 4H6q-4 0 -4 -4z" fill="#1d7c84"/><path d="M2 46.5h164v3.5H2z" fill="#ff6a4d"/>` +
    `<path d="M2 14q0 -8 8 -8h140q5 0 7 4H2z" fill="#e2dacb"/>` +
    `<g fill="url(#${glass})"><rect x="10" y="21" width="19" height="19" rx="2.5"/><rect x="32" y="21" width="19" height="19" rx="2.5"/><rect x="54" y="21" width="19" height="19" rx="2.5"/><rect x="76" y="21" width="19" height="19" rx="2.5"/><rect x="98" y="21" width="19" height="19" rx="2.5"/></g>` +
    `<path d="M12 38l13 -16M34 38l13 -16M56 38l13 -16M78 38l13 -16M100 38l13 -16" stroke="#fff" stroke-opacity=".12" stroke-width="3"/>` +
    `<rect x="${(sx - 2).toFixed(1)}" y="${sy - 1.4}" width="${(sw + 4).toFixed(1)}" height="${(7 * pitch + 2.8).toFixed(2)}" rx="1.5" fill="#0b0e13"/>` +
    `<path d="${pixelPath(text, 1, sx / pitch, sy / pitch, pitch, 0.2)}" fill="#ffc24a"/>` +
    `<rect x="121" y="13" width="26" height="53" rx="2" fill="#c3bba9"/><rect x="122.5" y="14.5" width="23" height="50" rx="1.5" fill="#3a3026"/><rect x="124" y="40" width="20" height="3" fill="#8a7a60"/>` +
    `<g class="ftb-door ftb-door-a"><rect x="122.5" y="14.5" width="11" height="50" rx="1.5" fill="url(#${glass})"/></g>` +
    `<g class="ftb-door ftb-door-b"><rect x="134.5" y="14.5" width="11" height="50" rx="1.5" fill="url(#${glass})"/></g>` +
    `<path d="M150 12h5l8 30h-13z" fill="url(#${glass})"/>` +
    `<rect x="160" y="52" width="6" height="5" rx="1.5" fill="#fff4cf"/><rect x="2" y="52" width="4" height="6" rx="1.5" fill="#ff4d3d"/>` +
    `<path d="M16 68a14 14 0 0 1 28 0M96 68a14 14 0 0 1 28 0" fill="#11151a"/>${wheel(30)}${wheel(110)}</svg>`;
}

// The stop: a pole with a sign, a shelter bench and someone waiting who boards the bus.
export function stopSvg() {
  return `<svg class="ftb-stop" viewBox="0 0 60 96" aria-hidden="true">` +
    `<rect x="9" y="12" width="3" height="84" rx="1.5" fill="#9aa3ad"/>` +
    `<rect x="0" y="0" width="21" height="25" rx="4" fill="#ffb238"/><rect x="2.5" y="2.5" width="16" height="12" rx="2" fill="#10151f"/>` +
    `<path d="M5 6.5q0 -2 2 -2h7q2 0 2 2v4.5h-11z" fill="#ffb238"/><circle cx="7.3" cy="12" r="1.3" fill="#ffb238"/><circle cx="13.7" cy="12" r="1.3" fill="#ffb238"/>` +
    `<rect x="3" y="17.5" width="15" height="4" rx="1" fill="#10151f"/>` +
    `<g class="ftb-rider"><circle cx="38" cy="58" r="5.2" fill="#e6b48e"/><path d="M33.5 56q4.5 -5 9 0" fill="#2b1d17"/>` +
    `<path d="M31 68q0 -4 4 -4h6q4 0 4 4v13h-14z" fill="#35c2b4"/><rect x="43" y="69" width="6" height="8" rx="1.5" fill="#f3ede0"/>` +
    `<path d="M33 81h4v15h-4zM39 81h4v15h-4z" fill="#22324a"/></g></svg>`;
}

// Line icons, 24×24, drawn in the current text colour.
const P = {
  play: '<path d="M8 5.5v13l11 -6.5z" fill="currentColor" stroke="none"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="8.5" cy="14.5" r="1.1" fill="currentColor"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.4a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2 1-1.2 1.9v.6"/><circle cx="12" cy="17.2" r=".9" fill="currentColor"/>',
  soundOn: '<path d="M4 9.5h3.5L12 5.5v13l-4.5 -4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  soundOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5 -4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3L5.5 5.5"/>',
  bus: '<rect x="4" y="3.5" width="16" height="15" rx="3"/><path d="M4 11h16M7 21v-2.5M17 21v-2.5"/><circle cx="8" cy="15" r="1" fill="currentColor"/><circle cx="16" cy="15" r="1" fill="currentColor"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6 0-3.6 3-5.4 3.6-9 2.6 1.6 3.4 3.9 3.2 5.6 1-.5 1.8-1.6 2-3 2 1.6 4.2 4 4.2 6.6 0 3.4-2.6 5.8-6.5 5.8z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  person: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c.6-4 3.3-6 7-6s6.4 2 7 6"/>',
  route: '<circle cx="5.5" cy="18" r="2.2"/><circle cx="18.5" cy="6" r="2.2"/><path d="M7.7 18h5.8a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6h5.8"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  job: '<rect x="3.5" y="7.5" width="17" height="12" rx="2.5"/><path d="M9 7.5V5.8c0-.7.6-1.3 1.3-1.3h3.4c.7 0 1.3.6 1.3 1.3v1.7M3.5 12.5h17"/>',
  motion: '<path d="M4 15h8M4 10h5M13 10l7 0M16 7l3 3-3 3"/>',
  vibrate: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 9v6M19.5 9v6"/>',
  back: '<path d="M14.5 6l-6 6 6 6"/>'
};
export const icon = (name, cls = '') => `<svg class="ftb-ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
export const ICONS = Object.keys(P);
