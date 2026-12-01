// Reference adapter for the future website integration. Mount this file only at the
// gameplay telemetry submission route after the separate production promotion.
export function onRequest({request,env}) {
 if(request.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
 if(!env.ARCHEMANCY_TELEMETRY)return new Response(null,{status:503});
 const headers=new Headers();
 for(const key of ['origin','content-type','content-length'])if(request.headers.has(key))headers.set(key,request.headers.get(key));
 return env.ARCHEMANCY_TELEMETRY.fetch('https://telemetry.internal/ingest/production',{method:'POST',headers,body:request.body});
}
