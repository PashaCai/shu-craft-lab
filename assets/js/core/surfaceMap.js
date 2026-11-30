import { clamp, smooth, noise } from './xipi.js';

// Bake in the rigid carrier's rest frame (centimetres). Picking transforms
// world-space hits into this same frame, so a spinning object needs no rebake.
export function meshData(geometry) {
  function read(name, size) {
    const attr = geometry.attributes[name];
    if (!attr.isInterleavedBufferAttribute && !attr.normalized && attr.itemSize === size) return attr.array;
    const flat = new Float32Array(attr.count * size);
    for (let i = 0; i < attr.count; i++) {
      flat[size * i] = attr.getX(i);
      flat[size * i + 1] = attr.getY(i);
      if (size === 3) flat[size * i + 2] = attr.getZ(i);
    }
    return flat;
  }
  return {
    positions: read('position', 3),
    normals: read('normal', 3),
    uvs: read('uv', 2),
    indices: geometry.index?.array
  };
}
export function rasterize({
  positions,
  normals,
  uvs,
  indices
}, width, height) {
  const count = width * height,
    P = new Float32Array(count * 3),
    N = new Float32Array(count * 3),
    A = new Float32Array(count);
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let j = 0; j < positions.length; j++) {
    const axis = j % 3;
    lo[axis] = Math.min(lo[axis], positions[j]);
    hi[axis] = Math.max(hi[axis], positions[j]);
  }
  const vertices = indices?.length ?? positions.length / 3;
  for (let t = 0; t < vertices; t += 3) {
    const a = indices ? indices[t] : t,
      b = indices ? indices[t + 1] : t + 1,
      c = indices ? indices[t + 2] : t + 2;
    const x = uvs[a * 2] * width - .5,
      y = uvs[a * 2 + 1] * height - .5;
    const bx = uvs[b * 2] * width - .5 - x,
      by = uvs[b * 2 + 1] * height - .5 - y;
    const cx = uvs[c * 2] * width - .5 - x,
      cy = uvs[c * 2 + 1] * height - .5 - y;
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-10) continue;
    const abx = positions[b * 3] - positions[a * 3],
      aby = positions[b * 3 + 1] - positions[a * 3 + 1],
      abz = positions[b * 3 + 2] - positions[a * 3 + 2];
    const acx = positions[c * 3] - positions[a * 3],
      acy = positions[c * 3 + 1] - positions[a * 3 + 1],
      acz = positions[c * 3 + 2] - positions[a * 3 + 2];
    const weight = Math.hypot(aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx) / Math.abs(det);
    if (!weight) continue;
    const minX = Math.max(0, Math.ceil(x + Math.min(0, bx, cx))),
      maxX = Math.min(width - 1, Math.floor(x + Math.max(0, bx, cx)));
    const minY = Math.max(0, Math.ceil(y + Math.min(0, by, cy))),
      maxY = Math.min(height - 1, Math.floor(y + Math.max(0, by, cy)));
    for (let row = minY; row <= maxY; row++) {
      for (let col = minX; col <= maxX; col++) {
        const v = ((col - x) * cy - (row - y) * cx) / det,
          w = (bx * (row - y) - by * (col - x)) / det,
          u = 1 - v - w;
        if (u < -1e-7 || v < -1e-7 || w < -1e-7) continue;
        const i = row * width + col;
        A[i] = weight;
        for (let axis = 0; axis < 3; axis++) {
          P[3 * i + axis] = u * positions[3 * a + axis] + v * positions[3 * b + axis] + w * positions[3 * c + axis];
          N[3 * i + axis] = u * normals[3 * a + axis] + v * normals[3 * b + axis] + w * normals[3 * c + axis];
        }
        const j = i * 3,
          length = Math.hypot(N[j], N[j + 1], N[j + 2]) || 1;
        N[j] /= length;
        N[j + 1] /= length;
        N[j + 2] /= length;
      }
    }
  }
  const valid = [];
  let totalArea = 0;
  for (let i = 0; i < count; i++) {
    if (A[i] > 0) {
      valid.push(i);
      totalArea += A[i];
    }
  }
  // Store the gutter as source→destinations. Copies track later edits, and
  // have no independent brush state or weight in coverage statistics.
  const gutter = new Map();
  if (valid.length < count) {
    for (let i = 0; i < count; i++) {
      if (A[i]) continue;
      const x = i % width,
        y = Math.floor(i / width);
      let best = -1,
        nearest = Infinity;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const sx = x + dx,
            sy = y + dy;
          if (sx < 0 || sx >= width || sy < 0 || sy >= height || dx * dx + dy * dy >= nearest) continue;
          const source = sy * width + sx;
          if (A[source]) {
            best = source;
            nearest = dx * dx + dy * dy;
          }
        }
      }
      if (best >= 0) {
        if (!gutter.has(best)) gutter.set(best, []);
        gutter.get(best).push(i);
      }
    }
  }
  const extent = Math.max(...lo.map((v, k) => hi[k] - v));
  return {
    P,
    N,
    A,
    lo,
    hi,
    extent,
    totalArea,
    gutter,
    valid: Uint32Array.from(valid),
    width,
    height
  };
}

// A fixed lattice is a collision-free spatial hash for the bounded rest mesh.
// Prefix offsets keep indices in each bucket contiguous during a brush pass.
export class SpatialHash {
  constructor(map, cellSize) {
    this.map = map;
    this.cellSize = cellSize;
    this.dims = map.hi.map((h, k) => Math.floor((h - map.lo[k]) / cellSize) + 1);
    const [nx, ny, nz] = this.dims;
    const offsets = new Uint32Array(nx * ny * nz + 1),
      keys = new Uint32Array(map.valid.length);
    for (let k = 0; k < map.valid.length; k++) {
      const j = map.valid[k] * 3;
      const x = Math.floor((map.P[j] - map.lo[0]) / cellSize),
        y = Math.floor((map.P[j + 1] - map.lo[1]) / cellSize),
        z = Math.floor((map.P[j + 2] - map.lo[2]) / cellSize);
      const key = x + nx * (y + ny * z);
      keys[k] = key;
      offsets[key + 1]++;
    }
    for (let i = 1; i < offsets.length; i++) {
      offsets[i] += offsets[i - 1];
    }
    const cursor = offsets.slice(),
      items = new Uint32Array(map.valid.length);
    for (let k = 0; k < keys.length; k++) {
      items[cursor[keys[k]]++] = map.valid[k];
    }
    this.items = items;
    this.offsets = offsets;
  }
  visit(point, normal, radius, visit) {
    const {
        P,
        N,
        lo
      } = this.map,
      [nx, ny, nz] = this.dims,
      s = this.cellSize;
    const minX = Math.max(0, Math.floor((point.x - radius - lo[0]) / s)),
      maxX = Math.min(nx - 1, Math.floor((point.x + radius - lo[0]) / s));
    const minY = Math.max(0, Math.floor((point.y - radius - lo[1]) / s)),
      maxY = Math.min(ny - 1, Math.floor((point.y + radius - lo[1]) / s));
    const minZ = Math.max(0, Math.floor((point.z - radius - lo[2]) / s)),
      maxZ = Math.min(nz - 1, Math.floor((point.z + radius - lo[2]) / s));
    for (let z = minZ; z <= maxZ; z++) {
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const key = x + nx * (y + ny * z);
          for (let k = this.offsets[key]; k < this.offsets[key + 1]; k++) {
            const i = this.items[k],
              j = 3 * i;
            const dx = P[j] - point.x,
              dy = P[j + 1] - point.y,
              dz = P[j + 2] - point.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < radius * radius && N[j] * normal.x + N[j + 1] * normal.y + N[j + 2] * normal.z > .25) visit(i, dx, dy, dz, Math.sqrt(d2));
          }
        }
      }
    }
  }
}
export function randomSeed(seed) {
  let n = seed >>> 0;
  return () => {
    n = Math.imul(1664525, n) + 1013904223 >>> 0;
    return n / 4294967296;
  };
}
export function vectorAt(array, i) {
  return {
    x: array[3 * i],
    y: array[3 * i + 1],
    z: array[3 * i + 2]
  };
}
export function tangentFrame(n) {
  const len = Math.hypot(n.x, n.z);
  const tx = len > .001 ? n.z / len : 1,
    tz = len > .001 ? -n.x / len : 0;
  return [{
    x: tx,
    y: 0,
    z: tz
  }, {
    x: n.y * tz,
    y: n.z * tx - n.x * tz,
    z: -n.y * tx
  }];
}
function contains(poly, x, y) {
  let inside = false;
  for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
    const [ax, ay] = poly[k],
      [bx, by] = poly[j];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
export function stampCluster(hash, point, normal, radius, withShell, random, apply) {
  const rb = radius * (.6 + .8 * random()),
    amplitude = .6 + .4 * random(),
    angle = random() * Math.PI * 2;
  const [u, v] = tangentFrame(normal),
    phase = random() * 13,
    flakes = [];
  let reach = rb * 1.15;
  if (withShell) {
    const count = 2 + Math.floor(random() * 3);
    for (let f = 0; f < count; f++) {
      const theta = angle + f * 2 * Math.PI / count,
        offset = f === 0 ? .04 * rb : rb * (.21 + .19 * random());
      // Crushed nacre: angular 3–5 sided shards of uneven size and aspect.
      const sides = 3 + Math.floor(random() * 3),
        rotation = random() * 6.283,
        aspect = .42 + .5 * random();
      const scale = (.07 + .22 * random() * random()) / (2 * Math.sin(Math.PI / sides));
      const cx = offset * Math.cos(theta),
        cy = offset * Math.sin(theta),
        poly = [];
      for (let k = 0; k < sides; k++) {
        const a = (k + .5 * (random() - .5)) * 2 * Math.PI / sides;
        const r = scale * (.5 + .5 * random());
        const lx = r * Math.cos(a), ly = r * aspect * Math.sin(a);
        poly.push([cx + lx * Math.cos(rotation) - ly * Math.sin(rotation), cy + lx * Math.sin(rotation) + ly * Math.cos(rotation)]);
      }
      flakes.push({
        poly,
        hue: random(),
        cx,
        cy,
        scale
      });
      reach = Math.max(reach, offset + scale);
    }
  }
  hash.visit(point, normal, reach, (i, x, y, z, d) => {
    const a = x * u.x + y * u.y + z * u.z,
      b = x * v.x + y * v.y + z * v.z;
    const warped = d / (rb * (.89 + .22 * noise(a / rb * 3 + phase, b / rb * 3, phase)));
    const h = amplitude * (1 - smooth(0, 1, warped));
    let hue = -1;
    for (const flake of flakes) {
      if (Math.abs(a - flake.cx) > flake.scale || Math.abs(b - flake.cy) > flake.scale) continue;
      if (contains(flake.poly, a, b)) {
        hue = flake.hue;
        break;
      }
    }
    if (h > 0 || hue >= 0) apply(i, h, hue);
  });
}

// Mitchell's best-candidate sampling on the actual 3D skin: distant UV
// islands and both sides of a lathe seam compete in the same distance metric.
export function scatter(map, count, random) {
  const {
      P,
      A,
      valid
    } = map,
    cdf = new Float64Array(valid.length);
  let sum = 0;
  for (let i = 0; i < valid.length; i++) {
    cdf[i] = sum += A[valid[i]];
  }
  const chosen = [];
  for (let n = 0; n < count; n++) {
    let winner = valid[0],
      score = -1;
    for (let k = 0; k < 16; k++) {
      const target = random() * sum;
      let lo = 0,
        hi = valid.length - 1;
      while (lo < hi) {
        const mid = lo + hi >>> 1;
        if (cdf[mid] < target) lo = mid + 1;else hi = mid;
      }
      const i = valid[lo],
        j = 3 * i;
      let dist = Infinity;
      for (const other of chosen) {
        const m = 3 * other;
        dist = Math.min(dist, (P[j] - P[m]) ** 2 + (P[j + 1] - P[m + 1]) ** 2 + (P[j + 2] - P[m + 2]) ** 2);
      }
      if (dist > score) {
        score = dist;
        winner = i;
      }
    }
    chosen.push(winner);
  }
  return chosen;
}
export function spiralOrder(map, shape) {
  const bins = 2048,
    counts = new Uint32Array(bins + 1),
    keys = new Uint16Array(map.valid.length);
  const {
    P,
    width,
    height,
    lo,
    hi
  } = map;
  for (let k = 0; k < keys.length; k++) {
    const i = map.valid[k],
      x = P[3 * i],
      y = P[3 * i + 1],
      z = P[3 * i + 2];
    let angle = (i % width + .5) / width,
      axial = (Math.floor(i / width) + .5) / height;
    if (shape === 'yuanbao' || shape === 'tile') {
      angle = .5 + Math.atan2(z - (lo[2] + hi[2]) / 2, x - (lo[0] + hi[0]) / 2) / (2 * Math.PI);
      axial = shape === 'tile' ? Math.max(Math.abs(2 * x - lo[0] - hi[0]) / (hi[0] - lo[0]), Math.abs(2 * z - lo[2] - hi[2]) / (hi[2] - lo[2])) : (y - lo[1]) / (hi[1] - lo[1] || 1);
    }
    const phase = (Math.floor(axial * 8 - angle + .5) + angle + .5) / 9;
    const key = Math.min(bins - 1, Math.floor(clamp(phase) * bins));
    keys[k] = key;
    counts[key + 1]++;
  }
  for (let i = 1; i <= bins; i++) {
    counts[i] += counts[i - 1];
  }
  const order = new Uint32Array(keys.length);
  for (let k = 0; k < keys.length; k++) {
    order[counts[keys[k]]++] = map.valid[k];
  }
  return order;
}
