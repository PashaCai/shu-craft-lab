// Material coordinates are centimetres; none of the grain depends on the UV seam.
export const bodyRoughness = { wood: .82, gourd: .6, porcelain: .2, jiazhu: .85, bamboo: .69, metal: .35, paper: .91, leather: .76 };
const base = {
  wood: [201, 165, 122], gourd: [216, 192, 138], porcelain: [242, 238, 230], jiazhu: [184, 151, 106],
  bamboo: [185, 150, 92], metal: [156, 107, 63], paper: [215, 204, 180], leather: [87, 57, 43]
};
const fade = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const hash = n => ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 8) & 65535) / 65535;

export function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const u = fade(x - ix), v = fade(y - iy), w = fade(z - iz);
  const i = Math.imul(ix, 73856093) + Math.imul(iy, 19349663) + Math.imul(iz, 83492791);
  const a = mix(hash(i), hash(i + 73856093), u);
  const b = mix(hash(i + 19349663), hash(i + 93205756), u);
  const c = mix(hash(i + 83492791), hash(i + 157348884), u);
  const d = mix(hash(i + 102842454), hash(i + 176698547), u);
  return mix(mix(a, b, v), mix(c, d, v), w);
}

export function fbm(x, y, z) {
  return .56 * noise3(x, y, z) + .29 * noise3(x * 2, y * 2, z * 2) + .15 * noise3(x * 4, y * 4, z * 4);
}

// Writes sRGB bytes to caller-owned storage.
export function sampleBody(kind, x, y, z, out) {
  let shade = 1;
  if (kind === 'wood') {
    const drift = fbm(x * .55, y * .073, z * .55);
    const rings = Math.sin(12 * Math.hypot(x + .7, z - .9) + 8 * drift);
    const fibre = noise3(x * 21, y * .56, z * 21);
    shade += (drift - .5) * .16 - Math.pow((1 + rings) * .5, 8) * .13 + (fibre - .5) * .12;
  } else if (kind === 'gourd') {
    const fleck = noise3(x * 15, y * 16, z * 15);
    const stripes = fbm(x * 2, y * .20, z * 2);
    shade += (stripes - .5) * .15 - Math.max(0, fleck - .64) * .95;
  } else if (kind === 'jiazhu') {
    const frequency = 126;
    const angle = Math.atan2(z, x);
    const warp = Math.cos(angle * 144 + .24 * Math.sin(y * frequency));
    const weft = Math.cos(y * frequency + .28 * Math.sin(angle * 144));
    shade += (Math.max(warp, weft) - .43) * .14 + (noise3(x * 7, y * 7, z * 7) - .5) * .1;
  } else if (kind === 'bamboo') {
    const u = Math.atan2(z, x) / (2 * Math.PI) * 40;
    const v = y * 1.65;
    const warpOnTop = (Math.floor(u) + Math.floor(v)) % 2 === 0;
    const strip = warpOnTop ? u : v;
    const bulge = Math.sin(Math.PI * (strip - Math.floor(strip)));
    shade += .12 * bulge - .28 * (1 - Math.min(1, bulge * 5));
    shade += .06 * Math.sin(strip * 93) + .055 * (noise3(x * 3, y, z * 3) - .5);
  } else if (kind === 'metal') {
    shade += .08 * (fbm(x * 2, y * 2, z * 2) - .5) + .018 * Math.sin(y * 65);
  } else if (kind === 'paper') {
    const fibres = noise3(x * 3, y * 15 + x * 7, z * 3);
    shade += .15 * (fbm(x * 2, y * 2, z * 2) - .5) - .17 * Math.max(0, fibres - .55);
  } else if (kind === 'leather') {
    const grain = noise3(x * 9, y * 10, z * 9);
    shade += .22 * (fbm(x, y, z) - .5) - .18 * (1 - Math.min(1, 8 * Math.abs(grain - .48)));
  } else {
    shade += (noise3(x * 2, y * 2, z * 2) - .5) * .012;
  }
  const rgb = base[kind] || base.wood;
  for (let k = 0; k < 3; k++) out[k] = Math.min(255, Math.max(0, Math.round(rgb[k] * shade)));
  return out;
}
