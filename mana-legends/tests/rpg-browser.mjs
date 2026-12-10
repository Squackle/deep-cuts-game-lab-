import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {CAMPAIGN} from '../rpg/data.mjs';
import {commands,replay} from '../rpg/combat.mjs';
import {SAVE_KEY,fresh} from '../rpg/save.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.MANA_BROWSER_URL||'http://127.0.0.1:3000/mana-legends/';
const shots=process.env.MANA_BROWSER_SHOTS;
const seed=14;
async function use(viewport,run,save,flags=[]){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--enable-unsafe-swiftshader',...flags]});
  try{
    const touch=viewport.width<500;
    const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
    page.on('dialog',d=>d.dismiss());
    const errors=[], assetErrors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400&&r.url().includes('/mana-legends/'))assetErrors.push(r.url());});
    await page.addInitScript(({seed,save,key})=>{
      Object.defineProperty(Crypto.prototype,'getRandomValues',{value(array){array.fill(seed);return array;}});
      if(save&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));
    },{seed,save,key:SAVE_KEY});
    await page.goto(base,{waitUntil:'domcontentloaded'});
    const checkWidth=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
    const shot=async name=>{
      if(shots){await mkdir(shots,{recursive:true});await page.screenshot({path:join(shots,name+'.png'),fullPage:true});}
    };
    try{
      await run(page,checkWidth,shot,touch?'tap':'click');
    }catch(e){await shot('failure-'+viewport.width);throw e;}
    assert.deepEqual(errors,[]);
    assert.deepEqual(assetErrors,[]);
  }finally{await browser.close();}
}
const readSave=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
const battleState=async page=>{
  const record=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('mana-legends-rpg-session')));
  return record?replay(record.setup,record.actions):null;
};
const priority=(state)=>{
  const charge=state.units.find(u=>u.side==='enemy'&&u.charging&&u.hp);
  const opponent=state.units.filter(u=>u.side==='enemy'&&u.hp).sort((a,b)=>a.hp-b.hp)[0];
  const moves=commands(state).filter(m=>!m.disabled);
  const inter=charge&&moves.find(m=>m.ability.effects.some(e=>e.op==='interrupt'));
  if(inter)return [inter,charge.id];
  const move=moves.filter(m=>['enemy','allEnemies'].includes(m.ability.target)).sort((a,b)=>{
    const value=x=>(x.ability.effects.find(e=>e.op==='damage')?.power||0)+(x.ability.target==='allEnemies'?20:0);
    return value(b)-value(a);
  })[0];
  return [move,opponent.id];
};
async function actualMove(page,move,target,input='click'){
  await page.locator('[data-command="'+move.id+'"]')[input]();
  if(move.choices.length>1&&move.ability.target==='enemy'){
    const index=move.choices.indexOf(target);
    await page.locator('.target-options button.choice').nth(index)[input]();
  }
}

test('desktop battle from the menu through targeting, victory, earned seals, and a persistent summon', {timeout:105000},async()=>{
  const save=fresh(seed);
  save.lastIdle=Date.now()-3*60*60*1000;
  save.settings={...save.settings,motion:false,quality:'low',speed:4};
  await use({width:1440,height:900},async(page,noOverflow,shot)=>{
    await page.getByRole('heading',{name:'Mana Legends'}).waitFor();
    await noOverflow();await shot('desktop-home');
    await page.getByRole('link',{name:'Begin campaign'}).click();
    await page.getByRole('button',{name:'Enter Lantern Crossing'}).click();
    await page.locator('.actor-hit.party').first().waitFor();
    assert.equal(await page.locator('.actor-hit.party').count(),4);
    assert.equal(await page.locator('.actor-hit.enemy').count(),3);
    await page.waitForFunction(()=>Number(document.querySelector('canvas').dataset.frames)>0);
    assert.equal(await page.locator('canvas').getAttribute('data-renderer'),'webgl');
    await noOverflow();await shot('battlefield-desktop');
    await page.getByRole('button',{name:'Pause',exact:true}).click();
    await page.getByText('Battle paused',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Resume battle'}).click();
    const first=await battleState(page);
    const ice=page.getByRole('button',{name:'Ice Over',exact:true});
    await ice.focus();
    await page.keyboard.press('Enter');
    const target=page.getByRole('button',{name:/^Select Causeway Sentinel/});
    await target.click();
    await page.waitForFunction(()=>Number(document.querySelector('.actor-hit.enemy:last-child [role=meter]').getAttribute('aria-valuenow'))<216);
    let state=await battleState(page);
    assert(state.actions>first.actions);
    let reacted=false;
    while(state&&!state.result){
      const pass=page.getByRole('button',{name:'Pass priority'});
      if(await pass.isVisible()){
        const dismiss=page.getByRole('button',{name:'Dismiss',exact:true});
        if(!reacted&&await dismiss.isVisible()&&await dismiss.isEnabled()){await dismiss.click();reacted=true;}
        else await pass.click();
      }else if(state.units.find(u=>u.id===state.active)?.hero&&!state.window){
        await page.getByRole('button',{name:'Attack',exact:true}).waitFor();
        const [move,id]=priority(state);
        await actualMove(page,move,id);
      }else await page.waitForTimeout(140);
      state=await battleState(page);
    }
    assert(reacted,'A counter was played on an enemy turn');
    await page.getByRole('heading',{name:'Victory',exact:true}).waitFor();
    assert.equal((await readSave(page)).seals,6);
    await page.getByRole('link',{name:'Planar Gate',exact:true}).filter({visible:true}).last().click();
    await page.getByRole('button',{name:/Summon 1 ·/}).click();
    await page.getByRole('dialog').getByRole('heading',{name:'Gate opened'}).waitFor();
    const after=await readSave(page);
    assert.equal(after.history.length,1);
    assert.equal(after.seals,5);
    await page.reload();
    await page.getByRole('button',{name:'View last reveal'}).click();
    await page.getByRole('dialog').getByRole('heading',{name:'Gate opened'}).waitFor();
    assert.equal((await readSave(page)).seals,5);
    await page.getByRole('button',{name:'Done',exact:true}).click();
    await page.getByRole('link',{name:'Mana Legends home'}).click();
    await page.getByRole('button',{name:'Claim idle rewards'}).click();
    await page.getByText('Claimed 3 idle seals.').waitFor();
    assert.equal((await readSave(page)).seals,8);
    await page.getByRole('link',{name:'Arena',exact:true}).click();
    await page.getByRole('button',{name:'Fight Lantern Company'}).click();
    await page.getByRole('dialog').getByRole('heading',{name:/Victory|Defeat/}).waitFor();
    await shot('planar-gate-reveal');
  },save);
});

test('touchscreen party, spellbook, ten summons, and a boss telegraph and interrupt', {timeout:90000},async()=>{
  const save=fresh(seed);
  save.lastIdle=Date.now()-2*60*60*1000;
  save.seals=14;save.echoes=50;save.pity=9;
  save.victories=CAMPAIGN.slice(0,4).map(st=>st.id);save.wins=4;
  for(const hero of Object.values(save.owned))hero.xp=240;
  save.settings={...save.settings,motion:false,quality:'low',speed:4};
  await use({width:390,height:844},async(page,noOverflow,shot,touch)=>{
    await page.getByRole('link',{name:'Heroes',exact:true}).tap();
    await page.getByRole('heading',{name:'Heroes',exact:true}).waitFor();
    await page.getByRole('button',{name:'Compare heroes'}).tap();
    await page.getByRole('dialog').getByLabel('Second hero').selectOption('darian');
    await page.getByRole('dialog').getByText('Darian Ironward',{exact:true}).last().waitFor();
    await page.getByRole('button',{name:'Close',exact:true}).tap();
    await page.getByRole('link',{name:'Summoning',exact:true}).tap();
    await page.getByRole('button',{name:/Summon 10/}).tap();
    await page.getByRole('heading',{name:'Gate opened · 1 of 10'}).waitFor();
    await page.getByRole('button',{name:'Next',exact:true}).tap();
    await page.getByRole('heading',{name:'Gate opened · 2 of 10'}).waitFor();
    await page.getByRole('button',{name:'Done',exact:true}).tap();
    const after=await readSave(page);
    assert.equal(after.history.length,10);
    assert.equal(after.history.at(-1).guaranteed,true);
    const newHero=after.history.at(-1).hero;
    await page.getByRole('link',{name:'Party Formation',exact:true}).tap();
    await page.getByRole('button',{name:/Position 4 ·/}).first().tap();
    await page.getByRole('button',{name:/^Assign .* to position 4$/}).last().waitFor();
    const recruit=page.locator('.party-grid .hero-tile').filter({hasText:newHero==='mara'?'Mara Veilkeeper':
      newHero==='darian'?'Darian Ironward':newHero==='sahir'?'Sahir Meridian':'Nyxara Reedscale'});
    await recruit.tap();
    await page.getByRole('button',{name:'Save formation'}).tap();
    await page.getByRole('button',{name:'Formation saved'}).waitFor();
    assert.equal((await readSave(page)).party[3],newHero);
    await page.getByRole('link',{name:'Spellbook',exact:true}).tap();
    await page.getByRole('button',{name:'Iven Tideglass',exact:true}).tap();
    await page.getByText('Counterspell',{exact:true}).waitFor();
    const reference=await page.getByRole('link',{name:/Card reference/}).first().getAttribute('href');
    assert.equal(new URL(reference).origin,'https://scryfall.com');
    await page.getByRole('link',{name:'Campaign',exact:true}).tap();
    await page.getByRole('button',{name:'Enter Wyrm at the Gate'}).tap();
    await page.waitForFunction(()=>Number(document.querySelector('canvas').dataset.frames)>0);
    let seen=false,reacted=false;
    for(let i=0;i<50&&!(seen&&reacted);i++){
      const state=await battleState(page);
      const attacker=state.units.find(u=>u.id===state.active);
      const pass=page.getByRole('button',{name:'Pass priority'});
      if(await pass.isVisible()){
        const instant=page.locator('section.battle-controls button.command:not([disabled])').first();
        if(!reacted&&await instant.count()){await instant.tap();reacted=true;}
        else await pass.tap();
        await page.waitForTimeout(160);
        continue;
      }
      if(!attacker?.hero||state.window){await page.waitForTimeout(120);continue;}
      await page.getByRole('button',{name:'Attack',exact:true}).waitFor();
      if(!seen&&state.units.some(u=>u.charging)&&attacker.kind==='iven'){
        await page.getByText('Incoming attack',{exact:true}).waitFor();
        await page.locator('#toast').waitFor({state:'hidden'});
        await noOverflow();await shot('boss-mobile');
        await page.getByRole('button',{name:'Counterspell',exact:true}).tap();
        await page.getByRole('button',{name:'Riftbound Wyrm',exact:true}).tap();
        await page.locator('.float.interrupt').first().waitFor();
        seen=true;
        continue;
      }
      await actualMove(page,commands(state).find(m=>m.id==='defend'),attacker.id,touch);
    }
    assert(seen,'Iven receives a turn while the Wyrm charges');
    assert(reacted,'Veil Fog was played on an enemy turn');
    const beforeClaim=(await readSave(page)).seals;
    await page.getByRole('link',{name:'Mana Legends home'}).tap();
    await page.getByRole('button',{name:'Claim idle rewards'}).tap();
    await page.getByText('Claimed 2 idle seals.').waitFor();
    assert.equal((await readSave(page)).seals,beforeClaim+2);
    await page.getByRole('link',{name:'Arena',exact:true}).tap();
    await page.getByRole('button',{name:'Fight Lantern Company'}).tap();
    await page.getByRole('dialog').getByRole('heading',{name:/Victory|Defeat/}).waitFor();
    await noOverflow();
  },save);
});

test('Canvas-independent cutouts load when WebGL is disabled', {timeout:22000},async()=>{
  const save=fresh(seed);
  save.settings.motion=false;
  await use({width:390,height:844},async(page,noOverflow)=>{
    await page.getByRole('link',{name:'Begin campaign'}).tap();
    await page.getByRole('button',{name:'Enter Lantern Crossing'}).tap();
    await page.locator('canvas[data-renderer="sprites"]').waitFor({state:'attached'});
    await page.waitForFunction(()=>document.querySelectorAll('.fallback-unit').length===7&&
      [...document.querySelectorAll('.fallback-unit')].every(i=>i.complete&&i.naturalWidth>0));
    await noOverflow();
  },save,['--disable-webgl']);
});
