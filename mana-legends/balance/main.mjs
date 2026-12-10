const status = document.querySelector('#status');
const tables = document.querySelector('#tables');

function percent(value) {
  return Math.round(value * 100) + '%';
}

function table(title, headers, rows) {
  const wrap = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = title;
  wrap.append(heading);
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.textContent = 'None yet.';
    wrap.append(empty);
    return wrap;
  }
  const node = document.createElement('table');
  const head = document.createElement('tr');
  for (const label of headers) {
    const cell = document.createElement('th');
    cell.textContent = label;
    head.append(cell);
  }
  node.append(head);
  for (const row of rows) {
    const line = document.createElement('tr');
    for (const value of row) {
      const cell = document.createElement('td');
      cell.textContent = value;
      line.append(cell);
    }
    node.append(line);
  }
  wrap.append(node);
  return wrap;
}

function flagged(flags, id, metric) {
  if (flags.over.some(flag => flag.id === id && flag.metric === metric)) return ' high';
  if (flags.under.some(flag => flag.id === id && flag.metric === metric)) return ' low';
  return '';
}

try {
  const response = await fetch('/api/mana-legends/balance');
  if (!response.ok) throw new Error('unavailable');
  const data = await response.json();
  document.querySelector('#placement').textContent = data.placement;
  const runs = data.runs || { total: 0, verified: 0, unverified: 0 };
  status.textContent = runs.total
    ? runs.total + ' runs (' + runs.verified + ' verified, ' + runs.unverified + ' unverified). Flags need ' + data.flags.minSamples + ' samples.'
    : 'No runs recorded yet.';
  const played = (data.units || []).filter(unit => unit.samples > 0);
  tables.append(table('Creatures', ['Creature', 'Samples', 'Pick rate', 'Avg placement', 'Top 4'], played.map(unit => [
    unit.name + flagged(data.flags, unit.id, 'placement') + flagged(data.flags, unit.id, 'top4'),
    String(unit.samples),
    percent(unit.pickRate),
    unit.avgPlacement.toFixed(2),
    percent(unit.top4Rate),
  ])));
  const traits = (data.traits || []).filter(trait => trait.samples > 0);
  tables.append(table('Traits', ['Color', 'Breakpoint', 'Samples', 'Pick rate', 'Avg placement', 'Top 4'], traits.map(trait => [
    trait.color,
    String(trait.breakpoint),
    String(trait.samples),
    percent(trait.pickRate),
    trait.avgPlacement.toFixed(2),
    percent(trait.top4Rate),
  ])));
  tables.append(table('Items', ['Item', 'Samples', 'Top 4'], (data.items || []).map(item => [item.name, String(item.samples), percent(item.top4Rate || 0)])));
  const shop = (data.shop || []).filter(row => row.samples > 0);
  tables.append(table('Shop', ['Creature', 'Buys', 'Sells', 'On final board', 'Reached 2', 'Reached 3'], shop.map(row => [
    row.name,
    String(row.buys),
    String(row.sells),
    percent(row.boardRate),
    percent(row.star2Rate),
    percent(row.star3Rate),
  ])));
} catch {
  status.textContent = 'Balance stats are unavailable. The game still plays offline.';
}
