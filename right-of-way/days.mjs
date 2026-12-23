// Days for the daily map, in Central time. No imports, so the score service
// can use these without loading the game.
// Map #1 is December 21 2026.
const epoch = Date.UTC(2026, 11, 21);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (d) => DAY.test(d || "");

// ?daily opens today's map, in its own save slot.
export const dailyOn = (search = "") =>
  new URLSearchParams(search).has("daily");

// Modes have their own address flag. With none, ?play opens your own city;
// with no flag at all the page opens on the main menu (menu.mjs).
const modes = ["sandbox", "daily", "watch", "real"];
// An address once its mode flags changed: your city gets ?play, a mode drops it.
export function settle(url) {
  if (modes.some((k) => url.searchParams.has(k))) url.searchParams.delete("play");
  else url.searchParams.set("play", "");
  return (
    url.pathname +
    url.search.replace(/(sandbox|daily|watch|play)=(&|$)/g, "$1$2") +
    url.hash
  );
}
// Whether this address opens the main menu: no mode, no ?play, no ?saves and
// no shared network (#net=).
export function wantsMenu(search = "", hash = "") {
  const p = new URLSearchParams(search);
  return (
    ![...modes, "play", "saves"].some((k) => p.has(k)) && !/^#net=/.test(hash)
  );
}

// The same page in another mode (city, sandbox, daily or watch), keeping other flags.
export function modeUrl(href, mode = "") {
  const url = new URL(href);
  url.searchParams.delete("sandbox");
  url.searchParams.delete("daily");
  url.searchParams.delete("watch");
  url.searchParams.delete("real");
  if (mode) {
    const [name, value = ""] = mode.split("=");
    url.searchParams.set(name, value);
  }
  return settle(url);
}

// Today's date in Central time, as YYYY-MM-DD.
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export const number = (day) =>
  isDay(day)
    ? Math.floor((Date.parse(day + "T00:00:00Z") - epoch) / 86400000) + 1
    : 0;
export const dayOf = (n) =>
  new Date(epoch + (n - 1) * 86400000).toISOString().slice(0, 10);
export const shift = (day, n) =>
  new Date(Date.parse(day + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);

// Milliseconds until the next map (midnight Central).
export function untilNext(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      hourCycle: "h23",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(now)
      .map((x) => [x.type, +x.value]),
  );
  const gone = ((p.hour * 60 + p.minute) * 60 + p.second) * 1000;
  return Math.max(0, 86400000 - gone - now.getMilliseconds());
}
export const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
};

