// A drawn area's map files, from its GitHub release (row-area-<id>, built by
// right-of-way-areas.yml), served from the Lab so the game can read them. The
// edge cache keeps a copy, so players of the same area don't each pull from
// GitHub; a finished release does not change.
import { FILE, releaseFile } from "../../areas.mjs";

export async function onRequestGet({ params, request, waitUntil }) {
  const id = String(params.id || ""),
    name = String(params.file || "");
  if (!/^[a-z0-9]{6,32}$/.test(id) || !FILE.test(name)) return new Response("Not found", { status: 404 });
  const live = name === "progress.json";
  const cache = caches.default,
    key = new Request(new URL(request.url).toString());
  if (!live) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const res = await releaseFile(id, name, live ? 15 : 86400);
  if (!res) return new Response("Not built", { status: 404, headers: { "cache-control": "no-store" } });
  const out = new Response(res.body, {
    headers: {
      "content-type": name.endsWith(".json") ? "application/json; charset=utf-8" : "application/octet-stream",
      "cache-control": live ? "no-store" : "public, max-age=86400",
    },
  });
  if (!live) waitUntil(cache.put(key, out.clone()));
  return out;
}
