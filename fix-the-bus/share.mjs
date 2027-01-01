// Share text for a finished day. Plain text with a few emoji, no link yet
// (Game Lab is private; add the public link when it moves to the site).
export const fmt = n => n >= 10000 ? (n / 1000).toFixed(0) + "k" : n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(Math.round(n));
export function shareText({day, city, state, buses, used, routes, score, baseline, stars}) {
  const gain = baseline ? Math.round((score / baseline - 1) * 100) : 0;
  const s = "★".repeat(stars) + "☆".repeat(3 - stars);
  return [
    `Fix the Bus #${day} · ${city}${state ? ", " + state : ""}`,
    `${s}  🚌 ${used}/${buses} · ${routes} route${routes === 1 ? "" : "s"}`,
    `💼 ${fmt(score)} jobs in 30 min (${gain >= 0 ? "+" : ""}${gain}% vs walking)`
  ].join("\n");
}
