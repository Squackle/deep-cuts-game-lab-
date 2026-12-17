import { createD1Store, gate, postName } from './service.mjs';

export async function onRequestPost(context) {
  const closed = gate(context.env);
  if (closed) return closed;
  try { return await postName(createD1Store(context.env.MANA_DB), context.request); }
  catch { return new Response(JSON.stringify({ error: 'Storage is unavailable.', offline: true }), { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); }
}
