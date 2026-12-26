// Reference timetable, not a multiplier on demand. Allocate the agency's
// reported revenue hours across its scheduled routes once, by fleet share.
// Rates and project unit costs are documented in calibration/REPORT.md.
export function timetable(lines, accounts, fleet) {
  const total = fleet.reduce((a, b) => a + b, 0);
  lines.forEach((line, i) => {
    line.observed = {
      hours: (accounts.hours * fleet[i]) / total / 12,
      hourly: accounts.hour * (309.698 / 300.42),
      collected: accounts.fares / accounts.boardings / line.fare,
      annualBoardings: accounts.boardings,
      // The accounts describe this timetable on this route only.
      every: line.every,
      stops: line.points.length,
    };
  });
}

// Retrospective US projects. All-in rates include vehicles and stops.
// No vintage supplied means a new build, using the ordinary price book.
export function historicalCost(line, km, fleet) {
  if (!line.vintage || !line.real) return null;
  if (line.mode === 1 && line.method === "road" && line.buses) {
    // FTA MetroRapid non-fleet cost per mile and procurement price,
    // plus major intermodal terminals (FTA Hartford busway).
    const street = (km * 0.41) / 1.609344 + line.buses * 0.59;
    return (
      (street * 337.196) / 235.288 +
      ((line.terminals || 0) * 9.948836 * 337.196) / 227.842
    );
  }
  if (line.mode === 3 && line.existingTrack)
    return km * 0.805 + line.points.length * 3.33 + fleet * 9 * 1.3;
  if (line.mode === 2 && line.method === "surface")
    return (
      km *
      (45.04 + 0.736 * (Math.max(1986, Math.min(line.vintage, 2013)) - 2000))
    );
  return null;
}

// Reported accounts still describe the line: same route length and the
// same timetable. A changed headway or route runs on the game's own costs.
export function observedFor(line) {
  const o = line.observed;
  if (!o || !line.kept) return null;
  if (o.every != null && o.every !== line.every) return null;
  if (o.stops != null && o.stops !== line.points.length) return null;
  return o;
}

// Reconcile the opening model weekday with annual NTD accounts once per
// agency mode. An extra model boarding is not necessarily a new paid trip.
// Freeze this yield, so subsequent demand and fare changes affect revenue.
// The scheduled bus and rail groups in scenario.mjs each have one account.
export function anchorReceipts(lines, stats) {
  const group = l => l.mode < 2 ? "bus" : l.mode;
  const totals = new Map();
  lines.forEach((l,i) => {
    if (!observedFor(l)?.annualBoardings) return;
    const k = group(l);
    totals.set(k, (totals.get(k) || 0) + stats[i].rides);
  });
  for (const l of lines) {
    const o = observedFor(l);
    if (!o?.annualBoardings) continue;
    const model = totals.get(group(l)) * 22 * 12;
    // Missing weekend or unmodelled riders must never raise the effective
    // fare above the historical yield. Extra boardings may be transfers.
    if (model > o.annualBoardings)
      o.collected = Math.min(1, o.collected * o.annualBoardings / model);
    else o.collected = Math.min(1, o.collected);
    delete o.annualBoardings;
  }
}
