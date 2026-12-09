import test from 'node:test';
import assert from 'node:assert/strict';
import {createTelemetry} from '../telemetry/client.mjs';
function setup(send,values=new Map()){
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const client=createTelemetry({storage,send,now:()=>100000,schedule:()=>1,cancel:()=>{},doc:null});
 return {client,values};
}
const id='00000000-0000-4000-8000-000000000001';
const report={game:'ARCHEMANCY',wave:3,mode:'campaign',phase:'lost'};
test('rejected reports stay queued until explicitly retried and acknowledged',async()=>{
 let accepted=false,calls=0;
 const {client,values}=setup(async()=>{calls++;return accepted?{ok:true,json:async()=>({accepted:true})}:{ok:false,status:400};});
 client.setEnabled(true);client.record(id,'defeat',report);await client.flush();
 assert.equal(client.status().blocked,1);assert.equal(client.status().last.state,'rejected');
 assert.match(values.get('archemancy.telemetry.queue.v1'),new RegExp(id));
 await client.flush();assert.equal(calls,1);
 accepted=true;await client.retry();
 assert.equal(client.status().last.state,'sent');assert.equal(client.status().blocked,0);
 assert.equal(values.get('archemancy.telemetry.queue.v1'),'[]');
});
test('HTTP 200 without a positive acknowledgement does not delete the report',async()=>{
 const {client}=setup(async()=>({ok:true,status:200,json:async()=>({error:'not an acknowledgement'})}));
 client.setEnabled(true);client.record(id,'defeat',report);await client.flush();
 assert.equal(client.status().waiting,1);assert.equal(client.status().last.state,'queued');
});
test('declining sharing clears pending reports and sends nothing',async()=>{
 let calls=0;const {client,values}=setup(async()=>{calls++;return {ok:true,accepted:true}});
 client.setEnabled(true);client.record(id,'defeat',report);client.setEnabled(false);await client.flush();
 assert.equal(calls,0);assert.equal(client.enabled(),false);assert.equal(values.get('archemancy.telemetry.queue.v1'),'[]');
});
