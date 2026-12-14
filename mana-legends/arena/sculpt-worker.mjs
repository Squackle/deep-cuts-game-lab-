// Background sculpting for figure surfaces (see figures.mjs prewarmFigures).
// Receives { ids } and answers one message per card: { id, bones }, where bones
// maps a bone name to typed arrays the main thread adopts without copying.
import { sculptCard } from './figures.mjs';
import { UNITS } from '../autobattler/roster.mjs';
import { COMMANDERS, VAMPIRE_TOKEN } from '../autobattler/commanders.mjs';

const cards = new Map([...UNITS, ...COMMANDERS, VAMPIRE_TOKEN].filter(Boolean).map(card => [card.id, card]));

self.onmessage = event => {
  const detail = ['low', 'hero'].includes(event.data?.detail) ? event.data.detail : 'high';
  for (const id of event.data?.ids || []) {
    const card = cards.get(id);
    if (!card) { self.postMessage({ id, detail, bones: null }); continue; }
    try {
      const bones = sculptCard(card, detail);
      const transfer = [];
      for (const part of Object.values(bones)) {
        transfer.push(part.position.buffer, part.normal.buffer, part.color.buffer, part.shine.buffer, part.index.buffer);
        if (part.shell) transfer.push(part.shell.position.buffer, part.shell.index.buffer);
      }
      // Transferred buffers leave this worker, so drop its own copy of the card.
      self.postMessage({ id, detail, bones }, transfer);
    } catch (error) {
      self.postMessage({ id, detail, bones: null, error: String(error?.message || error) });
    }
  }
};
