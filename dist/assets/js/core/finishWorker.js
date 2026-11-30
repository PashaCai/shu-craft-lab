import { composeTexel, texelResult, palette, writeTexel, fbm, noise, cuttingPlane } from './xipi.js';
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
  revealDepth = .55,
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
    R: new Float32Array(length).fill(revealDepth),
    P: one,
    wet: zero
  };
  const colors = palette(recipe),
    result = texelResult();
  for (const i of valid) {
    const j = 3 * i,
      x = P[j],
      y = P[j + 1],
      z = P[j + 2];
    s.H[i] = .22 * fbm(x * .8, y * .8, z * .8);
    s.detail[i] = 255 * noise(x * 34, y * 34, z * 34);
  }
  const count = 30 + Math.floor(random() * 31),
    radius = Math.sqrt(map.totalArea / count) * .68;
  // A finished sample uses lacquer points levelled to a common inlay height.
  // At the standard .55 cut its chips sit just inside the .05 pearl band.
  // Changing revealDepth still moves a single flat plane through this relief.
  const inlayHeight = cuttingPlane(.55) + .025;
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
