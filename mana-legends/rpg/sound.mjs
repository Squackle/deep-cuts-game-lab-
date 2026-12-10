// Original synthesized sound and motifs, with no streamed audio.
const parts={
  crossing:{tempo:108,minor:false,roots:[45,48,43,50],melody:[69,72,74,76,74,72,69,67,64,67,72,74,72,67,69,64]},
  boss:{tempo:137,minor:true,roots:[40,40,39,34],melody:[64,67,71,64,68,71,74,71,63,67,70,63,65,70,72,70]},
  gate:{tempo:76,minor:true,roots:[43,46,41,48],melody:[67,70,74,79,74,70,67,65,65,69,72,77,72,69,67,70]},
};
const cues={
  steel:[145,75],light:[420,660,920],frost:[810,1040,590],fire:[120,190,75],shade:[177,120,58],
  nature:[310,390,520],storm:[512,837,122],time:[650,845,1120],heal:[456,570,750],
  defeat:[330,261,196],victory:[392,494,587,784],warning:[104,143,100],reveal:[545,688,830,1090],
};
const noteFrequency=note=>440*2**((note-69)/12);
export function makeSound(){
  let context=null,playing=null,timer=null,step=0,enabled=false;
  function init(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return null;
    context ||=new Audio();
    if(context.state==='suspended')context.resume().catch(()=>{});
    return context;
  }
  function tone(freq,at,duration,volume,type='sine'){
    if(!context||context.state!=='running')return;
    const osc=context.createOscillator(),gain=context.createGain();
    osc.type=type;osc.frequency.setValueAtTime(freq,at);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(volume,at+.025);
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
    osc.connect(gain);gain.connect(context.destination);
    osc.start(at);osc.stop(at+duration+.035);
  }
  function music(){
    if(!enabled||!playing||!context)return;
    const p=parts[playing]||parts.crossing;
    const beat=60/p.tempo/2, at=context.currentTime+.02;
    const root=p.roots[Math.floor(step/8)%p.roots.length];
    if(step%8===0){
      for(const offset of [0,p.minor?3:4,7])tone(noteFrequency(root+offset),at,beat*6,.035,'sine');
      tone(noteFrequency(root-12),at,beat*2,.03,'triangle');
    }
    if(step%4!==3)tone(noteFrequency(p.melody[step%p.melody.length]),at,beat*1.4,.016,playing==='boss'?'triangle':'sine');
    if(step%4===2&&playing==='boss')tone(54,at,.15,.024,'triangle');
    step++;
    timer=setTimeout(music,beat*1000);
  }
  function play(key){
    if(!enabled||!init()||!cues[key])return;
    const at=context.currentTime+.02;
    cues[key].forEach((f,i)=>tone(f,at+i*(key==='victory'?.115:.048),key==='victory'?.49:.25,
      .055/(1+i*.18),key==='steel'||key==='storm'?'triangle':'sine'));
  }
  function change(track){
    if(playing===track)return;
    playing=track;step=0;clearTimeout(timer);
    if(enabled&&playing)music();
  }
  function setEnabled(value){
    enabled=value;
    clearTimeout(timer);
    if(enabled&&init()&&playing)music();
  }
  return {play,change,setEnabled,unlock:()=>enabled&&init()};
}
