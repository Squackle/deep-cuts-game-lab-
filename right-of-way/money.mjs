// The Money tab: monthly picture, history chart, income and costs, debt, and
// an account per line with its own fare. game.mjs passes in its helpers.
import { borrow, credit, repay, rules } from "./economy.mjs";
import {
  bestFares,
  books,
  breakdown,
  chart,
  clampFare,
  fareCurve,
  fareTrials,
  maxFare,
  runway,
  scaleFares,
  spark,
  stepFare,
  totals,
  withFare,
  steps,
  landPays,
} from "./finance.mjs";
import { has } from "./modes.mjs";
import {
  kindOf,
  knob,
  nextOff,
  offOf,
  rateOf,
  setKind,
  setRate,
  stepRate,
  zoneSpan,
} from "./fares.mjs";
import { fareFields, optimize } from "./fareopt.mjs";
import { createPool, poolSize } from "./pool.mjs";

const person =
  "M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 20v-1a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8";
const trend = "M3 17l6-6 4 4 8-8M15 7h6v6";
// Fare types: one price, by distance (ruler), by zone (rings); off peak (moon).
const kindIcons = {
  flat: ["$", "One price per ride"],
  km: ["km", "By distance: boarding fare plus a rate per km"],
  zone: ["◎", "By zone: boarding fare plus a rate per 6 km ring crossed"],
};
const undoIcon = "M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3";
const moon = "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z";
const pct = (v) => (v ? "−" + Math.round(v * 100) + "%" : "0%");
const rateText = (l) =>
  "+$" + rateOf(l).toFixed(2) + (kindOf(l) === "km" ? "/km" : "/zone");

export function createMoney(ctx) {
  const { ui, $, row, money, num, button, on, icon, lineName, ink } = ctx;
  ui.money ??= { view: "net", span: 24 };
  let timer = 0;
  const fareKey = (s) =>
    s.lines
      .map((l) => [l.id, l.fare, kindOf(l), rateOf(l), offOf(l)].join(":"))
      .join();

  // Fare edits update the number at once and forecast once the taps stop.
  function changed() {
    clearTimeout(timer);
    timer = setTimeout(() => ctx.refreshLater(false), 350);
  }
  function setFare(l, fare) {
    l.fare = clampFare(fare);
    const i = ctx.s().lines.indexOf(l),
      input = $("mf" + i);
    if (input) input.value = l.fare.toFixed(2);
    changed();
  }

  // Realistic: how much of what the lines lose the land you develop pays.
  function landStrip(r, s) {
    if (!has("funding") || s.sandbox || !s.lines.length) return "";
    const { gap, land, share } = landPays(r);
    if (!gap && land <= 0) return "";
    const pctText = gap ? Math.min(999, Math.round(share * 100)) + "%" : "✓";
    return (
      '<div class="landpays" title="Rent from your developments, after property tax, upkeep and management, against what the lines lose after fares and grants (' +
      money(Math.max(0, land)) +
      " of " +
      money(gap) +
      ' a month). Build homes and offices by your stations in Develop to raise it.">' +
      icon("M2 21h20M4 20V8h6v12M10 20V3h9v17M14 7h1m-1 4h1m-1 4h1") +
      '<i class="bar"><i style="width:' +
      Math.min(100, Math.round(share * 100)) +
      '%"></i></i>' +
      icon("M3 6h18M3 12h18M3 18h18M7 3v6M16 9v6M10 15v6") +
      "<b" +
      (share >= 1 ? ' class="pos"' : "") +
      ">" +
      pctText +
      "</b></div>"
    );
  }
  function tile(label, value, css = "", title = "") {
    return (
      '<div class="tile ' +
      css +
      '"' +
      (title ? ' title="' + title + '"' : "") +
      "><b>" +
      value +
      "</b><small>" +
      label +
      "</small></div>"
    );
  }
  function flow(items, scale, css) {
    return items
      .map(
        ([, name, v]) =>
          '<div class="flowrow ' +
          css +
          '"><span>' +
          name +
          '</span><i style="--w:' +
          Math.max(2, Math.round((100 * v) / scale)) +
          '%"></i><b>' +
          money(v) +
          "</b></div>",
      )
      .join("");
  }
  const signed = (n) => (n >= 0 ? "+" : "") + money(n);
  // Running costs follow the vehicles a line runs, which follow its riders.
  const fleetNote = (i) => {
    const t = ctx.now().stats[i];
    return t?.fleet
      ? num(t.fleet) + " vehicles, every " + Math.round(t.every * 10) / 10 + " min"
      : "";
  };

  function account(l, b, i, ledger) {
    const cover =
      b.recovery >= rules.recovery ? "ok" : b.recovery > 0 ? "part" : "no";
    return (
      '<div class="acct">' +
      '<span class="nm" title="' +
      lineName(l) +
      '"><i style="color:' +
      ink(l) +
      '">●</i>' +
      lineName(l) +
      "</span>" +
      '<span class="fare">' +
      button("fd" + i, "−", "step") +
      '<input aria-label="' +
      lineName(l) +
      (kindOf(l) === "flat" ? " fare" : " boarding fare") +
      ' in dollars" type="number" min="0" max="' +
      maxFare +
      '" step=".05" id="mf' +
      i +
      '" value="' +
      l.fare.toFixed(2) +
      '">' +
      button("fu" + i, "+", "step") +
      "</span>" +
      '<div class="ms"><span class="m" data-k="Rides">' +
      icon(person) +
      num(b.rides) +
      "</span>" +
      '<span class="m" data-k="Fares">' +
      money(b.revenue) +
      "</span>" +
      '<span class="m" data-k="Costs" title="' +
      fleetNote(i) +
      '">' +
      money(-b.expense) +
      "</span>" +
      '<span class="m ' +
      cover +
      '" data-k="Cover" title="Fares cover ' +
      Math.round(b.recovery * 100) +
      "% of running costs. Ride milestones from 10,000 need " +
      Math.round(rules.recovery * 100) +
      '% across the network.">' +
      Math.round(b.recovery * 100) +
      "%</span>" +
      '<span class="m" data-k="Grants">' +
      money(b.grant + b.build) +
      "</span>" +
      '<span class="m wide" data-k="Per ride" title="Average fare paid after transfer discounts, and running cost per ride">$' +
      b.paid.toFixed(2) +
      " / $" +
      b.cost.toFixed(2) +
      "</span>" +
      '<span class="m wide trend">' +
      spark(ledger, l.id) +
      "</span></div>" +
      kindRow(l, i) +
      '<b class="pf ' +
      (b.profit >= 0 ? "pos" : "neg") +
      '" title="Fares and grants minus running costs, per month">' +
      signed(b.profit) +
      "</b>" +
      button(
        "ft" + i,
        icon(trend),
        "test" + (ui.fareTest?.id === l.id ? " active" : ""),
      ) +
      "</div>" +
      (ui.fareTest?.id === l.id ? testView(l) : "")
    );
  }

  // Fare type, its rate and the off-peak discount, under the line's numbers.
  function kindRow(l, i) {
    const k = kindOf(l),
      off = offOf(l),
      span = k === "zone" ? zoneSpan(l) : null;
    return (
      '<div class="fk"><span class="kinds" role="group" aria-label="Fare type">' +
      Object.entries(kindIcons)
        .map(([key, [label]]) =>
          button("fk" + key + i, label, key === k ? "active" : ""),
        )
        .join("") +
      "</span>" +
      (k === "flat"
        ? ""
        : '<span class="rate">' +
          button("rd" + i, "−", "step") +
          '<b id="mr' +
          i +
          '">' +
          rateText(l) +
          "</b>" +
          button("ru" + i, "+", "step") +
          "</span>" +
          (span
            ? '<small title="Zones this line\'s stops sit in">◎ ' +
              (span[0] === span[1] ? span[0] : span[0] + "–" + span[1]) +
              "</small>"
            : "")) +
      button(
        "fo" + i,
        icon(moon) + "<span>" + pct(off) + "</span>",
        "off" + (off ? " active" : ""),
      ) +
      "</div>"
    );
  }

  function testView(l) {
    const t = ui.fareTest;
    if (!t.points)
      return (
        '<div class="faretest"><p>Trying ' + t.trials + " fares…</p></div>"
      );
    const { money: m, riders: r } = t.best,
      base = t.points.find((p) => p.fare === t.from) || t.points[0],
      unit = t.unit || "",
      at = t.key2 ? l[t.key2] ?? t.from : l.fare;
    return (
      '<div class="faretest">' +
      fareCurve(t.points, at, t.best, 300, 96, unit) +
      '<div class="picks">' +
      button(
        "pickMoney",
        '<i class="dot money"></i>' +
          (r?.fare === m.fare ? '<i class="dot riders"></i>' : "") +
          "$" +
          m.fare.toFixed(2) +
          unit +
          " · " +
          signed(m.net - base.net) +
          "/mo",
        "",
        m.fare === at,
      ) +
      (r && r.fare !== m.fare
        ? button(
            "pickRiders",
            '<i class="dot riders"></i>$' +
              r.fare.toFixed(2) +
              unit +
              " · " +
              (r.rides >= base.rides ? "+" : "−") +
              num(Math.abs(r.rides - base.rides)) +
              " rides",
            "",
            r.fare === at,
          )
        : "") +
      "</div>" +
      '<p class="legend"><span><i class="ln"></i>net / mo</span><span><i class="br"></i>rides</span><span><i class="br thin"></i>fares under ' + Math.round(rules.recovery * 100) + '%</span></p>' +
      "</div>"
    );
  }

  // Forecasts the network once per trial fare, in the worker, newest test wins.
  function runTest(i) {
    const s = ctx.s(),
      l = s.lines[i],
      // Distance and zone fares test their rate; flat fares the fare itself.
      dial = knob(l),
      trials = dial ? dial.trials : fareTrials(l),
      got = new Array(trials.length);
    let left = trials.length;
    const run = (ui.fareTest = {
      id: l.id,
      trials: trials.length,
      from: dial ? dial.value : clampFare(l.fare),
      key: fareKey(s),
      key2: dial?.key || null,
      unit: dial?.unit || "",
    });
    const base = {
      sites: s.sites,
      owned: s.owned,
      manager: s.manager,
      month: s.month,
      traffic: s.traffic,
      growth: s.growth,
      cash: s.cash,
      debt: s.debt,
      cut: s.cut,
    };
    trials.forEach((fare, k) =>
      ctx.preview(
        {
          ...base,
          lines: dial
            ? s.lines.map((v, j) => (j === i ? { ...v, [dial.key]: fare } : v))
            : withFare(s.lines, i, fare),
        },
        (r) => {
          if (ui.fareTest !== run) return;
          got[k] = {
            fare,
            // Build grants pay back a set 60% of a line whatever the fare,
            // so the test leaves them out: only the timing would change.
            net: r.net - (r.build || 0),
            rides: r.rides,
            recovery: r.stats[i]?.recovery || 0,
          };
          if (--left) return;
          run.points = got;
          run.best = bestFares(got);
          if (ui.tab === 4) ctx.panel();
        },
        true,
        "fare" + k,
      ),
    );
  }

  const snap = (s) => ({
    sites: s.sites,
    owned: s.owned,
    manager: s.manager,
    month: s.month,
    traffic: s.traffic,
    growth: s.growth,
    cash: s.cash,
    debt: s.debt,
    cut: s.cut,
  });
  // Every line's fare, rate and off-peak discount set for the most money a
  // month, counting how riders and transfers between lines respond.
  function bestLabel() {
    const b = ui.fareBest;
    return b?.pct !== undefined
      ? icon(trend) + "<span>" + Math.round(b.pct * 100) + "%</span>"
      : icon(trend) + "<span>Max profit</span>";
  }
  // The game pauses while it runs, so the month can't change under it and the
  // forecasts get the whole machine, and goes back to its speed after. Fare
  // settings are tried side by side on extra workers, one per spare core.
  function runBest() {
    const s = ctx.s(),
      key = fareKey(s),
      base = snap(s),
      run = (ui.fareBest = { pct: 0 }),
      was = ctx.speed?.() || 0;
    ui.fareTest = null;
    if (was) ctx.speed(0);
    let pool = null;
    try {
      if (ctx.spawn) pool = createPool(ctx.spawn, poolSize());
    } catch {
      pool = null;
    }
    if (pool && !pool.size) pool = null;
    const each = pool
      ? (lines) => pool.run(structuredClone({ ...base, lines }))
      : (lines, k) =>
          new Promise((ok) =>
            ctx.preview(
              { ...base, lines },
              // Build grants repay a set share whatever the fare: left out.
              (r) => ok(r.net - (r.build || 0)),
              true,
              "best" + k,
            ),
          );
    const evaluate = (nets) => Promise.all(nets.map(each));
    const end = () => {
      pool?.close();
      // Back to the speed it had, unless the player picked one meanwhile.
      if (was && !ctx.speed()) ctx.speed(was);
    };
    optimize(s.lines, evaluate, {
      stop: () => ui.fareBest !== run || ctx.s() !== s || fareKey(s) !== key,
      step: (d, t) => {
        run.pct = d / t;
        const b = document.getElementById("fallBest");
        if (b) b.innerHTML = bestLabel();
      },
    }).then(
      (out) => {
        end();
        if (ui.fareBest !== run) return;
        ui.fareBest = null;
        if (!out) return ctx.panel();
        if (!out.changes.length) {
          ctx.notify("Fares already earn the most");
          return ctx.panel();
        }
        const undo = s.lines.map((l) => [l, fareFields(l)]);
        for (const c of out.changes) s.lines[c.i][c.key] = c.to;
        ui.fareBest = { undo, gain: out.to - out.from, key: fareKey(s) };
        ctx.refresh();
      },
      () => {
        end();
        if (ui.fareBest === run) ui.fareBest = null;
        ctx.panel();
      },
    );
    ctx.panel();
  }
  function undoBest() {
    const s = ctx.s(),
      was = new Map(ui.fareBest.undo);
    for (const l of s.lines) if (was.has(l)) Object.assign(l, was.get(l));
    ui.fareBest = null;
    ctx.refresh();
  }

  function render() {
    const s = ctx.s(),
      r = ctx.now(),
      ledger = s.ledger || [],
      acc = books(s.lines, r.stats),
      flowAll = breakdown(r),
      cover = r.ops ? r.farebox / r.ops : 0,
      left = runway(s.cash, r.net),
      year = totals(ledger, 12),
      v = ui.money;
    if (ui.fareTest && ui.fareTest.key !== fareKey(s)) ui.fareTest = null;
    if (ui.fareBest?.key && ui.fareBest.key !== fareKey(s)) ui.fareBest = null;
    const scale = Math.max(flowAll.totalIn, flowAll.totalOut, 1e-6);
    if (s.sandbox && v.view === "cash") v.view = "net";
    const svg = chart(ledger, { view: v.view, span: v.span });
    $("panel").innerHTML =
      "<h2>Money</h2>" +
      '<div class="tiles">' +
      tile(
        "per month",
        signed(r.net),
        r.net >= 0 ? "pos" : "neg",
        "Net this month, after interest",
      ) +
      tile(
        "fares cover",
        Math.round(cover * 100) + "%",
        cover >= rules.recovery ? "" : "neg",
        "Fares as a share of running costs, whole network",
      ) +
      (s.sandbox
        ? ""
        : tile("debt", money(s.debt || 0), "", "Loans at 5% a year")) +
      (s.sandbox
        ? ""
        : left < Infinity
        ? tile(
            "months of cash",
            left < 1 ? "<1" : Math.floor(left),
            left < 6 ? "neg" : "",
            "How long cash lasts at this rate",
          )
        : tile(
            "credit left",
            money(credit(s, r)),
            "",
            "How much more you can borrow",
          )) +
      "</div>" +
      landStrip(r, s) +
      '<div class="seg">' +
      [
        ["net", "In / out"],
        ["cash", "Cash"],
        ["rides", "Rides"],
      ]
        // The sandbox has no cash to chart.
        .filter(([k]) => !s.sandbox || k !== "cash")
        .map(([k, n]) => button("mv" + k, n, v.view === k ? "active" : ""))
        .join("") +
      '<span class="gap"></span>' +
      [
        [24, "2 y"],
        [0, "All"],
      ]
        .map(([k, n]) => button("ms" + k, n, v.span === k ? "active" : ""))
        .join("") +
      "</div>" +
      (svg || '<p class="empty">The chart fills in as months pass.</p>') +
      (year.months
        ? '<div class="year" title="Totals over the last ' +
          year.months +
          ' months"><small>' +
          year.months +
          " mo</small><span>↑ " +
          money(year.income) +
          "</span><span>↓ " +
          money(year.costs) +
          '</span><b class="' +
          (year.net >= 0 ? "pos" : "neg") +
          '">' +
          signed(year.net) +
          "</b></div>"
        : "") +
      '<div class="flow"><h3>In <b>' +
      money(flowAll.totalIn) +
      "</b></h3>" +
      flow(flowAll.income, scale, "in") +
      "<h3>Out <b>" +
      money(flowAll.totalOut) +
      "</b></h3>" +
      flow(flowAll.costs, scale, "out") +
      "</div>" +
      (s.sandbox
        ? ""
        : "<hr>" +
          row("Debt · 5% a year", money(s.debt || 0)) +
      (r.interest ? row("Interest per month", money(-r.interest)) : "") +
      row("Can still borrow", money(credit(s, r))) +
      '<div class="row">' +
      button(
        "borrow",
        "Borrow " + money(rules.loanStep),
        "",
        credit(s, r) <= 0,
      ) +
      button(
        "repay",
        "Repay " + money(rules.loanStep),
        "",
        !s.debt || s.cash <= 0,
      ) +
      "</div>") +
      '<details class="rules"><summary>How money works</summary><p class="note">Loans cost 5% a year. Below zero, cash costs 18% a year, building stops, and after 3 months service is cut by a quarter. Each line earns a ride grant of $' +
      rules.rideBase +
      " a ride plus $" +
      rules.fareMatch +
      " for every $1 of fares, up to $" +
      rules.rideGrant +
      " a ride, so free fares earn the least, and never more than a line's running costs less its fares. Build grants repay 60% of a line over time, per ride. Lines add vehicles only where the riders they win pay for them, and drop them when they run near empty at a loss, so running costs follow riders. Added vehicles that don't pay come off a month later. Long trips between cities barely care how often trains run. Riders who change lines pay only the difference when the next fare is higher. A fare can be one price, by distance, or by zone (6 km rings around each downtown), each with an off-peak discount that brings more riders and frees room at the peak. Higher fares bring in more per ride but lose riders, most on short trips that compete with driving. Ride milestones from 10,000 also need fares covering " + Math.round(rules.recovery * 100) + "% across the network, the US average in 2023. Buildings pay upkeep and 1.8% property tax a year. The area around each stop takes a set number of new homes and jobs, more as riders use it and more each year it is open. Homes and offices at the same stop add room for each other. Build past that and leases and rents fall.</p></details>" +
      "<hr>" +
      (s.lines.length
        ? '<div class="allfares"><h3>Lines</h3>' +
          (ui.fareBest?.undo
            ? '<b class="gain ' +
              (ui.fareBest.gain >= 0 ? "pos" : "neg") +
              '" title="Change in money per month">' +
              signed(ui.fareBest.gain) +
              "/mo</b>" +
              button("fallUndo", icon(undoIcon), "undo")
            : "") +
          button("fallDown", "All −10%") +
          button("fallUp", "All +10%") +
          button(
            "fallBest",
            bestLabel(),
            "best" + (ui.fareBest?.pct !== undefined ? " active" : ""),
          ) +
          "</div>" +
          '<div class="accts"><div class="acct head"><span>Line</span><span>Fare</span><span>Rides</span><span>Fares</span><span>Costs</span><span>Cover</span><span>Grants</span><span class="wide">Paid / cost</span><span class="wide">2 y</span><span>Profit</span><span></span></div>' +
          s.lines.map((l, i) => account(l, acc[i], i, ledger)).join("") +
          "</div>"
        : "<p>Open a line in Build to set its fare here.</p>");

    for (const k of ["net", "cash", "rides"])
      if (document.getElementById("mv" + k))
        on("mv" + k, () => ((v.view = k), ctx.panel()));
    for (const k of [24, 0]) on("ms" + k, () => ((v.span = k), ctx.panel()));
    if (!s.sandbox) {
      on("borrow", () => {
        const n = borrow(s, r);
        if (n) ctx.notify("Borrowed " + money(n));
        ctx.refresh();
      });
      on("repay", () => {
        repay(s);
        ctx.refresh();
      });
    }
    if (!s.lines.length) return;
    on("fallDown", () => (scaleFares(s.lines, 0.9), ctx.refresh()));
    on("fallUp", () => (scaleFares(s.lines, 1.1), ctx.refresh()));
    $("fallBest").title =
      ui.fareBest?.pct !== undefined
        ? "Stop"
        : "Set every line's fare, rate and off-peak discount for the most money a month";
    on("fallBest", () => {
      if (ui.fareBest?.pct !== undefined) ((ui.fareBest = null), ctx.panel());
      else runBest();
    });
    if ($("fallUndo")) {
      $("fallUndo").title = "Undo: put the fares back";
      on("fallUndo", undoBest);
    }
    s.lines.forEach((l, i) => {
      on("fd" + i, () => setFare(l, stepFare(l, -1)));
      on("fu" + i, () => setFare(l, stepFare(l, 1)));
      $("mf" + i).onchange = () => {
        const n = $("mf" + i).valueAsNumber;
        if (!Number.isFinite(n) || n < 0 || n > maxFare) {
          ctx.notify("Choose a fare between $0 and $" + maxFare);
          $("mf" + i).value = l.fare.toFixed(2);
          return;
        }
        setFare(l, n);
      };
      for (const [key, [, tip]] of Object.entries(kindIcons)) {
        $("fk" + key + i).title = tip;
        on("fk" + key + i, () => {
          if (kindOf(l) === key) return;
          setKind(l, key, steps[l.mode] ?? 0.25);
          ui.fareTest = null;
          ctx.panel();
          changed();
        });
      }
      if ($("rd" + i)) {
        const rate = (dir) => () => {
          setRate(l, stepRate(l, dir));
          $("mr" + i).textContent = rateText(l);
          changed();
        };
        on("rd" + i, rate(-1));
        on("ru" + i, rate(1));
      }
      $("fo" + i).title =
        "Off-peak discount: more riders at quiet hours, more room at the peak";
      on("fo" + i, () => {
        l.offPeak = nextOff(l);
        const b = $("fo" + i);
        b.classList.toggle("active", l.offPeak > 0);
        b.querySelector("span").textContent = pct(l.offPeak);
        changed();
      });
      $("ft" + i).title = "Test fares for " + lineName(l);
      on("ft" + i, () => {
        if (ui.fareTest?.id === l.id) ui.fareTest = null;
        else runTest(i);
        ctx.panel();
      });
    });
    const t = ui.fareTest,
      i = t ? s.lines.findIndex((l) => l.id === t.id) : -1;
    if (i >= 0 && t.points) {
      const use = (p) => () => {
        ui.fareTest = null;
        if (t.key2) setRate(s.lines[i], p.fare);
        else s.lines[i].fare = p.fare;
        ctx.refresh();
      };
      if ($("pickMoney")) {
        on("pickMoney", use(t.best.money));
        $("pickMoney").title = t.key2
          ? "Rate with the most money per month"
          : "Fare with the most money per month";
      }
      if ($("pickRiders")) {
        on("pickRiders", use(t.best.riders));
        $("pickRiders").title =
          "Fare with the most riders while fares cover " +
          Math.round(rules.recovery * 100) +
          "% of running costs";
      }
    }
  }
  return { render };
}
