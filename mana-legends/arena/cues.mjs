// Readability cues for fight playback. Pure: it only names an event from
// simulate()'s log. It does not change a result, a tick, or a rule.
export const STAR_METAL = { 1: '#e07028', 2: '#6e86a8', 3: '#ffcf3a' };

// How a cast name finds a free spot. Lanes step sideways and up so a label
// clears the health bar and the damage numbers, which sit lower. A full field
// or a blocked lane drops the label instead of drawing it on top of another.
export const CAST_LABEL = { max: 4, life: 0.9, lanes: 3, gap: 0.78, reach: 0.66, rise: 0.32 };

export function placeCastLabel(existing, at, now, options = CAST_LABEL) {
  const { max, life, lanes, gap, reach, rise } = { ...CAST_LABEL, ...options };
  const live = existing.filter(item => now < item.until);
  if (live.length >= max) return null;
  if (at.key && live.some(item => item.key === at.key && item.text === at.text)) return null;
  for (let lane = 0; lane < lanes; lane++) {
    const side = lane === 0 ? 0 : (lane % 2 === 1 ? 1 : -1) * Math.ceil(lane / 2);
    const spot = { x: at.x + side * gap, y: at.y + lane * rise, z: at.z };
    const blocked = live.some(item => Math.hypot(item.x - spot.x, item.z - spot.z) < reach && Math.abs(item.y - spot.y) < rise * 0.9);
    if (!blocked) return { x: spot.x, y: spot.y, z: spot.z, until: now + life, life, key: at.key || '', text: at.text || '' };
  }
  return null;
}

const SPELL_NAME = {
  breath: 'Fire', thirst: 'Thirst', proliferate: 'Grow', spark: 'Spark',
  outburst: 'Blast', courage: 'Courage', fling: 'Fling',
};
const SPELL_COLOR = {
  breath: '#ff8a3a', thirst: '#ff3d5e', proliferate: '#7cf2c8', spark: '#7fd4ff',
  outburst: '#ff6a2a', courage: '#ffe08a', fling: '#e08a3a',
};

// A short name, a color, and an effect family for one cast. Names stay within
// a single word so the label above a figure stays readable in a crowd.
export function abilityCue(event) {
  if (event.kind === 'commander' || event.spellKind) {
    const effect = event.spellKind || 'arcane';
    return { name: SPELL_NAME[effect] || 'Spell', color: SPELL_COLOR[effect] || '#ffd98a', effect };
  }
  if (event.kind === 'shield') return { name: 'Ward', color: '#cfe8ff', effect: 'holy' };
  const text = event.text || '';
  const icon = event.icon || '';
  if (/indestructible/i.test(text)) return { name: 'Endure', color: '#ffe08a', effect: 'holy' };
  if (/strikes twice/i.test(text)) return { name: 'Double', color: '#ffe08a', effect: 'holy' };
  if (icon === '☠' || /deathtouch|execute/i.test(text)) return { name: 'Slay', color: '#c084fc', effect: 'shadow' };
  if (/damage spell/i.test(text) || icon === '☄') return { name: 'Spell', color: '#ff7a2a', effect: 'fire' };
  if (/flier/i.test(text) || icon === '✈') return { name: 'Ground', color: '#b8c8ff', effect: 'arcane' };
  if (/from combat/i.test(text) || icon === '⌛') return { name: 'Stun', color: '#9fe8ff', effect: 'frost' };
  if (/destroys a shield/i.test(text)) return { name: 'Break', color: '#d7e6ff', effect: 'holy' };
  if (/shield/i.test(text) || icon === '⛨') return { name: 'Ward', color: '#cfe8ff', effect: 'holy' };
  if (/drain/i.test(text) || (icon === '♥' && event.kind === 'ability')) return { name: 'Drain', color: '#ff5a8a', effect: 'shadow' };
  if (/mana|sooner/i.test(text) || icon === '⚡') return { name: 'Haste', color: '#fff27a', effect: 'lightning' };
  if (/power|exalted|cascade/i.test(text) || icon === '⚔') return { name: 'Rally', color: '#ff9a5a', effect: 'fire' };
  if (event.kind === 'heal') return { name: 'Heal', color: '#9dffb8', effect: 'nature' };
  return { name: 'Cast', color: '#ffe7a8', effect: 'arcane' };
}
