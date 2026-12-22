// Old rail corridors: abandoned, disused and razed railways from rails.json
// (its "old" group, built by rails.py), such as the MoKan line from Austin to
// Georgetown. The land is already a clear, graded strip, so rail built along
// one buys no corridor rights, costs less at surface level and goes up faster.
// Pure: no DOM. The index is module state, set once from rails.json on load
// (game and worker alike); with nothing set no track counts as old.
const CELL = 30;
const key = (i, j) => (i + 20000) * 40000 + (j + 20000);
let cells = null;

// Rail rules on an old corridor (engine.mjs quote, works.mjs pace).
export const reuse = {
  // Share of the base track rate saved at surface level (grade and bed exist).
  surface: 0.3,
  // Share of build time saved on surface stretches.
  faster: 0.3,
};

// Marks every 30 m cell within about a cell of an old corridor.
export function setOld(data) {
  const groups = data?.old;
  if (!groups) return (cells = null);
  cells = new Set();
  for (const lines of Object.values(groups))
    for (const line of lines)
      for (let k = 2; k < line.length; k += 2) {
        const ax = line[k - 2],
          ay = line[k - 1],
          dx = line[k] - ax,
          dy = line[k + 1] - ay,
          n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (CELL / 2)));
        for (let s = 0; s <= n; s++) {
          const i = Math.floor((ax + (dx * s) / n) / CELL),
            j = Math.floor((ay + (dy * s) / n) / CELL);
          for (let u = -1; u <= 1; u++)
            for (let v = -1; v <= 1; v++) cells.add(key(i + u, j + v));
        }
      }
  return cells;
}

export const hasOld = () => !!cells;

export function onOld(x, y) {
  return !!cells && cells.has(key(Math.floor(x / CELL), Math.floor(y / CELL)));
}

// Metres of a path (a leg's points) that run along an old corridor, sampled
// every 20 m like the corridor rights in quote().
export function oldAlong(path) {
  if (!cells || !path) return 0;
  let m = 0;
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      b = path[j],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.ceil(len / 20);
    for (let k = 0; k < n; k++)
      if (
        onOld(
          a[0] + ((b[0] - a[0]) * (k + 0.5)) / n,
          a[1] + ((b[1] - a[1]) * (k + 0.5)) / n,
        )
      )
        m += len / n;
  }
  return m;
}
