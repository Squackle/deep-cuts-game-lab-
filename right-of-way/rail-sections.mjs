// Purchase boundaries follow the source geometry. At a shared vertex only
// two incident edges can form a through section. Never flood across a fork,
// a nearby endpoint, or a crossing that lacks a shared vertex.
export function* sections(lines) {
  const nodes = new Map();
  function node(x, y) {
    const key = x + "," + y;
    if (!nodes.has(key)) nodes.set(key, { x, y, edges: [] });
    return nodes.get(key);
  }
  for (const line of lines) {
    let a = node(line[0], line[1]);
    for (let i = 2; i < line.length; i += 2) {
      const b = node(line[i], line[i + 1]);
      if (a === b) continue;
      const edge = { a, b, used: false };
      a.edges.push(edge);
      b.edges.push(edge);
      a = b;
    }
  }
  // Begin at boundaries first, then visit any closed loops.
  for (const loops of [false, true]) {
    for (const n of nodes.values()) {
      if ((n.edges.length === 2) !== loops) continue;
      for (const start of n.edges) {
        if (start.used) continue;
        const path = [n];
        let at = n,
          edge = start,
          metres = 0;
        while (edge && !edge.used) {
          edge.used = true;
          const next = edge.a === at ? edge.b : edge.a;
          metres += Math.hypot(next.x - at.x, next.y - at.y);
          path.push(next);
          at = next;
          edge = at.edges.length === 2 ? at.edges.find((e) => !e.used) : null;
        }
        yield* divide(path, metres);
      }
    }
  }
}

// No section exceeds 10 km. Even cuts avoid a tiny final purchase and
// work on long, straight alignments with no intermediate map vertices.
function* divide(path, metres) {
  const count = Math.ceil(metres / 10000);
  const size = metres / count;
  let part = 1,
    along = 0,
    line = [path[0].x, path[0].y];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    while (part < count && part * size <= along + len) {
      const t = (part * size - along) / len;
      const x = a.x + t * dx,
        y = a.y + t * dy;
      line.push(x, y);
      yield line;
      line = [x, y];
      part++;
    }
    if (line.at(-2) !== b.x || line.at(-1) !== b.y) line.push(b.x, b.y);
    along += len;
  }
  yield line;
}
