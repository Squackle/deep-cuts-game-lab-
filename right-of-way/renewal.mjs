// Lines age. Vehicles and track run like new for some years, then wear:
// running costs climb and trips slow until the line is renewed. Renewing
// pays for the share of the line's life used since it opened or was last
// renewed, so renewing early is never a bargain. Pure, no imports.
// Money in millions USD, months from the start of the game.

export const renewal = {
  // Years like new, by mode (bus, BRT, light rail, regional, high speed):
  // about a bus's life, a busway's pavement, and rail cars and track.
  life: [12, 15, 25, 30, 25],
  wear: 0.04, // condition lost a year after that
  worn: 0.5, // lowest condition
  // A full renewal costs this share of what the line costs to build today
  // (rights not included): buses are mostly vehicles, rail mostly track.
  share: [0.85, 0.6, 0.5, 0.5, 0.5],
  cost: 0.6, // running costs up to 60% higher when fully worn
  slow: 0.2, // trips up to 20% slower when fully worn
};

// Month the line's clock started.
export const since = (l, month = 0) => l.renewed ?? l.opened ?? month;

// 1 while like new, then down 4% a year to 50%.
export function lineCondition(l, month = 0) {
  const years = (month - since(l, month)) / 12 - renewal.life[l.mode];
  return years <= 0 ? 1 : Math.max(renewal.worn, 1 - renewal.wear * years);
}

// What wear does to a line this month. off: the sandbox, where nothing ages.
export function lineWear(l, month = 0, off = false) {
  const c = off ? 1 : lineCondition(l, month),
    w = (1 - c) / (1 - renewal.worn);
  return {
    condition: c,
    cost: 1 + renewal.cost * w,
    slow: 1 + renewal.slow * w,
  };
}

// q: the line's quote() (cost and rights), as forecast stats carry it.
export function renewCost(l, q, month = 0) {
  const years = (month - since(l, month)) / 12,
    used = Math.min(1, Math.max(0, years / renewal.life[l.mode])),
    value = Math.max(0, (q?.cost || 0) - 2 * (q?.rights || 0));
  return renewal.share[l.mode] * value * used;
}

export function renew(l, month = 0) {
  l.renewed = month;
  l.worn = false;
}
