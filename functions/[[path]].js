import { isHubFallback } from "./lib/soft-404.js";

const ROBOTS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
  "x-content-type-options": "nosniff"
};

function withRobots(response) {
  const headers = new Headers(response.headers);
  if (!headers.has("x-robots-tag")) headers.set("x-robots-tag", "noindex, nofollow");
  return new Response(response.body, { status: response.status, headers });
}

async function notFound(env, origin) {
  let html = "<!doctype html><title>Not found</title><p>That page is not in the Game Lab.</p>";
  try {
    const page = await env.ASSETS.fetch(new Request(origin + "/404.html"));
    if (page.ok) html = await page.text();
  } catch { /* fall through to the short message */ }
  return new Response(html, { status: 404, headers: ROBOTS });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Not found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" }
    });
  }
  if (!env.ASSETS) return notFound(env, url.origin);
  const asset = await env.ASSETS.fetch(new Request(url.origin + url.pathname + url.search, { method: "GET", headers: request.headers }));
  if (asset.status === 404) {
    const missing = await notFound(env, url.origin);
    return request.method === "HEAD" ? new Response(null, { status: 404, headers: missing.headers }) : missing;
  }
  const type = asset.headers.get("content-type") || "";
  if (!type.includes("text/html") || url.pathname === "/" || url.pathname === "/index.html" || url.pathname === "/404.html") {
    return withRobots(asset);
  }
  const indexRes = await env.ASSETS.fetch(new Request(url.origin + "/index.html"));
  const [body, indexBody] = await Promise.all([asset.text(), indexRes.ok ? indexRes.text() : Promise.resolve("")]);
  if (isHubFallback(url.pathname, body, indexBody)) {
    const missing = await notFound(env, url.origin);
    return request.method === "HEAD" ? new Response(null, { status: 404, headers: missing.headers }) : missing;
  }
  const headers = new Headers(asset.headers);
  if (!headers.has("x-robots-tag")) headers.set("x-robots-tag", "noindex, nofollow");
  return new Response(request.method === "HEAD" ? null : body, { status: asset.status, headers });
}
