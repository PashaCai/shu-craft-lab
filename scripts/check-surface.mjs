import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { composeTexel, depthAtPlane, palette, writeTexel } from '../dist/assets/js/core/xipi.js';
import { finishAtlas } from '../dist/assets/js/core/finishWorker.js';
import { rasterize, SpatialHash } from '../dist/assets/js/core/surfaceMap.js';
import { RECIPES } from '../dist/assets/js/data/content.js';

function checkOriginalSteps(colors) {
  const steps = ['sand1','seal','putty','sand2','base','shell','c0','c1','c2','R','P'];
  const zero = [0,0,0,0], levels = [.1,.5,.8,1];
  const state = {
    body: [34,28,14,115,60,42,233,229,216,54,33,18], bodyRough: .82,
    detail: [0,123,214,255], grain: [.15,.8,.2,.9], H: [.27,.47,.15,.7],
    hue: [.9,.5,.64,.12], wet: [0,.25,.83,.1]
  };
  for (const step of steps) state[step] = zero;
  const maps = Object.fromEntries(['color','orm','extra','heightMap'].map(key => [key, new Uint8Array(16)]));
  const hash = createHash('sha256');
  for (const step of steps) {
    state[step] = levels;
    const blank = {...state, Q: zero, G: zero, guide: zero};
    for (let i = 0; i < levels.length; i++) {
      const sample = composeTexel(state, i, colors);
      assert.deepEqual(composeTexel(blank, i, colors), sample, step + ' has identical raw channels');
      writeTexel(maps, i, sample, state.hue[i]);
    }
    for (const bytes of Object.values(maps)) hash.update(bytes);
  }
  // Four material samples after each of the eleven original stages.
  assert.equal(hash.digest('hex'), '8738e84b7ead84d252edbcf6e0c8d1b814649a57eb4cceffe8d9f4f24f44507b');
}

export function checkSurface() {
  // Four points moving outwards across a single raised, shell-inlaid dot.
  // Pigment coats are .12 thick; each sample sits inside its band, away from
  // the coat interfaces and the mid-coat hairline.
  const heights = [.78, .73, .61, .49, .97];
  const full = heights.map(() => 1);
  const zero = heights.map(() => 0);
  const state = {
    body: new Uint8Array(heights.length * 3), bodyRough: .82, detail: zero,
    sand1: full, seal: full, putty: full, grain: zero, sand2: full, base: full,
    c0: full, c1: full, c2: full, H: heights, shell: full, hue: zero,
    R: heights.map(() => depthAtPlane(.76)), P: zero, wet: zero
  };
  const colors = palette({base:'hei', layers:['zhu','bai','dai']});
  const samples = heights.map((_, i) => composeTexel(state, i, colors));
  assert.equal(samples[0].iridescence, 1, 'Shell at ring centre');
  for (let layer = 1; layer <= 3; layer++) {
    assert.deepEqual(samples[layer].albedo, colors[layer].rgb, 'Ring order, layer ' + layer);
    assert.equal(samples[layer].iridescence, 0);
    assert.equal(samples[layer].roughness, .74);
  }
  assert.ok(samples[4].iridescence === 0 && samples[4].albedo[0] < 115, 'Sanded through to putty');
  const polished = composeTexel({...state, P: full}, 0, colors);
  assert.ok(Math.abs(polished.roughness - .14) < 1e-5 && polished.clearcoat === 1);
  assert.equal(composeTexel({...state, R: zero}, 0, colors).iridescence, 0, 'Uncut top coat hides shell');

  checkOriginalSteps(colors);
  const hashBeforeDecoration = createHash('sha256');
  for (const recipe of RECIPES) {
    const atlas = finishAtlas({ recipe, size: [48, 32], seed: 42 });
    for (const key of ['color','orm','extra','heightMap']) hashBeforeDecoration.update(atlas[key]);
  }
  // Golden bytes from all four worker maps for the six pre-decoration recipes.
  assert.equal(hashBeforeDecoration.digest('hex'), 'e92bb78dae32c29e4cbf8bb832da87be85d2c4e8029389820478f27a8b98e5a2');

  const done = {...state, P: full};
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} ≠ ${expected}`);
  const chalk = composeTexel({...done, guide: full}, 3, colors);
  const plain = composeTexel(done, 3, colors);
  assert.ok(chalk.albedo.every((channel, ch) => channel > plain.albedo[ch]), 'Chalk brightens dark lacquer');
  [234,228,216].forEach((v,ch) => near(chalk.albedo[ch], plain.albedo[ch] + (v - plain.albedo[ch]) * .55));
  near(chalk.roughness, plain.roughness + (.9 - plain.roughness) * .6);
  near(chalk.clearcoat, plain.clearcoat * .5);
  const groove = composeTexel({...done, Q: full, guide: full}, 0, colors);
  // The groove keeps the lacquer's hue, shifted toward a mid-tone.
  const lum = .3*polished.albedo[0] + .59*polished.albedo[1] + .11*polished.albedo[2], target = lum * .62 + 34;
  groove.albedo.forEach((channel, ch) => near(channel, Math.max(0, polished.albedo[ch] + target - lum + (target - polished.albedo[ch] - target + lum) * .3)));
  near(groove.roughness, .62);
  near(groove.clearcoat, 0);
  near(groove.clearcoatRoughness, .5);
  near(groove.iridescence, 0);
  near(groove.metalness, 0);
  near(groove.height, polished.height - .14);
  assert.deepEqual(composeTexel({...done, G: full}, 0, colors), polished, 'Gold cannot adhere to uncut lacquer');
  const gilded = composeTexel({...done, Q: full, G: full, detail: [153]}, 0, colors);
  [214,174,92].forEach((v,ch) => near(gilded.albedo[ch], v * (.9 + .16 * .6)));
  near(gilded.metalness, 1);
  near(gilded.iridescence, 0);
  near(gilded.roughness, .3 + .12 * .6);
  near(gilded.clearcoat, .1);
  near(gilded.clearcoatRoughness, .3);
  near(gilded.height, polished.height - .14 * .4);

  // A narrow painted strip split into two distant UV islands, with a second
  // back-facing strip behind it. One physical dab must reach both front edges.
  const positions = [], normals = [], uvs = [], indices = [];
  function quad(x0, x1, u0, u1, z, nz, v0, v1) {
    const start = positions.length / 3;
    positions.push(x0,-.5,z, x1,-.5,z, x1,.5,z, x0,.5,z);
    for (let i = 0; i < 4; i++) normals.push(0,0,nz);
    uvs.push(u0,v0,u1,v0,u1,v1,u0,v1);
    indices.push(start, start+1, start+2, start, start+2, start+3);
  }
  quad(-.5,0,.75,1,0,1,0,.5);
  quad(0,.5,0,.25,0,1,0,.5);
  quad(-.5,.5,.25,.75,-.01,-1,.5,1);
  const atlas = rasterize({positions, normals, uvs, indices}, 64, 32);
  const hash = new SpatialHash(atlas,.2);
  const touched = [];
  hash.visit({x:0,y:0,z:0}, {x:0,y:0,z:1}, .18, i => touched.push(i));
  assert.ok(touched.some(i => i % 64 === 0) && touched.some(i => i % 64 === 63), 'Brush crosses u=0/1');
  assert.ok(touched.every(i => atlas.N[i*3+2] > 0), 'Brush excludes the reverse face');
  assert.ok(Math.abs(atlas.totalArea-2)<.001 && atlas.gutter.size > 0, 'UV-independent area and seam padding');
}
