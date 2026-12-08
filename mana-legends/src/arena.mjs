import {CARDS, FACTIONS} from './cards.mjs';

const SKINS = {
  dawn:['#eadcc0','#405767','#bf9756','#435b65'],
  tide:['#95d4dc','#26536c','#a1b9d0','#24435e'],
  dusk:['#b5a3c4','#392a49','#82558c','#56405f'],
  ember:['#e9b483','#773d33','#dc7841','#422b2e'],
  wild:['#bbbf86','#3d6049','#b69b58','#526448'],
};
// kind, palette, stature, build, weapon, head crest
export const MODELS = [
  ['knight','dawn',1,.96,'shield','helm'],['knight','dawn',1.04,.85,'staff','hood'],
  ['wing','dawn',.86,.86,'spear','beak'],['knight','dawn',1.12,1.16,'sword','plume'],
  ['wing','dawn',1.28,.98,'spear','crown'],
  ['wing','tide',.72,.65,'none','crest'],['knight','tide',.96,.88,'staff','crest'],
  ['knight','tide',1.08,1.04,'spear','fin'],['wing','tide',.94,.76,'none','hood'],
  ['serpent','tide',1.22,1.15,'none','fin'],
  ['beast','dusk',.66,.65,'none','rat'],['serpent','dusk',.7,.83,'none','jaw'],
  ['knight','dusk',1.02,.84,'sword','hood'],['knight','dusk',1.12,.89,'staff','crown'],
  ['wing','dusk',1.28,1.12,'sword','horn'],
  ['knight','ember',.88,.84,'knife','hood'],['beast','ember',.77,.82,'none','fox'],
  ['knight','ember',1.09,1.05,'axe','jaw'],['knight','ember',1.02,.87,'duals','plume'],
  ['drake','ember',1.14,1.13,'none','horn'],
  ['knight','wild',.88,.78,'staff','leaf'],['beast','wild',.79,1.14,'none','bear'],
  ['knight','wild',1.06,.85,'bow','leaf'],['beast','wild',.95,1.2,'none','tusk'],
  ['tree','wild',1.25,1.18,'none','leaf'],
];
const rx = ([x,y,z],a) => [x,y*Math.cos(a)-z*Math.sin(a),y*Math.sin(a)+z*Math.cos(a)];
const rz = ([x,y,z],a) => [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),z];
const add = ([x,y,z],[a,b,c]) => [x+a,y+b,z+c];
const mul = ([x,y,z],n) => [x*n,y*n,z*n];
const rgb = hex => [1,3,5].map(start => parseInt(hex.slice(start,start+2),16));
const material = new Map();
function shade(hex,light,flash) {
  if (!material.has(hex)) material.set(hex,rgb(hex));
  return 'rgb('+material.get(hex).map(v => Math.min(255,Math.round(v*light+flash))).join(',')+')';
}
function modelGeometry(out,config,pose) {
  const [kind,palette,height,build,weapon,head] = config;
  const [skin,cloth,metal,leather] = SKINS[palette];
  const {swing,bend,wing,time} = pose;
  function plates(points,color,depth = .07) {
    const front = points.map(([x,y,z]) => [x,y,z+depth]);
    out.push([points,color],[front.slice().reverse(),color]);
    for (let i=0;i<points.length;i++) {
      const j=(i+1)%points.length;
      out.push([[points[i],points[j],front[j],front[i]],color]);
    }
  }
  function hull(a,b,wa,wb,da,db,color,count=5,tilt=0) {
    const transform = p => rz(p,tilt);
    const rings = [a,b].map((center,i) => Array.from({length:count},(_,j) => {
      const angle = Math.PI*2*j/count + .24;
      return add(center,transform([Math.cos(angle)*(i ? wb : wa),0,Math.sin(angle)*(i ? db : da)]));
    }));
    out.push([rings[0].slice().reverse(),color],[rings[1],color]);
    for (let i=0;i<count;i++) {
      const j=(i+1)%count;
      out.push([[rings[0][i],rings[0][j],rings[1][j],rings[1][i]],color]);
    }
  }
  function wings(x,y,z,bat) {
    for (const sign of [-1,1]) {
      const angle = sign*(wing+.2);
      const points = [[sign*.13,0,z],[sign*.42,.49,z-.04],[sign*1.04,.47,z-.12],
        [sign*.88,.23,z+.07],[sign*.91,.05,z+.11],[sign*.62,.09,z+.12],
        [sign*.55,bat ? -.25 : -.11,z+.12],[sign*.44,-.02,z+.08]]
        .map(p => add(rz(p,angle),[x,y,0]));
      plates(points,bat ? cloth : skin,.045);
      plates([points[1],points[2],points[4],points[5]],bat ? metal : cloth,.05);
    }
  }
  function face(x,y,z,size) {
    const base = [x,y,z];
    const p = (a,b,c) => add(base,mul([a,b,c],size));
    hull(p(0,-.17,0),p(0,.05,0),.16*size,.19*size,.15*size,.16*size,skin,6);
    hull(p(0,.02,0),p(0,.18,0),.2*size,.10*size,.18*size,.1*size,head === 'hood' ? cloth : metal,6);
    for (const sign of [-1,1]) {
      plates([p(sign*.025,.015,.155),p(sign*.127,.036,.137),p(sign*.12,-.035,.153),p(sign*.034,-.022,.169)],cloth,.013);
      plates([p(sign*.047,.012,.175),p(sign*.109,.019,.168),p(sign*.106,-.01,.17)],'#fff4c5',.02);
      if (['horn','fox','rat','tusk','jaw','leaf','bear'].includes(head)) {
        const long = head === 'bear' ? .21 : .43;
        const y = head === 'tusk' ? -.12 : .12;
        hull(p(sign*.145,y,0),p(sign*(head === 'leaf' ? .31 : .24),long,0),.087*size,.008,.08*size,.009,head === 'leaf' ? cloth : skin,4);
      }
    }
    if (head === 'beak' || kind === 'beast' || kind === 'drake') {
      plates([p(-.12,-.055,.09),p(0,-.14,.43),p(.12,-.055,.09)],metal,.11);
    }
    if (['crest','plume','fin','crown'].includes(head)) {
      plates([p(-.1,.14,0),p(-.1,.31,-.095),p(0,.23,.01),p(.12,.36,-.09),p(.15,.13,-.04)],metal,.1);
    }
  }
  if (kind === 'beast' || kind === 'drake') {
    for (const side of [-1,1]) for (const end of [-1,1]) {
      const x=side*.185*build, z=end*.31, step=Math.sin(time*6+side*end)*swing*.16;
      hull([x,.07,z+step],[x,.52,z],.095,.14,.1,.1,cloth);
      hull([x,.012,z+.10+step],[x,.15,z+step],.09,.10,.17,.11,metal);
    }
    hull([0,.39,-.11],[0,.81,.01],.25*build,.25*build,.47,.44,leather,6);
    hull([0,.69,.29],[.025,.96,.5],.20,.155,.23,.13,cloth);
    face(0,.96,.5,.91*build);
    plates([[0,.57,-.31],[.26+wing*.25,.62,-.69],[.41,.81,-.92],[.20,.73,-.79],[0,.76,-.42]],cloth,.05);
    if (kind === 'drake') wings(0,.73,-.13,true);
  } else if (kind === 'serpent') {
    const lean = Math.sin(time*2)*.20;
    hull([-.09,.09,-.16],[.16,.42,-.11],.33,.27,.35,.24,cloth,6);
    hull([.16,.4,-.10],[lean,.73,.015],.26,.24,.27,.24,skin,6);
    hull([lean,.7,.01],[lean-.11,1.12,.12],.24,.17,.25,.18,cloth,6);
    wings(lean,.7,.01,true);
    face(lean-.11,1.16,.13,1.23*build);
  } else {
    for (const side of [-1,1]) {
      const step = swing*side*.17;
      const x = side*.15*build;
      hull([x,.025,.11+step],[x,.19,step],.105,.105,.16,.105,leather,5);
      hull([x,.16,step],[x,.69,side*.04],.10,.16*build,.10,.14,cloth,5);
      hull([x,.24,step],[x,.43,step*.4],.102,.118,.113,.11,metal);
    }
    hull([0,.61,0],[0,1.1,.035],.27*build,.35*build,.17,.19,cloth,6);
    hull([0,.79,.075],[0,1.1,.095],.17*build,.31*build,.13,.15,metal,5);
    if (kind !== 'tree') {
      const cape = .13+swing*.18;
      plates([[-.27,1.08,-.15],[.27,1.08,-.15],[.36,.38,-cape],[-.1,.29,-cape],[-.33,.41,-.20]],cloth,.03);
    }
    for (const side of [-1,1]) {
      const arm = (side > 0 ? -swing*.85 : bend*.38);
      const shoulder = [side*.325*build,1.04,0];
      const wrist = add(shoulder,rx([side*.10,-.38,.04],arm));
      hull(wrist,shoulder,.092,.155*build,.09,.155,side<0 ? cloth : leather);
      hull(add(shoulder,[side*.035,-.075,0]),add(shoulder,[side*.02,.055,0]),.155*build,.11*build,.14,.11,metal);
      const drawWeapon = side>0 || weapon === 'duals';
      const x = wrist[0], y=wrist[1], z=wrist[2]+.05;
      if (kind === 'tree') {
        const branch = [[x,y,z],[x+side*.4,y-.22,z],[x+side*.28,y+.09,z],[x+side*.45,y+.32,z],[x+side*.12,y+.09,z]];
        plates(branch,leather,.1);
      } else if (weapon === 'shield' && side < 0) {
        plates([[x-.23,y+.16,z],[x+.23,y+.16,z],[x+.19,y-.13,z],[x,y-.29,z],[x-.20,y-.13,z]],metal,.105);
        plates([[x,y+.09,z+.11],[x+.14,y-.038,z+.11],[x,y-.17,z+.11],[x-.14,y-.038,z+.11]],cloth,.035);
      } else if (drawWeapon && weapon !== 'none') {
        const angle = side*(-.45-swing*.5);
        const h = {staff:1.04,spear:.96,knife:.44,axe:.66,bow:.76,duals:.64,shield:.61,sword:.93}[weapon];
        const tip = (x,y,z=0) => add(wrist,rz([x,y,z+.13],angle));
        hull(tip(0,-.25),tip(0,.22),.052,.052,.056,.052,leather,5);
        plates([tip(-.13,.17),tip(.13,.17),tip(.1,.23),tip(-.1,.23)],metal,.05);
        const width = weapon === 'axe' ? .24 : weapon === 'staff' ? .055 : .085;
        plates([tip(-width,.22),tip(-width,h-.21),tip(.028,h),tip(width,h-.16),tip(width,.22)],skin,.060);
        if (weapon === 'staff' || weapon === 'bow') {
          plates([tip(-.16,h-.13),tip(0,h+.14),tip(.19,h-.09),tip(.02,h-.21)],metal,.04);
        }
      }
    }
    face(0,1.32,.035,kind === 'tree' ? 1.22 : 1);
    if (kind === 'wing') wings(0,1.02,-.13,head === 'horn');
  }
  return height;
}
function project([x,y,z],w,h) {
  const focal = Math.min(w*.19,h*.47);
  const scale = focal*5.4/(5.4-z);
  return [w*.5+x*scale,h*.72+z*scale*.31-y*scale];
}
function shape(ctx,points,fill,edge) {
  ctx.beginPath();
  points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath(); ctx.fillStyle=fill;ctx.fill();
  if (edge) {ctx.strokeStyle=edge;ctx.lineWidth=.5;ctx.stroke();}
}
function model(ctx,p,w,h,t) {
  const {object,x,z,index,side,event} = p;
  const d = CARDS[object.card];
  const age = event ? t-event.at : 4;
  const eased = Math.max(0,Math.min(1,1-age/0.58));
  const attack = event?.kind === 'attack' ? Math.sin(Math.max(0,1-eased)*Math.PI)*Number(eased>0) : 0;
  const blocking = event?.kind === 'block' ? eased : 0;
  const damage = event?.kind === 'damage' ? eased : 0;
  const death = event?.kind === 'death' ? 1-eased : 0;
  const summon = event?.kind === 'summon' ? eased : 0;
  const facing=side ? -.54 : .36;
  const palette = FACTIONS[d.color].tint;
  const position = [x+(side ? -.17 : .17)*attack, .01+.045*Math.sin(t*2.4+index)+(d.keywords.includes('flying') ? .17 : 0),z+(side ? .54 : -.54)*attack];
  const [sx,sy]=project([position[0],0,position[2]],w,h);
  const size=Math.min(w*.19,h*.47)/(1-position[2]/5.4)*.32;
  ctx.save();
  ctx.globalAlpha=(1-death)*(.52+.48*(1-summon));
  ctx.fillStyle='rgba(0, 5, 9, .5)';
  ctx.beginPath();ctx.ellipse(sx,sy,size*1.28,size*.43,0,0,7);ctx.fill();
  if (object.counters || event?.kind==='summon' && eased>0 || p.selected) {
    ctx.strokeStyle=palette;ctx.lineWidth=1.5;
    ctx.beginPath();ctx.ellipse(sx,sy,size*(1.4+summon),size*(.48+summon*.4),0,0,7);ctx.stroke();
  }
  const geometry=[];
  const height=modelGeometry(geometry,MODELS[d.model],{swing:attack,bend:blocking,wing:Math.sin(t*3+index)*.11,time:t+index});
  const cos=Math.cos(facing),sin=Math.sin(facing);
  const scale = side ? .82 : .85;
  const points = geometry.map(([verts,color]) => {
    const rotated=verts.map(v => {
      const [x,y,z]=rz([v[0],v[1]*height,v[2]],damage*.17-death*1.3+(object.tapped ? .09 : 0));
      return [scale*(x*cos+z*sin)+position[0],scale*y+position[1]-death*.48,scale*(z*cos-x*sin)+position[2]];
    });
    const [a,b,c]=rotated;
    const cross=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]);
    const depth = rotated.reduce((sum,v)=>sum+v[2],0)/rotated.length;
    const light = .85+.22*Math.sign(cross||1)+.12*Math.sin(depth*3);
    return {points:rotated.map(v=>project(v,w,h)),color:shade(color,light,damage*35+summon*60),depth};
  }).sort((a,b)=>a.depth-b.depth);
  for (const face of points) shape(ctx,face.points,face.color,'rgba(12,14,18,.15)');
  ctx.restore();
}
export function makeArena(canvas,options) {
  const ctx=canvas.getContext('2d');
  let actors = [], state, last = 0, frame=0, selected=[], stopped=false;
  let revision=0,lastRevision=-1,lastSize='';
  const events=new Map();
  const departed=[];
  function update(match,ids=[]) {
    if (match !== state) {
      const now=performance.now()/1000;
      const seen=state?.seed===match.seed?state.eventId:0;
      if (!seen) {events.clear();departed.length=0;actors=[];}
      for (const event of match.log.filter(e=>e.seq>seen)) {
        if (event.id && ['summon','attack','damage','death'].includes(event.kind)) events.set(event.id,{kind:event.kind,at:now});
        if (event.kind === 'death') {
          const previous=actors.find(p=>p.object.id===event.id);
          if (previous) departed.push({...previous,event:{kind:'death',at:now}});
        }
        if (event.kind === 'declare' && match.combat) for (const id of Object.values(match.combat.blocks).flat()) {
          events.set(id,{kind:'block',at:now});
        }
        if (event.kind === 'casting') events.set('casting',{kind:'casting',at:now,side:event.side,color:CARDS[event.card]?.color});
      }
      state=match;
    }
    selected=ids; revision++;
  }
  function render(timestamp) {
    if (stopped) return;
    frame=requestAnimationFrame(render);
    const motion=options.motion();
    if (!state || (timestamp-last<33 && motion)) return;
    const bounds=canvas.getBoundingClientRect();
    const w=bounds.width,h=bounds.height;
    const size=w+'x'+h;
    if (!w || !h || !ctx || (!motion && lastRevision===revision && lastSize===size)) return;
    last=timestamp; lastRevision=revision; lastSize=size;
    const dpr=Math.min(1.6,devicePixelRatio||1);
    if (canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const t=timestamp/1000;
    ctx.clearRect(0,0,w,h);
    ctx.strokeStyle='rgba(219,186,112,.45)';
    ctx.lineWidth=1;
    for (const radius of [1,.85,.58]) {
      const ground=Array.from({length:50},(_,i)=> {
        const angle=i/50*2*Math.PI;return project([Math.cos(angle)*2.85*radius,0,Math.sin(angle)*1.38*radius],w,h);
      });
      ctx.beginPath();ground.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.stroke();
    }
    actors=state.players.flatMap((player,side)=>{
      const front=player.field.filter(object=>CARDS[object.card].type==='Creature').slice(0,5);
      return front.map((object,index)=>({
        object,index,side,x:(index-(front.length-1)/2)*1.17+(side?.17:-.17),z:side?-1.18:.78,
        event:motion?events.get(object.id):undefined,selected:selected.includes(object.id),
      }));
    });
    for (let i=departed.length-1;i>=0;i--) if (t-departed[i].event.at>.62) departed.splice(i,1);
    for (const [id,event] of events) if (t-event.at>1.2) events.delete(id);
    for (const p of [...actors,...(motion?departed:[])].sort((a,b)=>a.z-b.z)) model(ctx,p,w,h,motion?t:0);
    const cast=motion&&events.get('casting');
    if (cast && t-cast.at<.63) {
      const [x,y]=project([0,.2,cast.side?-1.18:.78],w,h);
      for (let i=0;i<20;i++) {
        const life=(t-cast.at)/.63;
        ctx.globalAlpha=1-life;
        ctx.fillStyle=FACTIONS[cast.color]?.tint || '#ead59f';
        const a=i*2.4+life*2;
        ctx.fillRect(x+Math.cos(a)*life*(30+i*4),y+Math.sin(a)*life*(10+i*1.1),2.8,2.8);
      }
      ctx.globalAlpha=1;
    }
  }
  frame=requestAnimationFrame(render);
  return {update, close(){stopped=true;cancelAnimationFrame(frame);}};
}
