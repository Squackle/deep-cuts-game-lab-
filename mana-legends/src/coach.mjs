import { CARDS, COLORS } from './cards.mjs';
import { parseCost } from './rules.mjs';

const landWord = count => count === 1 ? 'land' : 'lands';
const spellWord = count => count === 1 ? 'spell' : 'spells';

export function mulliganAdvice(hand, mulligans = 0) {
  const lands = hand.filter(card => CARDS[card.card].type === 'Land').length;
  const spells = hand.length - lands;
  const range = lands >= 2 && lands <= 5
    ? 'Two to five lands is a comfortable keep.'
    : lands < 2
      ? 'Fewer than two lands often stalls the next turns. A mulligan draws seven again, then you put one more card on the bottom.'
      : 'This many lands leaves few spells. A mulligan draws seven again, then you put one more card on the bottom.';
  const prior = mulligans > 0 ? ' Mulligans so far: ' + mulligans + '.' : '';
  return hand.length + ' cards, ' + lands + ' ' + landWord(lands) + ' and ' + spells + ' ' + spellWord(spells) + '. ' + range + prior;
}

export function coachLine(view) {
  if (!view || view.hints === false || view.finished || view.choice === 'mulligan') return '';
  if (view.paused) return 'Automation is paused. Resume, or switch the control menu to Manual.';
  if (view.mode === 'auto') return 'Full auto is choosing for both sides. Pause automation to play the cards yourself.';
  if (!view.human && view.mode === 'semi') return 'Semi-auto is declaring combat. Pause automation to choose attackers and blockers yourself.';
  if (view.priority !== 0) return 'The rival has priority. Playable instants light up when priority returns to you.';
  if (view.choice === 'attack') return (view.picked
    ? view.picked + ' selected. Confirm the attack, or select a creature again to remove it. '
    : 'Select the creatures that should attack, then confirm. ') + 'A creature that just entered cannot attack unless it has haste.';
  if (view.choice === 'block') return view.selectingBlocker
    ? 'Now choose the attacker this creature will block.'
    : 'Select one of your creatures, then the attacker it stops. Menace needs two blockers.';
  if (view.choice === 'ward') return 'Ward asks you to pay mana or let the spell be countered.';
  if (view.choice === 'legend') return 'Two legendary permanents share a name. Keep one.';
  if (view.targeting) return 'Choose a highlighted target. Esc cancels.';
  if (view.stack) return (view.top ? view.top + ' is on the stack. ' : 'A spell is on the stack. ') + 'Pass to resolve it, or cast an instant in response.';
  if (view.active === 1) {
    if (view.playableSpells === 1 && view.playableName) return 'You have priority on the rival\'s turn. Cast ' + view.playableName + ', or pass.';
    if (view.playableSpells > 1) return 'You have priority on the rival\'s turn. ' + view.playableSpells + ' instants can be cast.';
    return 'You have priority on the rival\'s turn. Nothing in hand can be cast now. Pass to let the rival continue.';
  }
  if (view.playableLands) return 'Play a land first. You can play one land on each of your turns, then cast spells with the mana it adds.';
  if (view.playableSpells === 1 && view.playableName) return 'Cast ' + view.playableName + '. Cards with a gold border are playable.';
  if (view.playableSpells > 1) return 'You can cast ' + view.playableSpells + ' spells. Cards with a gold border are playable.';
  const main = view.phase === 'main1' || view.phase === 'main2';
  if (main && view.handLands) return 'Your land for this turn is already played. Pass priority to move toward combat.';
  if (view.handLands && !view.playableSpells) return 'You can play a land during your main phase. Pass priority to continue.';
  if (view.handSpells) return 'The spells in your hand need more mana, or a main phase with an empty stack. Pass priority to continue.';
  return 'Nothing in hand can be played right now. Pass priority to continue the turn.';
}

export function deckProfile(cards) {
  const costs = Array(8).fill(0);
  const colors = Object.fromEntries(COLORS.map(color => [color, 0]));
  let lands = 0;
  for (const id of cards) {
    const card = CARDS[id];
    if (!card) continue;
    colors[card.color] = (colors[card.color] || 0) + 1;
    if (card.type === 'Land') lands++;
    else costs[Math.min(7, Object.values(parseCost(card.cost)).reduce((sum, pip) => sum + pip, 0))]++;
  }
  const landNote = lands >= 16 && lands <= 18
    ? '16 to 18 lands is the usual range for a 40-card deck.'
    : lands < 16
      ? 'Fewer than 16 lands can miss early plays.'
      : 'More than 18 lands leaves fewer spells.';
  return {costs, lands, spells: cards.length - lands, colors, landNote};
}
