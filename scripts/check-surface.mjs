import assert from 'node:assert/strict';
import { composeTexel, depthAtPlane, palette } from '../dist/assets/js/core/xipi.js';
import { rasterize, SpatialHash } from '../dist/assets/js/core/surfaceMap.js';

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
