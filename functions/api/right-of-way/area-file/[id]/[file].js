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
  // A map can be built again under the same id (a rebuilt rail region or a
  // fixed builder): its index files are kept a minute, and the game asks for
  // every other file with ?v= set to the build's stamp, so an old copy is
  // never mixed with new ones.
  const index = /^(area|manifest|cut-index)\.json$/.test(name),
    v = (new URL(request.url).searchParams.get("v") || "").replace(/[^\w.-]/g, "").slice(0, 40);
  const cache = caches.default,
    key = new Request(new URL(request.url).toString());
  if (!live && !index) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  // Index files are asked of GitHub under the current minute, so a copy cached
  // before a rebuild (stored for a day) isn't served again.
  const res = await releaseFile(id, name, live ? 15 : index ? 60 : 86400, fetch, index ? "m" + Math.floor(Date.now() / 60000) : v);
  if (!res) return new Response("Not built", { status: 404, headers: { "cache-control": "no-store" } });
  const out = new Response(res.body, {
    headers: {
      "content-type": name.endsWith(".json") ? "application/json; charset=utf-8" : "application/octet-stream",
      "cache-control": live ? "no-store" : index ? "public, max-age=60" : "public, max-age=86400",
    },
  });
  if (!live && !index) waitUntil(cache.put(key, out.clone()));
  return out;
}
