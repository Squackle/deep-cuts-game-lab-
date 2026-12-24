// Optional portfolio tools. All money is in millions. Underwriting inputs
// (retrofit, workforce lease and shared permits) are gameplay assumptions.
import { saleValue, uplift } from "./economy.mjs";
import { rentRoll, reserved } from "./market.mjs";
import { labels } from "./operations.mjs";

const money = (v) =>
  (v < 0 ? "−" : "") +
  "$" +
  (Math.abs(v) >= 1
    ? Math.abs(v).toFixed(2) + "M"
    : Math.abs(v) >= 0.001
      ? (Math.abs(v) * 1000).toFixed(1) + "K"
      : Math.round(Math.abs(v) * 1e6));
const pct = (v) => (100 * v).toFixed(1) + "%";
const pair = (key, value) =>
  '<div class="assetPair"><span>' + key + "</span><b>" + value + "</b></div>";

// Run only for the selected property. Stress the cash flow of the existing
// asset, holding leases and network fixed. No automatic future purchases.
export function underwriting(v, state, m, lot) {
  const { lines, month, manager } = state;
  const premium = uplift(v.p, lines, month);
  function monthly(t, u) {
    const roll = rentRoll(v, u, m, t);
    return roll.net + (lot?.net ?? 0) - (manager ? roll.gross * 0.06 : 0);
  }
  const basis = (v.cost || 0) + (v.clear || 0) + (v.spent || 0);
  const net = monthly(month, premium);
  const exit = saleValue(
    v,
    (site, u) => rentRoll(site, u, m, month).net,
    lines,
    month,
  );
  const flows = [];
  let sum = 0;
  // Uplift is fully phased in after two years on today's network.
  const mature = uplift(v.p, lines, month + 24);
  for (let t = 1; t <= 360; ++t) {
    sum += monthly(month + t, t >= 24 ? mature : uplift(v.p, lines, month + t));
    if (t === 60 || t === 120 || t === 360) flows.push(sum);
  }
  return { basis, net, exit, flows, premium, mature };
}

export function investments(v) {
  if (v.phase !== "open") return [];
  if (v.spaces)
    return [
      {
        title: v.shared ? "Return to park & ride" : "Offer shared permits",
        note: "Lease up to a third of spaces for $60/month each to nearby workplaces. Fewer spaces attract transit riders. Unleased spaces stay public.",
        cost: 0,
        patch: { shared: !v.shared },
      },
    ];
  const list = [];
  if (!v.efficient && v.spent > 0) {
    const cost = v.spent * 0.035;
    list.push({
      title: "Energy retrofit · " + money(cost),
      note: "Cut upkeep by 25%. The investment raises assessed value and future refit costs.",
      cost,
      patch: { efficient: true, spent: v.spent + cost },
    });
  }
  if (!v.workforce && v.homes >= 5 && [0, 5].includes(v.plan?.use)) {
    const share = reserved({ ...v, workforce: true });
    list.push({
      title: "Reserve " + Math.round(share * v.homes) + " homes",
      note: "Permanent workforce leases at 70% of market rent. Guaranteed occupancy on those homes, even in a downturn.",
      cost: 0,
      permanent: true,
      patch: { workforce: true, occupancy: Math.max(share, v.occupancy ?? 1) },
    });
  }
  return list;
}

// The game reconstructs its panel between months. Keep only transient view
// state here so reopening a save never depends on a particular DOM node.
const views = new WeakMap();
export function propertyDesk(el, state, results, pay) {
  const sites = state.sites;
  const open = [];
  let homes = 0,
    protectedHomes = 0,
    leased = 0,
    occupied = 0,
    spaces = 0,
    permits = 0;
  sites.forEach((v, i) => {
    if (v.phase !== "open") return;
    open.push(i);
    const lot = results.lots.get(v);
    homes += v.homes || 0;
    protectedHomes += Math.round(reserved(v) * (v.homes || 0));
    leased += (v.homes || 0) * (v.occupancy ?? 1);
    occupied += (lot?.cars || 0) + (lot?.permits || 0);
    spaces += v.spaces || 0;
    permits += lot?.permits || 0;
  });
  if (!open.length) return;
  const view = views.get(state) || { expanded: false };
  views.set(state, view);
  const label = (i) =>
    i + 1 + " · " + (labels[sites[i].plan?.use] || "Property");
  const details = document.createElement("details");
  el.append(details);
  details.open = view.expanded;
  details.innerHTML =
    '<summary>Investment &amp; outlook</summary><div class="assetBody"></div>';
  const body = details.lastElementChild;
  function render() {
    view.expanded = details.open;
    if (!details.open) return;
    const i = open.find((k) => sites[k] === view.selected) ?? open[0];
    const v = (view.selected = sites[i]);
    const lot = results.lots.get(v);
    const m = results.markets?.[i];
    const a = underwriting(v, state, m, lot);
    const options = investments(v);
    body.innerHTML =
      (homes
        ? pair("Homes leased", Math.round(leased) + " / " + homes) +
          pair("Workforce homes", protectedHomes)
        : "") +
      (spaces
        ? pair("Spaces in use", occupied + " / " + spaces) +
          pair("Workplace permits", permits)
        : "") +
      '<select aria-label="Investment property">' +
      open
        .map(
          (k) =>
            '<option value="' +
            k +
            '"' +
            (k === i ? " selected" : "") +
            ">" +
            label(k) +
            "</option>",
        )
        .join("") +
      "</select>" +
      pair(
        "Land gain now → mature",
        pct(a.premium - 1) + " → " + pct(a.mature - 1),
      ) +
      pair("Land & construction", money(a.basis)) +
      pair("Sale proceeds", money(a.exit)) +
      pair("Net per month", money(a.net)) +
      (a.basis
        ? pair("Annual yield on cost", pct((12 * a.net) / a.basis))
        : "") +
      (lot
        ? pair("Permits · transit cars", (lot.permits || 0) + " · " + lot.cars)
        : "") +
      (v.efficient ? pair("Efficient building", "−25% upkeep") : "") +
      (v.workforce
        ? pair("Reserved homes", Math.round(reserved(v) * v.homes))
        : "") +
      "<h4>Cumulative operating cash</h4>" +
      '<div class="assetChart">' +
      a.flows
        .map(
          (flow, n) =>
            "<span>" + [5, 10, 30][n] + " yr<b>" + money(flow) + "</b></span>",
        )
        .join("") +
      "</div>" +
      "<p>With current occupancy, parking, prices and service. Includes wear, market cycles and station gains. Excludes new work, financing and sale.</p>";
    body.querySelector("select").onchange = (e) => {
      view.selected = sites[Number(e.target.value)];
      render();
      body.querySelector("select").focus();
    };
    for (const o of options) {
      const note = document.createElement("p");
      note.textContent = o.note;
      if (!lot) {
        const alt = underwriting({ ...v, ...o.patch }, state, m, lot);
        const delta = alt.flows[1] - a.flows[1] - o.cost;
        note.textContent +=
          " 10-year change after cost " +
          (delta > 0 ? "+" : "") +
          money(delta) +
          ".";
      }
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = o.title;
      button.onclick = () => {
        if (!button.isConnected || !state.sites.includes(v)) return;
        if (
          (o.permanent || o.cost) &&
          !confirm(o.title + "?\n\n" + note.textContent)
        )
          return;
        pay(o.cost, () => Object.assign(v, o.patch));
      };
      body.append(button, note);
    }
  }
  details.ontoggle = render;
  if (details.open) render();
}
