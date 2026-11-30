import * as THREE from 'three';
import { fbm, noise3 } from './bodyTextures.js';

export function woodFurniture(geometry, walnut) {
  const w = 512, h = 192, data = new Uint8Array(w * h * 4);
  const rgb = walnut ? [86, 58, 41] : [189, 158, 116];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = x / w, t = y / h;
      const bend = fbm(s * 1.8, t * 3.7, 2);
      const veins = Math.pow(.5 + .5 * Math.sin(140 * t + 14 * bend), 7);
      const shade = 1 - veins * .15 + (noise3(s * 8, t * 165, 3) - .5) * .14 + (bend - .5) * .28;
      const i = 4 * (y * w + x);
      for (let c = 0; c < 3; c++) data[i + c] = rgb[c] * shade;
      data[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  const obj = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: walnut ? .55 : .8 }));
  obj.castShadow = obj.receiveShadow = true;
  return obj;
}
