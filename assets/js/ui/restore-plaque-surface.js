// Brush history lives in plaque coordinates, independently of the display size.
// The frame and inscription are drawn separately at the canvas's native density.
const W = 640, H = 200;
const area = W * H;
const thresholds = { dust: .9, fill: .95, lacquer: .95, gild: .95, uv: .6 };

function seededRandom() {
  let seed = 0x9131d6a;
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function layer(width = W, height = H, options) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', options);
}

function letters(ctx, inscription, edged = false) {
  ctx.font = '900 105px "Noto Serif SC", "Songti SC", SimSun, serif';
  ctx.textAlign = 'center';
  const chars = [...inscription];
  const { actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(inscription);
  const baseline = H / 2 + (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2;
  chars.forEach((char, i) => {
    const x = W / 2 + ((chars.length - 1) / 2 - i) * 128;
    if (edged) ctx.strokeText(char, x, baseline);
    ctx.fillText(char, x, baseline);
  });
}

function paintBoard(ctx, inscription) {
  const rand = seededRandom();
  const wood = ctx.createLinearGradient(0, 0, 8, H);
  wood.addColorStop(0, '#593a27');
  wood.addColorStop(.45, '#301d14');
  wood.addColorStop(1, '#543322');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 230; i++) {
    const x = rand() * W, y = rand() * H, length = 12 + rand() * 185;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + length * .3, y - 1.6, x + length * .6, y + 1.3, x + length, y);
    ctx.strokeStyle = i % 3 ? '#26170f66' : '#ab805433';
    ctx.lineWidth = .4 + rand() * .8;
    ctx.stroke();
  }
  // Shallow carved mouldings, with gilt fillets inset from the wooden lip.
  for (const [inset, weight, color] of [[1.5, 2.5, '#241911'], [4, 1.1, '#bb9257'],
    [7.5, 4, '#291b13'], [10, 1.2, '#926941'], [12, 1.2, '#4b3222'], [15, 2.8, '#281a13'],
    [17, 1.1, '#b99958']]) {
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  }
  // Paired leaf notches along the rails, mitred at each corner.
  for (const [x, y, angle, length] of [[0, 0, 0, W], [W, 0, Math.PI / 2, H],
    [W, H, Math.PI, W], [0, H, -Math.PI / 2, H]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    for (let i = 16; i < length - 20; i += 9) {
      ctx.beginPath();
      ctx.moveTo(i, 10);
      ctx.quadraticCurveTo(i + 1, 6, i + 7, 6);
      ctx.quadraticCurveTo(i + 4, 10, i, 10);
      ctx.fillStyle = '#65472e';
      ctx.fill();
    }
    ctx.restore();
  }
  const sheen = ctx.createLinearGradient(60, 30, 155, H);
  sheen.addColorStop(0, '#16120F');
  sheen.addColorStop(.37, '#241f19');
  sheen.addColorStop(.64, '#1b1713');
  sheen.addColorStop(1, '#16120F');
  ctx.fillStyle = sheen;
  ctx.fillRect(18, 18, W - 36, H - 36);
  const gold = ctx.createLinearGradient(0, 53, 8, 148);
  gold.addColorStop(0, '#E9C77A');
  gold.addColorStop(.46, '#d1ac61');
  gold.addColorStop(.65, '#dcb96c');
  gold.addColorStop(1, '#B8893A');
  ctx.fillStyle = gold;
  ctx.strokeStyle = '#3b2618';
  ctx.lineWidth = 2.4;
  letters(ctx, inscription, true);
}

function chipOutline(x, y, rx, ry, rand) {
  const path = new Path2D(), phase = rand() * Math.PI * 2, tilt = rand() * .64 - .32;
  for (let i = 0; i < 26; i++) {
    const angle = i * Math.PI / 13;
    const radius = .76 + Math.sin(3 * angle + phase) * .15 + Math.sin(5 * angle - phase) * .09 + .2 * rand();
    const u = Math.cos(angle) * radius * rx, v = Math.sin(angle) * radius * ry;
    const px = x + u * Math.cos(tilt) - v * Math.sin(tilt);
    const py = y + u * Math.sin(tilt) + v * Math.cos(tilt);
    if (i) path.lineTo(px, py);
    else path.moveTo(px, py);
  }
  path.closePath();
  return path;
}

function makeDefects(inscription) {
  const rand = seededRandom();
  const mask = layer(W, H, { willReadFrequently: true });
  letters(mask, inscription);
  const glyph = mask.getImageData(0, 0, W, H).data;
  mask.clearRect(0, 0, W, H);
  // Isolated areas of missing lacquer. The cream edge is exposed ground.
  for (const [x, y, rx, ry] of [[55, 43, 24, 6], [149, 161, 13, 9], [209, 56, 12, 5],
    [306, 142, 22, 11], [363, 41, 10, 8], [420, 165, 25, 5], [534, 62, 10, 12], [586, 134, 23, 10]]) {
    const outline = chipOutline(x, y, rx, ry, rand);
    mask.fillStyle = '#bfb49e';
    mask.fill(outline);
    mask.save();
    mask.clip(outline);
    mask.translate(1.7, 1.2);
    mask.fillStyle = '#9a7656';
    mask.fill(outline);
    mask.restore();
  }
  const chips = mask.getImageData(0, 0, W, H).data;
  mask.clearRect(0, 0, W, H);
  // Centre each leaf loss on an actual stroke of the loaded typeface.
  for (const [cx, cy] of [[114, 78], [145, 125], [239, 88], [276, 120], [392, 111], [495, 85], [526, 130]]) {
    let best = Infinity, x = cx, y = cy;
    for (let j = cy - 20; j <= cy + 20; j++) for (let i = cx - 20; i <= cx + 20; i++) {
      const d = (i - cx) ** 2 + (j - cy) ** 2;
      if (d < best && glyph[(j * W + i) * 4 + 3] > 235) { best = d; x = i; y = j; }
    }
    mask.fill(chipOutline(x, y, 13 + rand() * 7, 9 + rand() * 4, rand));
  }
  const leaf = mask.getImageData(0, 0, W, H).data;
  mask.clearRect(0, 0, W, H);
  mask.save();
  mask.beginPath();
  mask.rect(18, 18, W - 36, H - 36);
  mask.clip();
  // Joined, branching hairline fissures across the lacquer field.
  mask.strokeStyle = '#504b44';
  mask.lineWidth = .85;
  const grid = Array.from({ length: 6 }, (_, j) => Array.from({ length: 13 }, (_, i) =>
    [i * 54 + rand() * 24 - 12, (j - .35) * 47 + rand() * 22]));
  function fissure(a, b) {
    mask.moveTo(...a);
    for (let k = 1; k < 4; k++) mask.lineTo(a[0] + (b[0] - a[0]) * k / 4 + rand() * 8 - 4,
      a[1] + (b[1] - a[1]) * k / 4 + rand() * 8 - 4);
    mask.lineTo(...b);
  }
  mask.beginPath();
  for (let j = 0; j < 5; j++) for (let i = 0; i < 12; i++) {
    if (rand() > .15) fissure(grid[j][i], grid[j][i + 1]);
    if (rand() > .35) fissure(grid[j][i], grid[j + 1][i + j % 2]);
  }
  mask.stroke();
  mask.restore();
  return { chips, glyph, leaf, cracks: mask.getImageData(0, 0, W, H).data };
}

export function createPlaqueSurface(canvas, inscription) {
  const screen = canvas.getContext('2d');
  const board = layer(1, 1), spot = layer(1, 1);
  const damage = layer(), dust = layer(), fluorescence = layer();
  const surface = damage.createImageData(W, H), haze = dust.createImageData(W, H);
  const light = fluorescence.createImageData(W, H);
  const { chips, glyph, leaf, cracks } = makeDefects(inscription);
  const wood = new Uint8Array(area), gold = new Uint8Array(area), scanned = new Uint8Array(area);
  const counts = {}, totals = {};
  let dirty = true;

  function reset() {
    const rand = seededRandom();
    Object.assign(counts, { dust: 0, fill: 0, lacquer: 0, gild: 0, uv: 0 });
    Object.assign(totals, { dust: 0, fill: 0, gild: 0, uv: area });
    scanned.fill(0);
    surface.data.fill(0);
    light.data.fill(0);
    for (let i = 0; i < area; i++) {
      const p = i * 4, x = i % W, y = Math.floor(i / W);
      const grain = rand(), alpha = Math.round(142 * grain ** 3);
      haze.data.set([195, 188, 170, alpha], p);
      totals.dust += alpha;
      wood[i] = +(chips[p + 3] > 100 && glyph[p + 3] < 32);
      gold[i] = +(leaf[p + 3] > 100 && glyph[p + 3] > 96);
      if (wood[i]) {
        const grainLine = Math.sin(x * .18 + y * 2.1) * 8 + grain * 11 - 6;
        surface.data.set([chips[p] + grainLine, chips[p + 1] + grainLine, chips[p + 2] + grainLine, 255], p);
        totals.fill++;
      } else if (gold[i]) {
        surface.data.set([142, 47, 35, glyph[p + 3]], p);
        totals.gild++;
      } else if (!glyph[p + 3] && cracks[p + 3]) {
        surface.data.set([73, 68, 61, cracks[p + 3] * .84], p);
      }
      if (glyph[p + 3]) light.data.set([94, 87, 49, glyph[p + 3]], p);
    }
    dirty = true;
  }

  function resize() {
    const width = Math.round(Math.min(960, canvas.getBoundingClientRect().width) * Math.min(2, devicePixelRatio || 1));
    if (!width || width === board.canvas.width && width === canvas.width) return;
    canvas.width = board.canvas.width = width;
    canvas.height = board.canvas.height = Math.round(width * H / W);
    board.setTransform(width / W, 0, 0, board.canvas.height / H, 0, 0);
    paintBoard(board, inscription);
    spot.canvas.width = spot.canvas.height = Math.max(1, Math.ceil(width / W * H * .44));
  }

  function apply(id, x, y, radius) {
    const minX = Math.max(0, Math.ceil(x - radius)), maxX = Math.min(W - 1, Math.floor(x + radius));
    const minY = Math.max(0, Math.ceil(y - radius)), maxY = Math.min(H - 1, Math.floor(y + radius));
    for (let row = minY; row <= maxY; row++) for (let col = minX; col <= maxX; col++) {
      if ((col - x) ** 2 + (row - y) ** 2 > radius ** 2) continue;
      const i = row * W + col, p = i * 4;
      if (id === 'dust') {
        counts.dust += haze.data[p + 3];
        haze.data[p + 3] = 0;
      } else if (id === 'fill') {
        if (wood[i] === 1) {
          const tone = 143 + 6 * Math.sin(col * .14 + row * 2.3);
          surface.data.set([tone, tone - 8, tone - 18, 255], p);
          light.data.set([204, 183, 244, 255], p);
          wood[i] = 2; counts.fill++;
        } else if (!wood[i] && !gold[i]) surface.data[p + 3] = 0;
      } else if (id === 'lacquer' && wood[i] === 2) {
        const tone = 33 + 4 * Math.sin(row / H * 5 + col / W);
        surface.data.set([tone, tone - 4, tone - 7, 255], p);
        light.data.set([197, 173, 248, 255], p);
        wood[i] = 3; counts.lacquer++;
      } else if (id === 'gild' && gold[i] === 1) {
        const foil = (row % 9 === 0 ? 8 : 0) + 7 * Math.sin(col * .6 + row * .15);
        surface.data.set([219 + foil, 191 + foil, 120 + foil, glyph[p + 3]], p);
        light.data.set([238, 220, 255, glyph[p + 3]], p);
        gold[i] = 2; counts.gild++;
      } else if (id === 'uv' && !scanned[i]) {
        scanned[i] = 1; counts.uv++;
      }
    }
    if (id !== 'uv') dirty = true;
  }

  function draw(uv, point) {
    const width = canvas.width, height = canvas.height;
    if (dirty) {
      damage.putImageData(surface, 0, 0);
      dust.putImageData(haze, 0, 0);
      fluorescence.putImageData(light, 0, 0);
      dirty = false;
    }
    screen.drawImage(board.canvas, 0, 0);
    screen.drawImage(damage.canvas, 0, 0, width, height);
    screen.drawImage(dust.canvas, 0, 0, width, height);
    if (!uv) return;
    screen.fillStyle = 'rgba(40,20,70,.82)';
    screen.fillRect(0, 0, width, height);
    if (!point) return;
    const size = spot.canvas.width, r = size / 2;
    const left = width * point.x - r, top = height * point.y - r;
    spot.globalCompositeOperation = 'source-over';
    spot.fillStyle = '#352641';
    spot.fillRect(0, 0, size, size);
    spot.drawImage(fluorescence.canvas, -left, -top, width, height);
    spot.globalCompositeOperation = 'destination-in';
    const falloff = spot.createRadialGradient(r, r, r * .57, r, r, r);
    falloff.addColorStop(0, '#fff');
    falloff.addColorStop(1, 'transparent');
    spot.fillStyle = falloff;
    spot.fillRect(0, 0, size, size);
    screen.drawImage(spot.canvas, left, top);
  }

  function brush(id, from, to) {
    const radius = H * (id === 'uv' ? .22 : .07);
    const dx = (to.x - from.x) * W, dy = (to.y - from.y) * H;
    const samples = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (radius * .65)));
    for (let s = 1; s <= samples; s++)
      apply(id, from.x * W + dx * s / samples, from.y * H + dy * s / samples, radius);
  }

  function progress(id) {
    const total = id === 'lacquer' ? counts.fill : totals[id];
    return total ? counts[id] / total : 0;
  }

  reset();
  resize();
  return { reset, resize, draw, brush, progress, complete: id => progress(id) >= thresholds[id] };
}
