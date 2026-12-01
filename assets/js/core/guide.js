import { MOTIF_ASPECT, motifCell } from '../data/motifs.js';
import { clamp } from './xipi.js';

const slices = 64;
const cols = 24, rows = 16;
const bandLimit = .62;
const tau = 2 * Math.PI;

function revolvedBand(map, cx, cz) {
  const { P, N, A, lo, hi, valid } = map;
  const heights = hi[1] - lo[1];
  const areas = new Float64Array(slices), radii = new Float64Array(slices);
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < valid.length; k++) {
    const i = valid[k], j = 3 * i;
    const dx = P[j] - cx, y = P[j + 1], dz = P[j + 2] - cz;
    const r = Math.sqrt(dx * dx + dz * dz);
    if (dx * N[j] + dz * N[j + 2] <= .35 * r) continue;
    const b = Math.min(slices - 1, Math.max(0, Math.floor((y - lo[1]) * slices / heights)));
    areas[b] += A[i];
    radii[b] += A[i] * r;
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  const populated = areas.filter(a => a > 0).sort();
  const mid = populated.length >> 1;
  const median = (populated[mid] + populated[(populated.length - 1) >> 1]) / 2;
  const scores = radii.map((sum, i) => areas[i] ? sum / areas[i] * Math.min(1, areas[i] / median) : 0);
  let best = 0, bestScore = -1;
  for (let b = 0; b < slices; b++) {
    if (!areas[b]) continue;
    let sum = 0;
    const left = Math.max(0, b - 2), right = Math.min(slices - 1, b + 2);
    for (let n = left; n <= right; n++) sum += scores[n];
    const score = sum / (right - left + 1);
    if (score > bestScore) { bestScore = score; best = b; }
  }
  const R0 = radii[best] / areas[best], circumference = tau * R0;
  const hb = Math.min(.24 * heights, circumference / (MOTIF_ASPECT * 4));
  const n = Math.max(4, Math.round(circumference / (MOTIF_ASPECT * hb)));
  const margin = .08 * (high - low) + hb / 2;
  const peak = lo[1] + heights * (best + .5) / slices;
  const y0 = low + margin <= high - margin
    ? Math.max(low + margin, Math.min(high - margin, peak)) : (low + high) / 2;
  return { hb, n, L: circumference / n, R0, y0 };
}

// Project once per carrier. The motif can change while the physical band
// and the set of outward-facing samples stay fixed.
export function projectBand(map, carrier) {
  const { P, N, lo, hi, valid } = map;
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  const flat = carrier === 'tile';
  let band;
  if (flat) {
    const hb = .3 * (hi[2] - lo[2]), W = .86 * (hi[0] - lo[0]);
    const n = Math.max(2, Math.round(W / (MOTIF_ASPECT * hb)));
    band = { hb, n, W, L: W / n };
  } else {
    band = revolvedBand(map, cx, cz);
  }
  const { hb, n, L, W, R0, y0 } = band;
  const ids = [], x = [], t = [], edges = [];
  for (let k = 0; k < valid.length; k++) {
    const i = valid[k], j = i * 3;
    const across = flat ? cz - P[j + 2] : P[j + 1] - y0;
    if (Math.abs(across) >= bandLimit * hb) continue;
    const dx = P[j] - cx, dz = P[j + 2] - cz;
    let s;
    if (flat) {
      if (N[j + 1] <= .5 || Math.abs(dx) > W / 2) continue;
      s = dx + W / 2;
    } else {
      if (dx * N[j] + dz * N[j + 2] <= .35 * Math.sqrt(dx * dx + dz * dz)) continue;
      s = Math.atan2(dz, dx) * R0;
    }
    const cell = Math.min(n - 1, Math.floor(s / L));
    ids.push(i);
    x.push(s - cell * L);
    t.push(across);
    if (flat) edges.push(cell === 0 ? 1 : cell === n - 1 ? 2 : 0);
  }
  return { ...band, flat, cx, cz, ids: Uint32Array.from(ids), x: Float32Array.from(x),
    t: Float32Array.from(t), edges: Uint8Array.from(edges) };
}

function distance2(line, x, y) {
  const dx = x - line.x, dy = y - line.y;
  const f = clamp((dx * line.dx + dy * line.dy) * line.invLength2);
  const ax = dx - f * line.dx, ay = dy - f * line.dy;
  return ax * ax + ay * ay;
}

// The nearest segment at a bin centre provides an upper bound anywhere
// in that bin. By the triangle inequality, segments farther from its centre
// than that distance plus the bin diagonal can never win a distance query.
function distanceGrid(polylines, band, first, last) {
  const { L, hb } = band;
  const lines = [];
  for (let cell = first; cell <= last; cell++) {
    for (const line of polylines) {
      for (let k = 1; k < line.length; k++) {
        const a = line[k - 1], b = line[k];
        const x = (cell + a[0] / MOTIF_ASPECT) * L, y = a[1] * hb;
        const dx = (b[0] - a[0]) * L / MOTIF_ASPECT, dy = (b[1] - a[1]) * hb;
        lines.push({ x, y, dx, dy, invLength2: 1 / (dx * dx + dy * dy || 1) });
      }
    }
  }
  const width = L / cols, height = hb * 2 * bandLimit / rows, base = -bandLimit * hb;
  const diagonal = Math.hypot(width, height), grid = [], distances = new Float64Array(lines.length);
  for (let r = 0; r < rows; r++) {
    const y = base + height * (r + .5);
    for (let c = 0; c < cols; c++) {
      const x = width * (c + .5);
      let nearest = Infinity;
      for (let j = 0; j < lines.length; j++) {
        distances[j] = distance2(lines[j], x, y);
        nearest = Math.min(nearest, distances[j]);
      }
      const limit = (Math.sqrt(nearest) + diagonal) ** 2;
      grid.push(lines.filter((_, j) => distances[j] <= limit));
    }
  }
  return (x, y) => {
    const col = Math.min(cols - 1, Math.max(0, Math.floor(x / width)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor((y - base) / height)));
    const candidates = grid[row * cols + col];
    let nearest = Infinity;
    for (let j = 0; j < candidates.length; j++) nearest = Math.min(nearest, distance2(candidates[j], x, y));
    return Math.sqrt(nearest);
  };
}

export function motifDistances(band, id, distances) {
  const lines = motifCell(id);
  const grids = [distanceGrid(lines, band, -1, 1)];
  if (band.flat) {
    // No neighbouring unit beyond either cut end of the panel.
    grids.push(distanceGrid(lines, band, 0, 1), distanceGrid(lines, band, -1, 0));
  }
  for (let k = 0; k < band.ids.length; k++) {
    const query = grids[band.flat ? band.edges[k] : 0];
    distances[band.ids[k]] = query(band.x[k], band.t[k]);
  }
}
