import {getCard, labelAction, PHYSICAL_LIBRARY_VERSION, poolLabel} from './engine.js';
import {createWorkbench} from './physical-library-workbench.js';

export const VAULTS = [
  {
    id: 'mh-commitment-quick-turn', title: 'The Quick Turn',
    version: PHYSICAL_LIBRARY_VERSION, turnLimit: 2, life: 4,
    field: [{id: 'tarn', card: 'fetchUR'}, {id: 'wastes', card: 'relic'}],
    hand: [{id: 'chamber', card: 'bounceUG'}],
    library: [{id: 'vents', card: 'shockUR'}, {id: 'mountain', card: 'mountain'}],
    stages: [{name: 'Rewind ward', cost: {R: 1, C: 1}, effect: 'untap'}, {name: 'Blue seal', cost: {U: 1}}],
    target: {turn: 1, life: 3},
    objective: 'Open both wards on turn one and keep 3 life. Two easy lines get only one of those.',
    hints: [
      'An untapped Steam Vents opens the vault on turn one at 1 life. Waiting for Simic Growth Chamber opens it on turn two at 3 life. One line does both.',
      'The Rewind ward untaps any tapped land, including one that just entered tapped.',
      'Tap Wastes before Simic Growth Chamber returns it to your hand. Its colorless mana stays in your pool for the rest of the turn.',
    ],
    lesson: 'Simic Growth Chamber enters tapped, but the Rewind ward can untap it. Tapping Wastes first keeps its mana after the Chamber returns it, and fetching Mountain for 1 life covers the red. That beats paying 3 life for an untapped Steam Vents or waiting a turn for the Chamber.',
  },
  {
    id: 'mh-commitment-return-address', title: 'Return Address',
    version: PHYSICAL_LIBRARY_VERSION, turnLimit: 2, life: 4,
    field: [{id: 'tarn', card: 'fetchUR'}, {id: 'reef', card: 'painUR'}],
    hand: [{id: 'chamber', card: 'bounceUG'}, {id: 'wastes', card: 'relic'}],
    library: [{id: 'island', card: 'island'}, {id: 'vents', card: 'shockUR'}, {id: 'mountain', card: 'mountain'}],
    stages: [{name: 'Entry ward', cost: {U: 1, C: 1}}, {name: 'Exit ward', cost: {G: 1, R: 1, C: 1}}],
    target: {turn: 2, life: 2},
    objective: 'Open both wards within two turns. Can you reach the exit with at least 2 life?',
    hints: [
      'Look at the exit ward first. Work out which land must already be on the battlefield when turn two starts.',
      'Use Island and Shivan Reef for the first ward. Return Island to play Simic Growth Chamber, then use Wastes and the Reef to finish next turn.',
    ],
    lesson: 'Simic Growth Chamber needs the turn-one land drop so it can untap on turn two. Floating mana before returning a land preserves that mana until the turn ends. Spending 3 life on an untapped Steam Vents makes the first ward possible, but leaves no life to spend on Shivan Reef.',
  },
];

export function vaultActionLabel(level, state, action) {
  const name = id => getCard(level, id).name;
  if (action.type === 'cast') {
    const untap = action.untapId ? ' · untap ' + name(action.untapId) : '';
    return 'Open ' + level.stages[state.stage].name + ' · spend ' + poolLabel(action.spend) + untap;
  }
  if (action.type === 'fetch') {
    return 'Fetch ' + name(action.targetId) + ' · ' + (action.shock ? 'untapped · pay 3 life' : 'pay 1 life');
  }
  if (action.type === 'tap' && getCard(level, action.id).kind === 'pain') {
    return labelAction(level, action) + (action.color === 'C' ? '' : ' · lose 1 life');
  }
  return labelAction(level, action);
}

export const meetsTarget = (level, state) => state.turn <= level.target.turn && state.life >= level.target.life;

// Plain-language result for one clear. Nothing is stored or sent: a player
// who agrees to help a pilot can copy this line and share it themselves.
export function attemptSummary(level, state, {restarts, undos, hints, seconds}) {
  const total = Math.round(seconds);
  const time = Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  return [
    level.title, `turn ${state.turn}`, `${state.life} life`,
    meetsTarget(level, state) ? 'target met' : 'target missed',
    restarts === 0 ? 'first attempt' : `${restarts} restart${restarts === 1 ? '' : 's'}`,
    `${undos} undo${undos === 1 ? '' : 's'}`, `${hints} hint${hints === 1 ? '' : 's'}`, time,
  ].join(' · ');
}

export function mountCommitmentVaults(doc, now = () => Date.now()) {
  const el = id => doc.getElementById(id);
  let level, game, hintCount, stats, startedAt, summary = '';
  const choiceKey = action => JSON.stringify(action);
  function render(focusKey) {
    const {state, done, reserve, choices} = game;
    const stage = level.stages[state.stage];
    const name = id => getCard(level, id).name;
    const list = items => items.join(' · ') || 'Empty';
    el('run').textContent =
      `Turn ${state.turn} of ${level.turnLimit} · Life ${state.life} · Pool ${poolLabel(state.pool)} · Land drop ${state.played ? 'used' : 'available'}`;
    el('ward').textContent = done ? 'Vault open' : `${stage.name} · ${poolLabel(stage.cost)}${stage.effect === 'untap' ? ' · untap a land on opening' : ''}`;
    el('objective').textContent = level.objective;
    el('field').textContent = list(state.field.map(f => name(f.id) + (f.tapped ? ' (tapped)' : '')));
    el('hand').textContent = list(state.hand.map(name));
    el('reserve').textContent = list(reserve.map(c => name(c.id)));
    el('graveyard').textContent = list(state.graveyard.map(name));
    el('undo').disabled = !game.canUndo;
    el('hint').disabled = done || hintCount === level.hints.length;
    el('hint-text').textContent = level.hints.slice(0, hintCount).join(' ');
    el('lesson').textContent = done ? level.lesson : '';
    el('summary').textContent = done ? summary : '';
    el('copy').hidden = !done;
    const buttons = choices.map(action => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.textContent = vaultActionLabel(level, state, action);
      b.dataset.choice = choiceKey(action);
      b.addEventListener('click', () => {
        game.move(action);
        const next = game.state;
        if (game.done) summary = attemptSummary(level, next, {...stats, hints: hintCount, seconds: (now() - startedAt) / 1000});
        el('notice').textContent = game.done
          ? `Vault open on turn ${next.turn} with ${next.life} life. ` +
            (meetsTarget(level, next) ? 'Target met.' : `The target is turn ${level.target.turn} with ${level.target.life} life. Undo or restart to find it.`)
          : game.choices.length ? b.textContent + '.' : 'No legal actions left. Undo or restart to try another line.';
        render(b.dataset.choice);
      });
      return b;
    });
    el('moves').replaceChildren(...buttons);
    if (focusKey) (buttons.find(b => b.dataset.choice === focusKey) || buttons[0] || el('notice')).focus();
  }
  function start(index, restarted = false) {
    level = VAULTS[index];
    game = createWorkbench(level);
    hintCount = 0;
    stats = {restarts: restarted ? stats.restarts + 1 : 0, undos: 0};
    startedAt = now();
    el('notice').textContent = '';
    render();
  }
  const picker = el('vault');
  VAULTS.forEach((v, index) => {
    const opt = doc.createElement('option');
    opt.value = index;
    opt.textContent = v.title;
    picker.append(opt);
  });
  picker.addEventListener('change', () => start(Number(picker.value)));
  el('undo').addEventListener('click', () => {
    game.undo();
    stats.undos++;
    el('notice').textContent = 'Previous move restored.';
    render();
    if (el('undo').disabled) el('moves').querySelector('button')?.focus();
  });
  el('reset').addEventListener('click', () => start(Number(picker.value), true));
  el('copy').addEventListener('click', async () => {
    try {
      await doc.defaultView.navigator.clipboard.writeText(summary);
      el('notice').textContent = 'Result copied.';
    } catch {
      el('notice').textContent = 'Copy is not available here. Select the result line to copy it.';
    }
  });
  el('hint').addEventListener('click', () => {
    hintCount++;
    render();
    if (el('hint').disabled) el('hint-text').focus();
  });
  start(0);
}
