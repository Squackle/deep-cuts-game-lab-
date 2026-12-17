// GRAFTBOUND full screen toggle (loaded beside the game bundle, outside src/ so the bundle is unchanged). Uses the browser's Fullscreen API on the whole page. Where the
// page can't go full screen (iPhone Safari, or a frame that doesn't allow it) the
// buttons stay hidden: the page already fills the screen there.
const ICON={
 enter:'<svg class="ic fs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5V4h5.5M14.5 4H20v5.5M20 14.5V20h-5.5M9.5 20H4v-5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 exit:'<svg class="ic fs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4v5.5H4M20 9.5h-5.5V4M14.5 20v-5.5H20M4 14.5h5.5V20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
export function canFullscreen(d=document){const el=d.documentElement;return !!((d.fullscreenEnabled||d.webkitFullscreenEnabled)&&(el.requestFullscreen||el.webkitRequestFullscreen));}
export function isFullscreen(d=document){return !!(d.fullscreenElement||d.webkitFullscreenElement);}
export function toggleFullscreen(d=document){
 try{
  const el=d.documentElement;
  const p=isFullscreen(d)?(d.exitFullscreen||d.webkitExitFullscreen).call(d):(el.requestFullscreen||el.webkitRequestFullscreen).call(el,{navigationUI:"hide"});
  if(p&&p.catch)p.catch(()=>{});
 }catch{}
}
// Wires every button given: hidden where full screen isn't available, otherwise the
// icon and label follow the page in and out of full screen (Esc included).
export function bindFullscreen(buttons,d=document){
 const list=buttons.filter(Boolean);
 if(!canFullscreen(d)){for(const b of list)b.hidden=true;return false;}
 const paint=()=>{const on=isFullscreen(d),name=on?"Exit full screen":"Full screen";for(const b of list){b.hidden=false;b.innerHTML=on?ICON.exit:ICON.enter;b.setAttribute("aria-label",name);b.title=name;}};
 for(const b of list)b.addEventListener("click",e=>{toggleFullscreen(d);if(e&&e.detail>0)b.blur?.();});
 d.addEventListener("fullscreenchange",paint);d.addEventListener("webkitfullscreenchange",paint);
 paint();
 return true;
}

if(typeof document!=="undefined")bindFullscreen([document.getElementById("btn-fullscreen")]);
