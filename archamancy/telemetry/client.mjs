import {mountTelemetryWelcome} from './welcome.mjs';
const PREFERENCE='archemancy.telemetry.optIn';
const QUEUE='archemancy.telemetry.queue.v1';
const MAX_QUEUE_BYTES=1024*1024, MAX_QUEUE=16, MAX_AGE=7*24*3600000;
export function createTelemetry({storage,send=fetch,now=Date.now,endpoint='/archemancy/api/telemetry',schedule=setTimeout,cancel=clearTimeout}={}) {
 let sending=false,timer=null,timerDue=Infinity;
 const read=key=>{try{return storage?.getItem(key);}catch{return null;}};
 const write=(key,value)=>{try{storage?.setItem(key,value);}catch{/* gameplay continues */}};
 const enabled=()=>read(PREFERENCE)==='yes';
 const queue=()=>{try{const data=JSON.parse(read(QUEUE));return Array.isArray(data)?data.filter(entry=>entry?.payload?.id&&Number.isFinite(entry.at)&&Number.isFinite(entry.next)&&Number.isInteger(entry.tries)&&entry.at>now()-MAX_AGE).slice(-MAX_QUEUE):[];}catch{return [];}};
 const save=items=>{let raw=JSON.stringify(items);while(raw.length>MAX_QUEUE_BYTES&&items.length){items.shift();raw=JSON.stringify(items);}write(QUEUE,raw);};
 function nextAttempt(){
  if(!enabled())return;
  const next=Math.min(...queue().map(entry=>entry.next));
  if(next>=timerDue)return;
  if(timer!==null)cancel(timer);
  timerDue=next;
  timer=schedule(()=>{timer=null;timerDue=Infinity;void flush();},Math.max(0,next-now()));
 }
 async function flush(){
  if(!enabled()||sending)return;
  sending=true;
  try{
   while(enabled()){
    const entry=queue().find(item=>item.next<=now());
    if(!entry)break;
    let result;
    try{result=await send(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(entry.payload),signal:AbortSignal.timeout(12000)});}catch{/* retry offline */}
    if(!enabled())break;
    const list=queue().filter(item=>item.payload.id!==entry.payload.id);
    if(!result?.ok&&(!result||result.status>=500||[408,429].includes(result.status))){
     entry.tries++;
     entry.next=now()+Math.min(3600000,2000*2**Math.min(11,entry.tries));
     list.push(entry);
    }
    save(list);
   }
  }finally{sending=false;nextAttempt();}
 }
 const client={enabled,flush,
  setEnabled(value){
   write(PREFERENCE,value?'yes':'no');
   if(value){void flush();return;}
   write(QUEUE,'[]');if(timer!==null)cancel(timer);timer=null;timerDue=Infinity;
  },
  record(id,outcome,report){
   if(!enabled()||!id||report.wave<1||report.mode==='sandbox')return;
   const items=queue();if(items.some(item=>item.payload.id===id))return;
   items.push({at:now(),next:now(),tries:0,payload:{id,outcome,report}});save(items.slice(-MAX_QUEUE));nextAttempt();
  }
 };
 // Run after synchronous game boot, so the settings control is initialized first.
 if(storage&&globalThis.document&&typeof globalThis.queueMicrotask==='function')queueMicrotask(()=>{
  try{mountTelemetryWelcome({doc:globalThis.document,orientation:globalThis.matchMedia?.('(orientation: portrait)'),hasChoice:()=>['yes','no'].includes(read(PREFERENCE)),setEnabled:client.setEnabled,enabled});}catch{/* Consent UI must not interrupt gameplay. */}
 });
 return client;
}
