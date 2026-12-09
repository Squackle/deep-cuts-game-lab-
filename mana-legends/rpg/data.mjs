export const COLORS = Object.freeze({
  W:{label:'White', tint:'#f1cf83'}, U:{label:'Blue', tint:'#78cfe8'}, B:{label:'Black', tint:'#cd9be9'},
  R:{label:'Red', tint:'#fc9979'}, G:{label:'Green', tint:'#94d5a0'},
});
export const ELEMENTS = {
  steel:{label:'Steel',tint:'#d3dfe3'}, light:{label:'Light',tint:'#ffe0a0'}, frost:{label:'Frost',tint:'#84dafe'},
  shade:{label:'Shade',tint:'#d892ff'}, fire:{label:'Fire',tint:'#ff8051'}, storm:{label:'Storm',tint:'#f3d26e'},
  nature:{label:'Nature',tint:'#8adea3'}, time:{label:'Time',tint:'#98e9e1'},
};
export const STATUS = {
  guard:{name:'Guard',label:'Incoming damage is halved.'},
  shield:{name:'Shield',label:'Absorbs damage before health.'},
  power:{name:'Empowered',label:'Deals more damage.'},
  regen:{name:'Renewal',label:'Recovers health at the start of each turn.'},
  haste:{name:'Haste',label:'Acts sooner.'},
  slow:{name:'Slow',label:'Acts later.'},
  exposed:{name:'Exposed',label:'Takes increased damage.'},
  poison:{name:'Poison',label:'Loses health at the start of each turn.'},
  burn:{name:'Burning',label:'Takes fire damage at the start of each turn.'},
};
const dmg = (power,extra={})=>({op:'damage',power,...extra});
const boon = (status,turns,value,who)=>({op:'status',status,turns,value,who});
const heal = power=>({op:'heal',power});
const ability=(name,element,target,cooldown,description,effects,options={})=>({name,element,target,cooldown,description,effects,...options});
const spell=(name,element,target,cooldown,description,effects)=>ability(name,element,target,cooldown,description,effects,{reference:name});
const ultimate=(name,element,target,cooldown,description,effects,reference)=>ability(name,element,target,cooldown,description,effects,{ultimate:true,reference});
const passive=(name,description)=>({name,description});
const stats=(hp,attack,magic,defense,resist,speed)=>({hp,attack,magic,defense,resist,speed});
const basic=(name,power,element='steel')=>ability(name,element,'enemy',0,'Strike one enemy.',[dmg(power)],{melee:element==='steel',basic:true});
export const DEFEND=ability('Defend','steel','self',0,'Halve incoming damage through your next turn.',[boon('guard',1,.5)],{defend:true});

export const HEROES = Object.freeze({
  aurel:{
    name:'Aurel Sunmane', identity:'W',role:'Guardian · Healer', rarity:'Rare', size:1.1, portrait:'aurel',
    reference:'Ajani Goldmane', lore:'A wandering leonine shieldbearer, Aurel carries a broken gate key across the provinces. Every village he has saved has tied a thread to its handle.',
    stats:stats(192,34,32,29,23,78),
    basic:basic('Greatmaul',23),
    passive:passive('Lion’s Promise','After Defend, the ally with the lowest health ratio also gains a shield.'),
    spells:[
      spell('Healing Salve','light','ally',2,'Restore a large amount of health to one ally.',[heal(60)]),
      spell('Shelter','light','ally',2,'Shield and cleanse one ally.',[boon('shield',2,48),{op:'cleanse'}]),
      spell('Reprisal','light','enemy',2,'Deal light damage. Gain Guard.',[dmg(41),boon('guard',1,.5,'self')]),
    ],
    signature:ultimate('First Light','light','allAllies',4,'Heal the party and shield every living ally.',[heal(48),boon('shield',2,36)],'Dawn Charm'),
  },
  iven:{
    name:'Iven Tideglass', identity:'U',role:'Controller', rarity:'Rare', size:.96, portrait:'iven',
    reference:'Jace Beleren', lore:'Iven maps the currents between sleeping minds. He joined the expedition when every dream in the city showed the same flood.',
    stats:stats(139,28,40,14,25,104),
    basic:basic('Glass Needle',18,'frost'),
    passive:passive('Read the Current','Interrupting a charge immediately pulls your next turn forward.'),
    spells:[
      spell('Counterspell','frost','enemy',3,'Interrupt a charged attack. Delay the target if it is not charging.',[{op:'interrupt',power:18}]),
      spell('Unsummon','frost','enemy',2,'Deal frost damage and delay one enemy’s next turn.',[dmg(25),{op:'delay',power:6},boon('slow',2,.25)]),
      spell('Ice Over','frost','enemy',2,'Deal frost damage and weaken the target’s defenses.',[dmg(40),boon('exposed',2,.27)]),
    ],
    signature:ultimate('Glass Undertow','frost','allEnemies',5,'Hit all enemies, interrupt charges and slow the survivors.',[dmg(48),{op:'interrupt',power:10},boon('slow',2,.25)],'Aetherize'),
  },
  mara:{
    name:'Mara Veilkeeper',identity:'B',role:'Necromancer · Attrition',rarity:'Rare',size:.98,portrait:'mara',
    reference:'Liliana Vess',lore:'Mara keeps a lantern at the border between departure and return. She lends its light only to those with unfinished promises.',
    stats:stats(147,27,47,18,23,81),
    basic:basic('Grave Needle',22,'shade'),
    passive:passive('Borrowed Breath','Restore a little health to Mara when an enemy falls.'),
    spells:[
      spell('Murder','shade','enemy',3,'Strike one enemy with heavy dark magic.',[dmg(76)]),
      spell('Dark Ritual','shade','self',3,'Empower yourself and advance your next turn.',[boon('power',3,.47),{op:'advance',power:5}]),
      spell('Doom Blade','shade','enemy',2,'Drain health. Deal extra damage to targets without a shade affinity.',[dmg(42,{drain:true,unlike:'shade'})]),
    ],
    signature:ultimate('Call Across the Veil','shade','fallen',4,'Return an ally at 55% health. With everyone alive, summon a temporary Wisp.',[{op:'revive',power:.55}], 'Zombify'),
  },
  rhea:{
    name:'Rhea Cinderhand',identity:'R',role:'Burst · Burning',rarity:'Rare',size:.96,portrait:'rhea',
    reference:'Chandra Nalaar',lore:'The foundries once taught Rhea to hold a steady flame. She left after discovering a fire that answered only when she let it run.',
    stats:stats(142,30,46,16,19,96),
    basic:basic('Ember Flick',22,'fire'),
    passive:passive('Flashpoint','Rhea’s fire abilities hit harder against enemies already Burning.'),
    spells:[
      spell('Lightning Bolt','storm','enemy',2,'Strike one enemy with concentrated storm damage.',[dmg(61)]),
      spell('Shock','fire','enemy',1,'Deal quick fire damage and apply Burning.',[dmg(32),boon('burn',3,16)]),
      spell('Flame Slash','fire','enemy',2,'Deal heavy fire damage to one enemy.',[dmg(61)]),
    ],
    signature:ultimate('Sundown Eruption','fire','allEnemies',4,'Scorch every enemy and apply a longer Burning effect.',[dmg(53),boon('burn',3,20)],'Rolling Thunder'),
  },
  senn:{
    name:'Senn Rootwalker',identity:'G',role:'Support · Renewal',rarity:'Rare',size:.96,portrait:'senn',
    reference:'Nissa Revane',lore:'Senn listens to roots beneath streets and ruined bridges. The trees have been holding the old causeway together longer than the masons have known.',
    stats:stats(154,33,36,19,24,88),
    basic:basic('Thorn Arrow',27,'nature'),
    passive:passive('Deep Roots','Whenever Senn heals an ally, their next turn comes a little sooner.'),
    spells:[
      spell('Giant Growth','nature','ally',2,'Empower and shield an ally.',[boon('power',2,.36),boon('shield',2,34)]),
      spell('Regrowth','nature','ally',2,'Restore health and reduce every active cooldown by one turn.',[heal(43),{op:'recharge',power:1}]),
      spell('Fog','nature','allAllies',3,'Grant Guard to every living ally.',[boon('guard',1,.5)]),
    ],
    signature:ultimate('Heart of the Grove','nature','allAllies',5,'Heal the party, grant Renewal and summon a Thornling if there is room.',[heal(31),boon('regen',3,23),{op:'summon',summon:'thornling'}],'Awakening'),
  },
  darian:{
    name:'Darian Ironward',identity:'W',role:'Defender · Vanguard',rarity:'Epic',size:1.08,portrait:'darian',
    reference:'Gideon Jura',lore:'Darian is a retired bridge captain. The marks on his shield belong to the people who made it across, and the empty brass band is for those still coming.',
    stats:stats(210,41,22,33,18,72),
    basic:basic('Shield Edge',30),
    passive:passive('Hold Fast','Whenever Darian uses Defend, deal a small amount of damage to each enemy.'),
    spells:[
      spell('Smite','steel','enemy',2,'Strike an enemy, expose it and delay its next turn.',[dmg(39),boon('exposed',2,.26),{op:'delay',power:3}]),
      spell('Valor Made Real','light','ally',2,'Shield a vulnerable ally and take Guard yourself.',[boon('shield',2,58),boon('guard',1,.5,'self')]),
      spell('Brave the Elements','light','allAllies',4,'Cleanse all allies and give them a small shield.',[{op:'cleanse'},boon('shield',1,27)]),
    ],
    signature:ultimate('Siege of Light','light','allEnemies',4,'Strike the entire enemy formation while guarding yourself.',[dmg(68,{physical:true}),boon('guard',2,.5,'self')],'Wrath of God'),
  },
  sahir:{
    name:'Sahir Meridian',identity:'WU',role:'Chronomancer',rarity:'Legendary',size:1.01,portrait:'sahir',
    reference:'Teferi, Hero of Dominaria',lore:'Sahir records each sunset in a brass astrolabe. He began his latest journey after finding a day the instrument had counted twice.',
    stats:stats(150,23,42,18,29,102),
    basic:basic('Clockwork Spark',21,'time'),
    passive:passive('Timekeeper','Advancing another ally’s turn also grants them a small shield.'),
    spells:[
      spell('Time Warp','time','ally',3,'Pull an ally’s next turn much closer and grant Haste.',[{op:'advance',power:10},boon('haste',2,.31)]),
      spell('Delay','time','enemy',3,'Interrupt a charged attack and leave the target Slowed.',[{op:'interrupt',power:17},boon('slow',2,.32)]),
      spell('Blink of an Eye','time','ally',2,'Cleanse and shield an ally.',[{op:'cleanse'},boon('shield',2,44)]),
    ],
    signature:ultimate('The Hour Between','time','allEnemies',5,'Damage and delay all enemies, then advance the party.',[dmg(44),{op:'delay',power:10},{op:'advance',power:5,who:'allAllies'}],'Teferi’s Protection'),
  },
  nyxara:{
    name:'Nyxara Reedscale',identity:'BG',role:'Poison · Execution',rarity:'Legendary',size:.99,portrait:'nyxara',
    reference:'Vraska the Unseen',lore:'Nyxara knows the names of the rivers beneath the marsh. She defends them with poisons that spare the reeds and turn iron brittle.',
    stats:stats(162,38,36,22,23,91),
    basic:basic('Venom Knife',26),
    passive:passive('Fenborn','Poison Nyxara applies deals 35% more damage.'),
    spells:[
      spell('Poison the Cup','shade','enemy',2,'Apply Poison and expose the target.',[boon('poison',4,19),boon('exposed',2,.3)]),
      spell('Putrefy','nature','enemy',2,'Shatter a shield, then hit harder if the target is Poisoned.',[{op:'breakShield'},dmg(48,{exploit:'poison'})]),
      spell('Consume Strength','nature','enemy',2,'Drain health from the target and empower yourself.',[dmg(35,{drain:true}),boon('power',2,.29,'self')]),
    ],
    signature:ultimate('Blackwater Verdict','shade','allEnemies',4,'Strike all enemies. Poisoned targets and targets under 30% health take extra damage.',[dmg(53,{exploit:'poison',execute:true})],'Vraska’s Contempt'),
  },
});
export const STARTERS=['aurel','iven','rhea','senn'];
export const RARITY=[
  {name:'Rare',weight:78,echoes:9},{name:'Epic',weight:14,echoes:15},{name:'Legendary',weight:8,echoes:24},
];

const enemy=(name,look,affinity,weak,resistant,base,attack,spells=[],extra={})=>
  ({name,look,affinity,weak,resistant,stats:base,basic:attack,spells,...extra});
export const ENEMIES={
  skulk:enemy('Flint Goblin','goblin','fire',['frost'],['fire'],stats(122,29,16,13,12,86),basic('Flint Knife',18),[
    ability('Ambush','steel','enemy',2,'Exposes a wounded target.',[dmg(21),boon('exposed',2,.24)],{melee:true})]),
  bulwark:enemy('Causeway Sentinel','golem','steel',['storm'],['steel'],stats(216,35,19,30,18,65),basic('Stone Ram',24),[
    ability('Brace','steel','self',3,'Raises a heavy shield.',[boon('shield',2,46)])]),
  viper:enemy('Fen Viper','snake','nature',['fire'],['nature'],stats(150,29,28,15,20,98),basic('Fanged Snap',20),[
    ability('Venom Spit','nature','enemy',3,'Poisons one target.',[dmg(22),boon('poison',3,13)])]),
  wight:enemy('Lantern Wight','wight','shade',['light'],['shade'],stats(197,23,36,15,23,81),basic('Grief Bolt',23,'shade'),[
    ability('Stolen Breath','shade','enemy',2,'Drains one target.',[dmg(37,{drain:true})]),
    ability('Night Ward','shade','ally',3,'Shields an ally.',[boon('shield',2,39)])]),
  conductor:enemy('Storm Herald','storm','storm',['nature'],['storm'],stats(380,34,41,22,29,95),basic('Arc Lash',25,'storm'),[
    ability('Ball Lightning','storm','enemy',2,'Exposes one hero.',[dmg(37),boon('exposed',2,.25)])],{
      windup:'Tempest Call', danger:ability('Tempest Call','storm','allEnemies',0,'A storm strikes the entire party.',[dmg(52),boon('slow',2,.25)])}),
  wyrm:enemy('Riftbound Wyrm','dragon','fire',['frost','light'],['fire'],stats(920,45,45,28,29,88),basic('Ashfang',24),[
    ability('Scalding Breath','fire','enemy',2,'Burns one hero.',[dmg(40),boon('burn',2,16)])],{
      boss:true,windup:'Riftfall', danger:ability('Riftfall','fire','allEnemies',0,'Fire crashes into the entire party.',[dmg(58),boon('burn',2,14)]),
      apex:ability('Fracture the Gate','shade','allEnemies',0,'A second blast inflicts Exposure.',[dmg(67),boon('exposed',2,.28)])}),
  thornling:enemy('Thornling','thorn','nature',['fire'],[],stats(66,30,21,12,14,94),basic('Briar Dart',22,'nature')),
  wisp:enemy('Veil Wisp','wight','shade',['light'],[],stats(65,26,26,12,16,99),basic('Veil Spark',24,'shade')),
};

export const CHAPTER = {
  title:'The Shattered Causeway', plane:'The Orivale frontier', description:'An ancient gate is waking beneath the aqueduct. Cross the ruined causeway, follow the lanterns, and reach the breach before it opens.',
};
export const CAMPAIGN=[
  {id:'lantern-crossing',name:'Lantern Crossing',kind:'Skirmish',field:'crossing',foes:['skulk','skulk','bulwark'],seals:4,xp:45,description:'A pair of ambushers shelters behind a stone sentinel.'},
  {id:'below-the-aqueduct',name:'Below the Aqueduct',kind:'Skirmish',field:'fen',foes:['viper','wight','viper'],seals:5,xp:55,description:'Cleanse the viper’s poison before the wight drains your healers.'},
  {id:'the-storm-choir',name:'The Storm Choir',kind:'Elite',field:'storm',foes:['conductor','bulwark'],seals:6,xp:65,description:'Interrupt the Herald when Tempest Call appears in the turn order.'},
  {id:'the-last-watch',name:'The Last Watch',kind:'Elite',field:'fen',foes:['wight','conductor','skulk'],seals:7,xp:75,description:'The wight shields the Herald. Break their formation early.'},
  {id:'wyrm-at-the-gate',name:'Wyrm at the Gate',kind:'Boss',field:'rift',foes:['wyrm','wight'],seals:12,xp:115,description:'Read the Wyrm’s charged attacks. It calls for help as the gate fractures.'},
];
export const ACHIEVEMENTS=[
  {id:'crossing',title:'Across the Causeway',text:'Win your first encounter.',seals:2,test:s=>s.victories.length>0},
  {id:'company',title:'Company Assembled',text:'Recruit six distinct heroes.',seals:3,test:s=>Object.keys(s.owned).length>=6},
  {id:'tempered',title:'Tempered in Battle',text:'Upgrade an ability.',seals:3,test:s=>Object.values(s.owned).some(h=>h.upgrade)},
  {id:'closed',title:'Gatekeeper',text:'Defeat the Riftbound Wyrm.',seals:5,test:s=>s.victories.includes('wyrm-at-the-gate')},
  {id:'full',title:'Eight Horizons',text:'Recruit every hero.',seals:6,test:s=>Object.keys(s.owned).length===Object.keys(HEROES).length},
];
export const title = id=>HEROES[id]?.name||ENEMIES[id]?.name;
export const cardReference = name=>name?'https://scryfall.com/search?q='+encodeURIComponent('!"'+name.replace('’',"'")+'"'):null;
export const portrait = id=>new URL('../assets/rpg/'+HEROES[id].portrait+'.webp',import.meta.url).href;
