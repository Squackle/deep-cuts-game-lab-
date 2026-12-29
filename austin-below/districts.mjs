import { MAP } from './map-data.mjs';

// The map is real downtown Austin (OpenStreetMap, built by data/build.py): every column and row
// is a real street, so each grid cell is a real city block, with its real buildings.
export { MAP };
export const WIDTH = MAP.width;
export const HEIGHT = MAP.height;
// First row where the lake begins (the shoreline itself runs through the map's lake polygons).
export const LAKE = MAP.rows.indexOf('Cesar Chavez') + 1;
export const MONTH_SECONDS = 65;

export const NEIGHBORHOODS = MAP.zones;

// The game's named lots sit on real blocks near the places they're named for.
const FEATURED_TERMS = {
  'ut-west': { cost: 255, demand: [.95, .57, .86] }, 'ut-east': { cost: 290, demand: [.9, .7, .83] },
  drag: { cost: 335, demand: [.92, .68, .93] }, 'capitol-west': { cost: 280, demand: [.74, .76, .62] },
  'capitol-east': { cost: 310, demand: [.65, .92, .59] }, medical: { cost: 320, demand: [.62, .93, .75] },
  'west-sixth': { cost: 245, demand: [.83, .61, .85] }, seaholm: { cost: 225, demand: [.93, .51, .70] },
  library: { cost: 300, demand: [.86, .68, .83] }, warehouse: { cost: 285, demand: [.79, .68, .91] },
  republic: { cost: 325, demand: [.82, .78, .87] }, plaza: { cost: 435, demand: [.58, .97, .9] },
  congress: { cost: 460, demand: [.65, .98, .86] }, trinity: { cost: 375, demand: [.82, .84, .78] },
  rainey: { cost: 315, demand: [.94, .55, .88] },
};
const ZONE_DEMAND = {
  ut: [.91, .60, .83], capitol: [.70, .81, .68], seaholm: [.90, .56, .72],
  warehouse: [.73, .74, .89], congress: [.68, .94, .81], rainey: [.88, .58, .83],
};

export function cityNoise(x, y) {
  const value = Math.sin(x * 73.41 + y * 91.73) * 8501.31;
  return value - Math.floor(value);
}

const featuredAt = new Map(Object.entries(MAP.featured).map(([id, item]) => [`${item.x}:${item.y}`, { id, ...item }]));
const zoneOf = (x, y) => NEIGHBORHOODS.reduce((closest, item) => {
  const d = zone => Math.hypot(zone.label[0] - x - .5, zone.label[1] - y - .5);
  return d(item) < d(closest) ? item : closest;
});

function makeParcel(cell) {
  const { x, y } = cell;
  const random = cityNoise(x, y);
  const zone = zoneOf(x, y);
  const featured = featuredAt.get(`${x}:${y}`);
  const existing = cell.existing ? { ...cell.existing } : null;
  const demand = featured ? FEATURED_TERMS[featured.id].demand : ZONE_DEMAND[zone.id]
    .map((value, i) => Math.max(.35, Math.min(.98, value + (cityNoise(x + i, y + 23) - .5) * .18)));
  return {
    id: featured ? featured.id : `lot-${x}-${y}`, x, y, zone: zone.id, existing, demand,
    name: featured ? featured.name : cell.name, block: cell.name,
    cost: featured ? FEATURED_TERMS[featured.id].cost :
      Math.round(105 + random * 105 + (zone.id === 'congress' ? 70 : 0) + (existing ? 38 : 0)),
    buildings: cell.b, parking: cell.p ?? [],
    ...(featured ? { featured: true } : {}),
  };
}

export const PARCELS = MAP.cells.filter(cell => !cell.civic).map(makeParcel);
// Parks, the Capitol grounds and the UT campus: not for sale, drawn with their real buildings.
export const CIVIC = MAP.cells.filter(cell => cell.civic);
export const LOT = Object.fromEntries(PARCELS.map(parcel => [parcel.id, parcel]));
const parcelsAt = new Map(PARCELS.map(parcel => [`${parcel.x}:${parcel.y}`, parcel]));
export const parcelAt = (x, y) => parcelsAt.get(`${x}:${y}`);
export const POINTS = MAP.points;
// price: permits, excavation, foundation and core, paid when the tower is placed. months: from
// placement until floors can start going up (Austin site plan review, excavation, foundation).
// A standard floor plate is about 15,000 sq ft; scale sizes the others against it.
export const FOOTPRINTS = {
  compact: { name: 'Compact tower', price: 2000, months: 4, size: .46, floors: 5, capacity: 20, scale: .75, slots: 8, icon: 'smallTower' },
  standard: { name: 'Standard tower', price: 4000, months: 6, size: .6, floors: 8, capacity: 29, scale: 1, slots: 10, icon: 'tower' },
  wide: { name: 'Wide tower', price: 6500, months: 7, size: .74, floors: 11, capacity: 39, scale: 1.35, slots: 14, icon: 'wideTower' },
  tall: { name: 'Tall tower', price: 10000, months: 9, size: .64, floors: 16, capacity: 31, scale: 1.1, slots: 10, stars: 3, icon: 'tallTower' },
  supertall: { name: 'Supertall tower', price: 16000, months: 12, size: .68, floors: 24, capacity: 33, scale: 1.2, slots: 12, stars: 4, icon: 'supertall' },
};
// Money is in $k. Monthly rent is per floor for a standard 15,000 sq ft plate with a content
// tenant, near downtown Austin's high-rise asking rents (about $4.75/sq ft a month for homes and
// $68/sq ft a year for offices, top-of-market towers). price is what one standard floor costs to build, near Austin's 2025 costs
// ($420/sq ft for apartments, $550 for offices with fit-out). demand is the lot's demand column
// the floor draws on. Condos sell once (sale) and then pay a small owners' fee as rent.
// Parking holds cars instead of tenants.
export const FLOORS = {
  apartments: { name: 'Apartments', price: 6300, rent: 62, demand: 0, color: '#a5c6a0', icon: 'home' },
  offices: { name: 'Offices', price: 8200, rent: 76, demand: 1, color: '#9bbad1', icon: 'briefcase' },
  retail: { name: 'Retail', price: 5400, rent: 48, demand: 2, color: '#e3b384', icon: 'shop' },
  hotel: { name: 'Hotel', price: 8800, rent: 88, demand: 2, color: '#c9a7d6', icon: 'bed' },
  condos: { name: 'Condos', price: 8200, rent: 8, sale: 9800, demand: 0, color: '#b9d6b0', icon: 'condo' },
  affordable: { name: 'Affordable homes', price: 5400, rent: 34, demand: 0, color: '#d6cf98', icon: 'affordable' },
  parking: { name: 'Parking', price: 2200, rent: 0, demand: null, color: '#8c979b', icon: 'parking', spaces: 70 },
};
export const floorPrice = (footprint, type) => Math.round(FLOORS[type].price * FOOTPRINTS[footprint].scale / 10) * 10;
export const COLORS = ['#bcef9d', '#ecaa7d', '#8ccdf5', '#eab1d9', '#e8ce76', '#b6a4f2'];
export const LINE_NAMES = ['Mint', 'Cedar', 'Lake', 'Orchid', 'Gold', 'Violet'];
export const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const coord = parcel => ({ x: parcel.x + .5, y: parcel.y + .5 });
