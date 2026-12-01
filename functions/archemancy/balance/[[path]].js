export function onRequest({request,env}) {
 if(!env.ARCHEMANCY_TELEMETRY||env.ARCHEMANCY_TELEMETRY_SOURCE!=='lab')return new Response(null,{status:404,headers:{'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store'}});
 const url=new URL(request.url);
 if(url.pathname==='/archemancy/balance')return Response.redirect(new URL(url.pathname+'/',url.origin),308);
 // The private Worker verifies Access signatures and the owner allowlist on every UI, data and export request.
 const headers=new Headers();
 for(const key of ['cf-access-jwt-assertion','authorization','origin','content-type','content-length'])if(request.headers.has(key))headers.set(key,request.headers.get(key));
 return env.ARCHEMANCY_TELEMETRY.fetch('https://telemetry.internal'+url.pathname+url.search,{method:request.method,headers,body:request.body});
}
