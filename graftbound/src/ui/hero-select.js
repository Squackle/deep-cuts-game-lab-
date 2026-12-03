// v1.15 Hero select (Slay the Spire-style): the chosen hero stands full size in the 3D scene, a details panel
// beside it, a portrait row of every hero, and one fixed Embark button with the Depth selector next to it.
import { HEROES, HERO_ORDER, heroUnlockProgress, isHero, DEFAULT_HERO } from '../data/heroes.js';
import { newRun, runStats, graftCapacity, CHALLENGES } from '../engine/run.js';
import { DEPTHS, KEEPSAKES, keepsakeUnlocked } from '../engine/mods.js';
import { depthBook, heroRecord, newlyUnlockedHeroes, markHeroesSeen, normHeroBook } from '../engine/progression.js';
import { resolveCard as getCard } from '../cards/catalog.js';
import { KEYWORDS } from '../data/keywords.js';
import { esc, artHTML, manaPips } from './cards.js';
import { showScreen, inspectCard, pickKeepsake } from './screens.js';
import { ICON } from './icons.js';

const MANA_WORD = { C: 'Colorless', W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };

/** Real starting numbers for a hero, read from the engine (never hand-written). */
export function heroPreview(id) {
  const run = newRun({ seed: 1, hero: id === DEFAULT_HERO ? null : id });
  const st = runStats(run), cap = graftCapacity(run);
  return { power: st.power, health: st.maxHealth, mana: st.maxMana, freeGrafts: cap - run.evo.absorbed.length, keywords: Object.keys(run.evo.keywords), evo: run.evo, run };
}
const BASE = () => heroPreview(DEFAULT_HERO);

function statHTML(label, value, base, tip, suffix = '') {
  const d = value - base, cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
  return `<div class="gbh-stat ${cls}" data-tip="${esc(tip)}"><dt>${label}</dt><dd><b>${value}${suffix}</b>${d ? `<small>${d > 0 ? '+' : '−'}${Math.abs(d)}</small>` : ''}</dd></div>`;
}
function kitItemHTML(id, role) {
  const c = getCard(id); if (!c) return '';
  const kw = c.kind === 'creature' ? Object.keys(c.keywords || {}).map(k => KEYWORDS[k]?.name || k).join(', ') : '';
  const what = c.kind === 'creature' ? `${c.power}/${c.toughness}${kw ? ' · ' + esc(kw) : ''}` : c.kind === 'equipment' ? 'Gear, carried' : 'Spell, inscribed';
  return `<li><button type="button" class="gbh-kit-item" data-card="${esc(id)}" aria-label="Inspect ${esc(c.name)}">
    <span class="gbh-kit-art">${artHTML(c, 'hk')}</span>
    <span class="gbh-kit-text"><b>${esc(c.name)} <span class="pips">${manaPips(c.sourceInfo?.manaCost)}</span></b><small><em>${role}</em> · ${what}</small></span>
    <span class="gbh-kit-go" aria-hidden="true">›</span></button></li>`;
}
function difficultyHTML(n) { return `<span class="gbh-diff" role="img" tabindex="0" data-tip="Difficulty ${n} of 3: ${['', 'straightforward', 'needs care', 'for experienced players'][n]}." aria-label="Difficulty ${n} of 3">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`; }

function depthChipsHTML(book) {
  return `<ol class="gbh-depth-chips" aria-hidden="true">${DEPTHS.map((_, i) => { const n = i + 1;
    return `<li class="${n <= book.best ? 'won' : n <= book.unlocked ? 'open' : ''}" title="Depth ${n}">${n}</li>`; }).join('')}</ol>`;
}

function infoHTML(app, id, prev) {
  const h = HEROES[id], u = heroUnlockProgress(app.meta, id), base = app._heroBase;
  const rec = heroRecord(app.meta, id), book = depthBook(app.meta, id);
  const kit = [h.graft ? kitItemHTML(h.graft, 'Grafted') : '', ...h.kit.map(k => kitItemHTML(k, getCard(k)?.kind === 'equipment' ? 'Gear' : 'Spell'))].join('');
  const sticker = book.best ? `<span class="gbh-sticker" title="Best Depth won">Depth ${book.best}</span>` : rec.wins ? '<span class="gbh-sticker">Won</span>' : '';
  return `<div class="gbh-name-row">
      <span class="gbh-sigil pip-${h.mana === 'C' ? 'N' : h.mana}" aria-hidden="true">${h.mana === 'C' ? '◇' : ''}</span>
      <div class="gbh-name"><h2 id="gbh-name">${esc(h.name)}</h2><small>${esc(h.epithet)} · ${MANA_WORD[h.mana]}</small></div>
      ${difficultyHTML(h.difficulty)}
    </div>
    ${u.unlocked ? '' : `<div class="gbh-lock" role="note"><span class="gbh-lock-ic" aria-hidden="true">${ICON.lock}</span><div><b>Locked</b><span>${esc(u.text)}</span>
      <div class="gbh-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${u.need}" aria-valuenow="${u.have}" aria-label="Unlock progress"><i style="width:${Math.round(100 * u.have / u.need)}%"></i></div><small>${u.have} / ${u.need}</small></div></div>`}
    <p class="gbh-line">${esc(h.line)}</p>
    <dl class="gbh-stats">
      ${statHTML('Power', prev.power, base.power, 'Damage your attacks deal at the start.')}
      ${statHTML('Health', prev.health, base.health, 'Maximum Health at the start.')}
      ${statHTML('Mana', prev.mana, base.mana, 'Maximum mana for casting spells.')}
      ${statHTML('Free grafts', prev.freeGrafts, base.freeGrafts, 'Open graft slots in Act I. More open in later acts.')}
    </dl>
    <div class="gbh-rules">
      <p class="gbh-sig"><span class="gbh-tag">Signature</span><b>${esc(h.signature.name)}</b> ${esc(h.signature.text)}</p>
      ${h.weakness ? `<p class="gbh-weak"><span class="gbh-tag">Weakness</span><b>${esc(h.weakness.name)}</b> ${esc(h.weakness.text)}</p>` : ''}
    </div>
    <h3 class="gbh-h3">Starting kit <small>real Magic cards · tap to read</small></h3>
    ${kit ? `<ul class="gbh-kit">${kit}</ul>` : '<p class="gbh-empty">Nothing. A 1/1 with no abilities and an empty spellbook.</p>'}
    <p class="gbh-flavor">${esc(h.flavor)}</p>
    ${u.unlocked ? `<div class="gbh-record"><span><b>${rec.wins}</b> wins</span><span><b>${rec.runs}</b> runs</span><span>Best Depth <b>${book.best || '—'}</b></span>${sticker}</div>` : ''}`;
}

function portraitTileHTML(app, id, sel, fresh) {
  const h = HEROES[id], u = heroUnlockProgress(app.meta, id), book = depthBook(app.meta, id);
  return `<button type="button" class="gbh-tile ${u.unlocked ? '' : 'locked'} ${id === sel ? 'sel' : ''}" role="option" aria-selected="${id === sel}" data-hero="${id}"
      aria-label="${esc(h.name)}${u.unlocked ? '' : ', locked'}${fresh.includes(id) ? ', new' : ''}" style="--hero-c:var(--mana-${h.mana})">
    <canvas class="gbh-portrait" width="96" height="96" data-portrait="${id}" aria-hidden="true"></canvas>
    ${u.unlocked ? '' : `<span class="gbh-pad" aria-hidden="true">${ICON.lock}</span>`}
    ${fresh.includes(id) ? '<span class="gbh-new">NEW</span>' : ''}
    ${book.best ? `<span class="gbh-tile-depth" title="Best Depth won">${book.best}</span>` : ''}
    <span class="gbh-tile-name">${u.unlocked ? esc(h.name.replace(/^The /, '')) : '???'}</span></button>`;
}

/** Draw a hero's idle front frame into a tile canvas. Locked heroes are drawn as a dark silhouette. */
export function paintPortrait(app, canvas, id, locked) {
  try {
    const sheet = app.heroSheet(id), meta = app.assets.manifest.sprites.blank, fw = meta.w, fh = meta.h;
    const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height); g.imageSmoothingEnabled = false;
    const s = Math.floor(Math.min(canvas.width / fw, canvas.height / fh) * 1.25) || 1, dw = fw * s, dh = fh * s;
    g.drawImage(sheet, 0, 0, fw, fh, (canvas.width - dw) / 2, canvas.height - dh + Math.round(fh * s * 0.08), dw, dh);
    if (locked) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#060c09'; g.fillRect(0, 0, canvas.width, canvas.height); g.globalCompositeOperation = 'source-over'; }
  } catch { /* art not ready: the tile keeps its colored frame */ }
}

export function heroSelectScreen(app, { challenges = [] } = {}) {
  const meta = app.meta; meta.heroes = normHeroBook(meta.heroes);
  app._heroBase = app._heroBase || BASE();
  const previews = Object.fromEntries(HERO_ORDER.map(id => [id, heroPreview(id)]));
  const fresh = newlyUnlockedHeroes(meta);
  const unlockedCount = HERO_ORDER.filter(id => heroUnlockProgress(meta, id).unlocked).length;
  let sel = isHero(meta.heroes.last) && heroUnlockProgress(meta, meta.heroes.last).unlocked ? meta.heroes.last : DEFAULT_HERO;
  let keepsake = Object.keys(KEEPSAKES).includes(meta.lastKeepsake) && keepsakeUnlocked(meta, meta.lastKeepsake) ? meta.lastKeepsake : null;
  const anyKeepsake = Object.keys(KEEPSAKES).some(k => keepsakeUnlocked(meta, k));
  const chalOpen = !!meta.unlocks.firstVictory;
  const depthFor = {};   // per-hero chosen Depth this visit (defaults to the deepest open level, like Ascension)
  const screen = showScreen(`<div class="gb-heroes">
    <header class="gbh-head">
      <button type="button" class="btn small ghost gbh-back" data-a="back" aria-label="Back to the title screen">← Back</button>
      <div class="gbh-title"><h1>Choose your hero</h1><span class="gbh-count">${unlockedCount} / ${HERO_ORDER.length} awakened</span></div>
    </header>
    <div class="gbh-stage" aria-hidden="true"></div>
    <section class="gbh-info" aria-live="polite" aria-labelledby="gbh-name"></section>
    <div class="gbh-roster" role="listbox" aria-label="Heroes">${HERO_ORDER.map(id => portraitTileHTML(app, id, sel, fresh)).join('')}</div>
    <footer class="gbh-embark">
      <div class="gbh-options">
        <div class="gbh-depth" hidden>
          <button type="button" class="gbh-step" data-step="-1" aria-label="Less Depth">‹</button>
          <div class="gbh-depth-label" aria-live="polite"></div>
          <button type="button" class="gbh-step" data-step="1" aria-label="More Depth">›</button>
        </div>
        ${anyKeepsake ? '<button type="button" class="gbh-pill" data-a="keepsake"></button>' : ''}
        ${chalOpen ? `<button type="button" class="gbh-pill" data-a="challenges"></button>` : ''}
      </div>
      <button type="button" class="btn primary big gbh-go" data-a="embark">Embark</button>
    </footer></div>`, 'heroselect');
  const el = screen.querySelector('.gb-heroes');   // listeners live on this root, so they disappear with the screen
  const info = el.querySelector('.gbh-info'), go = el.querySelector('.gbh-go');
  const depthBox = el.querySelector('.gbh-depth'), depthLabel = el.querySelector('.gbh-depth-label');

  const chosenDepth = id => { const book = depthBook(meta, id); const want = depthFor[id] ?? meta.heroes.lastDepth?.[id] ?? book.unlocked; return Math.max(0, Math.min(book.unlocked, want)); };
  const paintDepth = () => {
    const u = heroUnlockProgress(meta, sel), book = depthBook(meta, sel), d = chosenDepth(sel);
    depthBox.hidden = !u.unlocked || book.unlocked < 1;
    if (depthBox.hidden) return;
    depthLabel.innerHTML = `<b>${d ? 'Depth ' + d : 'Surface'}</b><small>${d ? esc(DEPTHS[d - 1].name) + ': ' + esc(DEPTHS[d - 1].text) + (d > 1 ? ` <em>+ ${d - 1} rule${d > 2 ? 's' : ''} above</em>` : '') : 'No Depth rules'}</small>${depthChipsHTML(book)}`;
    depthBox.querySelector('[data-step="-1"]').disabled = d <= 0;
    depthBox.querySelector('[data-step="1"]').disabled = d >= book.unlocked;
  };
  const paintPills = () => {
    const kp = el.querySelector('[data-a="keepsake"]'); if (kp) kp.innerHTML = `<small>Keepsake</small><b>${keepsake ? esc(KEEPSAKES[keepsake].name) : 'None'}</b>`;
    const cp = el.querySelector('[data-a="challenges"]'); if (cp) cp.innerHTML = `<small>Challenges</small><b>${challenges.length ? challenges.map(c => esc(CHALLENGES[c].name)).join(', ') : 'None'}</b>`;
  };
  const select = (id, { focus = false } = {}) => {
    sel = id; const u = heroUnlockProgress(meta, id);
    el.querySelectorAll('.gbh-tile').forEach(t => { const on = t.dataset.hero === id; t.classList.toggle('sel', on); t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus({ preventScroll: false }); });
    el.dataset.mana = HEROES[id].mana;
    el.classList.toggle('is-locked', !u.unlocked);
    info.innerHTML = infoHTML(app, id, previews[id]);
    info.classList.remove('swap'); void info.offsetWidth; info.classList.add('swap');
    go.disabled = !u.unlocked;
    go.innerHTML = u.unlocked ? `Embark <small>as ${esc(HEROES[id].name)}</small>` : `<span aria-hidden="true">${ICON.lock}</span> Locked`;
    paintDepth(); app.previewHero(id, !u.unlocked);
    if (u.unlocked && !meta.heroes.seen[id]) { markHeroesSeen(meta, [id]); app.saveMeta(); const t = el.querySelector(`.gbh-tile[data-hero="${id}"] .gbh-new`); if (t) setTimeout(() => t.remove(), 1200); }
  };
  // Portrait art from the same sprite sheets the game uses for the hero.
  el.querySelectorAll('[data-portrait]').forEach(c => paintPortrait(app, c, c.dataset.portrait, !heroUnlockProgress(meta, c.dataset.portrait).unlocked));

  const embark = () => {
    if (!heroUnlockProgress(meta, sel).unlocked) return;
    const depth = chosenDepth(sel);
    meta.heroes.last = sel; meta.heroes.lastDepth = { ...(meta.heroes.lastDepth || {}), [sel]: depth };
    meta.lastKeepsake = keepsake || ''; app.saveMeta();
    const start = () => { cleanup(); app.audio.play('click'); app.newRun(challenges.slice(), { depth, keepsake, hero: sel }); };
    if (app.run) app.confirm('Abandon your current adventure? It will count as a loss.', 'Abandon', start); else start();
  };
  const back = () => { cleanup(); app.toTitle(); };
  const step = dir => { const d = chosenDepth(sel) + dir, book = depthBook(meta, sel); if (d < 0 || d > book.unlocked) return; depthFor[sel] = d; app.audio.play('click'); paintDepth(); };
  const move = dir => { const i = HERO_ORDER.indexOf(sel); select(HERO_ORDER[(i + dir + HERO_ORDER.length) % HERO_ORDER.length], { focus: true }); app.audio.play('click'); };
  const chooseChallenges = () => {
    const m = app.openModal(`<h2>Challenges</h2><p class="small muted">Optional extra rules for this adventure. They stack with Depth.</p>
      <div class="chal">${Object.entries(CHALLENGES).map(([id, c]) => `<label><input type="checkbox" value="${id}" ${challenges.includes(id) ? 'checked' : ''}><b>${esc(c.name)}</b><span>${esc(c.text)}</span></label>`).join('')}</div>
      <div class="modal-actions"><button type="button" class="btn primary" data-ok>Done</button></div>`, 'wide');
    m.querySelector('[data-ok]').addEventListener('click', () => { challenges = [...m.querySelectorAll('input:checked')].map(i => i.value); app.closeModal(); paintPills(); });
  };
  el.addEventListener('click', e => {
    const card = e.target.closest('[data-card]'); if (card) { inspectCard(app, card.dataset.card); return; }
    const tile = e.target.closest('.gbh-tile'); if (tile) { if (tile.dataset.hero !== sel) { select(tile.dataset.hero); app.audio.play('click'); } return; }
    const st = e.target.closest('[data-step]'); if (st) { step(+st.dataset.step); return; }
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'embark') embark();
    else if (a.dataset.a === 'back') back();
    else if (a.dataset.a === 'keepsake') pickKeepsake(app, v => { keepsake = v; paintPills(); }, { confirm: 'Choose' });
    else if (a.dataset.a === 'challenges') chooseChallenges();
  });
  const key = e => {
    if (e.defaultPrevented || app.modalOpen() || !el.isConnected) return;   // Escape that just closed a modal must not also leave
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { if (!depthBox.hidden) { e.preventDefault(); step(e.key === 'ArrowUp' ? 1 : -1); } }
    else if (e.key === 'Enter' && !e.target.closest?.('button:not(.gbh-tile), a')) { e.preventDefault(); embark(); }
    else if (e.key === 'Escape') { e.preventDefault(); back(); }
  };
  window.addEventListener('keydown', key);
  function cleanup() { window.removeEventListener('keydown', key); }
  paintPills(); select(sel);
  el.querySelector('.gbh-tile.sel')?.focus({ preventScroll: true });
}
