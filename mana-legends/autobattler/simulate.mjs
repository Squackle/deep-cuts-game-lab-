// Pure combat. No DOM, no storage, no network.
// simulate(boardA, boardB, seed) -> result
// A Pages Function can import this module and replay a saved board pair.

import { BALANCE, RULES_VERSION, baseStats, cardById, subtypes } from './roster.mjs';
import { activeTraits, applyBonus, bonusFrom, traitLine } from './traits.mjs';
import { mulberry32 } from './rng.mjs';

const REPEAT = new Set(['enter_ping', 'enter_stun', 'enter_shield']);

export function lossAmount(survivors, round) {
  const safeRound = Number.isInteger(round) && round > 0 ? round : 1;
  return Math.max(0, survivors | 0) + safeRound;
}

function possessive(name) {
  return name.endsWith('s') ? name + "'" : name + "'s";
}

function compareId(a, b) {
  return a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0;
}

export function simulate(boardA, boardB, seed) {
  const combatSeed = seed >>> 0;
  const rng = mulberry32(combatSeed || 1);
  const round = boardA?.round || boardB?.round || 1;
  const drafted = [
    ...draft(boardA, 'A'),
    ...draft(boardB, 'B'),
  ];
  const traits = { A: activeTraits(drafted.filter(unit => unit.side === 'A')), B: activeTraits(drafted.filter(unit => unit.side === 'B')) };
  const bonus = { A: bonusFrom(traits.A), B: bonusFrom(traits.B) };
  const units = drafted.map(unit => makeCombatant(unit, bonus[unit.side]));
  const events = [];
  let chain = 0;

  function push(tick, event) {
    events.push({ tick, ...event });
  }
  function living(side) {
    return units.filter(unit => unit.side === side && unit.hp > 0);
  }
  function foesOf(unit) {
    return living(unit.side === 'A' ? 'B' : 'A');
  }
  function pick(unit, prefer) {
    let pool = foesOf(unit);
    if (!pool.length) return null;
    if (prefer === 'flying') {
      const fliers = pool.filter(foe => foe.keywords.includes('flying'));
      if (fliers.length) pool = fliers;
    }
    if (prefer === 'weakest') {
      return [...pool].sort((a, b) => a.hp - b.hp || a.row - b.row || a.col - b.col || compareId(a, b))[0];
    }
    const back = prefer === 'back' || (prefer !== 'front' && (unit.keywords.includes('flying') || unit.keywords.includes('unblockable')));
    return [...pool].sort((a, b) => {
      const row = back ? b.row - a.row : a.row - b.row;
      if (row) return row;
      const col = Math.abs(a.col - unit.col) - Math.abs(b.col - unit.col);
      if (col) return col;
      return compareId(a, b);
    })[0];
  }
  function randomFoe(unit) {
    const pool = [...foesOf(unit)].sort(compareId);
    if (!pool.length) return null;
    return pool[Math.floor(rng() * pool.length)];
  }
  function allyWeakest(unit) {
    const allies = living(unit.side);
    if (!allies.length) return unit;
    return [...allies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || compareId(a, b))[0];
  }
  function notifySphinx(actor, tick) {
    for (const sphinx of units) {
      if (sphinx.hp > 0 && sphinx.side !== actor.side && sphinx.ability?.kind === 'draw_attack') {
        sphinx.nextAttack = Math.max(tick, sphinx.nextAttack - sphinx.ability.amount);
        push(tick, { kind: 'ability', side: sphinx.side, sourceId: sphinx.instanceId, sourceName: sphinx.name, icon: '✈', text: sphinx.name + ' draws two cards and attacks sooner.' });
      }
    }
  }
  function onDeath(dead, tick) {
    if (dead.gone) return;
    dead.gone = true;
    dead.hp = 0;
    push(tick, { kind: 'death', side: dead.side, targetId: dead.instanceId, targetName: dead.name, text: dead.name + ' is slain.' });
    if (chain++ > 24) return;
    if (dead.ability?.onLeave) {
      const amount = dead.ability.onLeave * dead.star;
      const allies = living(dead.side);
      for (const ally of allies) ally.hp = Math.min(ally.maxHp, ally.hp + amount);
      if (allies.length) push(tick, { kind: 'heal', side: dead.side, sourceId: dead.instanceId, sourceName: dead.name, amount, hps: hpMap(allies), text: dead.name + ' leaves the battlefield and restores ' + amount + ' life.' });
    }
    const devils = units.filter(unit => unit.hp > 0 && unit.ability?.kind === 'on_death_ping').sort(compareId);
    for (const devil of devils) {
      const target = randomFoe(devil);
      if (target) dealDamage(devil, target, devil.ability.amount * devil.star, tick, { fromAttack: false });
    }
  }
  function dealDamage(attacker, defender, amount, tick, mode) {
    if (amount <= 0 || defender.hp <= 0) return 0;
    let dealt = amount;
    if (defender.keywords.includes('protection') && (attacker.subtypes.includes('Dragon') || attacker.subtypes.includes('Demon'))) {
      dealt = Math.max(1, Math.ceil(dealt / 2));
      push(tick, { kind: 'ability', side: defender.side, sourceId: defender.instanceId, sourceName: defender.name, icon: '⛨', text: possessive(defender.name) + ' protection halves the damage.' });
    }
    const absorbed = Math.min(defender.shield, dealt);
    defender.shield -= absorbed;
    let hpDamage = dealt - absorbed;
    const before = defender.hp;
    const threshold = Math.max(attacker.keywords.includes('deathtouch') ? BALANCE.deathtouchThreshold : 0, attacker.execute || 0);
    let executed = false;
    if (hpDamage > 0 && before - hpDamage > 0 && threshold > 0 && before - hpDamage <= defender.maxHp * threshold) {
      hpDamage = before;
      executed = true;
    }
    let survived = false;
    const nextHp = before - hpDamage;
    if (nextHp <= 0 && defender.survive) {
      defender.hp = 1;
      defender.survive = false;
      survived = true;
      hpDamage = Math.max(0, before - 1);
    } else defender.hp = Math.max(0, nextHp);
    push(tick, {
      kind: 'damage', side: defender.side, sourceId: attacker.instanceId, targetId: defender.instanceId,
      sourceName: attacker.name, targetName: defender.name, amount: dealt, hp: defender.hp, shield: defender.shield, icon: '⚔',
      text: attacker.name + ' deals ' + dealt + ' damage to ' + defender.name + '.',
    });
    if (absorbed) push(tick, { kind: 'absorb', side: defender.side, targetId: defender.instanceId, targetName: defender.name, amount: absorbed, text: defender.name + ' prevents ' + absorbed + ' damage.' });
    const ratio = Math.min(1.5, (attacker.keywords.includes('lifelink') || mode.drain ? 1 : 0) + (attacker.lifesteal || 0));
    const heal = attacker.hp > 0 ? Math.round(hpDamage * ratio) : 0;
    if (heal > 0) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      const viaLink = attacker.keywords.includes('lifelink');
      push(tick, {
        kind: 'heal', side: attacker.side, sourceId: attacker.instanceId, sourceName: attacker.name, amount: heal, hps: hpMap([attacker]), icon: '♥',
        text: viaLink ? possessive(attacker.name) + ' lifelink gains ' + heal + ' life.' : attacker.name + ' drains ' + heal + ' life.',
      });
    }
    if (executed && defender.hp <= 0) {
      const how = attacker.keywords.includes('deathtouch') ? 'deathtouch' : 'execute';
      push(tick, { kind: 'ability', side: attacker.side, sourceId: attacker.instanceId, sourceName: attacker.name, targetName: defender.name, icon: '☠', text: possessive(attacker.name) + ' ' + how + ' destroys ' + defender.name + '.' });
    }
    if (survived) push(tick, { kind: 'ability', side: defender.side, sourceId: defender.instanceId, sourceName: defender.name, icon: '⛨', text: defender.name + ' becomes indestructible and survives with 1 life.' });
    if (defender.hp <= 0) onDeath(defender, tick);
    return hpDamage;
  }
  function cast(unit, tick) {
    const ability = unit.ability;
    if (!ability || unit.hp <= 0) return;
    const kind = ability.kind;
    if (kind === 'enter_ping') {
      const amount = ability.amount * unit.star;
      const targets = ability.target === 'all' ? foesOf(unit) : [pick(unit, ability.target)].filter(Boolean);
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '☄', text: unit.name + ' casts a damage spell.' });
      for (const target of targets) dealDamage(unit, target, amount, tick, { fromAttack: false });
    } else if (kind === 'enter_stun') {
      const target = pick(unit, ability.target || 'front');
      if (target) {
        target.stun = Math.max(target.stun, ability.ticks + unit.star - 1);
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, targetName: target.name, icon: '⌛', text: unit.name + ' removes ' + target.name + ' from combat for ' + target.stun + ' beats.' });
      }
    } else if (kind === 'enter_shield') {
      const target = ability.target === 'self' ? unit : allyWeakest(unit);
      const amount = ability.amount * unit.star;
      target.shield += amount;
      push(tick, { kind: 'shield', side: unit.side, sourceId: unit.instanceId, targetId: target.instanceId, sourceName: unit.name, targetName: target.name, amount, shield: target.shield, icon: '⛨', text: unit.name + ' gives ' + target.name + ' a shield of ' + amount + '.' });
    } else if (kind === 'enter_heal') {
      const amount = ability.amount * unit.star;
      const allies = living(unit.side);
      for (const ally of allies) ally.hp = Math.min(ally.maxHp, ally.hp + amount);
      push(tick, { kind: 'heal', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, amount, hps: hpMap(allies), icon: '♥', text: unit.name + ' restores ' + amount + ' life to each ally.' });
    } else if (kind === 'enter_drain') {
      const blacks = units.filter(entry => entry.side === unit.side && entry.hp > 0 && entry.colors.includes('B')).length;
      const amount = ability.mode === 'devotion' ? (ability.amount + blacks) * unit.star : ability.amount * unit.star;
      const targets = ability.target === 'all' ? foesOf(unit) : [pick(unit, 'weakest')].filter(Boolean);
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '♥', text: unit.name + ' drains ' + amount + ' life from ' + (ability.target === 'all' ? 'each opposing creature' : 'the weakest enemy') + '.' });
      for (const target of targets) dealDamage(unit, target, amount, tick, { fromAttack: false, drain: true });
    } else if (kind === 'enter_buff') {
      const choices = living(unit.side).filter(ally => ally.instanceId !== unit.instanceId);
      const pool = (choices.length ? choices : living(unit.side)).sort(compareId);
      if (pool.length) {
        const target = pool[Math.floor(rng() * pool.length)];
        const amount = ability.amount * unit.star;
        target.atk += amount;
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, targetName: target.name, sourceName: unit.name, icon: '⚔', text: possessive(unit.name) + ' cascade gives ' + target.name + ' +' + amount + ' power.' });
      }
    } else if (kind === 'enter_haste') {
      const amount = ability.amount * unit.star;
      for (const ally of living(unit.side)) ally.interval = Math.max(3, ally.interval - amount);
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '⚡', text: unit.name + ' adds mana. Allies attack ' + amount + ' sooner.' });
    } else if (kind === 'exalted') {
      if (living(unit.side).length === 1) {
        const amount = ability.amount * unit.star;
        unit.atk += amount;
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '⚔', text: unit.name + ' is exalted for +' + amount + ' power.' });
      }
      const shielded = foesOf(unit).filter(foe => foe.shield > 0).sort((a, b) => b.shield - a.shield || compareId(a, b));
      if (shielded[0]) {
        const amount = shielded[0].shield;
        shielded[0].shield = 0;
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, targetId: shielded[0].instanceId, targetName: shielded[0].name, sourceName: unit.name, amount, shield: 0, icon: '⛨', text: unit.name + ' destroys a shield of ' + amount + ' on ' + shielded[0].name + '.' });
      }
    } else if (kind === 'stun_fliers') {
      const fliers = foesOf(unit).filter(foe => foe.keywords.includes('flying'));
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '✈', text: fliers.length ? unit.name + ' taps enemy fliers.' : unit.name + ' finds no enemy fliers.' });
      for (const foe of fliers) {
        foe.stun = Math.max(foe.stun, ability.ticks);
        dealDamage(unit, foe, ability.amount * unit.star, tick, { fromAttack: false });
      }
    }
    if (kind !== 'draw_attack') notifySphinx(unit, tick);
  }
  function attack(unit, tick) {
    const target = pick(unit, 'auto');
    if (!target) return;
    dealDamage(unit, target, unit.atk, tick, { fromAttack: true });
    const riders = units.filter(entry => entry.side === unit.side && entry.hp > 0 && entry.ability?.kind === 'attack_ping').sort(compareId);
    for (const rider of riders) {
      const victim = target.hp > 0 ? target : pick(rider, 'front');
      if (victim) dealDamage(rider, victim, rider.ability.amount * rider.star, tick, { fromAttack: false });
    }
    unit.nextAttack = tick + unit.interval;
  }

  for (const side of ['A', 'B']) {
    for (const trait of traits[side]) {
      if (!trait.tier) continue;
      push(0, { kind: 'trait', side, text: (side === 'A' ? 'Your ' : 'Enemy ') + traitLine(trait), icon: '✦' });
    }
  }
  // The side bit of the seed decides which board resolves enter abilities first.
  const aFirst = (combatSeed & 1) === 0;
  const enterOrder = [...units].sort((a, b) => {
    if (a.side !== b.side) return (a.side === 'A') === aFirst ? -1 : 1;
    return a.row - b.row || a.col - b.col || compareId(a, b);
  });
  for (const unit of enterOrder) {
    if (unit.ability && unit.ability.kind !== 'none' && unit.ability.kind !== 'attack_ping' && unit.ability.kind !== 'on_death_ping' && unit.ability.kind !== 'draw_attack' && unit.ability.kind !== 'survive_once') cast(unit, 0);
    if (REPEAT.has(unit.ability?.kind)) unit.nextAbility = scaledCooldown(unit);
  }
  const opening = units.map(snapshot);
  let tick = 0;
  for (; tick <= BALANCE.maxTicks && living('A').length && living('B').length; tick++) {
    const ready = units.filter(unit => unit.hp > 0 && unit.stun <= 0 && unit.nextAttack <= tick);
    const aFirstThisTick = ((combatSeed + tick) & 1) === 0;
    ready.sort((a, b) => {
      if (a.nextAttack !== b.nextAttack) return a.nextAttack - b.nextAttack;
      if (a.side !== b.side) return (a.side === 'A') === aFirstThisTick ? -1 : 1;
      return a.row - b.row || a.col - b.col || compareId(a, b);
    });
    const acted = new Set();
    for (const unit of ready) {
      if (unit.hp <= 0 || unit.stun > 0 || acted.has(unit.instanceId)) continue;
      acted.add(unit.instanceId);
      attack(unit, tick);
    }
    if (tick > 0) {
      const casters = units.filter(unit => unit.hp > 0 && unit.stun <= 0 && REPEAT.has(unit.ability?.kind) && unit.nextAbility <= tick).sort(compareId);
      for (const unit of casters) {
        cast(unit, tick);
        unit.nextAbility = tick + scaledCooldown(unit);
      }
    }
    for (const unit of units) if (unit.stun > 0) unit.stun -= 1;
    if (!living('A').length || !living('B').length) break;
  }
  const survivors = { A: living('A'), B: living('B') };
  let winner;
  if (survivors.A.length && !survivors.B.length) winner = 'A';
  else if (survivors.B.length && !survivors.A.length) winner = 'B';
  else if (!survivors.A.length && !survivors.B.length) winner = 'draw';
  else {
    const total = side => units.filter(unit => unit.side === side).reduce((sum, unit) => sum + Math.max(0, unit.hp), 0);
    const left = total('A');
    const right = total('B');
    winner = left === right ? 'draw' : left > right ? 'A' : 'B';
  }
  const end = winner === 'draw' ? 'Neither board remains standing.' : (winner === 'A' ? 'Your board wins the fight.' : 'The opposing board wins the fight.');
  push(tick, { kind: 'end', text: end });
  return {
    rulesVersion: RULES_VERSION,
    seed: combatSeed,
    round,
    level: { A: boardA?.level ?? null, B: boardB?.level ?? null },
    winner,
    ticks: tick,
    survivors: { A: survivors.A.length, B: survivors.B.length },
    survivorUnits: { A: survivors.A.map(publicUnit), B: survivors.B.map(publicUnit) },
    healthLoss: {
      A: winner === 'A' ? 0 : lossAmount(survivors.B.length, round),
      B: winner === 'B' ? 0 : lossAmount(survivors.A.length, round),
    },
    traits: { A: traits.A, B: traits.B },
    opening,
    events,
    log: events.map(event => event.text).filter(Boolean),
  };
}

function draft(board, side) {
  if (!board || !Array.isArray(board.units)) throw new Error('Board ' + side + ' needs a units array.');
  return board.units.map((unit, index) => {
    const card = cardById(unit.cardId);
    if (![1, 2, 3].includes(unit.star)) throw new Error(card.name + ' needs a star level of 1, 2, or 3.');
    if (!Number.isInteger(unit.col) || unit.col < 0 || unit.col > 3 || !Number.isInteger(unit.row) || unit.row < 0 || unit.row > 3) {
      throw new Error(card.name + ' is off the 4 by 4 board.');
    }
    return {
      instanceId: typeof unit.instanceId === 'string' && unit.instanceId ? unit.instanceId : side + index,
      cardId: card.id,
      star: unit.star,
      col: unit.col,
      row: unit.row,
      side,
      card,
    };
  });
}

function makeCombatant(unit, bonus) {
  const stats = applyBonus(baseStats(unit.card, unit.star), bonus, unit.card);
  let shield = stats.shield;
  if (unit.card.keywords.includes('vigilance')) shield += BALANCE.vigilanceShield * unit.star;
  return {
    instanceId: unit.instanceId,
    cardId: unit.cardId,
    name: unit.card.name,
    star: unit.star,
    col: unit.col,
    row: unit.row,
    side: unit.side,
    colors: unit.card.colors,
    keywords: unit.card.keywords,
    subtypes: subtypes(unit.card.typeLine),
    ability: unit.card.ability?.kind && unit.card.ability.kind !== 'none' ? unit.card.ability : null,
    maxHp: stats.hp,
    hp: stats.hp,
    atk: stats.atk,
    interval: stats.interval,
    nextAttack: stats.nextAttack,
    nextAbility: Infinity,
    shield,
    stun: 0,
    survive: unit.card.ability?.kind === 'survive_once',
    lifesteal: bonus.lifesteal || 0,
    execute: bonus.execute || 0,
    abilityHaste: bonus.abilityHaste || 0,
    gone: false,
  };
}

function scaledCooldown(unit) {
  return Math.max(4, Math.round(unit.ability.cooldown * (1 - (unit.abilityHaste || 0))));
}

// Display only: the life each listed unit has after a heal. Outcomes never read it.
function hpMap(list) {
  return Object.fromEntries(list.map(unit => [unit.instanceId, unit.hp]));
}

function snapshot(unit) {
  return {
    instanceId: unit.instanceId, name: unit.name, side: unit.side, star: unit.star,
    row: unit.row, col: unit.col, hp: unit.maxHp, shield: unit.shield, atk: unit.atk, interval: unit.interval,
  };
}

function publicUnit(unit) {
  return {
    instanceId: unit.instanceId, cardId: unit.cardId, name: unit.name, star: unit.star,
    col: unit.col, row: unit.row, hp: unit.hp, maxHp: unit.maxHp,
  };
}
