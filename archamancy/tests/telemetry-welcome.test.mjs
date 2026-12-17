import assert from 'node:assert/strict';
import test from 'node:test';
import {mountTelemetryWelcome} from '../telemetry/welcome.mjs';
import {createTelemetry} from '../telemetry/client.mjs';

function fixture(values=new Map()){
 const sent=[];
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const client=createTelemetry({storage,send:async(...args)=>{sent.push(args);return {ok:true}}});
 const elements=new Map();
 function node(tag){
  return {tag,children:[],events:new Map(),attributes:new Map(),hidden:false,checked:false,open:false,
   append(...items){this.children.push(...items);for(const item of items)if(item.id)elements.set(item.id,item);},
   setAttribute(k,v){this.attributes.set(k,v);},
   addEventListener(k,fn){this.events.set(k,fn);},
   showModal(){this.open=true;},
   close(){this.open=false;},
   remove(){elements.delete(this.id);},
   click(){this.events.get('click')?.();}
  };
 }
 const checkbox=node('input'),title=node('section');elements.set('balanceTelemetry',checkbox);elements.set('titleScreen',title);
 const doc={body:node('body'),getElementById:id=>elements.get(id),createElement:node,querySelector:()=>[...elements.values()].find(n=>n.tag==='dialog'&&n.open)};
 const key='archemancy.telemetry.optIn';
 const opts={doc,orientation:null,setEnabled:client.setEnabled,enabled:client.enabled};
 const modal=()=>elements.get('balanceWelcome');
 const buttons=()=>modal().children.find(n=>n.className==='balance-welcome-actions').children;
 return {storage,client,sent,checkbox,opts,modal,buttons,key,title,values};
}

test('first visit offers an explicit choice and acceptance updates the existing preference',()=>{
 const f=fixture();mountTelemetryWelcome(f.opts);
 assert.equal(f.modal().open,true);
 assert.equal(f.client.enabled(),false);
 assert.equal(f.storage.getItem(f.key),null);
 assert.equal(f.buttons()[1].autofocus,true);
 assert.equal(f.sent.length,0);
 f.buttons()[0].click();
 assert.equal(f.storage.getItem(f.key),'yes');
 assert.equal(f.checkbox.checked,true);
 assert.equal(f.sent.length,0);
 mountTelemetryWelcome(f.opts);assert.equal(f.modal(),undefined);
 f.client.setEnabled(false);assert.equal(f.client.enabled(),false);
});

test('decline and Escape dismiss for this launch, and prompt again next launch',()=>{
 for(const escape of [false,true]){
  const f=fixture();mountTelemetryWelcome(f.opts);
  if(escape)f.modal().events.get('cancel')({preventDefault(){}});else f.buttons()[1].click();
  assert.equal(f.storage.getItem(f.key),'no');
  assert.equal(f.checkbox.checked,false);
  assert.equal(f.sent.length,0);
  mountTelemetryWelcome(f.opts);assert.equal(f.modal(),undefined);
  const next=fixture(f.values);mountTelemetryWelcome(next.opts);assert.equal(next.modal().open,true);
 }
});

test('first-visit invitation waits for landscape and does not interrupt a battle',()=>{
 const f=fixture();let listener;
 const orientation={matches:true,addEventListener:(_event,fn)=>listener=fn,removeEventListener:()=>{listener=null;}};
 mountTelemetryWelcome({...f.opts,orientation});assert.equal(f.modal(),undefined);
 orientation.matches=false;listener();assert.equal(f.modal().open,true);assert.equal(listener,null);
 const active=fixture();active.title.hidden=true;mountTelemetryWelcome(active.opts);assert.equal(active.modal(),undefined);
});

test('enabled players are not prompted on a new launch; disabled players are',()=>{
 const f=fixture(new Map([['archemancy.telemetry.optIn','yes']]));mountTelemetryWelcome(f.opts);assert.equal(f.modal(),undefined);
 const disabled=fixture(new Map([['archemancy.telemetry.optIn','no']]));mountTelemetryWelcome(disabled.opts);assert.equal(disabled.modal().open,true);
});
