// Plain rules text for every creature: what it does in a fight, with the real
// numbers for its star level. Built from the same data simulate() reads, so the
// text can't drift from the rules. Pure: no DOM.
import { BALANCE } from './roster.mjs';
import { reachOf, stepTicks } from './simulate.mjs';

const KEYWORDS = {
  flying: { name: 'Flying', text: 'Moves fast and goes for the enemy back row. Only fliers can block it.' },
  unblockable: { name: "Can't be blocked", text: 'Goes straight for the enemy back row.' },
  lifelink: { name: 'Lifelink', text: 'Heals itself for the damage it deals.' },
  deathtouch: { name: 'Deathtouch', text: 'An enemy it damages that drops to ' + Math.round(BALANCE.deathtouchThreshold * 100) + '% life or less is destroyed.' },
  haste: { name: 'Haste', text: 'Walks faster and attacks sooner.' },
  first_strike: { name: 'First strike', text: 'Its first attack comes right away.' },
  vigilance: { name: 'Vigilance', text: null },
  protection: { name: 'Protection', text: 'Takes half damage from Dragons and Demons.' },
};
const ORDER = ['flying', 'unblockable', 'first_strike', 'haste', 'vigilance', 'deathtouch', 'lifelink', 'protection'];

const beats = n => n + (n === 1 ? ' beat' : ' beats');
const who = target => target === 'all' ? 'each enemy' : target === 'weakest' ? 'the enemy with the least life' : 'the nearest enemy';

// How often a repeating ability fires (its cooldown, before any speed-ups).
function every(ability) {
  return ability.cooldown ? ', then again every ' + beats(ability.cooldown) : '';
}

// The ability as one sentence, or null for creatures with only keywords.
function abilityLine(card, star) {
  const ability = card.ability || {};
  const n = (ability.amount || 0) * star;
  switch (ability.kind) {
    case 'enter_ping': return { short: ability.target === 'all' ? n + ' to all enemies' : n + ' dmg to weakest', text: 'At the start of the fight' + every(ability) + ': deals ' + n + ' damage to ' + who(ability.target) + '.' };
    case 'enter_stun': {
      const length = ability.ticks + star - 1;
      return { short: 'Stops an enemy', text: 'At the start of the fight' + every(ability) + ': takes ' + who(ability.target) + ' out of the fight for ' + beats(length) + '.' };
    }
    case 'enter_shield': return ability.target === 'self'
      ? { short: 'Shield ' + n, text: 'At the start of the fight: gets a shield that blocks ' + n + ' damage.' }
      : { short: 'Shields an ally', text: 'At the start of the fight' + every(ability) + ': gives your creature with the least life a shield that blocks ' + n + ' damage.' };
    case 'enter_heal': {
      const leave = ability.onLeave ? ' When it dies: heals each of your creatures ' + ability.onLeave * star + ' more.' : '';
      return { short: '+' + n + ' life to allies', text: 'At the start of the fight: each of your creatures gets +' + n + ' life.' + leave };
    }
    case 'enter_drain': {
      const target = ability.target === 'all' ? 'each enemy' : 'the enemy with the least life';
      if (ability.mode === 'devotion') {
        return { short: 'Drains all enemies', text: 'At the start of the fight: drains ' + target + ' for ' + n + ' damage, plus ' + (ability.perBlack || 1) * star + ' for each black creature you field, and heals itself that much.' };
      }
      return { short: 'Drains all enemies', text: 'At the start of the fight: drains ' + n + ' life from ' + target + ' and heals itself that much.' };
    }
    case 'enter_buff': return { short: '+' + n + ' attack to ally', text: 'At the start of the fight: another random creature of yours gets +' + n + ' attack.' };
    case 'enter_haste': return { short: 'Allies attack faster', text: 'At the start of the fight: each of your creatures attacks ' + beats(n) + ' faster for the whole fight.' };
    case 'exalted': return { short: 'Breaks shields', text: 'At the start of the fight: destroys the biggest enemy shield. If it is your only creature, it also gets +' + n + ' attack.' };
    case 'stun_fliers': return { short: 'Grounds fliers', text: 'At the start of the fight: deals ' + n + ' damage to each enemy flier and stops them for ' + beats(ability.ticks) + '.' };
    case 'on_death_ping': return { short: n + ' dmg per death', text: 'Whenever any creature dies: deals ' + n + ' damage to a random enemy.' };
    case 'attack_ping': return { short: '+' + n + ' per ally hit', text: 'Whenever one of your creatures attacks: deals ' + n + ' extra damage to the same enemy.' };
    case 'draw_attack': return { short: 'Punishes spells', text: 'Whenever the enemy uses an ability or spell: this creature\'s next attack comes ' + beats(ability.amount) + ' sooner.' };
    case 'survive_once': return { short: 'Survives once', text: 'The first time it would die, it survives with 1 life instead.' };
    default: return null;
  }
}

// { role, short, lines: [{ name, text }] } for a card at a star level.
// `short` fits on a shop card: the ability, else the most important keyword.
export function describeCard(card, star = 1) {
  const reach = reachOf(card);
  const flier = card.keywords.includes('flying');
  const role = reach > 1 ? (flier ? 'Ranged flier' : 'Ranged') + ': attacks from ' + reach + ' tiles away' : flier ? 'Melee flier' : 'Melee: walks up to fight';
  const lines = [];
  const ability = abilityLine(card, star);
  if (ability) lines.push({ name: 'Ability', text: ability.text });
  for (const word of ORDER) {
    if (!card.keywords.includes(word)) continue;
    const info = KEYWORDS[word];
    const text = word === 'vigilance' ? 'Starts each fight with a shield that blocks ' + BALANCE.vigilanceShield * star + ' damage.' : info.text;
    lines.push({ name: info.name, text });
  }
  if (!lines.length) lines.push({ name: 'Vanilla', text: 'No special ability: a plain fighter. Good value for its cost.' });
  const firstWord = ORDER.find(word => card.keywords.includes(word));
  const short = ability ? ability.short : firstWord ? KEYWORDS[firstWord].name : 'Plain fighter';
  const pace = stepTicks(card);
  return { role, short, pace, lines };
}

// The same rules as one paragraph, for screen readers and tooltips.
export function cardSentence(card, star = 1) {
  const info = describeCard(card, star);
  return info.role + '. ' + info.lines.map(line => (line.name === 'Ability' || line.name === 'Vanilla' ? '' : line.name + ': ') + line.text).join(' ');
}
