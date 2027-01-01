import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const read=x=>fs.readFileSync(x,"utf8");
const hub=read("lab/index.html");
const root=read("index.html");
const hive=read("hive-run/index.html");

test("Game Lab has nine playable games and a redirect for GRAFTBOUNDs former route",()=>{
 for(const [name,route,file] of [
  ["Hive Run","/hive-run/","hive-run/index.html"],
  ["Stackbreaker","/stackbreaker/","stackbreaker/index.html"],
  ["Mana Heist","/mana-heist/","mana-heist/index.html"],
  ["Right of Way","/right-of-way/","right-of-way/index.html"],
  ["Austin Below","/austin-below/","austin-below/index.html"],
  ["Mana Legends","/mana-legends/","mana-legends/index.html"],
  ["Fix the Bus","/fix-the-bus/","fix-the-bus/index.html"]
 ]){
  assert.ok(fs.existsSync(file),name+" static game entry missing");
  assert.ok(hub.includes('href="'+route+'"'),name+" route missing");
  assert.ok(hub.includes(name.split(" ")[0]),name+" title not shown");
 }
 assert.equal((hub.match(/class="game-card game-/g)||[]).length,9,"Six existing games plus three transit games");
 assert.ok(fs.existsSync("graftbound/index.html"),"GRAFTBOUND playable entry must exist");
 assert.match(hub,/href="\/graftbound\/"/);
 assert.match(hub,/aria-label="Playtest GRAFTBOUND"/);
 assert.ok(fs.existsSync("living-card/index.html"),"Old GRAFTBOUND redirect route must exist");
 assert.match(read("living-card/index.html"),/location\.replace\(\x27\/graftbound\/\x27/);
 assert.doesNotMatch(read("living-card/index.html"),/src="\.\/src\/main\.js"/);
 assert.match(hub,/Choose a <em>game\.<\/em>/);
 assert.ok(fs.existsSync("archemancy/index.html"));
 assert.match(read("archemancy/index.html"),/<h1>ARCHEMANCY<\/h1>/);
 assert.match(read("archemancy/index.html"),/src="\/archamancy\/main\.mjs"/);
 assert.match(read("archamancy/index.html"),/url=\/archemancy\//);
 assert.match(hub,/href="\/archemancy\/"/);
 assert.match(hub,/aria-label="Playtest ARCHEMANCY"/);
 assert.match(hub,/No sign-in needed/);
 assert.match(hub,/TEST BUILDS, NOT PUBLIC RELEASES/);
});

test("Game Lab is the actual root homepage, while Hive Run remains playable without relocating its engine",()=>{
 assert.match(root,/<title>Game Lab \| Deep Cuts EDH<\/title>/);
 assert.match(root,/Choose a <em>game\.<\/em>/);
 assert.match(root,/href="\/archemancy\/"/);
 assert.match(root,/href="\/hive-run\/"/);
 assert.equal((root.match(/class="game-card game-/g)||[]).length,9);
 assert.doesNotMatch(root,/id="gameCanvas"/);
 assert.doesNotMatch(root,/src="\.\/src\/main\.js"/);
 assert.match(hive,/id="gameCanvas"/);
 assert.match(hive,/<base href="\/"/);
 assert.match(hive,/href="\/hive-run\/#game"/);
 assert.match(hive,/src="\.\/src\/main\.js"/);
 assert.match(hive,/href="\/"/);
 assert.match(hive,/← ALL GAMES/);
 assert.match(hive,/class="brand" href="\/"/);
 assert.match(hive,/Back to Test Lab, choose another game/);
 assert.ok(fs.existsSync("src/main.js"));
 for(const file of ["archamancy/engine.mjs","archamancy/main.mjs","archamancy/styles.css","archamancy/tests/foundation.test.mjs"])assert.ok(fs.existsSync(file),file);
});

test("Original game folders and their independent engines remain intact",()=>{
 for(const file of [
  "stackbreaker/data/scenarios.json","stackbreaker/src/engine.js",
  "stackbreaker/src/ui.js","stackbreaker/tests/engine.test.mjs",
  "mana-heist/src/engine.js","mana-heist/src/levels.js",
  "mana-heist/src/solver.js","mana-heist/tests/engine.test.mjs",
  "src/engine.js","tests/engine.test.mjs"
 ])assert.ok(fs.existsSync(file),file);
 assert.equal(JSON.parse(read("stackbreaker/data/scenarios.json")).length,12);
 const mana=read("mana-heist/README.md");
 assert.match(mana,/18 authored levels/);
});

test("Shared Lab hub cannot silently create identities, scores, APIs or remote scripts",()=>{
 assert.doesNotMatch(hub,/\<iframe|\<form|onload=|onclick=|contenteditable/i);
 assert.equal((hub.match(/<script /g)||[]).length,1,"One reviewed, same-origin presence script only");
 assert.match(hub,/<script defer src="\/lab\/presence\.js"><\/script>/);
 assert.doesNotMatch(hub,/<script(?:[^>]*src="https?:|[^>]*>[^<]+<\/script>)/i);
 assert.doesNotMatch(hub,/\/api\/|localStorage|sessionStorage|fetch\(/);
 assert.match(hub,/noindex, nofollow/);
 assert.match(hub,/Public Arcade|PUBLIC ARCADE/);
 assert.match(hub,/rel="noopener noreferrer"/);
 const stylesheet=read("lab/lab.css");
 assert.match(stylesheet,/@media\(max-width:620px\)/);
 assert.match(stylesheet,/prefers-reduced-motion:reduce/);
 assert.match(stylesheet,/focus-visible/);
 assert.ok(!stylesheet.includes("url(http"));
});

test("Game Lab menu fits on one screen: a compact header, nine game tiles and a one-line footer",()=>{
 const css=read("lab/lab.css");
 assert.match(css,/\.lab-shell\{[^}]*height:100dvh/);
 assert.match(css,/\.game-grid\{[^}]*grid-template-columns:repeat\(3,/);
 assert.equal((hub.match(/<a class="game-card game-/g)||[]).length,9,"Each whole tile is one link");
 assert.equal((hub.match(/class="game-line"/g)||[]).length,9,"One short line per game");
 assert.doesNotMatch(hub,/lab-footer-note|lab-note/,"No extra explainer panels");
 const split=hub.indexOf('class="game-split"');
 assert.ok(split>hub.indexOf("game-legends")&&split<hub.indexOf("game-transit"),"Magic games come first, then a thin rule before the transit games");
 assert.equal((hub.match(/class="game-split"/g)||[]).length,1);
 assert.match(hub,/<h2 class="game-split" id="transit-games">Transit<\/h2>[\s\S]*?class="transit-grid"[^>]+aria-labelledby="transit-games"[\s\S]*?href="\/right-of-way\/"[\s\S]*?href="\/austin-below\/"[\s\S]*?href="\/fix-the-bus\/"/);
});

test("Root homepage and legacy /lab/ catalog stay in sync without duplicating data dependencies",()=>{
 const normalizedRoot=root.replace('href="/lab/lab.css"','href="./lab.css"').replaceAll('src="/lab/covers/','src="./covers/');
 assert.equal(normalizedRoot,hub);
 assert.match(root,/<meta name="robots" content="noindex, nofollow">/);
 assert.match(root,/src="\/lab\/covers\/graftbound\.svg"/);
 assert.match(hub,/class="lab-logo" href="\/"/);
});

test("Unified catalog paths are local, existing and free from traversal",()=>{
 const urls=[...hub.matchAll(/\bhref="([^"]+)"/g)].map(x=>x[1]);
 for(const href of urls){
  if(href.startsWith("https://")||href.startsWith("data:")||href.startsWith("#"))continue;
  if(href==="/"){assert.ok(fs.existsSync("index.html"));continue}
  const clean=href.replace(/^\//,"").replace(/\/$/,"");
  const dest=path.normalize(href.startsWith("/")?clean:path.join("lab",clean));
  assert.ok(!dest.startsWith(".."),"Invalid path "+href);
  const file=href.endsWith("/")?dest+"/index.html":dest;
  assert.ok(fs.existsSync(file),"Missing local link "+href);
 }
});

test("Nine playable game covers remain first-party, meaningful, and without external images",()=>{
 const cards=[
  ["right-of-way","Fast train","game-transit"],
  ["hive-run","alien swarm","game-hive"],
  ["stackbreaker","stack of spell cards","game-stack"],
  ["mana-heist","Stone vault","game-mana"],
  ["graftbound","grafted creature facing a horned enemy","game-graftbound"],
  ["archamancy","Five magical towers","game-archamancy"],
  ["mana-legends","commander","game-legends"],
  ["fix-the-bus","bus with a lit orange sign","game-transit game-fixbus"]
 ];
 const css=read("lab/lab.css");
 assert.equal((hub.match(/class="game-cover"/g)||[]).length,9);
 for(const [name,subject,card] of cards){
  assert.match(hub,new RegExp('class="game-card '+card+'"'));
  assert.ok(hub.includes('src="./covers/'+name+'.svg"'),name+" image path");
  assert.ok(hub.includes(subject),"Alternative text should describe "+name);
  const svg=read("lab/covers/"+name+".svg");
  assert.match(svg,/<svg\s[^>]*viewBox="0 0 960 540"/);
  assert.match(svg,/role="img" aria-label=/);
  assert.doesNotMatch(svg,/<script|<foreignObject|onload=|<image|href="https?:/i);
 }
 assert.match(hub,/src="\.\/covers\/austin-below\.webp"[^>]+alt="Mint-green metro/);
 assert.equal(fs.readFileSync("lab/covers/austin-below.webp").subarray(8,12).toString(),"WEBP");
 assert.match(hub,/<a class="game-card game-legends" href="\/mana-legends\/" aria-label="Playtest Mana Legends">/);
 assert.doesNotMatch(hub,/firstlight-cover/,"Mana Legends uses the shared cover set");
 assert.match(hub,/GRAFT<em>BOUND<\/em>/);
 assert.match(hub,/real Magic cards/);
 assert.doesNotMatch(hub,/v0\.6/);
 assert.match(read("lab/covers/graftbound.svg"),/id="tactical-arena"/);
 assert.match(read("lab/covers/graftbound.svg"),/id="enemy-threat"/);
 assert.doesNotMatch(hub,/game-art-living|living-card-mark/);
 assert.match(css,/\.game-cover\{display:block/);
 assert.match(css,/\.game-card:hover \.game-cover/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});

test("Game Lab uses a first-party readable SVG favicon and concise hub tab title",()=>{
 const svg=read("lab/favicon.svg");
 assert.match(hub,/<title>Game Lab \| Deep Cuts EDH<\/title>/);
 assert.match(hub,/<link rel="icon" type="image\/svg\+xml" href="\/lab\/favicon.svg">/);
 assert.match(svg,/<svg[^>]+viewBox="0 0 64 64"/);
 assert.match(svg,/<path[^>]+stroke="#e9cd8e"/);
 assert.doesNotMatch(svg,/<script|foreignObject|<image|href=|onload=/i);
});

test("Lab retains anonymous online badge but no longer advertises or serves its own Command Center",()=>{
 assert.doesNotMatch(hub,/command-center\.html/);
 assert.match(hub,/href="\/lab\/presence\.css"/);
 for(const file of ["functions/api/lab-presence.js","lab/presence.js","lab/presence.css"])assert.ok(fs.existsSync(file),file);
 for(const file of ["lab/command-center.html","lab/command-center.js","lab/command-center.css"])assert.ok(!fs.existsSync(file),"Removed preview must not remain: "+file);
 assert.doesNotMatch(read("functions/api/lab-presence.js"),/community_profiles|leaderboard|env\.DB|env\.D1|password|token|cookie/i);
});
