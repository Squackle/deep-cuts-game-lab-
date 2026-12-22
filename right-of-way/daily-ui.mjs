// Daily map on the page: the card on the map (number, town, months left and
// what the agency is worth now) and the results sheet at the end (score,
// results on this device, the day's board when scores are set up, share text
// and the time to the next map). DOM only, no HTML strings for text.
import {
  clock,
  compact,
  left,
  millions,
  playerId,
  readStats,
  recordResult,
  shareText,
  summarize,
  untilNext,
} from "./daily.mjs";

const node = (tag, cls = "", text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = String(text);
  return e;
};
const store = () => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};
const api = "/api/right-of-way/daily";

export function createDaily({ s, $, onCity, onAgain }) {
  const d = s.daily;
  // Card on the map: 📅 #n Town · months left · value now.
  function card(score) {
    const el = $("daily");
    el.hidden = false;
    el.replaceChildren();
    const chip = (text, sub, title) => {
      const c = node("span");
      c.title = title;
      c.append(node("b", "", text));
      if (sub) c.append(node("small", "", sub));
      return c;
    };
    const months = left(s);
    el.append(
      chip("#" + d.n, d.place, "Daily map #" + d.n + (d.practice ? " · practice, not scored" : "")),
      chip(months ? months + "" : "✓", months ? "mo" : "", months ? "Months left of 120" : "Finished"),
      chip(millions(score), d.done ? "final" : "", "Value: cash − debt + property"),
    );
    const go = node("button", d.done ? "primary" : "", d.done ? "Results" : "×");
    go.title = go.ariaLabel = d.done ? "Results" : "Back to my city";
    go.onclick = d.done ? () => show() : onCity;
    el.append(go);
  }

  // The end: record the result once, send it when scores are set up, show it.
  async function finish(score, r) {
    if (d.done) return show();
    d.done = { score, rides: Math.round(r.rides), lines: s.lines.length };
    if (!d.practice) {
      recordResult(store(), d.day, d.done);
      d.board = await send(d.done);
    }
    show();
  }

  async function send(done) {
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day: d.day,
          player: playerId(store()),
          score: done.score,
          rides: done.rides,
          lines: done.lines,
        }),
      });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }
  async function fetchBoard() {
    try {
      const res = await fetch(
        api + "?day=" + d.day + "&player=" + playerId(store()),
      );
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  let open = null;
  async function show() {
    open?.close();
    const done = d.done;
    if (!done) return;
    const box = (open = node("dialog", "daily-sheet"));
    box.setAttribute("aria-label", "Daily map results");
    const close = node("button", "x", "×");
    close.setAttribute("aria-label", "Close");
    close.onclick = () => box.close();
    box.addEventListener("close", () => {
      box.remove();
      if (open === box) open = null;
    });
    box.addEventListener("click", (e) => e.target === box && box.close());
    const gain = done.score - d.start;
    const top = node("div", "score" + (gain > 0 ? " up" : ""));
    top.append(
      node("small", "", "#" + d.n + " · " + d.place + (d.practice ? " · practice" : "")),
      node("strong", "", millions(done.score)),
      node("em", "", (gain >= 0 ? "+" : "") + millions(gain)),
    );
    const facts = node("div", "facts");
    for (const [v, label] of [
      [compact(done.rides), "rides"],
      [done.lines, done.lines === 1 ? "line" : "lines"],
      [millions(d.start), "start"],
    ]) {
      const f = node("span");
      f.append(node("b", "", v), node("small", "", label));
      facts.append(f);
    }
    const sum = summarize(readStats(store()), d.day);
    const mine = node("div", "facts mine");
    for (const [v, label] of [
      [sum.played, "played"],
      [sum.best == null ? "—" : millions(sum.best), "best"],
      ["🔥 " + sum.streak, "streak"],
    ]) {
      const f = node("span");
      f.append(node("b", "", v), node("small", "", label));
      mine.append(f);
    }
    const list = node("ol", "board");
    list.hidden = true;
    const said = node("p", "said");
    said.setAttribute("role", "status");
    const share = node("button", "primary", "Share");
    share.onclick = async () => {
      const text = shareText({
        n: d.n,
        place: d.place,
        start: d.start,
        score: done.score,
        rides: done.rides,
        lines: done.lines,
        host: location.host,
      });
      if (navigator.share && matchMedia("(pointer: coarse)").matches)
        try {
          await navigator.share({ text });
          return;
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      try {
        await navigator.clipboard.writeText(text);
        said.textContent = "Copied";
      } catch {
        prompt("Copy this", text);
      }
    };
    const next = node("p", "next");
    const t = node("b");
    next.append("Next map ", t);
    const tick = () => (t.textContent = clock(untilNext()));
    tick();
    const timer = setInterval(tick, 1000);
    box.addEventListener("close", () => clearInterval(timer));
    const row = node("div", "modes-row");
    const city = node("button", "", "My city");
    city.onclick = onCity;
    const again = node("button", "", "Play again");
    again.title = "Today's map from the start · not scored";
    again.onclick = onAgain;
    row.append(share, again, city);
    box.append(close, top, facts, mine, list, row, said, next);
    document.body.append(box);
    box.showModal();
    // The day's board, when scores are set up.
    const b = d.board || (d.practice ? null : await fetchBoard());
    if (!b?.top?.length || !box.isConnected) return;
    d.board = b;
    for (const r of b.top) {
      const li = node("li", r.you ? "you" : "");
      li.append(
        node("span", "", r.rank),
        node("span", "", r.you ? "You" : r.name),
        node("b", "", millions(r.score)),
      );
      list.append(li);
    }
    if (b.you && !b.top.some((r) => r.you)) {
      const li = node("li", "you");
      li.append(node("span", "", b.you.rank), node("span", "", "You"), node("b", "", millions(b.you.score)));
      list.append(li);
    }
    list.hidden = false;
    list.title = b.total + (b.total === 1 ? " player" : " players") + " today";
  }

  return { card, finish, show };
}
