import assert from 'node:assert/strict';
import test from 'node:test';
import { cardSentence, describeCard } from '../autobattler/cardtext.mjs';
import { COMMANDERS, commanderById, commanderFit, deathBonus, sparkDamage, spellPower, treasureFor } from '../autobattler/commanders.mjs';
import { chooseCommander, freshRun, incomePreview } from '../autobattler/economy.mjs';
import { validateBoard, verifyFight } from '../autobattler/online.mjs';
import { BALANCE, UNITS, baseStats, cardById } from '../autobattler/roster.mjs';
import { fieldCell, reachOf, simulate, stepTicks } from '../autobattler/simulate.mjs';
import { ARTIFACTS } from '../autobattler/artifacts.mjs';

const unit = (cardId, star, col, row, instanceId = cardId + col + row) => ({ instanceId, cardId, star, col, row });
const baseHp = id => baseStats(cardById(id), 1).hp;
const board = (units, commander, round = 1) => ({ round, level: 4, units, ...(commander ? { commander } : {}) });

// Replays move events to track where every creature stands.
function positions(result) {
  const at = new Map(result.opening.map(entry => [entry.key ?? entry.instanceId ?? entry.id, { x: entry.x, y: entry.y }]));
  return { at, moves: result.events.filter(event => event.kind === 'move') };
}

test('board cells map onto one shared 6 by 6 field', () => {
  assert.deepEqual(fieldCell('A', 0, 0), { x: 0, y: 2 });
  assert.deepEqual(fieldCell('A', 5, 2), { x: 5, y: 0 });
  assert.deepEqual(fieldCell('B', 0, 0), { x: 0, y: 3 });
  assert.deepEqual(fieldCell('B', 2, 2), { x: 2, y: 5 });
  assert.equal(reachOf(cardById('llanowar-elves')), 3);
  assert.equal(reachOf(cardById('thundermaw-hellkite')), 2);
  assert.equal(reachOf(cardById('runeclaw-bear')), 1);
  assert.equal(stepTicks(cardById('runeclaw-bear')), BALANCE.walkStep);
  assert.equal(stepTicks(cardById('goblin-guide')), BALANCE.hasteStep);
  assert.equal(stepTicks(cardById('serra-angel')), BALANCE.flyStep);
});

test('melee creatures walk one cell at a time before they fight', () => {
  const result = simulate(board([unit('runeclaw-bear', 1, 1, 2, 'a1')]), board([unit('runeclaw-bear', 1, 1, 2, 'b1')]), 7);
  const moves = result.events.filter(event => event.kind === 'move');
  assert.ok(moves.length >= 2, 'expected the bears to close the gap');
  const last = new Map([['a1', fieldCell('A', 1, 2)], ['b1', fieldCell('B', 1, 2)]]);
  const lastTick = new Map();
  for (const move of moves) {
    const from = last.get(move.sourceId);
    assert.equal(Math.max(Math.abs(from.x - move.x), Math.abs(from.y - move.y)), 1, 'one cell per step');
    if (lastTick.has(move.sourceId)) assert.ok(move.tick - lastTick.get(move.sourceId) >= BALANCE.walkStep);
    last.set(move.sourceId, { x: move.x, y: move.y });
    lastTick.set(move.sourceId, move.tick);
  }
  const firstHit = result.events.find(event => event.kind === 'damage');
  assert.ok(firstHit.tick > moves[0].tick, 'nobody hits before walking into reach');
  assert.equal(firstHit.via, 'melee');
  const a = last.get('a1'), b = last.get('b1');
  assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1, 'melee hits come from an adjacent cell');
  assert.ok(positions(result).moves.length === moves.length);
});

test('casters shoot from range without walking', () => {
  // Llanowar Elves (a Druid) on the front row is three cells from a bear on the enemy back row.
  const result = simulate(board([unit('llanowar-elves', 1, 0, 0, 'elf')]), board([unit('runeclaw-bear', 1, 0, 2, 'bear')]), 3);
  const shot = result.events.find(event => event.kind === 'damage' && event.sourceId === 'elf');
  assert.ok(shot);
  assert.equal(shot.via, 'shot');
  assert.ok(!result.events.some(event => event.kind === 'move' && event.sourceId === 'elf' && event.tick < shot.tick));
});

test('commanders cast their spell on schedule, scaled by round', () => {
  for (const commander of COMMANDERS) {
    const round = 3;
    const mine = board([unit('thragtusk', 1, 1, 1, 'a1'), unit('rumbling-baloth', 1, 2, 1, 'a2')], commander.id, round);
    const theirs = board([unit('thragtusk', 1, 1, 1, 'b1'), unit('rumbling-baloth', 1, 2, 1, 'b2')], null, round);
    const result = simulate(mine, theirs, 11);
    const casts = result.events.filter(event => event.kind === 'commander');
    const own = casts.filter(event => event.spellKind === commander.spell.kind);
    assert.ok(own.length >= 1, commander.name + ' never cast');
    assert.equal(own[0].tick, commander.spell.first);
    assert.equal(own[0].side, 'A');
    assert.equal(own[0].spell, commander.spell.name);
    // Dragon's Fire grows with the colors fielded (green only here); Fling spares a
    // two-creature team, so it hits for its base; Niv-Mizzet's sparks come between his spells.
    const spells = casts.filter(event => event.spellKind === commander.spell.kind);
    const expected = commander.spell.kind === 'breath' ? Math.round(spellPower(commander, round) * (1 + commander.passive.perColor)) : spellPower(commander, round);
    if (commander.spell.kind === 'fling') assert.equal(spells[0].amount, expected);
    else if (commander.spell.kind === 'outburst') {
      // Thragtusk cast once, charging the first blast with a single Spark.
      assert.equal(spells[0].amount, Math.round(expected * 1.12));
    } else assert.equal(spells[0].amount, expected);
    if (own[1]) assert.equal(own[1].tick - own[0].tick, commander.spell.every);
    assert.equal(result.commanders.A.id, commander.id);
    assert.equal(result.commanders.B ?? null, null);
  }
});

test('Edgar Markov opens with a lifelink Vampire token', () => {
  const result = simulate(board([unit('runeclaw-bear', 1, 0, 0, 'a1')], 'edgar-markov'), board([unit('healers-hawk', 1, 0, 0, 'b1')]), 2);
  const token = result.opening.find(entry => entry.token);
  assert.ok(token, 'no token in the opening');
  assert.equal(token.side, 'A');
  assert.ok(result.events.some(event => event.kind === 'heal' && event.sourceId === token.instanceId && event.amount > 0), 'the token has lifelink');
  const plain = simulate(board([unit('runeclaw-bear', 1, 0, 0, 'a1')]), board([unit('healers-hawk', 1, 0, 0, 'b1')]), 2);
  assert.equal(plain.opening.some(entry => entry.token), false);
});

test('fights with commanders replay exactly and last long enough to watch', () => {
  const mine = board([unit('serra-angel', 1, 0, 1), unit('goblin-guide', 2, 1, 0), unit('llanowar-elves', 1, 2, 2)], 'the-ur-dragon', 4);
  const theirs = board([unit('thragtusk', 1, 1, 0), unit('vampire-nighthawk', 1, 2, 1), unit('reflector-mage', 1, 3, 2)], 'atraxa', 4);
  const one = simulate(mine, theirs, 99);
  assert.deepEqual(simulate(mine, theirs, 99), one);
  assert.deepEqual(verifyFight(mine, theirs, 99), { winner: one.winner, healthLoss: one.healthLoss, survivors: one.survivors, round: one.round, ticks: one.ticks });
  assert.ok(one.ticks >= 30, 'fight over in ' + one.ticks + ' ticks');
  assert.ok(one.ticks <= BALANCE.maxTicks);
});

test('the server accepts a known commander and refuses an unknown one', () => {
  const units = [unit('runeclaw-bear', 1, 0, 0, 'u1')];
  const ok = validateBoard({ round: 1, level: 2, units, commander: 'atraxa' });
  assert.equal(ok.ok, true);
  assert.equal(ok.board.commander, 'atraxa');
  assert.equal(validateBoard({ round: 1, level: 2, units }).ok, true);
  assert.equal(validateBoard({ round: 1, level: 2, units, commander: 'not-a-commander' }).ok, false);
});

test('a run picks its commander once', () => {
  const run = freshRun(5);
  assert.equal(run.commander, null);
  const picked = chooseCommander(run, 'edgar-markov');
  assert.equal(picked.ok, true);
  assert.equal(picked.state.commander, 'edgar-markov');
  assert.equal(chooseCommander(picked.state, 'atraxa').ok, false);
  assert.equal(chooseCommander(run, 'nobody').ok, false);
  assert.ok(commanderById('the-ur-dragon'));
});

test('Edgar makes a token for each Vampire, up to three, and his Vampires gain lifelink', () => {
  const vampires = [unit('child-of-night', 1, 0, 0, 'v1'), unit('adanto-vanguard', 1, 1, 0, 'v2'), unit('vampire-nighthawk', 1, 2, 0, 'v3')];
  const foe = board([unit('thragtusk', 1, 1, 0, 'b1')]);
  const one = simulate(board([unit('runeclaw-bear', 1, 0, 0, 'a1')], 'edgar-markov'), foe, 4);
  assert.equal(one.opening.filter(entry => entry.token).length, 1);
  const many = simulate(board(vampires, 'edgar-markov'), foe, 4);
  assert.equal(many.opening.filter(entry => entry.token).length, 3);
  const adanto = many.events.find(event => event.kind === 'heal' && event.sourceId === 'v2');
  assert.ok(adanto, 'Adanto Vanguard has lifelink under Edgar');
});

test('Niv-Mizzet strikes whenever one of your creatures uses its ability', () => {
  const mine = board([unit('viashino-pyromancer', 1, 0, 1, 'p1'), unit('runeclaw-bear', 1, 1, 0, 'a1')], 'niv-mizzet', 2);
  const theirs = board([unit('thragtusk', 1, 1, 0, 'b1'), unit('rumbling-baloth', 1, 2, 0, 'b2')], null, 2);
  const result = simulate(mine, theirs, 6);
  const sparks = result.events.filter(event => event.kind === 'commander' && event.spellKind === 'spark');
  const casts = result.events.filter(event => event.kind === 'ability' && event.sourceId === 'p1');
  assert.ok(sparks.length >= 1);
  assert.equal(sparks.length, casts.length, 'one spark per ability used');
  assert.equal(sparks[0].amount, sparkDamage(2));
});

test('Rafiq rewards open spaces under the creature limit', () => {
  const lone = [unit('centaur-courser', 1, 1, 0, 'c1')];
  const foe = board([unit('runeclaw-bear', 1, 1, 0, 'b1')]);
  const plain = simulate({ round: 1, level: 4, units: lone }, foe, 1).opening.find(entry => entry.instanceId === 'c1');
  const tall = simulate({ round: 1, level: 4, units: lone, commander: 'rafiq' }, foe, 1).opening.find(entry => entry.instanceId === 'c1');
  const rafiq = commanderById('rafiq');
  // Level 4 fields 5; one creature leaves 4 open, which caps at maxSlots.
  const boost = 1 + rafiq.passive.perSlot * rafiq.passive.maxSlots;
  assert.equal(tall.hp, Math.round(plain.hp * boost));
  assert.equal(tall.atk, Math.round(plain.atk * boost));
});

test('Korvold feeds on deaths and pays mana for them', () => {
  const mine = board([unit('llanowar-elves', 1, 0, 0, 'f1'), unit('typhoid-rats', 1, 1, 0, 'f2'), unit('thragtusk', 1, 2, 1, 'a1')], 'korvold', 3);
  const theirs = board([unit('rumbling-baloth', 2, 1, 0, 'b1'), unit('centaur-courser', 2, 2, 0, 'b2')], null, 3);
  const result = simulate(mine, theirs, 8);
  const feeds = result.events.filter(event => event.kind === 'ability' && event.sourceId === 'A-commander');
  const deaths = result.events.filter(event => event.kind === 'death' && event.side === 'A');
  assert.ok(deaths.length >= 1);
  assert.ok(feeds.length >= 1);
  // Each death feeds the rest; Fling, Korvold's spell, is logged as a commander ability too.
  assert.ok(feeds.some(event => new RegExp('\\+' + deathBonus(3) + ' attack').test(event.text)));
  assert.equal(treasureFor('korvold', result), Math.min(2, deaths.length));
  assert.equal(treasureFor('atraxa', result), 0);
  const run = { ...freshRun(3), commander: 'korvold', lastResult: result, phase: 'resolve' };
  assert.equal(incomePreview(run, result.winner === 'A').treasure, Math.min(2, deaths.length));
});

test('shop cards say why they suit your commander', () => {
  const card = id => cardById(id);
  assert.equal(commanderFit('edgar-markov', card('adanto-vanguard')), 'Vampire');
  assert.equal(commanderFit('edgar-markov', card('runeclaw-bear')), null);
  assert.equal(commanderFit('atraxa', card('typhoid-rats')), 'Deathtouch');
  assert.equal(commanderFit('niv-mizzet', card('guttersnipe')), 'Ability');
  assert.equal(commanderFit('niv-mizzet', card('runeclaw-bear')), null);
  assert.equal(commanderFit('rafiq', card('runeclaw-bear'), { owned: ['runeclaw-bear'] }), 'Merge');
  assert.equal(commanderFit('rafiq', card('serra-angel')), 'Big');
  assert.equal(commanderFit('korvold', card('mayhem-devil')), 'Death value');
  assert.equal(commanderFit('the-ur-dragon', card('runeclaw-bear'), { colors: new Set(['G']) }), null);
  assert.equal(commanderFit('the-ur-dragon', card('typhoid-rats'), { colors: new Set(['G']) }), 'New color');
  for (const commander of COMMANDERS) assert.ok(commander.plan.name && commander.plan.text, commander.name);
});

test('every creature says what it does, with numbers for its stars', () => {
  for (const card of UNITS) {
    const info = describeCard(card, 1);
    assert.ok(info.short && info.short.length <= 22, card.name + ': ' + info.short);
    assert.ok(info.role && info.lines.length >= 1, card.name);
    for (const line of info.lines) assert.ok(line.text && !/undefined|NaN/.test(line.text), card.name + ': ' + line.text);
  }
  assert.match(describeCard(cardById('llanowar-elves')).lines[0].text, /each of your creatures attacks 1 beat faster/);
  assert.match(describeCard(cardById('typhoid-rats')).lines[0].text, /drops to 30% life or less is destroyed/);
  assert.match(describeCard(cardById('viashino-pyromancer'), 2).lines[0].text, /deals 20 damage/);
  assert.match(cardSentence(cardById('serra-angel'), 1), /Flying: .*Vigilance: .*blocks 20 damage/);
});

test('Thragtusk raises its allies past full life', () => {
  const result = simulate(board([unit('thragtusk', 1, 1, 0, 't1'), unit('child-of-night', 1, 2, 0, 'a1')]), board([unit('runeclaw-bear', 1, 1, 0, 'b1')]), 2);
  const bear = result.opening.find(entry => entry.instanceId === 'a1');
  assert.equal(bear.hp, Math.round(baseHp('child-of-night') * 1.06) + cardById('thragtusk').ability.amount);
});

// ----- the diorama: original procedural figures and planes -----
test('every creature and commander has a hand-made figure recipe that builds', async () => {
  const { RECIPE_IDS } = await import('../arena/recipes.mjs');
  const { blueprintFor, instantiate, disposeRig } = await import('../arena/figures.mjs');
  for (const card of UNITS) assert.ok(RECIPE_IDS.includes(card.id), 'recipe for ' + card.id);
  for (const commander of COMMANDERS) assert.ok(RECIPE_IDS.includes(commander.id), 'recipe for ' + commander.id);
  for (const card of UNITS) {
    for (const star of [1, 3]) {
      const blueprint = blueprintFor(card, star);
      assert.ok(blueprint.bones.length > 2, card.id);
      assert.ok(blueprint.dims.height > .3 && blueprint.dims.height < 4, card.id + ' height ' + blueprint.dims.height);
      const rig = instantiate(blueprint, { shadows: false, outline: true });
      assert.ok(rig.root.children.length > 0);
      disposeRig(rig);
    }
  }
});

test('upgraded figures carry more detail than 1-star ones', async () => {
  const { blueprintFor } = await import('../arena/figures.mjs');
  const parts = blueprint => blueprint.bones.reduce((sum, bone) => sum + (bone.solid?.length || 0) + (bone.glow?.length || 0), 0);
  let richer = 0;
  for (const card of UNITS) if (parts(blueprintFor(card, 3)) >= parts(blueprintFor(card, 1))) richer += 1;
  assert.equal(richer, UNITS.length);
});

test('figures are low-poly: a small triangle budget, no buried faces, painted faces', async () => {
  const { blueprintFor, triangleCount } = await import('../arena/figures.mjs');
  const { fieldAt, placePart } = await import('../arena/sculpt.mjs');
  let total = 0;
  for (const card of [...UNITS, ...COMMANDERS]) {
    const one = blueprintFor(card, 1), three = blueprintFor(card, 3);
    assert.deepEqual(three.bones.map(bone => bone.name), one.bones.map(bone => bone.name), card.id);
    assert.ok(triangleCount(one) < 1400, card.id + ' ' + triangleCount(one));
    assert.ok(triangleCount(three) < 1500, card.id + '@3 ' + triangleCount(three));
    assert.ok(one.bones.every(bone => !bone.outline), card.id + ' has no ink shell');
    total += triangleCount(one);
  }
  assert.ok(total / (UNITS.length + COMMANDERS.length) < 900, 'average ' + Math.round(total / (UNITS.length + COMMANDERS.length)));
  assert.ok(blueprintFor(COMMANDERS.find(entry => entry.id === 'edgar-markov'), 1).bones.some(bone => bone.solid?.attributes.shine), 'armor and blades keep their metal sheen');
  // Faces are decals with eyes for every humanoid head.
  for (const id of ['edgar-markov', 'llanowar-elves', 'goblin-guide', 'atraxa']) {
    const card = [...UNITS, ...COMMANDERS].find(entry => entry.id === id);
    assert.ok(blueprintFor(card, 1).decals.some(decal => decal.kind === 'eyes' && decal.bone === 'head'), id + ' paints its eyes');
  }
  // The shape fields the builder culls with: inside is negative, outside positive.
  const ball = placePart({ kind: 'sphere', r: .2 }, { p: [0, 0, 0] });
  assert.ok(fieldAt([ball], 0, 0, 0, .0005) < -.19);
  assert.ok(Math.abs(fieldAt([ball], .2, 0, 0, .0005)) < 1e-6);
  assert.ok(fieldAt([ball], .3, 0, 0, .0005) > .09);
});

test('buried triangles are culled and nothing visible is', async () => {
  const { Kit, prim } = await import('../arena/figures.mjs');
  const build = figure => {
    const kit = new Kit({ figure });
    kit.bone('root', null);
    kit.add('root', prim.box(.4, .4, .4), '#808080');
    kit.add('root', prim.box(.1, .1, .1), '#ff0000', { p: [0, 0, 0] });
    kit.add('root', prim.box(.1, .1, .1), '#00ff00', { p: [0, .22, 0] });
    return kit.blueprint()[0].solid;
  };
  const tris = geo => geo.index.count / 3;
  // The hidden red cube disappears; the green one poking out keeps its outside.
  assert.equal(tris(build(false)), 36);
  assert.ok(tris(build(true)) < 36 && tris(build(true)) >= 12 + 6, 'culled ' + tris(build(true)));
});

test('the six arenas are scenery with their own music', async () => {
  const { ARENAS, arenaById, buildArena } = await import('../arena/environments.mjs');
  const { MUSIC_TRACKS } = await import('../autobattler/sound.mjs');
  assert.deepEqual(ARENAS.map(arena => arena.id), ['dominaria', 'innistrad', 'zendikar', 'ravnica', 'kamigawa', 'theros']);
  for (const arena of ARENAS) {
    assert.equal(arenaById(arena.id), arena);
    assert.ok(MUSIC_TRACKS.includes(arena.music), arena.id);
    const built = buildArena(arena, { halfX: 5, halfZ: 2.36 });
    assert.ok(built.scenery);
  }
  assert.equal(arenaById('nowhere').id, 'dominaria');
});

test('every artifact has a low-poly model in the figures\' style, with its own glow', async () => {
  const { ARTIFACT_LOOK, ARTIFACT_MODEL_IDS, artifactBlueprint } = await import('../arena/artifact-models.mjs');
  const { instantiate, disposeRig, triangleCount } = await import('../arena/figures.mjs');
  assert.deepEqual([...ARTIFACT_MODEL_IDS].sort(), ARTIFACTS.map(artifact => artifact.id).sort());
  for (const artifact of ARTIFACTS) {
    const blueprint = artifactBlueprint(artifact.id);
    assert.equal(artifactBlueprint(artifact.id), blueprint, 'built once and cached');
    const tris = triangleCount(blueprint);
    assert.ok(tris >= 100 && tris <= 400, artifact.id + ' ' + tris + ' triangles');
    assert.ok(blueprint.dims.size > .4 && blueprint.dims.size < 1.4, artifact.id + ' size ' + blueprint.dims.size);
    assert.match(ARTIFACT_LOOK[artifact.id].glow, /^#[0-9a-f]{6}$/);
    const rig = instantiate(blueprint, { shadows: false });
    assert.ok(rig.root.children.length >= 1);
    disposeRig(rig);
  }
  assert.equal(artifactBlueprint('nothing'), null);
});

test('the Planar Gate and every reward it can show are low-poly models', async () => {
  const { RARITY_LOOK, gateBlueprint, rewardBlueprint, shardBlueprint } = await import('../arena/gate.mjs');
  const { COSMETICS, RARITIES } = await import('../autobattler/profile.mjs');
  const { instantiate, disposeRig, triangleCount } = await import('../arena/figures.mjs');
  assert.deepEqual(Object.keys(RARITY_LOOK), RARITIES, 'one look per rarity, in order');
  for (const rarity of RARITIES) assert.ok(RARITY_LOOK[rarity].beams > 0);
  assert.ok(RARITY_LOOK.legendary.beams > RARITY_LOOK.common.beams, 'rarer pulls shine more beams');
  const gate = gateBlueprint();
  assert.equal(gateBlueprint(), gate, 'built once and cached');
  assert.ok(triangleCount(gate) <= 1400, 'gate ' + triangleCount(gate));
  assert.ok(gate.dims.height > 3 && gate.dims.height < 4.2, 'gate height ' + gate.dims.height);
  assert.ok(triangleCount(shardBlueprint()) <= 60);
  for (const item of COSMETICS) {
    const blueprint = rewardBlueprint({ kind: item.kind, color: item.color, rarity: item.rarity, arena: item.arena, colors: item.colors, accent: item.accent });
    assert.ok(blueprint, item.id);
    const tris = triangleCount(blueprint);
    assert.ok(tris >= 40 && tris <= 500, item.id + ' ' + tris + ' triangles');
    const rig = instantiate(blueprint, { shadows: false });
    assert.ok(rig.root.children.length >= 1);
    disposeRig(rig);
  }
  const card = { ...commanderById('korvold'), cost: 6, toughness: 6, keywords: ['flying'], legendary: true };
  assert.ok(rewardBlueprint({ kind: 'commander', card }).dims.height > 0);
  assert.equal(rewardBlueprint({ kind: 'nothing' }), null);
});

test('arena scenery leaves the artifact plinths beside each dais clear', async () => {
  const { ARENAS, buildArena } = await import('../arena/environments.mjs');
  // The plinths' spots, as the stage places them: in front of each dais at x = ±6.55.
  const spots = [[.95, 1.5], [.17, 1.8], [-.6, 1.65]].flatMap(([dx, z]) => [[-6.55 + dx, z, .36], [6.55 - dx, z, .36]]);
  for (const arena of ARENAS) {
    const pos = buildArena(arena, { halfX: 5, halfZ: 2.36, clear: spots }).scenery.solid.attributes.position.array;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i + 1] < .03) continue;
      for (const [x, z, r] of spots) assert.ok(Math.hypot(pos[i] - x, pos[i + 2] - z) > r - .05, arena.id + ' has scenery on a plinth at ' + [pos[i], pos[i + 1], pos[i + 2]].map(v => v.toFixed(2)));
    }
  }
});

test('the asset manifest lists every image and figure, with Scryfall printings', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const tool = fileURLToPath(new URL('../tools/asset-manifest.mjs', import.meta.url));
  const check = spawnSync(process.execPath, [tool, '--check'], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);
  const manifest = JSON.parse((await import('node:fs')).readFileSync(fileURLToPath(new URL('../docs/asset-manifest.json', import.meta.url)), 'utf8'));
  assert.equal(manifest.entries.length, UNITS.length + COMMANDERS.length * 2 + ARTIFACTS.length);
  assert.ok(manifest.tokens.every(token => token.model !== 'none'), 'every token has a figure');
  for (const entry of manifest.entries) {
    assert.ok(!entry.printing.missing, entry.id + ' has a recorded printing');
    assert.ok(entry.artist, entry.id + ' credits an artist');
    assert.equal(entry.artist, entry.artistPerScryfall, entry.id + ' artist matches Scryfall');
  }
});

test('Fling hurls an ally only when Korvold has spares', () => {
  const round = 3;
  const team = n => ['thragtusk', 'rumbling-baloth', 'runeclaw-bear', 'goblin-guide'].slice(0, n).map((id, i) => unit(id, 1, i, 1, 'a' + i));
  const foes = board([unit('thragtusk', 1, 1, 1, 'b1'), unit('rumbling-baloth', 1, 2, 1, 'b2')], null, round);
  const flingOf = n => simulate(board(team(n), 'korvold', round), foes, 11).events.find(e => e.kind === 'commander' && e.spellKind === 'fling');
  assert.equal(flingOf(3).allyId, undefined);
  assert.ok(flingOf(4).allyId, 'four allies: one is hurled');
  assert.ok(flingOf(4).amount > flingOf(3).amount);
});
