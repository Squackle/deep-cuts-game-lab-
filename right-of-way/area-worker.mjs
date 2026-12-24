// The forecast worker for a drawn area: game.mjs posts the area first, so
// area.mjs fills in the map's places before simulation.mjs and the engine
// load. Messages that arrive meanwhile wait and are handed on in order.
const waiting = [];
self.onmessage = async ({ data }) => {
  if (data?.kind !== "area") return void waiting.push(data);
  globalThis.__rowArea = data.area;
  self.onmessage = ({ data: m }) => waiting.push(m);
  await import("./area.mjs");
  await import("./simulation.mjs");
  const handle = self.onmessage;
  for (const m of waiting.splice(0)) handle({ data: m });
};
