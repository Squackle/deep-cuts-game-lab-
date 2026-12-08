import {CARDS, FACTIONS} from './cards.mjs';
import {creatureLook} from './bestiary.mjs';

const bodyShapes={humanoid:'knight',bird:'wing',demon:'wing',spirit:'serpent',golem:'tree',
  drake:'drake',serpent:'serpent',tree:'tree',beast:'beast',spider:'spider',swordwall:'wall',myr:'knight'};
export function fallbackLook(card){
  const look=creatureLook(card);
  let kind=bodyShapes[look.body];
  if(kind==='knight'&&look.flying)kind='wing';
  const head=look.body==='bird'?'beak':look.race==='goblin'?'leaf':look.words.includes('rat')?'rat':
    look.horn==='rhino'?'horn':look.race==='angel'?'crown':look.helm==='hood'?'hood':
    look.body==='beast'?'bear':look.body==='demon'?'horn':'helm';
  const weapon={mace:'axe',claws:'none',dagger:'knife'}[look.weapon]||look.weapon||'none';
  const palette=[look.skin||look.palette[3],look.palette[0],look.palette[2],look.palette[1]];
  return [kind,palette,look.size,look.bulk||.94,weapon,head,look.variant,look.wings];
}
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
  const [kind,palette,height,build,weapon,head,variant,hasWings] = config;
  const [skin,cloth,metal,leather] = palette;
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
      const points = [[sign*.13,0,z],[sign*.48,.58,z-.04],[sign*(bat?1.04:1.24),.60,z-.12],
        [sign*.94,.30,z+.07],[sign*1.01,.13,z+.11],[sign*.70,.18,z+.12],
        [sign*.55,bat ? -.25 : -.11,z+.12],[sign*.44,-.02,z+.08]]
        .map(p => add(rz(p,angle),[x,y,0]));
      plates(points,bat ? cloth : skin,.045);
      plates([points[1],points[2],points[4],points[5]],bat ? metal : cloth,.05);
      if (!bat) plates([points[1],points[4],points[6],points[7]],skin,.055);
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
        const long = {bear:.21,fox:.57,rat:.32}[head] ?? .43;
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
  if(kind==='wall'){
    for(let i=-2;i<=2;i++){
      const x=i*.23,z=i*.04;
      plates([[x-.074,.22,z],[x-.067,.81,z],[x,.97+Math.abs(i)*.08,z],[x+.067,.81,z],[x+.074,.22,z]],metal,.038);
    }
    plates([[-.58,.26,0],[.58,.26,0],[.58,.4,0],[-.58,.4,0]],cloth,.08);
  } else if(kind==='spider'){
    hull([0,.26,-.18],[0,.60,-.20],.24,.22,.38,.32,leather,7);
    face(0,.36,.32,.64);
    for(const side of [-1,1])for(let i=0;i<4;i++){
      const z=.32-i*.18;
      plates([[side*.16,.36,z],[side*.47,.52,z-.04],[side*.76,.045,z+.10],
        [side*.42,.40,z+.02]],cloth,.07);
    }
  } else if (kind === 'beast' || kind === 'drake') {
    for (const side of [-1,1]) for (const end of [-1,1]) {
      const x=side*.185*build, z=end*.31, step=Math.sin(time*6+side*end)*swing*.16;
      hull([x,.07,z+step],[x,.52,z],.095,.14,.1,.1,cloth);
      hull([x,.012,z+.10+step],[x,.15,z+step],.09,.10,.17,.11,metal);
    }
    hull([0,.39,-.11],[0,.81,.01],.25*build,.25*build,.47,.44,leather,6);
    hull([0,.69,.29],[.025,.96,.5],.20,.155,.23,.13,cloth);
    face(0,.96,.5,.91*build);
    if (head === 'fox') {
      plates([[0,.55,-.32],[.27+wing*.45,.48,-.82],[.47+wing*.45,.65,-1.22],
        [.24+wing*.45,.80,-1.10],[.04,.72,-.44]],metal,.09);
      plates([[.27+wing*.45,.48,-.82],[.47+wing*.45,.65,-1.22],[.24+wing*.45,.80,-1.10]],skin,.10);
    } else {
      plates([[0,.57,-.31],[.26+wing*.25,.62,-.69],[.41,.81,-.92],[.20,.73,-.79],[0,.76,-.42]],cloth,.05);
    }
    if(variant==='cerberus')face(.23,.96,.50,.75*build);
    if(kind==='drake'||hasWings)wings(0,.76,-.13,kind==='drake');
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
    if (kind === 'knight') {
      plates([[-.20,.87,.17],[0,.82,.20],[.20,.87,.17],[.24,.96,.19],[0,.91,.25],[-.24,.96,.19]],leather,.028);
      plates([[-.055,.96,.247],[0,1.04,.24],[.055,.96,.247],[0,.90,.246]],skin,.024);
    }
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

export const FRONT_ROW_SIZE = 5;
export const BACK_ROW_SIZE = 6;
// Creatures beyond this many per side stay reachable in the battlefield chip rows.
export const VISIBLE_CREATURES = FRONT_ROW_SIZE + BACK_ROW_SIZE;
const SIDE_TINT = ['#9bd3c4','#eda28f'];
const rowDepth = side => side ? -1.28 : 1.29;
const MODEL_SCALE = .58;
const YAW = .14;
const sinYaw = Math.sin(YAW);
const cosYaw = Math.cos(YAW);

export function arenaCamera(width,height) {
  const focal = Math.min(width*.113,height*.287);
  return (x,y,z) => {
    const depth = x*sinYaw+z*cosYaw;
    const perspective = 12/(12-depth);
    return [
      width*.5+(x*cosYaw-z*sinYaw)*focal*perspective,
      height*.65+depth*height*.131-y*focal*perspective,
      depth,
    ];
  };
}
export function arenaFormation(match, pendingBlocks = new Map(), picked = new Set()) {
  const blockers = new Set(Object.values(match.combat?.blocks || {}).flat());
  for (const id of pendingBlocks.keys()) blockers.add(id);
  const attackers = new Set(match.combat?.attackers || []);
  return match.players.flatMap((player,side) => {
    const all = player.field.filter(p => CARDS[p.card].type==='Creature');
    // Creatures in combat always take front-row slots so the fight stays readable.
    const engaged = p => attackers.has(p.id) || blockers.has(p.id) || picked.has(p.id);
    const ordered = [...all.filter(engaged), ...all.filter(p => !engaged(p))].slice(0,VISIBLE_CREATURES);
    const front = ordered.slice(0,FRONT_ROW_SIZE), back = ordered.slice(FRONT_ROW_SIZE);
    const keep = new Map(all.map((p,i) => [p.id,i]));
    front.sort((a,b) => keep.get(a.id)-keep.get(b.id));
    back.sort((a,b) => keep.get(a.id)-keep.get(b.id));
    const direction = side ? 1 : -1;
    const place = (list,row) => list.map((object,index) => {
      const advancing = attackers.has(object.id) || match.choice==='attack' && picked.has(object.id);
      const defending = blockers.has(object.id);
      const spacing = row ? 1.28 : list.length<3 ? 1.92 : 1.54;
      return {
        object, index, side, row, advancing, defending,
        x:(index-(list.length-1)/2)*spacing+direction*.25+(row?.64*direction:0),
        z:(rowDepth(side)+(row?-direction*.6:0))+direction*(advancing?.39:defending?.27:0),
      };
    });
    return [...place(front,0),...place(back,1)];
  });
}
function shape(ctx,points,fill,edge) {
  ctx.beginPath();
  points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if (edge) {ctx.strokeStyle=edge;ctx.lineWidth=1;ctx.stroke();}
}
function model(ctx,p,project,t) {
  const {object,x,z,index,side,event} = p;
  const d = CARDS[object.card];
  const fade = event ? Math.max(0,1-(t-event.at)/.56) : 0;
  const attack = event?.kind==='attack' && fade>0 ? Math.sin((1-fade)*Math.PI) : 0;
  const damage = event?.kind==='damage' ? fade : 0;
  const death = event?.kind==='death' ? 1-fade : 0;
  const summon = event?.kind==='summon' ? fade : 0;
  const direction = side ? 1 : -1;
  const facing = side ? -.93 : .94;
  const [cos,sin] = [Math.cos(facing),Math.sin(facing)];
  const ground = [x,0,z+direction*.35*attack];
  const [sx,sy] = project(...ground);
  const [ex] = project(x+.33,0,z);
  const radius = Math.max(9,Math.abs(ex-sx));
  const heightBase = .035*Math.sin(t*3+index)+(d.keywords.includes('flying')?.20:0)+.13*attack;
  ctx.save();
  ctx.globalAlpha=(1-death)*(1-.55*summon);
  ctx.fillStyle='rgba(1,6,7,.68)';
  ctx.beginPath();ctx.ellipse(sx,sy,radius,radius*.38,0,0,2*Math.PI);ctx.fill();
  ctx.strokeStyle=p.selected?'#fbe0a1':SIDE_TINT[side];ctx.lineWidth=p.selected?2:1;
  ctx.beginPath();ctx.ellipse(sx,sy,radius*(1.1+summon),radius*.43,0,0,2*Math.PI);ctx.stroke();
  const geometry=[];
  const height=modelGeometry(geometry,fallbackLook(d),{swing:attack,bend:p.defending?.55:0,wing:Math.sin(t*3+index)*.17,time:t+index});
  const points = geometry.map(([verts,color]) => {
    const projected=verts.map(v => {
      const [vx,vy,vz]=rz([v[0],v[1]*height,v[2]],damage*.21-death*1.3+(object.tapped?.1:0));
      return project(MODEL_SCALE*(vx*cos+vz*sin)+ground[0],MODEL_SCALE*vy+heightBase-death*.32,
        MODEL_SCALE*(vz*cos-vx*sin)+ground[2]);
    });
    const [a,b,c]=projected;
    const cross=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const depth=projected.reduce((sum,v)=>sum+v[2],0)/projected.length;
    const light=.81+.21*Math.sign(cross||1)+.12*Math.cos(depth*3);
    return {points:projected,color:shade(color,light,damage*52+summon*42),depth};
  }).sort((a,b)=>a.depth-b.depth);
  for (const face of points) shape(ctx,face.points,face.color,'rgba(13,19,20,.14)');
  ctx.restore();
}
function ground(ctx,project) {
  const lane = (sign) => [[-3.7,0,.63*sign],[3.7,0,.63*sign],[3.7,0,1.60*sign],[-3.7,0,1.60*sign]]
    .map(vertex=>project(...vertex));
  shape(ctx,lane(-1),'rgba(130,67,53,.24)','rgba(237,162,143,.48)');
  shape(ctx,lane(1),'rgba(45,104,96,.34)','rgba(155,211,196,.52)');
  const line=[project(-3.5,0,0),project(3.5,0,0)];
  ctx.lineWidth=1;ctx.strokeStyle='rgba(236,209,156,.6)';ctx.setLineDash([5,6]);
  ctx.beginPath();ctx.moveTo(...line[0].slice(0,2));ctx.lineTo(...line[1].slice(0,2));ctx.stroke();
  ctx.setLineDash([]);
}
function blockLines(ctx,project,actors,blocks,pending) {
  const byId=new Map(actors.map(p=>[p.object.id,p]));
  const show=(blocker,attacker,draft)=>{
    const from=byId.get(blocker),to=byId.get(attacker);
    if (!from||!to) return;
    const a=project(from.x,.06,from.z),b=project(to.x,.06,to.z);
    ctx.strokeStyle=draft?'#f0ce91':'#b9e1d5';ctx.lineWidth=draft?1.5:2.3;
    ctx.setLineDash(draft?[4,5]:[]);
    ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
    ctx.setLineDash([]);
  };
  for(const [attacker,ids] of Object.entries(blocks||{})) for(const blocker of ids) show(blocker,attacker,false);
  for(const [blocker,attacker] of pending) show(blocker,attacker,true);
}
export function makeArena(canvas,options) {
  const ctx=canvas.getContext('2d');
  let actors=[],state,last=0,frame=0,selected=[],stopped=false,pending=new Map(),picked=new Set();
  let revision=0,lastRevision=-1,lastSize='';
  const events=new Map(),hits=new Map();
  const departed=[];
  function update(match,{selected:ids=[],blocks=new Map(),attackers=new Set()}={}) {
    if (match!==state) {
      const now=performance.now()/1000;
      const sameDuel=state?.seed===match.seed;
      if (!sameDuel) {events.clear();hits.clear();departed.length=0;actors=[];}
      for (const event of match.log.filter(e=>sameDuel && e.seq>state.eventId)) {
        if (event.id && ['summon','attack','damage'].includes(event.kind)) events.set(event.id,{kind:event.kind,at:now});
        if (event.kind==='damage' && event.id) {
          const prior=hits.get(event.id);
          hits.set(event.id,{at:now,amount:event.amount+(prior?.at===now?prior.amount:0)});
        }
        if (event.kind==='death') {
          const previous=actors.find(p=>p.object.id===event.id);
          if (previous) departed.push({...previous,event:{kind:'death',at:now}});
        }
        if (event.kind==='casting') events.set('casting',{kind:'casting',at:now,side:event.side,color:CARDS[event.card]?.color});
      }
      state=match;
    }
    selected=ids;pending=blocks;picked=attackers;revision++;
  }
  function render(timestamp) {
    if (stopped) return;
    frame=requestAnimationFrame(render);
    const motion=options.motion();
    if (!state || timestamp-last<26) return;
    const bounds=canvas.getBoundingClientRect();
    const w=bounds.width,h=bounds.height;
    const size=w+'x'+h;
    const changed=lastRevision!==revision||lastSize!==size;
    if (!w||!h||!ctx||(!motion&&!changed&&!hits.size)) return;
    last=timestamp;lastRevision=revision;lastSize=size;
    const dpr=Math.min(1.6,devicePixelRatio||1);
    if (canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    const project=arenaCamera(w,h);
    if(changed) {
      actors=arenaFormation(state,pending,picked);
      options.onLayout(actors.map(p=>{
        const [x,y]=project(p.x,0,p.z);
        const [,top]=project(p.x,1.12,p.z);
        return {id:p.object.id,x,y,height:y-top};
      }));
    }
    const t=timestamp/1000;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    ground(ctx,project);
    blockLines(ctx,project,actors,state.combat?.blocks,pending);
    for (let i=departed.length-1;i>=0;i--) if (t-departed[i].event.at>.58) departed.splice(i,1);
    for (const [id,event] of events) if (t-event.at>1.2) events.delete(id);
    const figures=actors.map(p=>({...p,event:motion?events.get(p.object.id):undefined,selected:selected.includes(p.object.id)}));
    if(motion)figures.push(...departed);
    for (const p of figures.sort((a,b)=>project(a.x,0,a.z)[2]-project(b.x,0,b.z)[2])) model(ctx,p,project,motion?t:0);
    for (const [id,impact] of hits) {
      const age=Math.max(0,t-impact.at);
      if (age>1.12) {hits.delete(id);continue;}
      const actor=actors.find(p=>p.object.id===id)||departed.find(p=>p.object.id===id);
      if(!actor)continue;
      const [x,y]=project(actor.x,1.17,actor.z);
      const rise=motion?age*22:0;
      ctx.save();ctx.globalAlpha=motion?Math.min(1,(1.12-age)*3):1;
      ctx.textAlign='center';ctx.font='bold 20px system-ui';ctx.lineWidth=4;
      ctx.strokeStyle='#291319';ctx.fillStyle='#ffbd9d';
      ctx.strokeText('−'+impact.amount,x,y-rise);ctx.fillText('−'+impact.amount,x,y-rise);ctx.restore();
    }
    const cast=motion&&events.get('casting');
    if (cast && t-cast.at<.63) {
      const [x,y]=project(0,.25,rowDepth(cast.side));
      const life=Math.max(0,(t-cast.at)/.63);
      ctx.globalAlpha=1-life;ctx.fillStyle=FACTIONS[cast.color]?.tint||'#ead59f';
      for(let i=0;i<20;i++) {
        const angle=i*2.4+life*2;
        ctx.fillRect(x+Math.cos(angle)*life*(30+i*3),y+Math.sin(angle)*life*(10+i),2.5,2.5);
      }
      ctx.globalAlpha=1;
    }
  }
  frame=requestAnimationFrame(render);
  return {update,close(){stopped=true;cancelAnimationFrame(frame);}};
}
