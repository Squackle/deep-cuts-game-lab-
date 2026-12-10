import * as THREE from '../vendor/three.mjs';
import { Kit, prim, instantiate, disposeRig } from '../src/models3d.mjs';
import { ELEMENTS, HEROES } from './data.mjs';
import { modelFor } from './models.mjs';

const {box,cyl,rock,gem,cone,ring}=prim;
const xyz=(x,y,z)=>new THREE.Vector3(x,y,z);
const TAU=Math.PI*2;
const SHADOW='#151d22';
const FIELDS={
  crossing:{top:'#706d56',floor:'#454a3e',trim:'#b4a17c',light:'#fff0cf',sky:'#d5dce9',fog:'#61726b',flame:'#ffbd72'},
  fen:{top:'#526367',floor:'#314643',trim:'#819b92',light:'#c5f0df',sky:'#aacbd5',fog:'#4d7771',flame:'#b7ffd3'},
  storm:{top:'#5d6277',floor:'#3c4556',trim:'#8c98b3',light:'#b9d8ff',sky:'#97a9c5',fog:'#617691',flame:'#b8caff'},
  rift:{top:'#695364',floor:'#403848',trim:'#a38789',light:'#ffd1a2',sky:'#b0a0d7',fog:'#5c4e70',flame:'#fc8eb0'},
};
function set(g,x,y,z){if(g)g.rotation.set(x,y,z);}
function environment(theme,boss){
  const k=new Kit(.744);
  k.bone('earth',null);
  const add=(g,c,p,r,s,glow)=>k.part('earth',g,c,{p,r,s,glow,shade:.24});
  add(cyl(12.55,12.75,.36,28),theme.floor,[0,-.2,1.22],undefined,[1,1,.68]);
  add(cyl(12.5,12.55,.15,28),theme.top,[0,-.056,1.22],undefined,[1,1,.68]);
  // Staggered flagstones with an old radial inlay in the center.
  for(let row=-6;row<=8;row++)for(let i=-12;i<=12;i++){
    const x=i*.94+(row%2? .45:0),z=row*.98+.11;
    if(x*x/151+(z-1.22)**2/65>1||x*x+z*z<3.7)continue;
    const jitter=k.rand();
    add(box(.9,.047,.91),jitter>.56?theme.top:theme.floor,[x,.032+jitter*.008,z],[0,(jitter-.5)*.1,0]);
  }
  for(let i=0;i<32;i++){
    const a=i*TAU/32;
    add(box(.27,.015,.052),theme.trim,[Math.cos(a)*1.92,.034,Math.sin(a)*1.92],[0,-a-Math.PI/2,0]);
    if(i%4===0)add(gem(.105),theme.trim,[Math.cos(a)*2.13,.034,Math.sin(a)*2.13],[0,a,0],[1,.13,1]);
  }
  add(ring(1.54,.024,52),theme.trim,[0,.032,0],[Math.PI/2,0,0],[1,1,.34]);
  add(ring(.58,.019,16),theme.trim,[0,.034,0],[Math.PI/2,0,0],[1,1,.22]);
  for(const side of [-1,1]){
    for(const z of [-3.6,-.55,2.8]){
      const x=side*(Math.abs(z)<1?8.08:7.53);
      const tall=z<-1?2.9:z<1?1.76:.66;
      add(box(.63,.22,.63),theme.floor,[x,.11,z]);
      add(cyl(.22,.28,tall,8),theme.trim,[x,tall*.5+.13,z]);
      add(box(.56,.18,.56),theme.top,[x,tall+.1,z],[0,.14,0]);
      if(z<1){
        add(cyl(.2,.15,.18,7),SHADOW,[x,tall+.22,z]);
        add(gem(.15),theme.flame,[x,tall+.42,z],undefined,[.65,1.18,.65],true);
      }
    }
  }
  for(let i=0;i<7;i++){
    const x=(i-3)*2.03,z=-5.03+Math.abs(i-3)*.15;
    if(i===3&&boss)continue;
    const h=(i%3===1?1.5:.82);
    add(box(.36,h,.36),theme.floor,[x,h*.5,z]);
    add(box(1.85,.18,.3),theme.top,[x+.91,h-.1,z],[0,.03*i,i%2?.05:-.06]);
  }
  for(let i=0;i<68;i++){
    const t=i*2.39996;
    const x=Math.cos(t)*(7.13+k.rand()*1.1),z=Math.sin(t)*(4.31+k.rand()*.63);
    const size=.08+k.rand()*.21;
    add(rock(size,0),i%5?'#555b48':theme.trim,[x,size*.21,z],[t,t,0],[1,.63,1.2]);
    if(i%3===0)for(let j=0;j<3;j++)
      add(cone(.032,.24+j*.043,4),i%2?'#62785a':'#929369',[x+j*.055,.11,z],[.13,0,j*.25-.19]);
  }
  return k.blueprint()[0];
}
export function position(unit,preview=false){
  if(preview)return {x:0,z:0};
  const right=[[1.85,1.12],[2.96,-1.39],[4.46,2.03],[5.49,-1.86],[4.14,.30]];
  const left=[[-4.72,-1.66],[-1.96,1.32],[-5.76,1.01],[-6.55,-2.91],[-2.48,-2.54]];
  const [x,z]=(unit.side==='party'?right:left)[unit.slot%5];
  return {x,z};
}
const scratch=xyz(0,0,0);
const sizeFor=u=>u.hero?HEROES[u.kind].size*1.1:u.kind==='wyrm'?2.1:u.kind==='bulwark'?1.48:u.kind==='conductor'?1.36:u.temporary?.79:1.14;
const meshHeight=u=>u.hero?2*sizeFor(u):u.kind==='wyrm'?3.31:u.kind==='viper'?1.39:u.kind==='skulk'?1.54:2.07*sizeFor(u);
const heightFor=u=>u.hero?1.11*sizeFor(u):u.kind==='wyrm'?1.68:.8*sizeFor(u);
function rigPose(actor,t,mode,power,down){
  const B=actor.rig.bones;
  const profile=actor.rig.look.style;
  const wave=Math.sin(t*2.55+actor.slot*1.3);
  const slash=mode==='melee'?power:0, cast=['cast','charge','ultimate','heal','revive'].includes(mode)?power:0;
  const guard=mode==='defend'?power:0, recoil=mode==='hit'?power:0, win=mode==='victory'?power:0;
  const signature=mode==='ultimate'?power:0, blessing=mode==='heal'||mode==='revive'?power:0;
  B.root.rotation.set(-slash*.3+cast*.05,0,down*.96-recoil*.19);
  B.root.position.y=-down*.44+(B.wingL&&!actor.unit.hero?.07:0)+Math.max(slash*.07,win*.17);
  set(B.body,slash*.12-guard*.21,slash*.29+wave*.024,guard*.06+down*.14);
  set(B.torso,-recoil*.37-slash*.12,slash*.62-cast*.21,win*.13);
  set(B.hips,guard*.19-slash*.11,0,-wave*.014);
  const oneHanded=profile==='flare'||profile==='veil';
  const archer=profile==='fern';
  set(B.armL,-.19+slash*.23-cast*(oneHanded?.32:.93)-guard*.93-win*1.82-signature*.72,
    guard*.2+archer*cast*.63,cast*.65+guard*.32+win*.8+blessing*.28);
  set(B.armR,-.25-slash*1.47-cast*(profile==='tidal'?1.35:oneHanded?1.73:1.04)-win*1.48-signature*.45,
    -slash*.44-archer*cast*.77,cast*-.28-slash*.22-.11-signature*.37);
  set(B.foreL,-.37-cast*.4+blessing*.22,0,guard*.22);
  set(B.foreR,-.46-slash*.93+cast*.23+recoil*.2-archer*cast*.66,0,0);
  set(B.legL,slash*.42-guard*.12,0,down*.13);
  set(B.legR,-slash*.36+guard*.09,0,down*-.13);
  set(B.shinL,-slash*.13,0,0);set(B.shinR,slash*.19,0,0);
  set(B.head,cast*-.15+recoil*.28+down*.31,profile==='lion'?wave*.085:wave*.053,win*-.12);
  set(B.mantle,wave*.095+slash*.35+cast*.22,0,wave*.06);
  set(B.wingL,0,cast*.35,-.25+wave*.21-slash*.4);
  set(B.wingR,0,-cast*.35,.25-wave*.21+slash*.4);
  set(B.tail0,wave*.19,slash*.44,wave*.12);set(B.tail1,wave*.18,wave*.21,0);
  set(B.jaw,slash*.52+cast*.43,0,0);
  for(let i=0;i<5;i++)set(B['seg'+i],wave*.085*Math.sin(i+1)+slash*.19,0,wave*.071);
}
export function stage(canvas,{field='crossing',quality='high',motion=true,preview=false,transparent=false,onLayout=()=>{}}={}){
  const theme=FIELDS[field]||FIELDS.crossing;
  let renderer;
  try{
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:quality==='high',powerPreference:'high-performance',preserveDrawingBuffer:transparent});
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.setClearColor(0,0);
    renderer.shadowMap.enabled=quality==='high';
    renderer.shadowMap.type=THREE.PCFShadowMap;
  }catch{canvas.dataset.renderer='sprites';}
  if(renderer)canvas.dataset.renderer='webgl';
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(36,2,.08,90);
  scene.fog=new THREE.Fog(theme.fog,18,41);
  scene.add(new THREE.HemisphereLight(theme.sky,'#594b38',2.0));
  const sun=new THREE.DirectionalLight(theme.light,2.15);
  sun.position.set(-3,8,5);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:7,bottom:-7,near:.1,far:32});
  sun.shadow.bias=-.0012;
  scene.add(sun);
  const rim=new THREE.DirectionalLight(theme.flame,.91);
  rim.position.set(4,4,-7);scene.add(rim);
  let terrain, inlay;
  const groundMat=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
  const inlayMat=new THREE.MeshBasicMaterial({vertexColors:true});
  if(!preview&&renderer){
    const ground=environment(theme,field==='rift');
    terrain=new THREE.Mesh(ground.solid,groundMat);terrain.receiveShadow=true;
    inlay=new THREE.Mesh(ground.glow,inlayMat);
    scene.add(terrain,inlay);
  }
  const shadowGeo=new THREE.CircleGeometry(1,24);
  shadowGeo.rotateX(-Math.PI*.5);
  const markGeo=new THREE.RingGeometry(.83,.91,40);
  markGeo.rotateX(-Math.PI*.5);
  const sparkGeo=gem(.055);
  const waveGeo=ring(1,.025,32);
  waveGeo.rotateX(-Math.PI*.5);
  const slashGeo=ring(.66,.032,16);
  const actors=new Map();
  const puffs=[];
  let display=null, selected=null,last=0,busy=0,activeEffect=null, width=0,height=0,raf,dirty=true,stopped=false,lost=false;
  let layoutSignature='';
  let started=0;
  const lookAt=xyz(0,.56,-.02);
  function resize(){
    const rect=canvas.getBoundingClientRect();
    if(rect.width===width&&rect.height===height)return;
    width=rect.width;height=rect.height;
    const scale=Math.min(devicePixelRatio||1,quality==='high'?1.6:1);
    if(renderer){renderer.setPixelRatio(scale);renderer.setSize(width,height,false);}
    camera.aspect=Math.max(.2,width/Math.max(1,height));
    camera.fov=preview?34:camera.aspect<1.1?54:38;
    camera.updateProjectionMatrix();
    dirty=true;
  }
  function refresh(state){
    display=state;
    const retained=new Set(state.units.map(u=>u.id));
    for(const [id,a] of actors){
      if(retained.has(id))continue;
      removeActor(a);actors.delete(id);
    }
    for(const u of state.units){
      let a=actors.get(u.id);
      if(!a){
        const rig=instantiate(modelFor(u.kind),{shadows:quality==='high'&&!!renderer});
        const pivot=new THREE.Group();
        const shadow=new THREE.Mesh(shadowGeo,new THREE.MeshBasicMaterial({color:'#0f151c',transparent:true,opacity:.24,depthWrite:false}));
        shadow.position.y=.043;
        const mark=new THREE.Mesh(markGeo,new THREE.MeshBasicMaterial({color:'#ffe3a0',transparent:true,opacity:.76,depthWrite:false}));
        mark.position.y=.055;
        const holder=new THREE.Group();holder.add(shadow,mark,pivot);pivot.add(rig.root);scene.add(holder);
        a={rig,pivot,holder,mark,shadow,unit:u,slot:u.slot,at:position(u,preview),effects:[]};actors.set(u.id,a);
      }
      if(!u.hp&&a.unit.hp&&!a.downAt)a.downAt=performance.now();
      if(u.hp)a.downAt=0;
      a.unit=u;
    }
    dirty=true;
  }
  function removeActor(a){
    scene.remove(a.holder);disposeRig(a.rig);a.mark.material.dispose();a.shadow.material.dispose();
  }
  function play(events,ms=820){
    const now=performance.now();
    if(!motion)ms=Math.min(ms,250);
    const cast=events.find(e=>e.kind==='action'||e.kind==='charge');
    const source=actors.get(cast?.who);
    busy=now+ms;
    for(const e of events){
      const actor=actors.get(e.who);
      if(!actor)continue;
      if(e===cast)actor.effects.push({mode:e.pose||'charge',from:now,duration:ms,to:actors.get(e.targets?.[0])});
      else if(['hit','heal','revive','victory'].includes(e.kind))actor.effects.push({mode:e.kind,from:now+ms*.44,duration:ms*.62});
    }
    if(cast&&source&&renderer&&motion)activeEffect={cast,source,at:now,duration:ms,spawned:false};
    dirty=true;
    return ms;
  }
  function celebrate(winners){
    const now=performance.now();busy=now+1550;
    for(const a of actors.values())if(a.unit.side===winners&&a.unit.hp)a.effects.push({mode:'victory',from:now,duration:1550});
    dirty=true;
  }
  let randIndex=0;
  function burst(fx){
    const element=fx.cast.element;
    const color=ELEMENTS[element]?.tint||'#efc18d';
    const from=fx.source.holder.position.clone().add(xyz(0,heightFor(fx.source.unit),0));
    const candidates=(fx.cast.targets||[]).map(id=>actors.get(id)).filter(Boolean);
    for(const a of candidates.length?candidates:[fx.source]){
      const to=a.holder.position.clone().add(xyz(0,heightFor(a.unit),0));
      const ringMesh=new THREE.Mesh(waveGeo,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.75,blending:THREE.AdditiveBlending,depthWrite:false}));
      const center=to.clone();center.y=.107;
      ringMesh.position.copy(center);scene.add(ringMesh);
      puffs.push({mesh:ringMesh,from:center,to:center,start:fx.at+fx.duration*.44,end:fx.at+fx.duration*.94,ring:true});
      if(element==='storm'){
        const points=[from];
        for(let i=1;i<8;i++)points.push(from.clone().lerp(to,i/8).add(xyz(Math.sin(i*5.2)*.18,(i%2?.29:-.16),.15*Math.cos(i*4.3))));
        points.push(to);
        const beam=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color,transparent:true,blending:THREE.AdditiveBlending}));
        beam.visible=false;scene.add(beam);
        puffs.push({mesh:beam,from:xyz(0,0,0),to:xyz(0,0,0),start:fx.at+fx.duration*.26,end:fx.at+fx.duration*.68,line:true});
      }
      if(fx.cast.pose==='melee'){
        const slash=new THREE.Mesh(slashGeo,new THREE.MeshBasicMaterial({color,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
        slash.rotation.set(.51,1.06,.41);scene.add(slash);
        puffs.push({mesh:slash,from:to,to:to.clone().add(xyz(.20,.4,0)),start:fx.at+fx.duration*.4,end:fx.at+fx.duration*.72,arc:true});
      }
      for(let i=0;i<(quality==='high'?11:5);i++){
        const spark=new THREE.Mesh(sparkGeo,new THREE.MeshBasicMaterial({color,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
        scene.add(spark);spark.visible=false;
        const plume=element==='fire'||element==='shade';
        const radius=element==='nature'?.60:.35;
        const end=to.clone().add(xyz(Math.sin(i*2.4)*radius,(i%3-1)*.33+(plume?.37:0),Math.cos(i*2.4)*radius));
        if(element==='frost')spark.scale.set(.81,2.05,.77);
        if(element==='nature')spark.scale.set(1.48,.41,1.2);
        spark.position.copy(from);
        puffs.push({mesh:spark,from,to:end,start:fx.at+fx.duration*(.24+i*.012),end:fx.at+fx.duration*(.61+i*.018),seed:++randIndex});
      }
    }
  }
  function frame(now){
    if(stopped)return;
    raf=requestAnimationFrame(frame);
    if(!started)started=now;
    resize();
    if(!width||!height||lost)return;
    if(!dirty&&!motion&&now>busy)return;
    if(now-last<(quality==='low'?32:16))return;
    last=now;dirty=false;
    const t=motion?(now-started)*.001:0;
    const cover=activeEffect&&motion?Math.max(0,1-Math.abs((now-activeEffect.at)/activeEffect.duration-.5)*2):0;
    if(preview){
      const featured=display?.units[0];
      const zoom=featured?(featured.kind==='wyrm'?2.22:Math.max(.84,meshHeight(featured)/2.24)):1;
      camera.position.set(1.82*zoom,1.65*zoom,4.75*zoom);
      if(camera.aspect<1)camera.position.multiplyScalar(Math.max(1,.70/camera.aspect));
      lookAt.set(0,1.08*zoom,0);
    }else{
      const zoom=activeEffect?.cast.pose==='ultimate'?cover*.66:0;
      const reach=Math.max(12.4,8.5/Math.max(.5,Math.tan(camera.fov*Math.PI/360)*camera.aspect));
      camera.position.set(2.72,reach*.43,reach*.87-zoom);
      if(activeEffect&&cover&&['Riftfall','Fracture the Gate'].includes(activeEffect.cast.ability))camera.position.y+=Math.sin(t*41)*cover*.06;
      lookAt.set(-.05,.91,-.36);
      if(zoom)lookAt.x+=(activeEffect.source.at.x-lookAt.x)*cover*.065;
    }
    camera.lookAt(lookAt);camera.updateMatrixWorld();
    for(const a of actors.values()){
      a.effects=a.effects.filter(e=>e.from+e.duration>now);
      const effect=a.effects.find(e=>now>=e.from);
      const phase=effect?Math.min(1,(now-effect.from)/effect.duration):0;
      const intensity=motion?Math.sin(Math.PI*phase):0;
      const lunge=effect?.mode==='melee'&&effect.to?intensity*(a.unit.hero?.47:.44):0;
      const x=a.at.x+(effect?.to?.at.x-a.at.x||0)*lunge;
      const z=a.at.z+(effect?.to?.at.z-a.at.z||0)*lunge;
      const down=a.unit.hp?0:(motion&&a.downAt?Math.min(1,(now-a.downAt)/520):1);
      const scale=sizeFor(a.unit);
      a.holder.position.set(x,0,z);
      a.pivot.rotation.y=preview?.28:a.unit.side==='party'?-.95:1.12;
      a.pivot.scale.set(scale,scale*(a.rig.look.height||1),scale);
      a.shadow.scale.setScalar((a.unit.kind==='wyrm'?1.25:.47)*scale);
      a.mark.scale.setScalar(.62*scale);
      a.shadow.visible=!preview;
      a.mark.visible=!preview&&a.unit.hp>0&&(a.unit.id===display?.active||selected?.includes(a.unit.id));
      a.mark.material.color.set(a.unit.id===display?.active?'#f4cf8b':a.unit.side==='enemy'?'#fb896b':'#9fe0c8');
      a.rig.material.opacity=1-down*.37;
      rigPose(a,t,effect?.mode,intensity,down);
    }
    if(activeEffect&&now>=activeEffect.at+activeEffect.duration*.19&&!activeEffect.spawned){
      activeEffect.spawned=true;burst(activeEffect);
    }
    if(activeEffect&&now>=busy)activeEffect=null;
    for(let i=puffs.length-1;i>=0;i--){
      const fx=puffs[i], progress=(now-fx.start)/(fx.end-fx.start);
      if(progress>1){scene.remove(fx.mesh);if(fx.line)fx.mesh.geometry.dispose();fx.mesh.material.dispose();puffs.splice(i,1);continue;}
      if(progress<0)continue;
      fx.mesh.visible=true;
      fx.mesh.position.copy(fx.from).lerp(fx.to,progress);
      if(fx.ring||fx.arc)fx.mesh.scale.setScalar(.26+progress*1.19);
      if(fx.seed){fx.mesh.position.y+=Math.sin(Math.PI*progress)*(.24+(fx.seed%7)*.08);fx.mesh.rotation.y=progress*4+fx.seed;}
      fx.mesh.material.opacity=1-progress;
    }
    if(renderer)renderer.render(scene,camera);
    canvas.dataset.frames=String(Number(canvas.dataset.frames||0)+1);
    const points=[...actors.values()].map(a=>{
      const {unit:u,holder}=a;
      const [x,y]=point(holder.position.x,0,holder.position.z);
      const [,top]=point(holder.position.x,meshHeight(u),holder.position.z);
      const [hitX,hitY]=point(holder.position.x,heightFor(u),holder.position.z);
      return {id:u.id,x,y,top,hitX,hitY,scale:Math.max(45,y-top),side:u.side,kind:u.kind,hp:u.hp};
    });
    const sig=points.map(p=>[p.id,p.x,p.y,p.top,p.hp].join(',')).join(';');
    if(sig!==layoutSignature){layoutSignature=sig;onLayout(points,canvas.dataset.renderer);}
  }
  function point(x,y,z){
    scratch.set(x,y,z).project(camera);
    return [Math.round((scratch.x*.5+.5)*width),Math.round((.5-scratch.y*.5)*height)];
  }
  const resizeObserver=new ResizeObserver(()=>{requestAnimationFrame(resize);});
  resizeObserver.observe(canvas);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;dirty=true;});
  raf=requestAnimationFrame(frame);
  return {refresh,play,celebrate,select(ids){selected=ids;dirty=true;},close(){
    stopped=true;cancelAnimationFrame(raf);resizeObserver.disconnect();
    for(const a of actors.values())removeActor(a);
    for(const fx of puffs){if(fx.line)fx.mesh.geometry.dispose();fx.mesh.material.dispose();}
    for(const g of [terrain?.geometry,inlay?.geometry,shadowGeo,sparkGeo,markGeo,waveGeo,slashGeo])g?.dispose();
    groundMat.dispose();inlayMat.dispose();renderer?.dispose();
  }};
}
