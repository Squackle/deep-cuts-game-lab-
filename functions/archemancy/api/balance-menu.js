// This signal lets the Lab link to Access before an owner has signed in.
export function onRequest({request,env}) {
 const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'};
 if(env.ARCHEMANCY_TELEMETRY_SOURCE&&env.ARCHEMANCY_TELEMETRY_SOURCE!=='lab')return new Response(null,{status:404,headers});
 if(request.method!=='GET')return new Response(null,{status:405,headers:{...headers,Allow:'GET'}});
 const available=env.ARCHEMANCY_TELEMETRY_SOURCE==='lab'&&env.ARCHEMANCY_TELEMETRY;
 return new Response(null,{status:available?204:200,headers});
}
