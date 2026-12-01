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
// Reference thickness that defines the depth scale of the cutting plane.
export const LAYER_THICKNESS = .22;
const TOTAL = 1 + 3 * LAYER_THICKNESS;
export const cuttingPlane = depth => TOTAL * (1 - .95 * depth);
export const depthAtPlane = z => clamp((1 - z / TOTAL) / .95);

// Art direction: real xipi shows many fine contour bands, and gold leaf shows
// as a hair-thin gold line. Coat thickness is therefore per layer: pigment
// coats are thin relative to the relief, leaf is thinner still.
const COAT = .12, LEAF = .045;
export function thicknesses(recipe) {
  return recipe.layers.map(id => pigments[id]?.metal ? LEAF : COAT);
}
const DEFAULT_THICK = [COAT, COAT, COAT];
// Thickness of the painted coats below the outermost painted coat.
export function coatBelowTop(s, i) {
  const T = s.thick || DEFAULT_THICK;
  let below = 0, last = 0;
  for (let k = 0; k < 3; k++) {
    if (s[coatFields[k]][i] > .5) { below += last; last = T[k]; }
  }
  return below;
}
function coatStack(s, i) {
  const T = s.thick || DEFAULT_THICK;
  let top = 0;
  for (let k = 0; k < 3; k++) if (s[coatFields[k]][i] > .5) top += T[k];
  return top;
}

// Natural relief left by the brushed-on raised lacquer: domain-warped noise at
// a 3–5 mm feature size (P is in cm), so the sanded contours meander like the
// workshop's beads and tiles instead of forming round blobs.
export function relief(x, y, z) {
  const f = 1.5;
  const qx = fbm(x * f, y * f, z * f);
  const qy = fbm(x * f + 5.2, y * f + 1.3, z * f + 2.8);
  const qz = fbm(x * f + 9.1, y * f + 4.7, z * f + 7.3);
  const g = 2.1;
  const v = fbm(x * g + 2.4 * qx, y * g + 2.4 * qy, z * g + 2.4 * qz);
  return .58 * clamp((v - .3) / .42);
}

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
  return n >= 2 && level < coatBelowTop(s, i) ? 1 : 0;
}
const puttyColor = [107, 98, 90];
const rawTint = [.42, .30, .21];
// Diffuse nacre stays close to its ivory substrate. Its stronger, travelling
// colour is driven separately by the physical thin-film thickness map.
const pearlColor = Array.from({
  length: 256
}, (_, i) => [204 + 11 * Math.cos(i / 255 * 2 * Math.PI), 209 + 10 * Math.cos(i / 255 * 2 * Math.PI - 2.1), 210 + 12 * Math.cos(i / 255 * 2 * Math.PI - 4.2)]);
// Art direction: nacre reads as a cool pearl grey with drifting hue, not as
// flat white dots; the thin-film iridescence adds the travelling colour.
const coatFields = ['c0', 'c1', 'c2'];
const chalkColor = [234, 228, 216], sepiaColor = [96, 74, 60];
const goldColor = [214, 174, 92];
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
    const T = s.thick || DEFAULT_THICK;
    const stack = coatStack(s, i);
    const level = Math.min(stack, plane - H);
    if (level < stack) {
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
        edgeDistance = Math.abs(level + .12),
        passDistance = 1;
      for (let k = 0; k < 3; k++) {
        if (s[coatFields[k]][i] <= .5) continue;
        const pigment = colors[k + 1];
        const weight = smooth(boundary - .006, boundary + .006, level);
        edgeDistance = Math.min(edgeDistance, Math.abs(level - boundary));
        // Each pigment coat is laid in two thin passes; their faint interface
        // reads as a hairline inside the colour band.
        if (!pigment.metal) passDistance = Math.min(passDistance, Math.abs(level - boundary - T[k] / 2));
        for (let ch = 0; ch < 3; ch++) {
          rgb[ch] = mix(rgb[ch], pigment.rgb[ch] * (pigment.metal ? foil : 1), weight);
        }
        metal = mix(metal, pigment.metal, weight);
        irid *= 1 - weight;
        boundary += T[k];
      }
      const edge = (.82 + .18 * smooth(0, .006, edgeDistance)) * (.93 + .07 * smooth(0, .004, passDistance));
      for (let ch = 0; ch < 3; ch++) {
        rgb[ch] *= edge;
      }
    }
    // A flat abrasive removes peaks first, leaving the valleys intact.
    height = Math.max(0, Math.min(height + stack, plane) - stack);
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

  // The worker has no decoration channels. Leave the polished stack intact
  // wherever the maker has neither transferred chalk nor incised the surface.
  const q = s.Q?.[i] ?? 0, guide = s.guide?.[i] ?? 0;
  const lum = .3 * rgb[0] + .59 * rgb[1] + .11 * rgb[2];
  if (q < .05 && guide > 0) {
    // Art direction: white chalk vanishes on pale lacquer, so light grounds
    // take a sepia transfer powder instead.
    const dark = smooth(110, 170, lum);
    for (let ch = 0; ch < 3; ch++) rgb[ch] = mix(rgb[ch], mix(chalkColor[ch], sepiaColor[ch], dark), .55 * guide);
    out.roughness = mix(out.roughness, .9, .6 * guide);
    out.clearcoat *= 1 - .5 * guide;
  }
  if (q > 0) {
    const g = s.G?.[i] ?? 0;
    const cut = smooth(.15, .45, q);
    // A fresh cut keeps the lacquer's hue: pale coats read as a shadowed
    // groove, dark coats as a dusty lighter line.
    const target = lum * .62 + 34;
    for (let ch = 0; ch < 3; ch++) {
      const groove = Math.max(0, mix(rgb[ch] + target - lum, target, .3));
      rgb[ch] = mix(rgb[ch], groove, cut);
    }
    out.roughness = mix(out.roughness, .62, cut);
    out.clearcoat = mix(out.clearcoat, 0, cut);
    out.clearcoatRoughness = mix(out.clearcoatRoughness, .5, cut);
    out.metalness *= 1 - cut;
    out.iridescence *= 1 - cut;

    const gold = cut * g;
    if (gold > 0) {
      const fleck = .9 + .16 * grain;
      for (let ch = 0; ch < 3; ch++) rgb[ch] = mix(rgb[ch], goldColor[ch] * fleck, gold);
      out.metalness = mix(out.metalness, 1, gold);
      out.roughness = mix(out.roughness, .3 + .12 * grain, gold);
      out.clearcoat = mix(out.clearcoat, .1, gold);
      out.clearcoatRoughness = mix(out.clearcoatRoughness, .3, gold);
      out.iridescence *= 1 - gold;
    }
    out.height = clamp(out.height - .14 * q * (1 - .6 * g));
  }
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
