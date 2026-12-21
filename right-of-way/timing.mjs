// Travel-time view: tap the clock, then a spot on the map. The map shades how
// far you get from there in 30 minutes on foot and on your lines, and, while a
// line is being drawn, how much further it would take you. The work runs in the
// simulation worker (reach.mjs); this file only keeps the chip and the request.
export const clockIcon = "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l3 2";
const steps = [15, 30, 45, 60];
// 840, 8.4k, 152k, 1.2M
export const compact = (n) =>
  n >= 1e6
    ? +(n / 1e6).toFixed(1) + "M"
    : n >= 1e4
      ? Math.round(n / 1000) + "k"
      : n >= 1000
        ? +(n / 1000).toFixed(1) + "k"
        : String(Math.round(n));

// request(message, done): runs reach.compare in the worker (or on the spot).
// lines(): open lines. plan(): lines with the one being drawn, or null.
// opts(): { owned, sites } for the request.
export function createTiming({ ui, $, icon, request, lines, plan, opts, render }) {
  ui.timing = false; // waiting for the tap that picks the spot
  ui.reach = null; // { origin, minutes, result }
  let asked = "";
  const chip = $("reach"),
    button = $("clock");
  button.innerHTML = icon(clockIcon);
  button.title = button.ariaLabel = "Travel time from a spot";
  chip.onclick = (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.id === "reachOff") return close();
    if (t.id === "reachMinutes" && ui.reach) {
      ui.reach.minutes = steps[(steps.indexOf(ui.reach.minutes) + 1) % steps.length];
      update();
    }
  };
  button.onclick = () => {
    ui.timing = !ui.timing;
    if (!ui.timing && !ui.reach?.result) ui.reach = null;
    show();
    render();
  };
  function close() {
    ui.timing = false;
    ui.reach = null;
    asked = "";
    show();
    render();
  }
  function tap(origin) {
    ui.timing = false;
    ui.reach = { origin, minutes: ui.reach?.minutes ?? 30, result: null };
    update();
    show();
  }
  // Asks again when the spot, the minutes, the lines or the drawn line changed.
  function update() {
    const r = ui.reach;
    if (!r) return;
    const L = lines(),
      P = plan(),
      shape = (ls) =>
        ls ? ls.map((l) => [l.mode, l.every, l.points]) : null,
      key = JSON.stringify([r.origin, r.minutes, shape(L), shape(P)]);
    if (key === asked) return;
    asked = key;
    request(
      { origin: r.origin, lines: L, plan: P, opts: { ...opts(), minutes: r.minutes } },
      (result) => {
        if (ui.reach !== r) return;
        r.result = result;
        show();
        render();
      },
    );
  }
  function show() {
    button.classList.toggle("active", !!(ui.timing || ui.reach));
    const map = $("map");
    if (ui.timing) map.style.cursor = "crosshair";
    else if (map.style.cursor === "crosshair" && !(ui.marker >= 0))
      map.style.cursor = "grab";
    const r = ui.reach;
    chip.hidden = !ui.timing && !r;
    if (chip.hidden) return;
    const off =
      '<button id="reachOff" aria-label="Close travel time" title="Close">×</button>';
    if (ui.timing || !r?.result) {
      chip.innerHTML =
        icon(clockIcon) +
        "<span>" +
        (ui.timing ? "Tap a spot on the map" : "Working out…") +
        "</span>" +
        off;
      return;
    }
    const { now, plan } = r.result,
      gained = plan ? plan.jobs - now.jobs : 0;
    chip.title =
      "Jobs you can reach in " +
      r.minutes +
      " minutes walking and riding your lines" +
      (plan ? ", now and with the line you're drawing" : "") +
      ". Homes of " +
      compact(now.people) +
      (plan ? " → " + compact(plan.people) : "") +
      " workers in the area.";
    chip.innerHTML =
      '<button id="reachMinutes" title="Change minutes">' +
      icon(clockIcon) +
      r.minutes +
      " min</button>" +
      '<i class="sw now"></i><b>' +
      compact(now.jobs) +
      "</b>" +
      (plan
        ? ' → <i class="sw gain"></i><b>' +
          compact(plan.jobs) +
          "</b>" +
          (gained ? "<em>+" + compact(gained) + "</em>" : "")
        : "") +
      "<span>jobs</span>" +
      off;
  }
  show();
  return { tap, update, close, show };
}
