import { LACQUER_COLORS } from '../data/content.js';
export const clamp = x => Math.min(1, Math.max(0, x));
const mix = (a, b, f) => a + (b - a) * f;
export function smooth(a, b, x) {
  const f = clamp((x - a) / (b - a));
  return f * f * (3 - 2 * f);
}
function hash(x, y, z) {
  let v = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
  v = Math.imul(v ^ v >>> 16, 0x45d9f3b);
  return ((v ^ v >>> 16) >>> 0) / 4294967296;
}
export function noise(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  const u = smooth(0, 1, x - i),
    v = smooth(0, 1, y - j),
    w = smooth(0, 1, z - k);
  const lower = mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v);
  const upper = mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v);
  return mix(lower, upper, w);
}
export function fbm(x, y, z) {
  return .57 * noise(x, y, z) + .29 * noise(x * 2 + 7, y * 2, z * 2) + .14 * noise(x * 4, y * 4 + 13, z * 4);
}
const pigments = Object.fromEntries(LACQUER_COLORS.map(({
  id,
  hex,
  metal
}) => {
  const rgb = parseInt(hex.slice(1), 16);
  return [id, {
    rgb: [rgb >> 16, rgb >> 8 & 255, rgb & 255],
    metal: metal ? 1 : 0
  }];
}));
export function palette(recipe) {
  return [recipe.base, ...recipe.layers].map(id => pigments[id]);
}
export const LAYER_THICKNESS = .22;
const TOTAL = 1 + 3 * LAYER_THICKNESS;
export const cuttingPlane = depth => TOTAL * (1 - .95 * depth);
export const depthAtPlane = z => clamp((1 - z / TOTAL) / .95);

// The index identifies a material column in a structure-of-arrays atlas.
// All inputs are read-only. A caller can reuse the result object in a hot loop.
export function texelResult() {
  return {
    albedo: [0, 0, 0],
    roughness: 0,
    metalness: 0,
    clearcoat: 0,
    clearcoatRoughness: 0,
    iridescence: 0,
    height: 0
  };
}
export function exposure(s, i) {
  if (!s.R[i]) return 0;
  const n = (s.c0[i] > .5) + (s.c1[i] > .5) + (s.c2[i] > .5);
  const level = cuttingPlane(s.R[i]) - s.H[i];
  if (level < -.12) return -1;
  return n >= 2 && level < (n - 1) * LAYER_THICKNESS ? 1 : 0;
}
const puttyColor = [107, 98, 90];
const rawTint = [.42, .30, .21];
// Diffuse nacre stays close to its ivory substrate. Its stronger, travelling
// colour is driven separately by the physical thin-film thickness map.
const pearlColor = Array.from({
  length: 256
}, (_, i) => [233 + 5 * Math.cos(i / 255 * 2 * Math.PI), 230 + 6 * Math.cos(i / 255 * 2 * Math.PI - 2.1), 222 + 8 * Math.cos(i / 255 * 2 * Math.PI - 4.2)]);
const coatFields = ['c0', 'c1', 'c2'];
export function composeTexel(s, i, colors, out = texelResult(), wetScale = 1) {
  const sand = s.sand1[i],
    sealed = s.seal[i],
    putty = s.putty[i],
    fine = s.sand2[i];
  const base = s.base[i],
    shell = s.shell[i],
    H = s.H[i],
    R = s.R[i],
    P = s.P[i];
  const grain = s.detail[i] / 255;
  const salt = .94 + .12 * grain;
  const foil = grain < .32 ? .82 + .22 * grain : .97 + .06 * grain;
  let rough = mix(s.bodyRough, s.porcelain ? .5 : s.bodyRough * .85, sand);
  rough = mix(mix(mix(rough, .5, sealed), .92, putty), .45, base);
  let cc = mix(.25 * sealed, .5, base),
    ccRough = .35;
  let metal = colors[0].metal * base * (1 - shell),
    irid = shell;
  let lacquer = base,
    height = putty * s.grain[i] * .35 * (1 - fine) + H;
  const rgb = out.albedo,
    pearl = pearlColor[Math.round(255 * s.hue[i])];
  for (let ch = 0; ch < 3; ch++) {
    const raw = s.body[i * 3 + ch];
    let c = mix(raw, raw + (255 - raw) * .06, sand * .6);
    c *= mix(1, rawTint[ch], sealed * .85);
    c = mix(c, puttyColor[ch] * salt, putty);
    c = mix(c, puttyColor[ch] * salt * 1.12, putty * fine * .8);
    c = mix(c, colors[0].rgb[ch] * (colors[0].metal ? foil : 1), base);
    rgb[ch] = mix(c, pearl[ch], shell);
  }
  let n = 0;
  for (let k = 0; k < 3; k++) {
    const amount = s[coatFields[k]][i];
    if (!amount) continue;
    const pigment = colors[k + 1];
    const variation = pigment.metal ? foil : 1;
    for (let ch = 0; ch < 3; ch++) {
      rgb[ch] = mix(rgb[ch], pigment.rgb[ch] * variation, amount);
    }
    metal = mix(metal, pigment.metal, amount);
    irid *= 1 - amount;
    lacquer = Math.max(lacquer, amount);
    if (amount > .5) n++;
  }
  rough = mix(rough, .36, lacquer);
  cc = mix(cc, .55, lacquer);
  ccRough = mix(ccRough, .30, lacquer);
  rough = mix(rough, .28, metal);
  if (R > 0) {
    const plane = cuttingPlane(R);
    const level = Math.min(n * LAYER_THICKNESS, plane - H);
    if (level < n * LAYER_THICKNESS) {
      // Start below the paint stack, then cross each interface in physical order.
      // Missing coats have zero thickness and cannot appear during sanding.
      const substrate = smooth(-.126, -.114, level);
      irid = shell * smooth(-.056, -.044, level);
      metal = colors[0].metal * substrate * (1 - irid);
      for (let ch = 0; ch < 3; ch++) {
        const ground = mix(puttyColor[ch] * salt, colors[0].rgb[ch] * (colors[0].metal ? foil : 1), substrate);
        rgb[ch] = mix(ground, pearl[ch], irid);
      }
      let boundary = 0,
        edgeDistance = Math.abs(level + .12);
      for (let k = 0; k < 3; k++) {
        if (s[coatFields[k]][i] <= .5) continue;
        const pigment = colors[k + 1];
        const weight = smooth(boundary - .006, boundary + .006, level);
        edgeDistance = Math.min(edgeDistance, Math.abs(level - boundary));
        for (let ch = 0; ch < 3; ch++) {
          rgb[ch] = mix(rgb[ch], pigment.rgb[ch] * (pigment.metal ? foil : 1), weight);
        }
        metal = mix(metal, pigment.metal, weight);
        irid *= 1 - weight;
        boundary += LAYER_THICKNESS;
      }
      const edge = .82 + .18 * smooth(0, .006, edgeDistance);
      for (let ch = 0; ch < 3; ch++) {
        rgb[ch] *= edge;
      }
    }
    // A flat abrasive removes peaks first, leaving the valleys intact.
    height = Math.max(0, Math.min(height + n * LAYER_THICKNESS, plane) - n * LAYER_THICKNESS);
    cc = .08;
    rough = .74;
    ccRough = .60;
  }
  const wet = s.wet[i] * wetScale;
  out.clearcoat = mix(mix(cc, 1, wet), 1, P);
  out.clearcoatRoughness = mix(mix(ccRough, .05, wet), .035, P);
  out.roughness = mix(mix(rough, .12, wet), .14, P);
  out.iridescence = irid;
  out.metalness = metal;
  out.height = clamp(height);
  return out;
}
export function writeTexel(maps, index, sample, hue) {
  const j = index * 4;
  maps.color[j] = Math.round(sample.albedo[0]);
  maps.color[j + 1] = Math.round(sample.albedo[1]);
  maps.color[j + 2] = Math.round(sample.albedo[2]);
  maps.color[j + 3] = 255;
  maps.orm[j] = Math.round(255 * sample.clearcoat);
  maps.orm[j + 1] = Math.round(255 * sample.roughness);
  maps.orm[j + 2] = Math.round(255 * sample.metalness);
  maps.orm[j + 3] = 255;
  maps.extra[j] = Math.round(255 * sample.iridescence);
  maps.extra[j + 1] = Math.round(255 * sample.clearcoatRoughness);
  maps.extra[j + 2] = Math.round(255 * hue);
  maps.extra[j + 3] = 255;
  maps.heightMap[j] = Math.round(255 * sample.height);
}
