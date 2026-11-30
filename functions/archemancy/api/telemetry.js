export function onRequest({request,env}) {
 if(request.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
 if(!env.ARCHEMANCY_TELEMETRY)return new Response(null,{status:503});
 // This relay accepts submission only. Browser headers cannot select the Worker path or environment.
 const source=env.ARCHEMANCY_TELEMETRY_SOURCE;
 if(!['lab','preview','development','synthetic'].includes(source))return new Response(null,{status:503});
 const headers=new Headers();
 for(const key of ['origin','content-type','content-length'])if(request.headers.has(key))headers.set(key,request.headers.get(key));
 return env.ARCHEMANCY_TELEMETRY.fetch('https://telemetry.internal/ingest/'+source,{method:'POST',headers,body:request.body});
}
