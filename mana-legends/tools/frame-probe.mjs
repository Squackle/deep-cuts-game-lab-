// PLAYWRIGHT_MODULE, CHROMIUM_PATH optional. Local fixtures, no live API or artwork.
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freshRun } from '../autobattler/economy.mjs';
import { freshProfile, PROFILE_KEY } from '../autobattler/profile.mjs';
import { SAVE_KEY } from '../autobattler/save.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const folder = process.argv[2] || 'shots';
await mkdir(folder, { recursive: true });
const root = fileURLToPath(new URL('../', import.meta.url));
const types = { '.html':'text/html', '.mjs':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.json':'application/json', '.woff2':'font/woff2' };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info'] });
try {
  for (const [width,height] of [[390,844],[1280,800]]) {
    const page = await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost' || !url.pathname.startsWith('/mana-legends/')) return route.fulfill({status:503,body:''});
      const path = resolve(root, decodeURIComponent(url.pathname.slice(14)) || 'index.html');
      if (!path.startsWith(root) || path.includes(sep+'..')) return route.abort();
      try { await route.fulfill({contentType:types[extname(path)],body:await readFile(path)}); }
      catch { errors.push(path); await route.fulfill({status:404,body:''}); }
    });
    const save = Object.assign(freshRun(21), { commander:'edgar-markov', mana:12, nextId:3,
      bench:[1,2].map(i => ({ instanceId:'u'+i, cardId:'llanowar-elves', star:1 })) });
    save.shop[0] = { cardId:'llanowar-elves',sold:false };
    await page.addInitScript(entries => {
      for (const [key,value] of entries) localStorage.setItem(key, JSON.stringify(value));
      window.tasks = [];
      new PerformanceObserver(rows => window.tasks.push(...rows.getEntries().map(e=>[e.startTime,e.duration]))).observe({type:'longtask'});
    }, [[SAVE_KEY,save],[PROFILE_KEY,{...freshProfile(5),tutorial:'skipped'}]]);
    await page.goto('http://localhost/mana-legends/');
    await page.waitForFunction(()=>window.__manaLegends?.stats());
    const shot = label => page.screenshot({path:folder+'/'+width+'-'+label+'.png'});
    const ready = await page.evaluate(()=>Math.round(performance.now()));
    await shot('shop');
    const click = name => page.getByRole('button',{name, exact:typeof name==='string'}).evaluate(el=>{
      const start = performance.now(); el.click(); return performance.now()-start;
    });
    const buy = await click(/^Buy Llanowar Elves for 1 mana, shop 1/);
    await click(/Llanowar Elves, 2 stars/);
    await click('Place on front, column 1');
    await shot('field');
    const data = await page.evaluate(async () => {
      const start = performance.now();
      document.querySelector('#fight-box .primary').click();
      const fight = performance.now()-start;
      const frames = [];
      let last = start;
      while (performance.now()-start < 6500 && !document.body.classList.contains('after')) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        frames.push(now-last); last=now;
      }
      frames.sort((a,b)=>a-b);
      const ms = [.5,.95,.99].map(p=>Math.round(frames[Math.floor(p*frames.length)]));
      return {fight,frames:frames.length,ms, tasks:window.tasks.filter(t=>t[0]>=start).length, stats:window.__manaLegends.stats()};
    });
    await shot('combat');
    console.log(JSON.stringify({width,ready,buy,...data,errors}));
    if (errors.length || !data.frames) process.exitCode=1;
    await page.close();
  }
} finally { await browser.close(); }
