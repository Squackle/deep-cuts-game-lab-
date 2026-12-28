import { civicLand } from './streets.mjs';

export const WIDTH = 20;
export const HEIGHT = 22;
export const LAKE = 19;
export const MONTH_SECONDS = 65;

export const NEIGHBORHOODS = [
  { id: 'ut', name: 'UT Austin', label: [8, 2], color: '#c98c61' },
  { id: 'capitol', name: 'Capitol', label: [12, 7], color: '#a7b8c4' },
  { id: 'seaholm', name: 'Seaholm', label: [3, 14], color: '#a4c8a6' },
  { id: 'warehouse', name: 'Warehouse', label: [8, 13], color: '#e0b184' },
  { id: 'congress', name: 'Congress', label: [14, 13], color: '#9fbddc' },
  { id: 'rainey', name: 'Rainey', label: [17, 17], color: '#c0a5ce' },
];

const NAMED_PARCELS = [
  { id: 'ut-west', name: 'West Campus', zone: 'ut', x: 5, y: 3, cost: 255, demand: [.95, .57, .86] },
  { id: 'ut-east', name: 'East Campus', zone: 'ut', x: 13, y: 3, cost: 290, demand: [.9, .7, .83] },
  { id: 'drag', name: 'The Drag', zone: 'ut', x: 7, y: 5, cost: 335, demand: [.92, .68, .93] },
  { id: 'capitol-west', name: 'West Capitol', zone: 'capitol', x: 8, y: 8, cost: 280, demand: [.74, .76, .62] },
  { id: 'capitol-east', name: 'East Capitol', zone: 'capitol', x: 15, y: 8, cost: 310, demand: [.65, .92, .59] },
  { id: 'medical', name: 'Medical District', zone: 'capitol', x: 17, y: 5, cost: 320, demand: [.62, .93, .75] },
  { id: 'west-sixth', name: 'West Sixth', zone: 'seaholm', x: 3, y: 11, cost: 245, demand: [.83, .61, .85] },
  { id: 'seaholm', name: 'Seaholm', zone: 'seaholm', x: 4, y: 16, cost: 225, demand: [.93, .51, .70] },
  { id: 'library', name: 'Library Block', zone: 'seaholm', x: 6, y: 16, cost: 300, demand: [.86, .68, .83] },
  { id: 'warehouse', name: 'Warehouse', zone: 'warehouse', x: 8, y: 14, cost: 285, demand: [.79, .68, .91] },
  { id: 'republic', name: 'Republic Square', zone: 'warehouse', x: 8, y: 11, cost: 325, demand: [.82, .78, .87] },
  { id: 'plaza', name: 'Frost Plaza', zone: 'congress', x: 12, y: 12, cost: 435, demand: [.58, .97, .9] },
  { id: 'congress', name: 'South Congress', zone: 'congress', x: 12, y: 16, cost: 460, demand: [.65, .98, .86] },
  { id: 'trinity', name: 'Trinity', zone: 'congress', x: 15, y: 13, cost: 375, demand: [.82, .84, .78] },
  { id: 'rainey', name: 'Rainey Street', zone: 'rainey', x: 17, y: 17, cost: 315, demand: [.94, .55, .88] },
];
export function cityNoise(x, y) {
  const value = Math.sin(x * 73.41 + y * 91.73) * 8501.31;
  return value - Math.floor(value);
}

const named = new Map(NAMED_PARCELS.map(parcel => [`${parcel.x}:${parcel.y}`, { ...parcel, featured: true }]));

function makeParcel(x, y) {
  const landmark = x === 13 && y === 12 ? 'frost' : x === 4 && y === 17 ? 'plant' : null;
  const random = cityNoise(x, y);
  const zone = NEIGHBORHOODS.reduce((closest, item) => {
    const d = candidate => Math.abs(candidate.label[0] - x) + Math.abs(candidate.label[1] - y);
    return d(item) < d(closest) ? item : closest;
  });
  const demand = {
    ut: [.91, .60, .83], capitol: [.70, .81, .68], seaholm: [.90, .56, .72],
    warehouse: [.73, .74, .89], congress: [.68, .94, .81], rainey: [.88, .58, .83],
  }[zone.id].map((value, i) => Math.max(.35, Math.min(.98, value + (cityNoise(x + i, y + 23) - .5) * .18)));
  const tall = x > 6 && x < 17 && y > 10;
  const height = landmark === 'frost' ? 57 : landmark === 'plant' ? 13 :
    Math.round(7 + random * (tall ? 45 : 22));
  const existing = landmark || random > .45 ? {
    kind: landmark || Math.floor(random * 4),
    height,
    occupants: Math.max(4, Math.round(height * 1.9)),
    removal: 35 + Math.round(height * 1.35),
  } : null;
  return {
    id: `lot-${x}-${y}`, x, y, zone: zone.id, existing, demand,
    name: landmark === 'frost' ? 'Frost Tower' : landmark === 'plant' ? 'Seaholm Power Plant' : `${zone.name} lot ${x + 1}·${y + 1}`,
    cost: Math.round(105 + random * 105 + (zone.id === 'congress' ? 70 : 0) + (existing ? 38 : 0)),
  };
}

export const PARCELS = [];
for (let y = 0; y < LAKE; y++) {
  for (let x = 0; x < WIDTH; x++) {
    if (!civicLand(x, y)) PARCELS.push(named.get(`${x}:${y}`) ?? makeParcel(x, y));
  }
}
export const LOT = Object.fromEntries(PARCELS.map(parcel => [parcel.id, parcel]));
const parcelsAt = new Map(PARCELS.map(parcel => [`${parcel.x}:${parcel.y}`, parcel]));
export const parcelAt = (x, y) => parcelsAt.get(`${x}:${y}`);
export const POINTS = [
  { id: 'union', x: 9.5, y: 3.5, homes: 10, jobs: 38, shops: 19 },
  { id: 'campus', x: 11.5, y: 4.5, homes: 26, jobs: 28, shops: 8 },
  { id: 'government', x: 11.8, y: 9.65, homes: 5, jobs: 46, shops: 7 },
  { id: 'market', x: 6.5, y: 12.5, homes: 29, jobs: 14, shops: 26 },
  { id: 'lakefront', x: 5.5, y: 18.5, homes: 45, jobs: 12, shops: 18 },
  { id: 'office-core', x: 13.5, y: 14.5, homes: 12, jobs: 58, shops: 23 },
  { id: 'trail', x: 17.5, y: 18.5, homes: 33, jobs: 7, shops: 24 },
];
export const FOOTPRINTS = {
  compact: { name: 'Compact tower', price: 600, size: .48, floors: 5, capacity: 20, scale: .75, icon: 'smallTower' },
  standard: { name: 'Standard tower', price: 950, size: .66, floors: 8, capacity: 29, scale: 1, icon: 'tower' },
  wide: { name: 'Wide tower', price: 1350, size: .82, floors: 11, capacity: 39, scale: 1.35, icon: 'wideTower' },
  tall: { name: 'Tall tower', price: 1900, size: .7, floors: 16, capacity: 31, scale: 1.1, stars: 3, icon: 'tallTower' },
  supertall: { name: 'Supertall tower', price: 2900, size: .74, floors: 24, capacity: 33, scale: 1.2, stars: 4, icon: 'supertall' },
};
// Monthly rent is per floor in $k for a standard footprint with a content
// tenant; price is the build cost of one standard floor. demand is the
// lot's demand column the floor draws on. Condos sell once (sale) and then
// pay a small owners' fee as rent. Parking holds cars instead of tenants.
export const FLOORS = {
  apartments: { name: 'Apartments', price: 520, rent: 48, demand: 0, color: '#a5c6a0', icon: 'home' },
  offices: { name: 'Offices', price: 600, rent: 56, demand: 1, color: '#9bbad1', icon: 'briefcase' },
  retail: { name: 'Retail', price: 420, rent: 36, demand: 2, color: '#e3b384', icon: 'shop' },
  hotel: { name: 'Hotel', price: 640, rent: 62, demand: 2, color: '#c9a7d6', icon: 'bed' },
  condos: { name: 'Condos', price: 680, rent: 8, sale: 1050, demand: 0, color: '#b9d6b0', icon: 'condo' },
  affordable: { name: 'Affordable homes', price: 500, rent: 30, demand: 0, color: '#d6cf98', icon: 'affordable' },
  parking: { name: 'Parking', price: 320, rent: 0, demand: null, color: '#8c979b', icon: 'parking', spaces: 70 },
};
export const floorPrice = (footprint, type) => Math.round(FLOORS[type].price * FOOTPRINTS[footprint].scale / 10) * 10;
export const COLORS = ['#bcef9d', '#ecaa7d', '#8ccdf5', '#eab1d9', '#e8ce76', '#b6a4f2'];
export const LINE_NAMES = ['Mint', 'Cedar', 'Lake', 'Orchid', 'Gold', 'Violet'];
export const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const coord = parcel => ({ x: parcel.x + .5, y: parcel.y + .5 });
