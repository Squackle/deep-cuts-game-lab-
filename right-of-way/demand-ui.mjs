const num = (n) =>
  n > 0 && n < 0.5 ? "<1" : Math.round(n).toLocaleString("en-US");
const min = (n) => num(n) + " min";

export function demandPanel(el, { origin, query, draw, name, pick }) {
  const root = document.createElement("div");
  root.className = "od-study";
  el.replaceChildren(root);
  let data,
    filter = "Work",
    active = 0,
    ticket = 0;
  function node(parent, tag, text, cls) {
    const e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    parent.append(e);
    return e;
  }
  function pair(parent, label, value) {
    const p = node(parent, "div", null, "od-pair");
    node(p, "span", label);
    node(p, "b", value);
  }
  function button(parent, label, click) {
    const b = node(parent, "button", label);
    b.type = "button";
    b.onclick = click;
    return b;
  }
  function refresh(p) {
    origin = p;
    const id = ++ticket;
    active = 0;
    root.textContent = "Tracing trips from " + name(p) + "…";
    draw(origin, [], null);
    query(p, (answer) => {
      if (!root.isConnected || id !== ticket) return;
      data = answer;
      render();
    });
  }
  function render() {
    root.replaceChildren();
    const top = node(root, "div", null, "od-pair");
    node(top, "b", name(origin));
    button(top, "Pick origin", () => pick(refresh));
    node(root, "small", "Homes within 1.5 km · estimated weekday trips");
    const tabs = node(root, "div", null, "od-tabs");
    for (const f of [
      "Work",
      "No ride",
      "Over 45 min",
      "Car-free work",
      "Errands",
    ]) {
      const b = button(tabs, f, () => {
        filter = f;
        active = 0;
        render();
      });
      b.classList.toggle("active", f === filter);
      b.setAttribute("aria-pressed", f === filter);
    }
    const study = data[filter];
    if (!study) {
      draw(origin, [], null);
      node(
        root,
        "p",
        "No matching trips here. Try another filter or pick a new origin.",
      );
      return;
    }
    const { n, lost, rows, reasons } = study;
    pair(root, num(n) + " trips", num(lost) + " off transit");
    const bar = node(root, "div", null, "od-bar");
    node(bar, "i").style.width = 100 * (1 - lost / n) + "%";
    node(
      root,
      "small",
      "Transit " +
        Math.round(100 * (1 - lost / n)) +
        "% · orange shows missed trips",
    );
    const why = node(root, "details");
    node(why, "summary", "Main factor · " + reasons[0][0]);
    for (const [reason, total] of reasons) pair(why, reason, num(total));
    node(
      why,
      "small",
      "Missed trips by largest time or cost component when transit loses to driving. Competitive trips can still lose riders to other modes.",
    );
    const routes = node(root, "div");
    const list = node(root, "div", null, "od-list");
    function inspect(i) {
      active = i;
      const r = rows[i],
        s = r.sample;
      draw(origin, rows, r);
      routes.replaceChildren();
      [...list.children].forEach((b, j) =>
        b.classList.toggle("active", i === j),
      );
      const box = node(routes, "div", null, "od-trip");
      node(box, "b", "Sample trip to " + name(r.p));
      if (!s.legs) node(box, "div", s.reason + " · try adding a connection");
      else {
        pair(box, "Reach stop", min(s.first));
        pair(box, "Wait across all lines", min(s.wait));
        for (const leg of s.legs)
          pair(box, leg.route + " → " + name(leg.to), min(leg.minutes));
        if (s.transfer > 0) pair(box, "Walk between stops", min(s.transfer));
        pair(box, "Reach destination", min(s.last));
        pair(box, "Total · $" + s.fare.toFixed(2), min(s.minutes));
        node(
          box,
          "small",
          "Time including cost at 3 min/$ and transfer penalties",
        );
        pair(box, "Transit " + min(s.best), "Car " + min(s.car));
      }
      node(routes, "small", "Top destinations · missed / total trips");
    }
    rows.forEach((r, i) => {
      const b = button(list, null, () => inspect(i));
      node(
        b,
        "span",
        name(r.p) +
          " · " +
          (Math.hypot(r.p[0] - origin[0], r.p[1] - origin[1]) / 1000).toFixed(
            1,
          ) +
          " km",
      );
      node(b, "b", num(r.lost) + " / " + num(r.n));
    });
    inspect(active);
    node(
      root,
      "small",
      "Census commute flows grouped into 2 km cells. Each sample represents the largest missed flow in its cell. Estimates exclude same-zone trips, new growth, capacity and adoption. Errands use modeled rates.",
    );
    button(root, "Update snapshot", () => refresh(origin));
  }
  refresh(origin);
}
