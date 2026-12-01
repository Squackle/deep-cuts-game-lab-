/** True when Pages' single-page-application setting served the hub document for some other URL. */
export function isHubFallback(pathname, body, indexBody) {
  if (pathname === "/" || pathname === "/index.html") return false;
  return typeof body === "string" && body.length > 0 && body === indexBody;
}
