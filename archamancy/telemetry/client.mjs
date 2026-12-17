import {mountTelemetryWelcome} from './welcome.mjs';
import {mountTelemetryStatus} from './delivery-status.mjs';
const PREFERENCE='archemancy.telemetry.optIn';
const QUEUE='archemancy.telemetry.queue.v1';
const MAX_QUEUE_BYTES=1024*1024, MAX_QUEUE=16, MAX_AGE=7*24*3600000;
const RETRY_MAX=3600000;
export function createTelemetry({storage,send=fetch,now=Date.now,endpoint='/archemancy/api/telemetry',schedule=setTimeout,cancel=clearTimeout,doc=globalThis.document}={}) {
 let sending=null,timer=null,timerDue=Infinity,memory=null,last=null,epoch=0,storageWarning=false,locallyDisabled=false;
 const listeners=new Set();
 const read=key=>{try{return storage?.getItem(key);}catch{return null;}};
 const write=(key,value)=>{try{storage?.setItem(key,value);return storage?.getItem(key)===value;}catch{return false;}};
 const enabled=()=>!locallyDisabled&&read(PREFERENCE)==='yes';
 const queue=()=>{try{const data=memory??JSON.parse(read(QUEUE));return Array.isArray(data)?data.filter(entry=>entry?.payload?.id&&Number.isFinite(entry.at)&&Number.isFinite(entry.next)&&Number.isInteger(entry.tries)&&entry.at>now()-MAX_AGE).slice(-MAX_QUEUE):[];}catch{return [];}};
 function status(){
  const items=queue(),waiting=items.filter(e=>!e.blocked).length,blocked=items.length-waiting;
  return {enabled:enabled(),waiting,blocked,storageWarning,last:last?{...last}:null};
 }
 function publish(){const state=status();for(const listener of listeners)try{listener(state);}catch{/* presentation is optional */}}
 function mark(id,state,http){if(!last||last.id===id)last={id,state,...(http?{http}:{})};}
 function save(items){
  items=items.slice(-MAX_QUEUE);let raw=JSON.stringify(items);
  while(raw.length>MAX_QUEUE_BYTES&&items.length){const removed=items.shift();mark(removed.payload.id,'queue-full');raw=JSON.stringify(items);}
  if(write(QUEUE,raw)){memory=null;storageWarning=false;}
  else{memory=items;storageWarning=true;}
  publish();
 }
 function clearTimer(){if(timer!==null)cancel(timer);timer=null;timerDue=Infinity;}
 function nextAttempt(){
  if(!enabled())return clearTimer();
  const next=Math.min(...queue().filter(entry=>!entry.blocked).map(entry=>entry.next));
  if(next===Infinity)return clearTimer();
  if(next>=timerDue)return;
  clearTimer();timerDue=next;
  timer=schedule(()=>{timer=null;timerDue=Infinity;void flush();},Math.max(0,next-now()));
 }
 function flush(){
  if(sending)return sending;
  if(!enabled())return Promise.resolve();
  const activeEpoch=epoch;
  sending=Promise.resolve().then(async()=>{
   while(enabled()&&activeEpoch===epoch){
    const entry=queue().find(item=>!item.blocked&&item.next<=now());
    if(!entry)break;
    let result,accepted=false;
    const body=JSON.stringify(entry.payload);
    try{
     result=await send(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,
      redirect:'error',keepalive:body.length<=60000&&new TextEncoder().encode(body).length<=60000,signal:AbortSignal.timeout(12000)});
     // fetch always supplies json(); injected transports may return a normalized acknowledgement.
     if(result?.ok)accepted=typeof result.json==='function'?(await result.json())?.accepted===true:result.accepted!==false;
    }catch{/* retry offline, non-JSON responses and interrupted requests */}
    if(!enabled()||activeEpoch!==epoch)break;
    const list=queue().filter(item=>item.payload.id!==entry.payload.id);
    if(accepted){mark(entry.payload.id,'sent');}
    else{
     entry.tries++;
     const http=result?.status;
     entry.next=now()+Math.min(RETRY_MAX,2000*2**Math.min(11,entry.tries));
     // Configuration/authentication outages and transient errors retry. Keep rejected data
     // for manual retry instead of deleting it or hammering an invalid endpoint.
     entry.blocked=Number.isInteger(http)&&http>=400&&http<500&&![401,403,404,408,409,425,429].includes(http);
     if(entry.blocked){entry.http=http;mark(entry.payload.id,'rejected',http);}
     else{delete entry.http;mark(entry.payload.id,'queued',http);}
     list.push(entry);
    }
    save(list);
   }
  }).finally(()=>{sending=null;nextAttempt();publish();});
  return sending;
 }
 const client={enabled,flush,status,
  subscribe(listener){listeners.add(listener);listener(status());return ()=>listeners.delete(listener);},
  clearRunStatus(){last=null;publish();},
  retry(){
   if(!enabled())return Promise.resolve();
   const items=queue().map(entry=>({...entry,blocked:false,next:now()}));
   if(last&&items.some(entry=>entry.payload.id===last.id))mark(last.id,'queued');
   save(items);clearTimer();return flush();
  },
  setEnabled(value){
   epoch++;locallyDisabled=!value;const saved=write(PREFERENCE,value?'yes':'no');
   if(!saved)storageWarning=true;
   if(value){publish();void flush();return;}
   if(!saved)try{storage?.removeItem(PREFERENCE);}catch{/* stay disabled in memory */}
   memory=[];write(QUEUE,'[]');last=null;clearTimer();publish();
  },
  record(id,outcome,report){
   if(!enabled()||report?.mode==='sandbox'||report?.wave<1)return false;
   if(!id||!report){last={id:null,state:'not-captured'};publish();return false;}
   const items=queue();
   const existing=items.find(item=>item.payload.id===id);
   if(existing){last={id,state:existing.blocked?'rejected':'queued',http:existing.http};publish();return true;}
   if(last?.id===id&&last.state==='sent')return true;
   // Copy just the engine report; never transmit manual-export browser metadata.
   const {client:ignored,...safeReport}=report;
   const payload={id,outcome,report:safeReport};
   last={id,state:'queued'};
   items.push({at:now(),next:now(),tries:0,payload});
   save(items);nextAttempt();return true;
  }
 };
 // Mount after synchronous game boot; never fail gameplay because of a status control.
 if(doc&&typeof globalThis.queueMicrotask==='function')queueMicrotask(()=>{
  try{mountTelemetryStatus({doc,client});}catch{/* optional */}
  try{mountTelemetryWelcome({doc,orientation:globalThis.matchMedia?.('(orientation: portrait)'),setEnabled:client.setEnabled,enabled});}catch{/* consent UI is optional */}
 });
 if(doc&&typeof doc.addEventListener==='function'){
  doc.addEventListener('visibilitychange',()=>{if(enabled())void flush();});
  globalThis.addEventListener?.('pagehide',()=>{if(enabled())void flush();});
 }
 return client;
}
