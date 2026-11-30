import { composeTexel, texelResult, palette, writeTexel, noise, cuttingPlane, depthAtPlane, thicknesses, relief } from './xipi.js';
import { rasterize, SpatialHash, scatter, stampCluster, vectorAt, randomSeed } from './surfaceMap.js';
const tile = {
  positions: [-5, 0, -5, 5, 0, -5, 5, 0, 5, -5, 0, 5],
  uvs: [0, 0, 1, 0, 1, 1, 0, 1],
  normals: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  indices: [0, 1, 2, 0, 2, 3]
};
export function finishAtlas({
  geometry = tile,
  recipe,
  seed = 42,
  revealDepth = 'auto',
  size = 160
}) {
  const [width, height] = Array.isArray(size) ? size : [size, size];
  const map = rasterize(geometry, width, height),
    {
      P,
      N,
      valid
    } = map,
    length = width * height;
  const hash = new SpatialHash(map, map.extent * .16),
    random = randomSeed(seed);
  const zero = new Float32Array(length),
    one = new Float32Array(length).fill(1);
  const s = {
    body: new Uint8Array(3 * length),
    bodyRough: .82,
    detail: new Uint8Array(length),
    sand1: one,
    seal: one,
    putty: one,
    grain: zero,
    sand2: one,
    base: one,
    c0: one,
    c1: one,
    c2: one,
    H: new Float32Array(length),
    shell: new Float32Array(length),
    hue: new Float32Array(length),
    R: new Float32Array(length).fill(typeof revealDepth === 'number' ? revealDepth : .55),
    P: one,
    wet: zero,
    thick: thicknesses(recipe)
  };
  const colors = palette(recipe),
    result = texelResult();
  for (const i of valid) {
    const j = 3 * i,
      x = P[j],
      y = P[j + 1],
      z = P[j + 2];
    s.H[i] = relief(x, y, z);
    s.detail[i] = 255 * noise(x * 34, y * 34, z * 34);
  }
  const count = 30 + Math.floor(random() * 31),
    radius = Math.sqrt(map.totalArea / count) * .45;
  // Art direction: finished pieces are sanded until roughly half the surface
  // shows the pattern. Pick the flat cutting plane from the relief itself.
  const stack = s.thick.reduce((a, b) => a + b, 0);
  let plane = cuttingPlane(revealDepth);
  if (revealDepth === 'auto' || revealDepth == null) {
    const sample = [];
    const step = Math.max(1, Math.floor(valid.length / 4000));
    for (let k = 0; k < valid.length; k += step) sample.push(s.H[valid[k]]);
    sample.sort((a, b) => a - b);
    plane = sample[Math.floor(sample.length * .5)] + stack * .85;
    s.R.fill(depthAtPlane(plane));
  }
  // Lacquer points are levelled to a common inlay height just above the cut,
  // so their chips sit inside the pearl band.
  const inlayHeight = plane + .025;
  for (const i of scatter(map, count, random)) {
    stampCluster(hash, vectorAt(P, i), vectorAt(N, i), radius, recipe.shell, random, (p, h, hue) => {
      s.H[p] = Math.min(inlayHeight, s.H[p] + h + (hue < 0 ? 0 : .15));
      if (hue >= 0) {
        s.shell[p] = 1;
        s.hue[p] = hue;
      }
    });
  }
  const maps = {
    width,
    height
  };
  for (const key of ['color', 'orm', 'extra', 'heightMap']) {
    maps[key] = new Uint8Array(4 * length);
  }
  for (const i of valid) {
    composeTexel(s, i, colors, result);
    writeTexel(maps, i, result, s.hue[i]);
    maps.heightMap[i * 4 + 3] = 255;
  }
  for (const [src, padding] of map.gutter) {
    for (const dst of padding) {
      for (const key of ['color', 'orm', 'extra', 'heightMap']) {
        maps[key].copyWithin(dst * 4, src * 4, src * 4 + 4);
      }
    }
  }
  return maps;
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({
    data: {
      id,
      options
    }
  }) => {
    try {
      const maps = finishAtlas(options);
      self.postMessage({
        id,
        maps
      }, [maps.color.buffer, maps.orm.buffer, maps.extra.buffer, maps.heightMap.buffer]);
    } catch (error) {
      self.postMessage({
        id,
        error: error.message
      });
    }
  };
}
