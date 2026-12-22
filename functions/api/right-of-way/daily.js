import { d1Store, gate, getBoard, offline, postScore } from "./scores.mjs";

export async function onRequestGet(context) {
  const closed = gate(context.env);
  if (closed) return closed;
  try {
    return await getBoard(d1Store(context.env.ROW_DB), context.request);
  } catch {
    return offline();
  }
}

export async function onRequestPost(context) {
  const closed = gate(context.env);
  if (closed) return closed;
  try {
    return await postScore(d1Store(context.env.ROW_DB), context.request);
  } catch {
    return offline();
  }
}
