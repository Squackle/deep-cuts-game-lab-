import { browserStorage } from './storage.mjs';
import { PLAYER_ID } from './online.mjs';

const PLAYER_KEY = 'mana-legends-player';

export function playerId(storage = browserStorage) {
  const current = storage.getItem(PLAYER_KEY);
  if (PLAYER_ID.test(current || '')) return current;
  const next = crypto.randomUUID();
  storage.setItem(PLAYER_KEY, next);
  return next;
}

async function send(path, options) {
  const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) } });
  if (!response.ok) return null;
  return response.json();
}

export async function postSnapshot(board, runId, id = playerId()) {
  try {
    return await send('/api/mana-legends/snapshot', { method: 'POST', body: JSON.stringify({ playerId: id, runId, board }) });
  } catch { return null; }
}

export async function fetchOpponent(round, level, runId, id = playerId()) {
  try {
    const query = new URLSearchParams({ playerId: id, runId, round: String(round), level: String(level) });
    return await send('/api/mana-legends/opponent?' + query.toString());
  } catch { return null; }
}

export async function submitResult(matchId, id = playerId()) {
  try {
    return await send('/api/mana-legends/result', { method: 'POST', body: JSON.stringify({ playerId: id, matchId }) });
  } catch { return null; }
}

export async function fetchLeaderboard(id = playerId()) {
  try { return await send('/api/mana-legends/leaderboard?playerId=' + encodeURIComponent(id)); }
  catch { return null; }
}

export function sendBalance(payload, { beacon = false } = {}) {
  const body = JSON.stringify(payload);
  if (beacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon('/api/mana-legends/balance', blob)) return;
    } catch { /* fetch below */ }
  }
  const post = () => fetch('/api/mana-legends/balance', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } });
  post().then(response => { if (!response.ok) return post(); }).catch(() => {});
}

export async function saveDisplayName(name, id = playerId()) {
  try {
    return await send('/api/mana-legends/name', { method: 'POST', body: JSON.stringify({ playerId: id, name }) });
  } catch { return null; }
}
