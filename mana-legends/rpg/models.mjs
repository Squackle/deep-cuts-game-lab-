import { Kit, prim, blueprintFor } from '../src/models3d.mjs';
import { HEROES } from './data.mjs';

const {ball,box,cyl,cone,gem,ring}=prim;
const modelCache=new Map();
const suits={
  aurel:{cloth:'#375c68',deep:'#23323d',metal:'#b9d0d0',edge:'#e3b76e',skin:'#d6b687',hair:'#ece3c7',height:1.13,bulk:1.2,style:'lion',gear:'maul'},
  iven:{cloth:'#285a73',deep:'#173046',metal:'#79abb3',edge:'#99e3f7',skin:'#a77663',hair:'#23313b',height:1.01,bulk:.87,style:'tidal',gear:'glass'},
  mara:{cloth:'#452e67',deep:'#282137',metal:'#a98bc6',edge:'#d6b7e9',skin:'#865644',hair:'#29242d',height:1.06,bulk:.89,style:'veil',gear:'lantern'},
  rhea:{cloth:'#69313c',deep:'#3b2e38',metal:'#bd7761',edge:'#ffc28a',skin:'#d79b7a',hair:'#dc5536',height:.99,bulk:.86,style:'flare',gear:'gauntlet'},
  senn:{cloth:'#456950',deep:'#273e38',metal:'#a4ae80',edge:'#bcdd9a',skin:'#a67b63',hair:'#3b332b',height:1.01,bulk:.87,style:'fern',gear:'bow'},
  darian:{cloth:'#35495c',deep:'#232832',metal:'#a5b7c4',edge:'#e8ba6e',skin:'#8a6251',hair:'#353543',height:1.12,bulk:1.26,style:'knight',gear:'sword'},
  sahir:{cloth:'#386988',deep:'#234652',metal:'#a6cdd1',edge:'#eacf94',skin:'#754934',hair:'#e2e2d7',height:1.08,bulk:.9,style:'clock',gear:'astrolabe'},
  nyxara:{cloth:'#3c5c4e',deep:'#232e35',metal:'#708d64',edge:'#c19361',skin:'#798158',hair:'#233c32',height:1.04,bulk:1.05,style:'scale',gear:'dagger'},
};
const creatures={
  skulk:['Goblin Warrior','R',3],bulwark:['Golem','C',5],viper:['Snake','G',3],wight:['Spirit','B',4],
  conductor:['Elemental','U',4],wyrm:['Dragon','R',7],thornling:['Treefolk','G',2],wisp:['Spirit','B',2],
  parish:['Horror','B',6],seerspark:['Planeswalker','U',6],
};
const v=(x,y,z)=>[x,y,z];
const angle=Math.PI/2;
function heroModel(id){
  const s=suits[id];
  const shape=new Kit(Object.keys(HEROES).indexOf(id)*.097+.041);
  const add=(bone,g,color,p,r,s,glow)=>shape.part(bone,g,color,{p,r,s,glow,shade:.08});
  const {cloth,deep,metal,edge,skin,hair,style,gear,bulk}=s;
  const bone=(...args)=>shape.bone(...args);
  const solid=(node,r,h,c,p,scale)=>add(node,ball(r,10,7),c,p,undefined,scale);
  bone('root',null);
  bone('body','root');
  bone('hips','body',v(0,.88,0));
  add('hips',cyl(.22*bulk,.28*bulk,.2,8),deep,v(0,0,0),undefined,v(1,1,.7));
  for(const side of [-1,1]){
    const suffix=side<0?'L':'R';
    const leg=bone('leg'+suffix,'hips',v(side*.145*bulk,-.06,0));
    add(leg,cyl(.113*bulk,.085*bulk,.43,7),cloth,v(0,-.19,0));
    const shin=bone('shin'+suffix,leg,v(0,-.39,0));
    add(shin,cyl(.084*bulk,.086*bulk,.33,7),deep,v(0,-.14,0));
    add(shin,box(.085*bulk,.25,.025),metal,v(0,-.13,.082),v(.05,0,0));
    add(shin,box(.146*bulk,.1,.255),deep,v(0,-.36,.053));
    add(shin,box(.12*bulk,.037,.11),metal,v(0,-.34,.145));
  }
  bone('torso','hips',v(0,.08,0));
  add('torso',cyl(.267*bulk,.153*bulk,.48,8),cloth,v(0,.26,0),undefined,v(1,1,.69));
  add('torso',cyl(.173*bulk,.18*bulk,.06,8),metal,v(0,.045,0),undefined,v(1,1,.8));
  add('torso',gem(.085),edge,v(0,.057,.137),undefined,v(1,.76,.32));
  const plate=style==='lion'||style==='knight';
  if(plate){
    add('torso',gem(.28),metal,v(0,.33,.105),undefined,v(bulk,.95,.31));
    add('torso',gem(.12),edge,v(0,.34,.187),undefined,v(.72,1,.23));
  }else{
    for(const side of [-1,1])add('torso',box(.075,.42,.026),edge,v(side*.108,.28,.13),v(-.16,0,side*.26));
    add('torso',cyl(.14,.22,.16,6),deep,v(0,.48,0),undefined,v(1,1,.79));
  }
  // Each garment has a separate swinging panel.
  bone('mantle','torso',v(0,.43,-.15));
  add('mantle',cyl(.14*bulk,.33*bulk,style==='flare'?.52:.83,6),deep,v(0,style==='flare'?-.24:-.39,-.015),v(.19,0,0),v(1,1,.25));
  for(const side of [-1,1]) add('mantle',box(.034,style==='flare'?.44:.69,.022),edge,v(side*.145*bulk,style==='flare'?-.22:-.32,-.073),v(.14,0,side*.12));
  if(style==='fern'||style==='scale'){
    for(let i=0;i<7;i++){
      const sign=i%2?1:-1;
      add('torso',gem(.115),i%2?metal:edge,v(sign*(.11+i*.017),.47-i*.041,.09),v(.4,0,sign*.8),v(.58,1,.34));
    }
  }
  for(const side of [-1,1]){
    const suffix=side<0?'L':'R';
    const arm=bone('arm'+suffix,'torso',v(side*.245*bulk,.43,0));
    add(arm,ball(plate?.159:.116,8,5),plate?metal:cloth,v(0,-.015,0),undefined,v(1,.7,1.02));
    add(arm,cyl(.074,.065,.25,6),cloth,v(0,-.131,0));
    if(plate)add(arm,gem(.085),edge,v(side*.07,.027,.07),undefined,v(1,.56,.45));
    const fore=bone('fore'+suffix,arm,v(0,-.252,0));
    add(fore,cyl(.071,.063,.21,6),plate?metal:deep,v(0,-.108,0));
    add(fore,cyl(.073,.074,.041,6),edge,v(0,-.177,0));
    solid(fore,.062,.062,skin,v(0,-.234,.011),v(.89,1.06,.87));
    bone('hand'+suffix,fore,v(0,-.225,.048));
  }
  bone('head','torso',v(0,.515,.014));
  add('head',cyl(.077,.089,.15,7),skin,v(0,.021,0));
  solid('head',.173,.16,skin,v(0,.182,.029),v(.86,1.17,.87));
  add('head',gem(.116),skin,v(0,.166,.116),undefined,v(.7,.9,.37));
  for(const side of [-1,1]){
    add('head',ball(.054,6,4),skin,v(side*.143,.164,.024));
    add('head',box(.05,.022,.012),deep,v(side*.061,.206,.161),v(0,side*.26,side*.12));
    add('head',box(.026,.009,.012),style==='scale'?'#ffe888':'#f6e7dc',v(side*.059,.207,.171),undefined,undefined,true);
  }
  add('head',gem(.035),skin,v(0,.178,.171),undefined,v(.6,.84,.75));
  add('head',box(.07,.01,.012),'#614940',v(0,.126,.162));
  add('head',ball(.174,9,6),hair,v(0,.244,-.008),undefined,v(.93,.77,.96));
  if(style==='lion'){
    add('head',ball(.255,8,6),hair,v(0,.16,-.051),undefined,v(1,1.15,.8));
    for(const side of [-1,1]){
      add('head',cone(.085,.19,5),hair,v(side*.146,.338,.012),v(0,0,side*-.48));
      add('head',gem(.13),hair,v(side*.145,.076,.068),undefined,v(.61,1.5,.52));
    }
    add('head',ball(.107,8,4),'#f3e1b9',v(0,.142,.172),undefined,v(1.02,.67,.62));
    add('head',gem(.035),deep,v(0,.172,.23),undefined,v(1.25,.62,.52));
  }
  if(style==='tidal'||style==='flare'||style==='fern'){
    for(let i=0;i<5;i++){
      const tilt=(i-2)*.38;
      add('head',cone(style==='flare'?.087:.064,style==='flare'?.32:.19,5),hair,v((i-2)*.06,.285+i*.015,-i*.017),v(-.46,0,tilt));
    }
  }
  if(style==='fern'){
    for(const side of [-1,1]){
      add('head',cone(.044,.19,4),skin,v(side*.166,.202,.018),v(0,0,side*-1.28));
      for(let i=0;i<3;i++)add('head',gem(.06),hair,v(side*.101,.16-i*.075,-.113),undefined,v(.64,1.06,.62));
    }
  }
  if(style==='veil'||style==='scale'){
    add('head',ring(.165,.018,12),edge,v(0,.218,-.052));
    if(style==='veil')add('head',gem(.053),metal,v(0,.314,.115),undefined,v(.72,1.2,.45));
    else{
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        add('head',cyl(.027,.037,.27,5),hair,v(Math.cos(a)*.16,.273,Math.sin(a)*.107),v(.24,0,-Math.cos(a)*.93));
        add('head',gem(.033),metal,v(Math.cos(a)*.253,.342,Math.sin(a)*.125));
      }
      add('head',gem(.077),metal,v(0,.247,.15),undefined,v(1.23,.8,.31));
    }
  }
  if(style==='clock'||style==='knight'){
    add('head',gem(.123),hair,v(0,.106,.115),undefined,v(.9,.63,.45));
    if(style==='clock')for(const side of [-1,1])add('head',ring(.033,.007,8),edge,v(side*.06,.205,.18));
  }
  const grip='handR', other='handL';
  if(gear==='maul'||gear==='sword'||gear==='lantern'){
    add(grip,cyl(.03,.037,gear==='sword'?.25:.87,6),deep,v(0,.2,.034));
    if(gear==='maul'){
      add(grip,box(.34,.2,.18),metal,v(0,.63,.04));
      add(grip,cyl(.076,.076,.365,8),edge,v(0,.63,.04),v(0,0,angle));
    }else if(gear==='sword'){
      add(grip,box(.24,.039,.07),edge,v(0,.29,.04));
      add(grip,gem(.42),metal,v(0,.584,.04),undefined,v(.21,.9,.08));
    }else{
      add(grip,ring(.137,.025,8),metal,v(0,.67,.04));
      add(grip,gem(.093),edge,v(0,.67,.04),undefined,undefined,true);
    }
  }
  if(gear==='sword'){
    add(other,cyl(.264,.2,.047,6),metal,v(0,-.02,.07),v(angle,0,0),v(1,1,1.21));
    add(other,gem(.178),edge,v(0,-.02,.103),undefined,v(.83,1.2,.26));
  }
  if(gear==='bow'){
    add(grip,ring(.318,.029,10),edge,v(0,.08,.079),v(0,angle,0),v(.38,1,1));
    add(grip,box(.012,.588,.012),metal,v(0,.08,.164));
  }
  if(gear==='glass'||gear==='astrolabe'||gear==='gauntlet'||gear==='dagger'){
    add(grip,gem(gear==='dagger'?.16:.095),edge,v(0,.098,.12),undefined,gear==='dagger'?v(.24,1,.58):undefined,true);
    if(gear!=='dagger')add(grip,ring(.12,.014,9),metal,v(0,.098,.12));
    if(gear==='astrolabe')add(grip,ring(.174,.016,10),edge,v(0,.098,.12),v(0,angle/2,0));
  }
  return {bones:shape.blueprint(),look:{size:HEROES[id].size,body:'hero',style,gear,height:s.height}};
}
export function modelFor(id){
  if(modelCache.has(id))return modelCache.get(id);
  let blueprint;
  if(Object.hasOwn(HEROES,id))blueprint=heroModel(id);
  else {
    const [type,color,power]=creatures[id];
    blueprint=blueprintFor({id:'party-rpg-'+id,color,cost:String(power)+(color==='C'?'':color),type:'Creature',
      typeLine:'Creature — '+type,toughness:power,keywords:id==='wyrm'?['flying']:[]});
  }
  modelCache.set(id,blueprint);
  return blueprint;
}
