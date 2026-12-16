// The run's rewards flying home. Back on the main menu after a run, a small
// banner over the commander shows the XP and shards earned; blue orbs arc
// from it into the XP bar, which fills (levelling up on the way), then
// violet shards arc into the Planar Gate card, whose count and gauge climb.
// Plain DOM and the Web Animations API: nothing here touches the profile,
// which was saved before the menu opened. A tap anywhere skips to the end.

const XP_ORB = 'tally-orb xp';
const SHARD = 'tally-orb shard';

function centre(node) {
  const box = node?.getBoundingClientRect?.();
  return box && box.width ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
}

const ease = t => (t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

// Arcs a small node from a to b with a lift, as keyframes along a curve.
function arc(layer, kind, a, b, delay, duration, lift, onLand) {
  const node = document.createElement('i');
  node.className = kind;
  node.setAttribute('aria-hidden', 'true');
  layer.append(node);
  const mid = { x: (a.x + b.x) / 2 + (Math.random() - .5) * 140, y: Math.min(a.y, b.y) - lift };
  const frames = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const u = 1 - t;
    const x = u * u * a.x + 2 * u * t * mid.x + t * t * b.x;
    const y = u * u * a.y + 2 * u * t * mid.y + t * t * b.y;
    const scale = i === 0 ? .2 : i === 10 ? .45 : 1 + Math.sin(t * Math.PI) * .35;
    frames.push({ transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`, opacity: i === 0 ? 0 : 1 });
  }
  const anim = node.animate(frames, { duration, delay, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' });
  anim.onfinish = () => { node.remove(); onLand?.(); };
  return anim;
}

/**
 * @param {object} options
 * @param {{xp:number, shards:number}} options.from what the menu showed
 * @param {{xp:number, shards:number}} options.to what the profile holds now
 * @param {string} [options.title] the banner's heading
 * @param {() => Element|null} options.origin where the banner sits (the stage)
 * @param {() => Element|null} options.xpTarget the XP bar
 * @param {() => Element|null} options.shardTarget the Planar Gate card
 * @param {(values:{xp:number, shards:number}) => void} options.onFrame
 * @param {(kind:'xp'|'shards') => void} [options.onLand]
 * @param {() => void} options.onDone
 */
export function rewardFlight({ from, to, title = 'Run rewards', origin, xpTarget, shardTarget, onFrame, onLand, onDone }) {
  const gainXp = Math.max(0, to.xp - from.xp);
  const gainShards = Math.max(0, to.shards - from.shards);
  const layer = document.createElement('div');
  layer.className = 'tally-layer';
  layer.setAttribute('aria-hidden', 'true');
  const banner = document.createElement('div');
  banner.className = 'tally-banner';
  const head = document.createElement('b');
  head.textContent = title;
  banner.append(head);
  const chip = (cls, text) => {
    const span = document.createElement('span');
    span.className = 'tally-chip ' + cls;
    const dot = document.createElement('i');
    const label = document.createElement('em');
    label.textContent = text;
    span.append(dot, label);
    banner.append(span);
    return span;
  };
  const xpChip = gainXp ? chip('xp', '+' + gainXp + ' XP') : null;
  const shardChip = gainShards ? chip('shard', '+' + gainShards + ' shards') : null;
  layer.append(banner);
  document.body.append(layer);
  const here = centre(origin()) || { x: innerWidth / 2, y: innerHeight * .42 };
  banner.style.left = here.x + 'px';
  banner.style.top = here.y + 'px';

  const values = { xp: from.xp, shards: from.shards };
  const anims = [];
  const timers = [];
  let done = false;
  let raf = 0;
  // Each tween runs between the first and the last landing of its orbs.
  const tweens = [];
  const start = performance.now();
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));

  function flock(kind, chipNode, target, count, startMs, key, a0, a1) {
    const a = centre(chipNode) || here;
    const b = centre(target());
    if (!b) { tweens.push({ key, from: a0, to: a1, t0: startMs, t1: startMs + 1 }); return startMs; }
    const duration = 620;
    const gap = 70;
    for (let i = 0; i < count; i++) {
      anims.push(arc(layer, kind, a, b, startMs + i * gap, duration, 90 + Math.random() * 90, () => {
        const node = target();
        if (node) { node.classList.remove('tally-hit'); void node.offsetWidth; node.classList.add('tally-hit'); }
        onLand?.(key);
      }));
    }
    const first = startMs + duration;
    const last = first + (count - 1) * gap + 120;
    tweens.push({ key, from: a0, to: a1, t0: first, t1: last });
    return last;
  }

  // Orbs leave once the banner has popped in.
  let cursor = 520;
  if (gainXp) cursor = flock(XP_ORB, xpChip, xpTarget, Math.max(5, Math.min(12, Math.round(gainXp / 15))), cursor, 'xp', from.xp, to.xp) + 120;
  if (gainShards) cursor = flock(SHARD, shardChip, shardTarget, Math.max(4, Math.min(10, Math.round(gainShards / 6))), cursor, 'shards', from.shards, to.shards);
  const total = cursor + 650;
  at(total - 380, () => banner.classList.add('leaving'));

  function frame() {
    if (done) return;
    const now = performance.now() - start;
    for (const tween of tweens) {
      const t = Math.min(1, Math.max(0, (now - tween.t0) / Math.max(1, tween.t1 - tween.t0)));
      values[tween.key] = Math.round(tween.from + (tween.to - tween.from) * ease(t));
    }
    onFrame({ ...values });
    if (now >= total) { finish(); return; }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  const skip = event => { if (!event.isTrusted || done) return; finish(); };
  document.addEventListener('pointerdown', skip, true);
  document.addEventListener('keydown', skip, true);

  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    for (const timer of timers) clearTimeout(timer);
    for (const anim of anims) { anim.onfinish = null; anim.cancel(); }
    document.removeEventListener('pointerdown', skip, true);
    document.removeEventListener('keydown', skip, true);
    layer.remove();
    values.xp = to.xp;
    values.shards = to.shards;
    onFrame({ ...values });
    onDone();
  }
  return { finish, values: () => ({ ...values }), get done() { return done; } };
}
