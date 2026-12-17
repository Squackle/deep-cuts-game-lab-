import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {bindFullscreen,canFullscreen} from "../fullscreen.mjs";

function fakeDoc({enabled=true,webkit=false}={}){
 const listeners={},calls=[];
 const el={};
 const d={documentElement:el,fullscreenElement:null,webkitFullscreenElement:null,
  addEventListener:(t,f)=>{(listeners[t]||=[]).push(f);},fire:t=>(listeners[t]||[]).forEach(f=>f()),calls};
 if(webkit){d.webkitFullscreenEnabled=enabled;el.webkitRequestFullscreen=()=>{calls.push("enter");d.webkitFullscreenElement=el;d.fire("webkitfullscreenchange");};d.webkitExitFullscreen=()=>{calls.push("exit");d.webkitFullscreenElement=null;d.fire("webkitfullscreenchange");};}
 else{d.fullscreenEnabled=enabled;el.requestFullscreen=()=>{calls.push("enter");d.fullscreenElement=el;d.fire("fullscreenchange");return Promise.resolve();};d.exitFullscreen=()=>{calls.push("exit");d.fullscreenElement=null;d.fire("fullscreenchange");return Promise.resolve();};}
 return d;
}
function fakeButton(){const b={hidden:true,innerHTML:"",title:"",attrs:{},handlers:[],setAttribute(k,v){this.attrs[k]=v;},addEventListener(t,f){this.handlers.push(f);},click(){this.handlers.forEach(f=>f());}};return b;}

test("full screen buttons stay hidden where the page can't go full screen (iPhone Safari, frames without allow)",()=>{
 const d={documentElement:{},addEventListener(){}};
 assert.equal(canFullscreen(d),false);
 const b=fakeButton();
 assert.equal(bindFullscreen([b],d),false);
 assert.equal(b.hidden,true);
 assert.equal(canFullscreen(fakeDoc({enabled:false})),false);
});

for(const webkit of [false,true])test("full screen button toggles and relabels"+(webkit?" (webkit prefix)":""),()=>{
 const d=fakeDoc({webkit}),hud=fakeButton(),title=fakeButton();
 assert.equal(bindFullscreen([hud,title,null],d),true);
 assert.equal(hud.hidden,false);assert.equal(hud.attrs["aria-label"],"Full screen");
 hud.click();
 assert.deepEqual(d.calls,["enter"]);
 assert.equal(title.attrs["aria-label"],"Exit full screen","every button follows the page");
 title.click();
 assert.deepEqual(d.calls,["enter","exit"]);
 assert.equal(hud.attrs["aria-label"],"Full screen");
});

test("the page has a HUD button and a title-screen button, wired in main.mjs",()=>{
 const html=readFileSync(new URL("../../archemancy/index.html",import.meta.url),"utf8");
 const main=readFileSync(new URL("../main.mjs",import.meta.url),"utf8");
 assert.match(html,/<div class="top-right">.*id="fullscreenHud".*id="menuOpen"/s);
 assert.match(html,/id="fullscreenTitle"/);
 assert.match(html,/\/archamancy\/fullscreen\.css/);
 assert.match(main,/bindFullscreen\(\[\$\("fullscreenHud"\),\$\("fullscreenTitle"\)\]\)/);
});
