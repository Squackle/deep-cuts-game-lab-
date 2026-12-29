import { FLOORS, FOOTPRINTS } from './districts.mjs';

const PERSON_COLORS = ['#e5b582', '#b4d1b3', '#e19e88', '#9ebdda', '#d5aec5'];
const ROOMS = {
  apartments: { wall: '#789184', dark: '#475e5a', floor: '#8e8269', glow: '#f5d4a0' },
  offices: { wall: '#6a8695', dark: '#405965', floor: '#788b89', glow: '#d4ebed' },
  retail: { wall: '#a77b63', dark: '#754f44', floor: '#a18c75', glow: '#fad0a2' },
  hotel: { wall: '#8a7896', dark: '#5a4b66', floor: '#8f7f86', glow: '#f2d6f0' },
  condos: { wall: '#7f9a86', dark: '#4b6258', floor: '#9a8c6e', glow: '#fbe3b0' },
  affordable: { wall: '#9a9670', dark: '#666245', floor: '#8e8269', glow: '#f5dca0' },
  parking: { wall: '#5f6c70', dark: '#3e4a4e', floor: '#6f7b7c', glow: '#9fb0b4' },
};
const noise = seed => {
  const value = Math.sin(seed * 78.231) * 8702.933;
  return value - Math.floor(value);
};

export function createTowerScene(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let liftPosition = 0;
  let lastAge = null;
  let lastTower = null;

  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function poly(points, fill, stroke = null) {
    ctx.beginPath();
    for (const [i, [x, y]] of points.entries()) {
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function text(label, x, y, color, size = 11, weight = 700) {
    ctx.font = `${weight} ${size}px system-ui,sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
  }

  function background(width, height, ground, age) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#243b49');
    sky.addColorStop(.59, '#616f6a');
    sky.addColorStop(.82, '#af9175');
    sky.addColorStop(1, '#354f54');
    rect(0, 0, width, height, sky);
    const sunX = width * .79;
    const sunY = ground - height * .34;
    const sunRadius = Math.min(width * .11, 83);
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunRadius * 2.7);
    glow.addColorStop(0, '#efc08dbb');
    glow.addColorStop(1, '#efc08d00');
    rect(0, 0, width, height, glow);
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#d6a67c87';
    ctx.fill();
    for (let row = 0; row < 2; row++) {
      let x = -25;
      for (let i = 0; x < width + 60; i++) {
        const n = noise(i + row * 125);
        const w = 25 + 65 * n;
        const h = 25 + n * (row ? 96 : 167) * Math.min(1, height / 500);
        const bottom = ground + 5;
        rect(x, bottom - h, w, h, row ? '#42606a' : '#536873');
        rect(x + 5, bottom - h - 4, w - 10, 4, row ? '#607578' : '#79857f');
        if (n > .77) poly([[x + 5, bottom - h], [x + w * .58, bottom - h - h * .23],
          [x + w - 5, bottom - h]], '#637883');
        for (let k = 9; k < h - 8; k += 13) {
          for (let j = 6; j < w - 5; j += 11) {
            if (noise(k * 9 + j + i) > .65) rect(x + j, bottom - k - 5, 3, 4, row ? '#c4b58d78' : '#c3c1a16e');
          }
        }
        x += w + 5;
      }
    }
    if (ground + 2 >= height) return;
    rect(0, ground + 2, width, height - ground - 2, '#283e46');
    rect(0, ground + 2, width, 9, '#abb09b');
    rect(0, ground + 11, width, 2, '#d0c5a5');
    const lane = ground + 24;
    if (lane < height - 2) {
      for (let x = 6; x < width; x += 36) rect(x, lane, 15, 1.4, '#9d987780');
      const carX = (age * 38 + width * .26) % (width + 82) - 42;
      rect(carX, lane + 7, 29, 7, '#70a399');
      rect(carX + 6, lane + 3, 16, 5, '#aec7b2');
      rect(carX + 22, lane + 8, 8, 2, '#f4d8a5');
    }
  }

  function person(x, baseline, size, seed, motion, moving = true) {
    const step = moving ? Math.sin(motion * 11 + seed * 1.8) * size * .18 : 0;
    ctx.strokeStyle = '#263942';
    ctx.lineWidth = Math.max(1, size * .09);
    ctx.beginPath();
    ctx.moveTo(x - step, baseline);
    ctx.lineTo(x, baseline - size * .31);
    ctx.lineTo(x + step, baseline);
    ctx.stroke();
    rect(x - size * .15, baseline - size * .71, size * .30, size * .42, PERSON_COLORS[seed % PERSON_COLORS.length]);
    rect(x - size * .09, baseline - size * .87, size * .18, size * .17, '#f6cda9');
  }

  function window(x, y, width, height, tint) {
    rect(x - 1, y - 1, width + 2, height + 2, '#334b51');
    rect(x, y, width, height, tint);
    rect(x + width * .5, y, 1, height, '#627876');
    rect(x, y + height * .53, width, 1, '#7d8f86');
    rect(x - 2, y + height, width + 4, 2, '#b9c3ac');
  }

  function room(type, data, x, top, w, h, age, index) {
    const tint = ROOMS[type];
    const occupied = data.occupied > 0;
    const softened = !data.ready ? '#364f58' : tint.wall;
    rect(x, top, w, h, softened);
    rect(x, top, w, Math.max(3, h * .1), tint.dark);
    rect(x, top + h * .81, w, h * .19, tint.floor);
    const cell = w / (w > 390 ? 4 : 3);
    const units = Math.round(w / cell);
    for (let i = 0; i < units; i++) {
      const u = x + i * cell;
      const seat = top + h * .79;
      window(u + cell * .24, top + h * .19, cell * .46, h * .37, occupied ? tint.glow : '#6b8390');
      if (type === 'parking') {
        const car = ['#c98f6a', '#7ea4b8', '#d8cfa9', '#9a8fb3'][(i + index) % 4];
        if (data.ready && (i + index) % 3) {
          rect(u + cell * .16, seat - h * .2, cell * .68, h * .16, car);
          rect(u + cell * .28, seat - h * .31, cell * .42, h * .12, car);
          rect(u + cell * .32, seat - h * .29, cell * .34, h * .07, '#2e4248');
        }
        rect(u + cell * .05, seat, cell * .9, 1.5, '#d7d0a2');
      } else if (type === 'hotel') {
        rect(u + cell * .14, seat - h * .14, cell * .6, h * .15, '#e6dfe8');
        rect(u + cell * .14, seat - h * .22, cell * .14, h * .23, '#7a5f74');
        rect(u + cell * .32, seat - h * .18, cell * .4, h * .06, '#b996b4');
        rect(u + cell * .78, seat - h * .2, cell * .1, h * .2, '#d8b890');
      } else if (['apartments', 'condos', 'affordable'].includes(type)) {
        rect(u + cell * .13, seat - h * .16, cell * .44, h * .17, '#d3aa85');
        rect(u + cell * .10, seat - h * .23, cell * .17, h * .24, '#a36e56');
        rect(u + cell * .23, seat - h * .15, cell * .17, h * .09, '#e1c8a4');
        rect(u + cell * .72, seat - h * .18, cell * .15, h * .18, '#657d67');
        rect(u + cell * .68, seat - h * .25, cell * .22, h * .11, '#a6b78b');
      } else if (type === 'offices') {
        rect(u + cell * .18, seat - h * .18, cell * .64, h * .07, '#c0ac8d');
        rect(u + cell * .23, seat - h * .11, Math.max(1.5, cell * .035), h * .13, '#514f46');
        rect(u + cell * .69, seat - h * .11, Math.max(1.5, cell * .035), h * .13, '#514f46');
        rect(u + cell * .31, seat - h * .33, cell * .27, h * .15, '#243e49');
        rect(u + cell * .33, seat - h * .30, cell * .22, h * .09, occupied ? '#a7d2d0' : '#627880');
      } else {
        rect(u + cell * .12, seat - h * .22, cell * .67, h * .23, '#936550');
        rect(u + cell * .12, seat - h * .24, cell * .67, h * .075, '#dfb789');
        for (let item = 0; item < 3; item++) rect(u + cell * (.25 + item * .13), seat - h * (.29 + item % 2 * .043),
          cell * .07, h * .07, ['#dfc192', '#c7ba9b', '#b1ba98'][item]);
      }
      if (i) rect(u, top + 3, 2, h - 7, '#2e444659');
    }
    if (!data.ready) rect(x, top, w, h, '#26384477');
    if (occupied) {
      const count = Math.min(8, Math.max(2, Math.ceil(data.occupied / 4)));
      for (let i = 0; i < count; i++) {
        const offset = ((i * 37.91 + age * (3.8 + i % 3 * 1.3)) % Math.max(1, w - 24));
        person(x + 12 + offset, top + h * .87, h * .34, i + index * 7, age);
      }
    }
  }

  function lobby(x, y, w, floorH, ops, station, age) {
    rect(x, y, w, floorH, '#8a947f');
    rect(x, y + floorH * .82, w, floorH * .18, '#bcac8c');
    const panes = Math.round(w / 70);
    for (let i = 0; i < panes; i++) {
      window(x + 9 + i * (w - 17) / panes, y + floorH * .15,
        (w - 17) / panes - 5, floorH * .58, i % 2 ? '#b7c4b0' : '#aebdb0');
    }
    const deskW = w * .22;
    const deskX = x + w * .64;
    rect(deskX, y + floorH * .63, deskW, floorH * .21, '#725e51');
    rect(deskX - 2, y + floorH * .61, deskW + 4, floorH * .06, '#d6b58a');
    rect(deskX + deskW * .65, y + floorH * .52, deskW * .22, floorH * .10, '#314a51');
    if (ops.manager) person(deskX + deskW * .24, y + floorH * .77, floorH * .39, 3, age, false);
    const visibleQueue = Math.min(14, Math.ceil(ops.queue / 3));
    for (let i = 0; i < visibleQueue; i++) {
      person(x + w * .49 * (1 - i / 14) + (i % 2) * 5, y + floorH * (.86 + (i % 3) * .035),
        floorH * .4, i + 3, age, false);
    }
    if (station) {
      rect(x + 11, y + floorH * .10, 22, 16, '#2f5959');
      text('M', x + 17, y + floorH * .10 + 8, '#d6f2b6', 11, 850);
    }
    text('LOBBY', x + Math.max(42, w * .13), y + floorH * .21, '#2c494b', Math.max(8, Math.min(12, floorH * .19)));
  }

  // scroll: how far the view has moved up from the street, in px of the tower's own height (the
  // returned layout is in that tall frame: extra is the most it can scroll, content its height).
  function draw(state, id, stats, focus, scroll = null) {
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const ratio = Math.min(2, devicePixelRatio || 1);
    const pixels = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
      canvas.width = pixels[0];
      canvas.height = pixels[1];
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const property = state.holdings[id];
    const ops = property.operations;
    const count = property.floors.length;
    const type = FOOTPRINTS[property.footprint];
    const street = height - (height < 420 ? 32 : 58);
    // Room over the roof for its button, clear of the tower's name and readout on a phone.
    const headroom = width < 700 ? 96 : height < 500 ? 48 : 72;
    // Floors stay big enough to read and tap; a tall tower scrolls instead of shrinking.
    const floorH = Math.max(width < 550 ? 24 : 26, Math.min(width < 550 ? 53 : 69, (street - headroom) / (count + 1)));
    const lobbyH = floorH;
    const extra = Math.max(0, Math.ceil((count + 1) * floorH + headroom - street));
    const offset = Math.max(0, Math.min(extra, scroll ?? extra));
    const ground = street + extra;
    // Rows of the tall frame on screen now, with a floor to spare either side.
    const seen = y => y > offset - floorH * 2 && y < offset + height + floorH;
    const buildingW = Math.min(width - 49, 655 * (.75 + type.size * .32), width * (width < 620 ? .80 : .63));
    const left = (width - buildingW) / 2 - 6;
    const top = ground - lobbyH - count * floorH;
    const shade = Math.min(28, Math.max(12, buildingW * .052));
    const shaftW = Math.min(89, Math.max(37, buildingW * .15));
    const facade = 5;
    const interiorX = left + facade;
    const interiorW = buildingW - shaftW - facade * 2;
    const shaftX = interiorX + interiorW;
    background(width, height, ground - offset, state.age);
    ctx.translate(0, -offset);
    rect(left - 7, ground - 1, buildingW + shade + 16, 5, '#e1c9a6');
    poly([[left + buildingW, top], [left + buildingW + shade, top - shade * .47],
      [left + buildingW + shade, ground - shade * .47], [left + buildingW, ground]], '#3b555d', '#a4b5a477');
    for (let i = 0; i <= count; i++) {
      const y = top + i * floorH;
      if (!seen(y)) continue;
      poly([[left + buildingW, y], [left + buildingW + shade, y - shade * .47],
        [left + buildingW + shade, y - shade * .47 + 2.4], [left + buildingW, y + 2.4]], '#728b85');
    }
    rect(left, Math.max(top, offset - 4), buildingW, Math.min(ground, offset + height + 4) - Math.max(top, offset - 4), '#263940');
    const floors = [];
    for (const [i, floor] of property.floors.entries()) {
      const y = ground - lobbyH - (i + 1) * floorH;
      floors.push({ x: left, y, w: buildingW, h: floorH });
      if (!seen(y)) continue;
      room(floor, stats.floors[i], interiorX, y + 2, interiorW, floorH - 4, state.age, i);
      rect(left, y, buildingW, 2.5, floor === 'retail' ? '#d8b890' : '#b8c3ac');
      if (focus === i) {
        ctx.strokeStyle = '#f7d79a';
        ctx.lineWidth = 2;
        ctx.strokeRect(interiorX, y + 2, interiorW - 1, floorH - 3);
      }
    }
    lobby(interiorX, ground - lobbyH + 2, interiorW, lobbyH - 4, ops, state.stations[id], state.age);
    rect(shaftX, top + 1, shaftW, ground - top - 2, '#192f39');
    for (let i = 0; i <= count; i++) {
      const y = ground - (i + 1) * floorH;
      if (seen(y)) rect(shaftX, y + 2, shaftW, 1.25, '#647e7b');
    }
    if (id !== lastTower) liftPosition = ops.elevator;
    const elapsed = lastAge === null ? 0 : Math.max(0, Math.min(.25, state.age - lastAge));
    liftPosition += (ops.elevator - liftPosition) * Math.min(1, elapsed * 3.7);
    lastAge = state.age;
    lastTower = id;
    for (let i = 0; i < property.lift; i++) {
      const w = (shaftW - 8) / property.lift;
      const x = shaftX + 3 + i * w;
      const level = i % 2 ? Math.min(count, Math.max(0, count + .5 - liftPosition)) : Math.min(count, liftPosition);
      const y = ground - floorH * (level + .88);
      rect(x + w * .45, top, 1.6, ground - top, '#7b96917e');
      rect(x + 1, y, w - 3, floorH * .64, '#a1bca6');
      rect(x + w * .14, y + floorH * .12, w * .68, floorH * .44, '#547d82');
      rect(x + w * .48, y + floorH * .14, 1.2, floorH * .40, '#a4c6b6');
      rect(x + w * .35, y + floorH * .045, w * .25, Math.max(2, floorH * .04), '#f2d4a2');
    }
    rect(left, top, facade, ground - top, '#9cae9b');
    rect(left + buildingW - facade, top, facade, ground - top, '#96a898');
    const roofEdge = top - 4;
    poly([[left - 2, roofEdge], [left + shade, roofEdge - shade * .47],
      [left + buildingW + shade + 2, roofEdge - shade * .47], [left + buildingW + 2, roofEdge]],
    focus === 'roof' ? '#d7c38c' : '#a3b5a2', '#dfdbb5');
    rect(left - 2, roofEdge, buildingW + 4, 5, '#bdc8aa');
    const bx = left + buildingW * .49;
    const by = roofEdge - 15;
    ctx.beginPath();
    ctx.arc(bx, by, 11, 0, Math.PI * 2);
    ctx.fillStyle = count < type.floors ? '#e0eba8' : '#7b968f';
    ctx.fill();
    rect(bx - 5, by - .8, 10, 1.6, '#31504c');
    if (count < type.floors) rect(bx - .8, by - 5, 1.6, 10, '#31504c');
    for (let i = 0; i < 6; i++) {
      const x = (state.age * (10 + i % 3) + i * (width / 5)) % (width + 16) - 8;
      person(x, ground + 8, 10, i, state.age);
    }

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { roof: { x: bx - 53, y: Math.max(0, by - 14), w: 106, h: 29 }, floors,
      lobby: { x: left, y: ground - lobbyH, w: buildingW, h: lobbyH }, extra, content: height + extra, offset };
  }

  return { draw };
}
