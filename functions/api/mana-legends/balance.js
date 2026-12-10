import { createD1Store, gate, getBalance, postBalance } from './service.mjs';

const unavailable = () => new Response(JSON.stringify({ error: 'Storage is unavailable.', offline: true }), {
  status: 503,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

export async function onRequestGet(context) {
  const closed = gate(context.env);
  if (closed) return closed;
  try { return await getBalance(createD1Store(context.env.MANA_DB)); }
  catch { return unavailable(); }
}

export async function onRequestPost(context) {
  const closed = gate(context.env);
  if (closed) return closed;
  try { return await postBalance(createD1Store(context.env.MANA_DB), context.request); }
  catch { return unavailable(); }
}
