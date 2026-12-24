// Optional portfolio tools. All money is in millions. Underwriting inputs
// (retrofit, workforce lease and shared permits) are gameplay assumptions.
import { saleValue, uplift } from "./economy.mjs";
import { rentRoll, reserved } from "./market.mjs";
import { labels, parking } from "./operations.mjs";

const money = (v) =>
  (v < 0 ? "−" : "") +
  "$" +
  (Math.abs(v) >= 1
    ? Math.abs(v).toFixed(2) + "M"
    : Math.abs(v) >= 0.001
      ? (Math.abs(v) * 1000).toFixed(1) + "K"
      : Math.round(Math.abs(v) * 1e6));
const pct = (v) => (100 * v).toFixed(1) + "%";
function add(host, tag, text = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  host.append(node);
  return node;
}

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

// Illustrative capital policies, not actual regional subsidies. Ground rent
// remains fixed for the life of the holding. Removing land from the asset
// also removes its resale value, including after a later rebuild.
export function funding(v, premium) {
  if (v.phase !== "open") return [];
  const options = [];
  const land = v.groundBasis ?? v.land ?? (v.cost || 0) / 1.1;
  if (!v.groundRent && land > 0) {
    const credit = land * premium * 0.8;
    const groundRent = (land * premium * 0.065) / 12;
    options.push({
      title: "Lease back land · +" + money(credit),
      note:
        "Sell land for 80% of current value. Keep the building. Pay " +
        money(groundRent) +
        "/mo in upkeep instead of land tax, including during rebuilds. Permanent.",
      credit,
      permanent: true,
      cost: 0,
      patch: { land: 0, groundBasis: land, groundRent },
    });
  }
  const units = Math.round(reserved(v) * (v.homes || 0));
  const credit = Math.min(units * 0.015, land * (premium - 1) * 0.5);
  if (!v.housingGrant && credit > 0) {
    options.push({
      title: "Claim station grant · +" + money(credit),
      note: "One payment per site. Half of station land gains, up to $15K per reserved home. Waiting for a bigger premium may pay more.",
      credit,
      permanent: true,
      cost: 0,
      patch: { housingGrant: credit },
    });
  }
  return options;
}

// Run only the assigned route. Fee changes affect all competing stops by
// the same multiplier so they cannot change which stop wins.
export function parkingPrices(v, lot, lines) {
  const line = lines[lot.line];
  if (!line) return [];
  return [0, 3, 7].map((fee) => {
    const trial = {
      ...v,
      fee,
      shared: false,
      spaces: v.spaces - (lot.permits || 0),
    };
    const { cars } = parking(
      [trial],
      [line],
      [{ rides: 0, limit: Infinity }],
    ).get(trial);
    return { fee, cars, receipts: (cars * fee * 22) / 1e6 };
  });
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
  add(details, "summary", "Investment & outlook");
  const body = add(details, "div");
  body.className = "assetBody";
  function pair(key, value) {
    const row = add(body, "div");
    row.className = "assetPair";
    add(row, "span", key);
    add(row, "b", value);
  }
  function render() {
    view.expanded = details.open;
    if (!details.open) return;
    const i = open.find((k) => sites[k] === view.selected) ?? open[0];
    const v = (view.selected = sites[i]);
    const lot = results.lots.get(v);
    const m = results.markets?.[i];
    const a = underwriting(v, state, m, lot);
    const options = [...investments(v), ...funding(v, a.premium)];
    body.replaceChildren();
    if (homes) {
      pair("Homes leased", Math.round(leased) + " / " + homes);
      pair("Workforce homes", protectedHomes);
    }
    if (spaces) {
      pair("Spaces in use", occupied + " / " + spaces);
      pair("Workplace permits", permits);
    }
    const select = add(body, "select");
    select.setAttribute("aria-label", "Investment property");
    for (const k of open)
      select.add(new Option(label(k), String(k), false, k === i));
    pair(
      "Land gain now → mature",
      pct(a.premium - 1) + " → " + pct(a.mature - 1),
    );
    pair("Land & construction", money(a.basis));
    pair("Sale proceeds", money(a.exit));
    pair("Net per month", money(a.net));
    if (a.basis) pair("Annual yield on cost", pct((12 * a.net) / a.basis));
    if (lot)
      pair("Permits · transit cars", (lot.permits || 0) + " · " + lot.cars);
    if (v.efficient) pair("Efficient building", "−25% upkeep");
    if (v.workforce) pair("Reserved homes", Math.round(reserved(v) * v.homes));
    if (v.groundRent) pair("Ground rent / month", money(v.groundRent));
    if (v.housingGrant) pair("Station grant received", money(v.housingGrant));
    else if (v.workforce || (v.homes >= 5 && [0, 5].includes(v.plan?.use)))
      add(
        body,
        "p",
        "Station grants reward reserved workforce homes near operating transit. Grow the station premium before claiming.",
      );
    if (lot && lot.line >= 0) {
      add(body, "h4", "Daily parking prices");
      add(
        body,
        "p",
        "Potential weekday cars and monthly public fees before transit capacity limits. Select to apply.",
      );
      for (const price of parkingPrices(v, lot, state.lines)) {
        const b = add(
          body,
          "button",
          "$" +
            price.fee +
            " · " +
            price.cars +
            " cars · " +
            money(price.receipts),
        );
        b.disabled = price.fee === (v.fee || 0);
        b.onclick = () =>
          pay(0, () => {
            v.fee = price.fee;
          });
      }
    }
    add(body, "h4", "Cumulative operating cash");
    const chart = add(body, "div");
    chart.className = "assetChart";
    a.flows.forEach((flow, n) =>
      add(add(chart, "span", [5, 10, 30][n] + " yr"), "b", money(flow)),
    );
    add(
      body,
      "p",
      "With current occupancy, parking, prices and service. Includes wear, market cycles and station gains. Excludes new work, financing and sale.",
    );
    select.onchange = (e) => {
      view.selected = sites[Number(e.target.value)];
      render();
      body.querySelector("select").focus();
    };
    for (const o of options) {
      const note = document.createElement("p");
      note.textContent = o.note;
      if (!lot || o.credit) {
        const alt = underwriting({ ...v, ...o.patch }, state, m, lot);
        const delta = alt.flows[1] - a.flows[1] - o.cost + (o.credit || 0);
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
        pay(o.cost, () => {
          Object.assign(v, o.patch);
          if (o.credit) state.cash += o.credit;
        });
      };
      body.append(button, note);
    }
  }
  details.ontoggle = render;
  if (details.open) render();
}
