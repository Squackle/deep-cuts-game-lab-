// More building kinds for Develop (Logan, Dec 23 2026), after apartments,
// offices, retail, mixed use and park & ride (land.mjs uses 0-4), so old
// saves keep their numbers. Pure, no imports.
//
// Each kind: name, its symbol (symbols.mjs), default storeys and coverage,
// most storeys, least lot (m²), floor area per home or per job (ft²), hard
// cost per ft², gross rent (per home, per room or per ft² a month) and, for
// kinds that serve the people around them, a catchment: how many residents
// (or jobs, for hotels) one typical building needs within r metres. A new one
// earns less the more of its kind already serve that catchment (draw()).
// Arena and university floor also counts daily visitors and students as
// trips, like jobs, since they travel there every day. Sources in costs.md.
export const kinds = [
  // Rowhouses: about 1,600 ft² a home, Austin new-build rent ~$2,100.
  { name: "Townhouses", symbol: "townhouse", stories: 3, coverage: 45, most: 4, least: 600, home: 1600, rate: 185, rent: 2100 },
  // Supermarket ~45,000 ft², 1 job per 350 ft²; US ~1 per 9,000 residents.
  { name: "Grocery", symbol: "grocery", stories: 1, coverage: 40, most: 2, least: 3500, job: 350, shop: true, rate: 165, perFt: 1.85, catch: { r: 1600, size: 45000, per: 9000, of: "home" } },
  // School ~75,000 ft² (500 pupils at 150 ft²), 1 staff per 1,800 ft²,
  // leased to a district or charter; US ~1 school per 3,400 residents.
  { name: "School", symbol: "school", stories: 2, coverage: 35, most: 4, least: 6000, job: 1800, rate: 330, perFt: 1.15, catch: { r: 2000, size: 75000, per: 3400, of: "home" } },
  // Medical office ~20,000 ft², 1 job per 250 ft²; ~6,000 residents each.
  { name: "Clinic", symbol: "clinic", stories: 3, coverage: 45, most: 6, least: 1200, job: 250, rate: 300, perFt: 2.35, catch: { r: 3000, size: 20000, per: 6000, of: "home" } },
  // Hotel: 600 ft² a room, 0.35 jobs a room, ~$2,000 a room a month to the
  // owner; US ~1 room per 40 jobs. Guests count as half a resident a room.
  { name: "Hotel", symbol: "hotel", stories: 8, coverage: 50, most: 40, least: 1200, room: 600, rate: 270, rent: 2000, catch: { r: 3000, size: 1, per: 40, of: "work" } },
  // Distribution warehouse: 1 job per 1,500 ft², ~$0.80/ft² a month.
  { name: "Warehouse", symbol: "warehouse", stories: 1, coverage: 50, most: 1, least: 4000, job: 1500, rate: 95, perFt: 0.8 },
  // Data centre: ~$1,100/ft² built (about $10M a MW), 1 job per 8,000 ft²;
  // leased by the region's firms, about 100,000 ft² per 30,000 jobs.
  { name: "Data centre", symbol: "server", stories: 2, coverage: 45, most: 3, least: 4000, job: 8000, rate: 1100, perFt: 11, catch: { r: 40000, size: 100000, per: 30000, of: "work" } },
  // Arena ~18,000 seats in ~600,000 ft²; ~2,000 visitors a day on average
  // (about 45 events a year); one per ~1.2M people in the region.
  { name: "Arena", symbol: "arena", stories: 3, coverage: 65, most: 4, least: 25000, job: 2500, visit: 300, rate: 600, perFt: 1.6, catch: { r: 40000, size: 600000, per: 1200000, of: "home" } },
  // University hall: 1 staff per 400 ft² and a student on campus per 200 ft².
  { name: "University", symbol: "university", stories: 6, coverage: 45, most: 12, least: 3000, job: 400, visit: 200, rate: 320, perFt: 1.9 },
  // Light industrial and flex space: 1 job per 650 ft², ~$1.10/ft².
  { name: "Light industry", symbol: "factory", stories: 1, coverage: 50, most: 2, least: 2500, job: 650, rate: 140, perFt: 1.1 },
];
export const first = 5;
export const kindOf = (use) => kinds[use - first] || null;

// A building of an added kind on m2 of land (land.mjs project() shape).
export function build(m2, use, stories, coverage) {
  const k = kindOf(use),
    floor = ((m2 * 10.76391 * coverage) / 100) * stories,
    lift = stories <= 4 ? 1 : stories <= 7 ? 1.17 : stories <= 15 ? 1.43 : 1.75,
    hard = (floor * k.rate * lift) / 1e6,
    soft = 0.24 * hard,
    homes = k.home ? Math.floor(floor / k.home) : 0,
    rooms = k.room ? Math.floor(floor / k.room) : 0,
    jobs = Math.floor(
      (k.job ? floor / k.job : 0) + rooms * 0.35 + (k.visit ? floor / k.visit : 0),
    ),
    gross = homes * (k.rent || 0) + rooms * (k.rent || 0) + floor * (k.perFt || 0);
  return {
    name: k.name,
    floor,
    homes,
    rooms,
    jobs,
    shops: k.shop ? jobs : 0,
    // Resident workers, as for apartments (1.25 a flat): 1.4 a townhouse;
    // a hotel room about half a traveller out and back each day.
    residents: Math.round(homes * 1.4 + rooms * 0.5),
    hard,
    soft,
    rate: k.rate * lift,
    cost: hard + soft,
    rent: (gross * 0.62) / 1e6,
    time: 8 + Math.ceil(stories * 1.6 + m2 / 3000),
  };
}

// How well a catchment kind's people support one more of it, 0.2..1.1 of
// full rent (1 for kinds with no catchment). people(p, r, of): residents
// ("home") or jobs ("work") within r of p; others: the same kind's
// buildings already there or planned, each { p, floor, rooms }.
export function draw(use, p, q, others, people) {
  const k = kindOf(use);
  if (!k?.catch) return 1;
  const c = k.catch,
    size = (v) => (k.room ? v.rooms || 0 : (v.floor || 0) / c.size),
    near = others.filter((v) => Math.hypot(v.p[0] - p[0], v.p[1] - p[1]) < c.r),
    units = size(q) + near.reduce((a, v) => a + size(v), 0),
    supply = people(p, c.r, c.of) / c.per;
  return Math.max(0.2, Math.min(1.1, units > 0 ? supply / units : 1.1));
}

// Shops (retail and the shop floor of mixed use) live on the spending of the
// people who walk to them: about 20 ft² of shop floor per shopper (US retail
// space runs ~23 ft² a person). Most of the people already living and
// working around have their shops, so a quarter of residents and a tenth of
// workers count, plus every resident of the new buildings there.
export const shopping = { r: 1200, per: 20, live: 0.25, work: 0.1 };
// Shop floor (ft²) in a project or site: 440 ft² a shop job.
export const shopFloor = (q) => (q.shops || 0) * 440;
// How well shoppers support q's shop floor beside `others` (shop floor
// already there or planned, each { p, ft }), 0.2..1.1, and mixed use only on
// its shop part of the rent. shoppers: people who'd shop there.
export function shopDraw(p, q, others, shoppers) {
  const ft = shopFloor(q);
  if (!ft) return 1;
  const near = others.filter((v) => Math.hypot(v.p[0] - p[0], v.p[1] - p[1]) < shopping.r),
    units = ft + near.reduce((a, v) => a + v.ft, 0),
    d = Math.max(0.2, Math.min(1.1, (shoppers * shopping.per) / units)),
    share = q.rent > 0 ? Math.min(1, (ft * 1.9 * 0.62) / 1e6 / q.rent) : 1;
  return 1 - share + share * d;
}
