export function dropAction(source, zone) {
  if (!source || !zone) return null;
  if (source.kind === 'shop') {
    if (zone.kind === 'cell') return 'buy-place';
    if (zone.kind === 'bench') return 'buy';
    return null;
  }
  if (source.kind !== 'unit') return null;
  if (zone.kind === 'shop') return 'sell';
  if (zone.kind === 'cell') return 'place';
  if (zone.kind === 'bench' && source.onBoard) return 'recall';
  return null;
}

export function installDrag(root, api) {
  root.addEventListener('pointerdown', start);

  function start(event) {
    const handle = event.target.closest?.('[data-drag]');
    if (!handle || event.button > 0) return;
    const state = api.state();
    if (state.phase !== 'shop') return;
    const source = readSource(handle, state);
    if (!source) return;
    const pointerId = event.pointerId;
    const originX = event.clientX;
    const originY = event.clientY;
    let moved = false;
    let ghost = null;
    const credit = setTimeout(() => { if (!moved) api.credit(source.cardId); }, 460);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);

    function finish(event) {
      if (event.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      clearTimeout(credit);
      root.querySelectorAll('.drop-yes, .drop-no').forEach(node => node.classList.remove('drop-yes', 'drop-no'));
      document.body.classList.remove('dragging');
      if (ghost) ghost.remove();
      if (!moved) return;
      event.preventDefault();
      const blockClick = click => {
        click.preventDefault();
        click.stopPropagation();
        handle.removeEventListener('click', blockClick, true);
      };
      handle.addEventListener('click', blockClick, true);
      const zone = zoneAt(event.clientX, event.clientY);
      const action = dropAction(source, zone);
      if (action) {
        api.sound('drop');
        api.drop({ action, source, zone });
      }
    }

    function move(event) {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - originX;
      const dy = event.clientY - originY;
      if (!moved && dx * dx + dy * dy < 49) return;
      if (!moved) {
        moved = true;
        clearTimeout(credit);
        try { handle.setPointerCapture(pointerId); } catch { /* window listeners still follow the pointer */ }
        ghost = handle.cloneNode(true);
        ghost.classList.add('drag-ghost');
        ghost.removeAttribute('id');
        ghost.style.pointerEvents = 'none';
        ghost.style.transform = 'translate3d(' + Math.round(event.clientX - 36) + 'px,' + Math.round(event.clientY - 28) + 'px,0)';
        document.body.append(ghost);
        document.body.classList.add('dragging');
        api.sound('pickup');
      }
      event.preventDefault();
      const zone = zoneAt(event.clientX, event.clientY);
      const action = dropAction(source, zone);
      root.querySelectorAll('.drop-yes, .drop-no').forEach(node => node.classList.remove('drop-yes', 'drop-no'));
      if (zone?.node) zone.node.classList.add(action ? 'drop-yes' : 'drop-no');
      const rect = action && zone.kind === 'cell' ? zone.node.getBoundingClientRect() : null;
      const x = rect ? rect.left + rect.width / 2 - ghost.offsetWidth / 2 : event.clientX - ghost.offsetWidth / 2;
      const y = rect ? rect.top + rect.height / 2 - ghost.offsetHeight / 2 : event.clientY - 28;
      ghost.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    }

  }

  function readSource(handle, state) {
    const [kind, id] = (handle.dataset.drag || '').split(':');
    if (kind === 'shop') {
      const index = Number(id);
      const offer = state.shop[index];
      if (!offer?.cardId || offer.sold) return null;
      return { kind, index, cardId: offer.cardId };
    }
    if (kind !== 'unit') return null;
    const unit = state.board.find(entry => entry.instanceId === id) || state.bench.find(entry => entry.instanceId === id);
    if (!unit) return null;
    return { kind, id, cardId: unit.cardId, onBoard: state.board.some(entry => entry.instanceId === id) };
  }

  function zoneAt(x, y) {
    const ghost = document.querySelector('.drag-ghost');
    if (ghost) ghost.hidden = true;
    const node = document.elementFromPoint(x, y);
    if (ghost) ghost.hidden = false;
    if (!node) return null;
    const cell = node.closest?.('.board[data-side="A"] .cell');
    if (cell) {
      const cells = [...cell.parentElement.querySelectorAll('.cell')];
      const index = cells.indexOf(cell);
      return { kind: 'cell', col: index % 4, row: Math.floor(index / 4), node: cell };
    }
    const shop = node.closest?.('[data-drop="shop"]');
    if (shop) return { kind: 'shop', node: shop };
    const bench = node.closest?.('[data-drop="bench"]');
    if (bench) return { kind: 'bench', node: bench };
    return null;
  }
}
