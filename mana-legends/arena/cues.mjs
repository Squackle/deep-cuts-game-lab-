// Readability cues for fight playback. Pure: it only names an event from
// simulate()'s log. It does not change a result, a tick, or a rule.
export const STAR_METAL = { 1: '#c4844a', 2: '#d5dde8', 3: '#f0c95a' };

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
