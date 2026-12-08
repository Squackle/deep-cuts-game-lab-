import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base=process.env.MANA_BROWSER_URL || 'http://127.0.0.1:3000/mana-legends/';
const shots=process.env.MANA_BROWSER_SHOTS;

async function withBrowser(viewport,exercise,seed=10) {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const ctx=await browser.newContext({viewport,hasTouch:viewport.width<500,isMobile:viewport.width<500,deviceScaleFactor:1});
    await ctx.addInitScript(seed=>{Object.defineProperty(Crypto.prototype,'getRandomValues',{value(array){array.fill(seed);return array;}});},seed);
    const page=await ctx.newPage();
    page.setDefaultTimeout(7000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base,{waitUntil:'networkidle'});
    const noOverflow=async()=>assert(await page.evaluate(({width})=>document.documentElement.scrollWidth<=width&&innerWidth===width,viewport),'Page exceeds viewport width');
    const shot=async name=>{if(shots){await mkdir(shots,{recursive:true});await page.screenshot({path:join(shots,name+'.png'),fullPage:true});}};
    try {await exercise(page,noOverflow,shot);}
    catch(error){await shot('failure-'+viewport.width);throw error;}
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
test('desktop manual duel, art and animation, 20 encounters, collection, deck, booster and persistence',async()=>{
  await withBrowser({width:1440,height:960},async(page,noOverflow,shot)=>{
    await page.getByRole('heading',{name:'Mana Legends',exact:true}).waitFor();
    await noOverflow();await shot('desktop-home');
    await page.getByRole('link',{name:'Begin campaign'}).click();
    await page.getByRole('heading',{name:'Campaign',exact:true}).waitFor();
    assert.equal(await page.locator('.stage').count(),20);
    assert.equal(await page.locator('.stage:disabled').count(),19);
    await page.getByRole('button',{name:/Lantern at the Gate/}).click();
    await page.getByRole('button',{name:'Keep hand'}).click();
    await page.getByRole('button',{name:'Yield to next action'}).click();
    await page.locator('.battle-status').filter({hasText:'First main'}).waitFor();
    await page.locator('.hand-row .card.available').filter({hasText:'Sunfield'}).first().click();
    await page.locator('.hand-row .card.available').filter({hasText:'Hearthguard Recruit'}).click();
    await page.getByRole('button',{name:'Pass on stack'}).click();
    await page.locator('.field-row button').filter({hasText:'Hearthguard Recruit'}).waitFor();
    await page.waitForFunction(()=>document.querySelector('canvas').getContext('2d').getImageData(0,0,document.querySelector('canvas').width,document.querySelector('canvas').height).data.some((v,i)=>i%4===3&&v>220));
    await shot('desktop-duel');
    await page.getByRole('button',{name:'Duel replay'}).click();
    const replay=await page.getByRole('textbox',{name:'Replay JSON'}).inputValue();
    assert(JSON.parse(replay).actions.some(a=>a.type==='cast'));
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('link',{name:'Collection',exact:true}).click();
    await page.getByRole('searchbox',{name:'Search cards'}).fill('sparkline');
    assert.equal(await page.locator('.card-grid .card').count(),1);
    await page.locator('.card-grid .card').click();
    await page.getByRole('dialog').getByRole('heading',{name:'Sparkline'}).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('link',{name:'Decks',exact:true}).click();
    await page.getByRole('button',{name:'Clone',exact:true}).click();
    await page.getByRole('textbox',{name:'Deck name'}).fill('Firstlight Test');
    await page.getByRole('button',{name:'Save and equip'}).click();
    assert.match(await page.getByLabel('Saved deck').locator('option:checked').textContent(),/Firstlight Test/);
    await page.getByRole('link',{name:/Boosters/}).click();
    await page.getByRole('button',{name:'Open booster'}).click();
    await page.getByRole('heading',{name:'Your five cards'}).waitFor();
    assert.equal(await page.locator('.reveal .card').count(),5);
    await page.reload();
    assert(await page.getByRole('button',{name:'Open booster'}).isDisabled());
    await noOverflow();
  });
});
test('390 px touchscreen UI, tutorial, draft deck controls, full-auto interruption and semi-auto selection',async()=>{
  await withBrowser({width:390,height:844},async(page,noOverflow,shot)=>{
    await page.getByRole('link',{name:/How to play/}).tap();
    await page.getByRole('heading',{name:'How to play'}).waitFor();
    await page.getByRole('button',{name:'Start training'}).tap();
    await page.getByRole('heading',{name:'Training',exact:true}).waitFor();
    await page.getByRole('link',{name:'Settings',exact:true}).tap();
    await page.getByLabel('Control mode').selectOption('auto');
    await page.getByLabel('Battle speed').selectOption('4');
    await page.getByRole('link',{name:'Mana Legends home'}).tap();
    await noOverflow();await shot('mobile-home');
    await page.getByRole('link',{name:'Training',exact:true}).tap();
    await page.getByRole('button',{name:'Ember Vanguard',exact:true}).tap();
    await page.getByRole('button',{name:'Pause automation'}).tap();
    assert.equal(await page.getByLabel('Control',{exact:true}).inputValue(),'manual');
    await page.getByLabel('Control',{exact:true}).selectOption('semi');
    assert.equal(await page.getByLabel('Control',{exact:true}).inputValue(),'semi');
    await page.getByRole('button',{name:'Pause automation'}).tap();
    await noOverflow();await shot('mobile-duel');
    await page.getByRole('link',{name:'Decks',exact:true}).tap();
    await page.getByRole('button',{name:'New deck'}).tap();
    assert(await page.getByRole('button',{name:'Save and equip'}).isDisabled());
    await page.getByRole('button',{name:'Import',exact:true}).tap();
    await page.getByRole('textbox',{name:'Deck JSON'}).fill('["constructor"]');
    await page.getByRole('button',{name:'Import cards'}).tap();
    await page.getByText('Decks must contain exactly 40 cards.').waitFor();
    await page.getByRole('button',{name:'Close',exact:true}).tap();
    await noOverflow();
  });
});

test('full-auto campaign victory grants boosters and unlocks the next encounter', {timeout:60000},async()=>{
  await withBrowser({width:1200,height:850},async(page,noOverflow)=>{
    await page.getByRole('link',{name:'Settings',exact:true}).click();
    await page.getByLabel('Control mode').selectOption('auto');
    await page.getByLabel('Battle speed').selectOption('4');
    await page.getByLabel('3D motion and effects').uncheck();
    await page.getByRole('link',{name:'Campaign',exact:true}).click();
    await page.getByRole('button',{name:/Lantern at the Gate/}).click();
    await page.getByRole('heading',{name:'Victory',exact:true}).waitFor({timeout:35000});
    await page.getByText(/Earned 2 boosters/).waitFor();
    await page.getByRole('link',{name:'Back to campaign'}).click();
    assert(await page.getByRole('button',{name:/Coalroad Ambush/}).isEnabled());
    await page.reload();
    assert(await page.getByRole('button',{name:/Coalroad Ambush/}).isEnabled());
    assert.equal(await page.locator('#pack-count').textContent(),'3');
    await noOverflow();
  },12);
});
