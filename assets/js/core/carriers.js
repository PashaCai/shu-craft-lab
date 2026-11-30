import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CARRIERS, RECIPES } from '../data/content.js';
import { bodyRoughness, noise3, sampleBody } from './bodyTextures.js';
import { meshData, rasterize } from './surfaceMap.js';
import { applyFinishedMaps } from './finishedMaterial.js';
import { modelFiles } from './modelInventory.js';

const profiles = {
  gourd: [[0,0],[2.2,.15],[4,.8],[5.2,2],[5.9,3.6],[6,5],[5.6,6.6],[4.6,8],[3.2,9],[2.4,9.7],[2.3,10.3],[2.7,11.2],[3.3,12.3],[3.5,13.4],[3.2,14.6],[2.4,15.6],[1.4,16.3],[.8,16.7],[.62,17.2]],
  cup: [[0,.25],[1.9,.25],[1.95,0],[2.35,0],[2.45,.45],[2.75,.7],[3.4,1.5],[3.95,2.7],[4.15,4],[4.05,5.2],[3.8,6.1],[3.7,6.4]],
  cupInside: [[3.7,6.4],[3.55,6.5],[3.45,6.35],[3.6,5.2],[3.75,4],[3.55,2.7],[3,1.6],[2,1],[0,.85]],
  bowl: [[0,.3],[2.3,.3],[2.4,0],[2.9,0],[3,.5],[3.6,1.1],[4.8,2.2],[5.7,3.6],[6.1,5],[6.2,5.6],[6,5.72],[5.8,5.5],[5.6,4.6],[4.9,3.2],[3.6,1.9],[1.8,1.3],[0,1.15]],
  vase: [[0,.3],[2.4,.3],[2.5,0],[2.9,0],[3,.35],[3.8,1.6],[4.5,3.4],[4.8,5.6],[4.5,7.8],[3.6,9.6],[2.4,11],[1.6,12],[1.35,13],[1.5,14],[1.9,14.6],[2,14.9],[1.8,15],[1.6,14.8],[1.2,13.8]],
  box: [[0,.1],[4.7,.1],[5.3,.2],[5.7,.55],[5.9,1.5],[6,3.8],[5.94,4],[5.8,4.04],[5.95,4.16],[6,4.45],[5.85,5.15],[5.2,5.65],[3,5.94],[0,6]],
  carvedDish: [[0,.28],[3,.28],[3.2,0],[3.6,0],[3.85,.4],[6,1.2],[7.6,1.85],[8,2.25],[7.8,2.43],[6.5,2.1],[4,1.23],[2,.95],[0,.91]]
};
const holeAngle = Math.acos(.16);
profiles.bead = Array.from({ length: 37 }, (_, i) => {
  const a = -holeAngle + 2 * holeAngle * i / 36;
  return [Math.cos(a), Math.sin(a)];
});

function lathe(profile) {
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  curve.arcLengthDivisions = 4096;
  const points = curve.getSpacedPoints(179);
  const lengths = [0];
  for (let i = 0; i < points.length; i++) {
    points[i].x = Math.max(0, points[i].x);
    if (i) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  }
  const geom = new THREE.LatheGeometry(points, 128);
  for (let col = 0; col <= 128; col++) {
    for (let row = 0; row < 180; row++) geom.attributes.uv.setY(col * 180 + row, lengths[row] / lengths[179]);
  }
  return geom;
}

const lacquer = (color, options = {}) => new THREE.MeshPhysicalMaterial({ color, clearcoat: 1, roughness: .18, clearcoatRoughness: .04, ...options });
function mesh(geometry, material) {
  const object = new THREE.Mesh(geometry, material);
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}
function cylinder(root, rt, rb, h, y, material) {
  const object = mesh(new THREE.CylinderGeometry(rt, rb, h, 48), material);
  object.position.y = y;
  root.add(object);
}

export function disposeTree(root) {
  const resources = new Set();
  root.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    if (!object.material) return;
    for (const mat of [].concat(object.material)) {
      resources.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
  root.removeFromParent();
}

// Evaluate the same body sampler as the working surface. For the lathe we know
// its inverse UV mapping exactly, including the inside of an open vessel.
export function rawMaterial(type, geometry) {
  const p = geometry.attributes.position;
  const mat = new THREE.MeshPhysicalMaterial({
    roughness: bodyRoughness[type], metalness: type === 'metal' ? 1 : 0, clearcoat: type === 'porcelain' ? .35 : 0
  });
  const rgb = [0, 0, 0];
  const width = geometry.type === 'LatheGeometry' ? 384 : 256, height = 256;
  const rgba = new Uint8Array(width * height * 4);
  if (geometry.type !== 'LatheGeometry') {
    // The atlas can be filtered down to thumbnail size. Direct vertex grain
    // aliases on the thin tile and ingot at a phone's shelf viewing distance.
    const { P, valid, gutter } = rasterize(meshData(geometry), width, height);
    for (const i of valid) {
      sampleBody(type, P[3*i], P[3*i+1], P[3*i+2], rgb);
      rgba.set(rgb, 4*i);
      rgba[4*i+3] = 255;
    }
    for (const [source, targets] of gutter) {
      for (const i of targets) rgba.copyWithin(4*i, 4*source, 4*source+4);
    }
    // Fill beyond the UV islands with average wood; the last mip levels can
    // span wider gaps than the two-texel gutter.
    sampleBody(type, 0, 0, 0, rgb);
    for (let i = 0; i < rgba.length; i += 4) if (!rgba[i+3]) {
      rgba.set(rgb, i);
      rgba[i+3] = 255;
    }
  } else {
    const { uv } = geometry.attributes;
    let row = 0;
    for (let j = 0; j < height; j++) {
      const v = (j + .5) / height;
      while (row < 178 && uv.getY(row + 1) < v) row++;
      const t = (v - uv.getY(row)) / (uv.getY(row + 1) - uv.getY(row));
      const r = THREE.MathUtils.lerp(p.getZ(row), p.getZ(row + 1), t);
      const y = THREE.MathUtils.lerp(p.getY(row), p.getY(row + 1), t);
      for (let i = 0; i < width; i++) {
        const a = (i + .5) * 2 * Math.PI / width;
        sampleBody(type, r * Math.sin(a), y, r * Math.cos(a), rgb);
        const offset = (j * width + i) * 4;
        rgba.set(rgb, offset);
        rgba[offset + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(rgba, width, height);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  if (geometry.type === 'LatheGeometry') tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  mat.map = tex;
  return mat;
}

// Keep the opaque rounded edge and the flat working surface as separate meshes.
function tile(root) {
  const block = new RoundedBoxGeometry(10, 1, 10, 5, .25);
  block.translate(0, .5, 0);
  const { position, normal } = block.attributes;
  const remainder = [];
  for (let i = 0; i < position.count; i += 3) {
    if ([i, i + 1, i + 2].every(k => normal.getY(k) > .999999)) continue;
    remainder.push(i, i + 1, i + 2);
  }
  block.setIndex(remainder);
  root.add(mesh(block, lacquer('#16120F', { clearcoat: .55, roughness: .36, clearcoatRoughness: .3 })));
  const top = new THREE.PlaneGeometry(9.5, 9.5, 48, 48);
  return top.rotateX(-Math.PI / 2).translate(0, 1, 0);
}

function latheCarrier(id, root) {
  if (id === 'gourd') {
    cylinder(root, .62, .62, 1.3, 17.85, new THREE.MeshStandardMaterial({ color: 0x2a1d16, roughness: .5 }));
    cylinder(root, .7, .7, .22, 17.34, new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: .28, metalness: 1 }));
  } else if (id === 'cup') {
    root.add(mesh(lathe(profiles.cupInside), lacquer('#F4F1EA', { roughness: .15 })));
  } else if (id === 'bead') {
    const y = Math.sin(holeAngle);
    // A straight bore between two narrow annular lips. A spline here would
    // overshoot both ends because the lip is much shorter than the bore.
    const wall = new THREE.LatheGeometry([[.16,y],[.15,y],[.15,-y],[.16,-y]].map(([r, h]) => new THREE.Vector2(r, h)), 128);
    root.add(mesh(wall, new THREE.MeshStandardMaterial({ color: 0x3a261c, roughness: .82 })));
  } else if (id === 'hairpin') {
    const bamboo = new THREE.MeshStandardMaterial({ color: 0xcdb78a, roughness: .6 });
    cylinder(root, .22, 0, 1.5, .75, bamboo);
    cylinder(root, .22, .22, 13.5, 8.25, bamboo);
    for (const y of [6.3, 11.5]) cylinder(root, .26, .26, .15, y, bamboo);
    const head = lathe(profiles.gourd.map(([r,y]) => [r * 3.2 / 17.2, 15 + y * 3.2 / 17.2]));
    // A small rounded cap closes the scaled gourd's stopper opening.
    cylinder(root, .116, .116, .045, 18.2, bamboo);
    return head;
  } else if (id === 'tile') return tile(root);
  return lathe(profiles[id]);
}

function ingotPlaceholder() {
  const geometry = new THREE.SphereGeometry(1, 80, 48);
  const pos = geometry.attributes.position, vec = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    vec.fromBufferAttribute(pos, i);
    pos.setXYZ(i, 4 * vec.x, 1.18 + vec.y * 1.18 + 1.35 * Math.pow(vec.x, 4), 2.15 * vec.z);
  }
  geometry.computeVertexNormals();
  // Match duplicated normals at both longitude boundaries.
  const normals = geometry.attributes.normal;
  for (let j = 0; j <= 48; j++) {
    const i = j * 81;
    vec.fromBufferAttribute(normals, i).add(new THREE.Vector3().fromBufferAttribute(normals, i + 80)).normalize();
    for (const k of [i, i + 80]) normals.setXYZ(k, vec.x, vec.y, vec.z);
  }
  return geometry;
}

export async function loadModel(id) {
  const filename = (id === 'earCup' ? 'earcup' : id) + '.glb';
  if (!modelFiles.includes(filename)) return null;
  const url = new URL('../../models/' + filename, import.meta.url);
  try {
    return (await new GLTFLoader().loadAsync(url.href)).scene;
  } catch {
    return null;
  }
}

export async function createCarrier(id, { bare = true } = {}) {
  const spec = CARRIERS.find(item => item.id === id);
  if (!spec) throw new Error('Unknown carrier: ' + id);
  const root = new THREE.Group();
  let geometry, isGLB = false;
  if (id === 'yuanbao') {
    const model = await loadModel(id);
    if (model) {
      model.updateMatrixWorld(true);
      const nodes = [];
      model.traverse(node => { if (node.isMesh && node.geometry.attributes.uv) nodes.push(node); });
      if (nodes.length === 1) {
        geometry = nodes[0].geometry.clone().applyMatrix4(nodes[0].matrixWorld);
        geometry.computeBoundingBox();
        const width = geometry.boundingBox.max.x - geometry.boundingBox.min.x;
        if (width > 0 && (width < 1 || width > 50)) geometry.scale(8 / width, 8 / width, 8 / width);
        isGLB = true;
      }
      disposeTree(model);
    }
    geometry ||= ingotPlaceholder();
  } else geometry = latheCarrier(id, root);
  const original = bare ? rawMaterial(spec.bodyMat, geometry) : new THREE.MeshPhysicalMaterial();
  const paint = mesh(geometry, original);
  root.add(paint);
  root.name = id;
  paint.name = 'paint';
  const box = new THREE.Box3().setFromObject(root, true);
  root.traverse(node => { node.userData.carrierId = id; });
  return {
    root, paint, id, bodyMat: spec.bodyMat, size: box.getSize(new THREE.Vector3()), box, isGLB,
    dispose() {
      if (paint.material !== original) {
        // LacquerSurface owns its replacement textures.
        paint.material = original;
      }
      disposeTree(root);
    }
  };
}

function patternMaterial(id) {
  const drawing = document.createElement('canvas');
  drawing.width = 1024;
  drawing.height = 512;
  const ctx = drawing.getContext('2d');
  const dish = id === 'carvedDish';
  const canvasMap = canvas => {
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = THREE.RepeatWrapping;
    return map;
  };
  ctx.fillStyle = dish ? '#333333' : '#16120F';
  ctx.fillRect(0, 0, 1024, 512);
  const mask = drawing.cloneNode();
  const metal = mask.getContext('2d');
  metal.fillStyle = 'black';
  metal.fillRect(0, 0, 1024, 512);
  // Each tendril reaches the next repeat at the same height and tangent.
  function scroll(g, x, y, color, bird) {
    g.save();
    g.translate(x, y);
    g.fillStyle = g.strokeStyle = color;
    g.lineWidth = dish ? 5 : 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(28, -23, 42, -32, 65, -13);
    g.bezierCurveTo(90, 8, 103, 18, 128, 0);
    g.stroke();
    for (const [dx, dy, a] of [[22,-18,-.9],[40,-23,.3],[79,-2,.1],[98,9,2.6]]) {
      g.save();
      g.translate(dx, dy);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(3,-11,18,-11);
      g.quadraticCurveTo(15,1,0,0);
      g.fill();
      g.restore();
    }
    if (bird) {
      g.beginPath();
      g.moveTo(70,-26);
      g.bezierCurveTo(58,-27,50,-44,48,-57);
      g.quadraticCurveTo(63,-44,73,-37);
      g.quadraticCurveTo(85,-51,95,-46);
      g.lineTo(104,-44); g.lineTo(95,-41);
      g.quadraticCurveTo(91,-24,73,-23);
      g.lineTo(58,-15); g.closePath(); g.fill();
    } else if (dish) {
      for (let p = 0; p < 5; p++) {
        g.save();
        g.translate(62,-15);
        g.rotate(p * Math.PI * 2 / 5);
        g.beginPath(); g.ellipse(0,-6,3.5,6,0,0,2*Math.PI); g.fill();
        g.restore();
      }
    }
    g.restore();
  }
  for (const y of [70, 170, 306]) {
    for (let x = -128; x < 1024; x += 128) {
      const bird = id === 'pingtuoBox';
      const hue = dish ? '#DDDDDD' : bird && x % 256 ? '#C3C1B5' : '#C9A24E';
      scroll(ctx, x, y, hue, bird);
      scroll(metal, x, y, 'white', bird);
    }
  }
  const map = canvasMap(drawing);
  if (dish) return lacquer('#A9322B', { bumpMap: map, bumpScale: .21, roughness: .29, clearcoat: .68 });
  map.colorSpace = THREE.SRGBColorSpace;
  return lacquer('#ffffff', { map, metalness: 1, metalnessMap: canvasMap(mask) });
}

function fragmentPaint(geometry) {
  // Project onto the shard's broad face. The painted lines then continue across
  // the UV islands of the shipped smart-unwrapped mesh.
  geometry.computeBoundingBox();
  const box = geometry.boundingBox, position = geometry.attributes.position;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (position.getX(i) - box.min.x) / (box.max.x - box.min.x);
    uv[i * 2 + 1] = (position.getY(i) - box.min.y) / (box.max.y - box.min.y);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 512;
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#994A38';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#30221C';
  for (const [offset, width] of [[-18, 4], [0, 11], [172, 6]]) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(-15, 410 + offset);
    ctx.bezierCurveTo(132, 381 + offset, 269, 146 + offset, 527, 134 + offset);
    ctx.stroke();
  }
  const pixels = ctx.getImageData(0, 0, 512, 512);
  const dust = [131, 95, 72];
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const i = (y * 512 + x) * 4;
    const wear = noise3(x * .016, y * .016, 13) * .13 + noise3(x * .9, y * .9, 7) * .19;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += (dust[j] - pixels.data[i + j]) * wear;
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  return lacquer('#ffffff', { map, roughness: .59, clearcoat: .17, clearcoatRoughness: .38 });
}

function agedBow(geometry) {
  geometry.computeBoundingBox();
  const halfLength = (geometry.boundingBox.max.x - geometry.boundingBox.min.x) / 2;
  const pos = geometry.attributes.position, normal = geometry.attributes.normal;
  const color = new Float32Array(pos.count * 3);
  const dark = new THREE.Color('#31231B'), wood = new THREE.Color('#8C6449'), tone = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const edge = .5 * Math.abs(normal.getY(i)) + .45 * Math.pow(Math.abs(x) / halfLength, 3);
    const wear = noise3(x * .61, y * 1.9, z * 1.9) + edge * .35;
    tone.lerpColors(dark, wood, THREE.MathUtils.smoothstep(wear, .64, .91)).toArray(color, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return lacquer('#ffffff', { vertexColors: true, roughness: .44, clearcoat: .42, clearcoatRoughness: .24 });
}

function dressHistoricalGlb(root) {
  const originals = new Set();
  root.traverse(node => {
    if (!node.isMesh) return;
    const materialFor = name => {
      switch (name) {
        case 'outer': return lacquer('#16120F');
        case 'inner': return lacquer('#A9322B');
        case 'lacquer': return agedBow(node.geometry);
        case 'paint': return fragmentPaint(node.geometry);
        default: return lacquer('#493021', { roughness: .9, clearcoat: 0 });
      }
    };
    const dress = mat => {
      originals.add(mat);
      const replacement = materialFor(mat.name);
      replacement.name = mat.name;
      return replacement;
    };
    node.material = Array.isArray(node.material) ? node.material.map(dress) : dress(node.material);
  });
  for (const mat of originals) mat.dispose();
}

export async function createHistoricalCarrier(id, { signal } = {}) {
  let root = new THREE.Group(), object;
  if (['earCup', 'earcup', 'bow', 'fragment'].includes(id)) {
    const model = await loadModel(id);
    if (model) {
      root = model;
      dressHistoricalGlb(root);
    }
    else root.add(mesh(lathe(profiles.bowl), lacquer('#39271F')));
  } else if (id === 'hemuduBowl') {
    const points = profiles.bowl.map(([r, y], i) => [i > 10 ? r * .95 : r, y < .6 ? y * .5 : y]);
    const geometry = lathe(points);
    const pos = geometry.attributes.position, colors = new Float32Array(pos.count * 3);
    const red = new THREE.Color('#A9322B'), timber = new THREE.Color('#593829'), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const n = noise3(pos.getX(i) * .9, pos.getY(i) * 1.8, pos.getZ(i) * .9);
      c.lerpColors(red, timber, THREE.MathUtils.smoothstep(n, .55, .72)).toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    root.add(mesh(geometry, lacquer('#ffffff', { vertexColors: true, roughness: .64, clearcoat: .16 })));
  } else if (['pingtuoBox', 'carvedDish', 'chengduBox'].includes(id)) {
    root.add(mesh(lathe(id === 'carvedDish' ? profiles.carvedDish : profiles.box), patternMaterial(id)));
  } else if (id === 'tuotaiVase') {
    root.add(mesh(lathe(profiles.vase), lacquer('#16120F')));
  } else if (id === 'xipiGourd' || id === 'gourd') {
    const carrier = await createCarrier('gourd', { bare: false });
    root = carrier.root;
    object = carrier.paint;
    if (id === 'gourd') {
      object.material.dispose();
      object.material = lacquer('#A9322B');
    }
    else {
      try {
        const { makeFinishedTexture } = await import('./surface.js');
        const result = await makeFinishedTexture({ carrier, recipe: RECIPES[0], seed: 181, size: [512, 256], signal });
        applyFinishedMaps(object.material, result, { wrap: true, bumpScale: .045 });
      } catch (error) {
        carrier.dispose();
        throw error;
      }
    }
  } else throw new Error('Unknown historical model: ' + id);
  root.name = id;
  root.traverse(node => { if (node.isMesh) node.castShadow = node.receiveShadow = true; });
  return { root, dispose: () => disposeTree(root) };
}
