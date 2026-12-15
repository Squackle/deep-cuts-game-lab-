import { createD1Store, gate, getLeaderboard } from './service.mjs';

export async function onRequestGet(context) {
  const closed = gate(context.env);
  if (closed) return closed;
  try { return await getLeaderboard(createD1Store(context.env.MANA_DB), context.request); }
  catch { return new Response(JSON.stringify({ error: 'Storage is unavailable.', offline: true }), { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); }
}
