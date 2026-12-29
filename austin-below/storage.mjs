// Every key Austin Below keeps in the browser starts with this prefix (saves, scenario, stars, awards, sound, Alpha 0.1).
export const PREFIX = 'game-lab:austin-below:';

export function ownKeys(storage) {
  const keys = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(PREFIX)) keys.push(key);
  }
  return keys;
}

// Removes this game's keys only; other games on the same origin keep theirs.
export function resetLocal(storage) {
  const keys = ownKeys(storage);
  for (const key of keys) storage.removeItem(key);
  return keys.length;
}
