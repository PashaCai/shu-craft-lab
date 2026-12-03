import * as THREE from 'three';
import { bodyRoughness, sampleBody } from './bodyTextures.js';
import { clamp, smooth, noise, fbm, palette, composeTexel, writeTexel, texelResult, exposure, depthAtPlane, LAYER_THICKNESS, thicknesses, coatBelowTop, relief } from './xipi.js';
import { meshData, rasterize, SpatialHash, tangentFrame, stampCluster, randomSeed, scatter, spiralOrder } from './surfaceMap.js';
import { projectBand, motifDistances } from './guide.js';
const fields = ['sand1', 'seal', 'putty', 'grain', 'sand2', 'base', 'H', 'shell', 'hue', 'c0', 'c1', 'c2', 'wet', 'R', 'P', 'waterTime'];
const decorationFields = ['Q', 'Qm', 'G', 'guide'];
const stepField = {
  layer1: 'c0',
  layer2: 'c1',
  layer3: 'c2',
  reveal: 'R',
  polish: 'P'
};
const mapKeys = ['color', 'orm', 'extra', 'heightMap'];
const checkpointScalars = ['count', 'revealed', 'burned', 'seed', 'guideId', 'serial'];
function strokeChannels(step) {
  const key = stepField[step.id] || step.id;
  if (step.goal.type === 'qiangjin') return decorationFields;
  if (key === 'putty') return ['putty', 'grain', 'wet'];
  if (key === 'shell') return ['H', 'shell', 'hue', 'wet'];
  if (step.tool === 'sandpaper-wet') return [key, 'wet', 'waterTime'];
  if (step.tool === 'brush') return [key, 'wet'];
  return [key];
}
function texture(data, w, h, wrap) {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.userData.fullUpload = true;
  tex.onUpdate = () => {
    tex.userData.fullUpload = false;
  };
  tex.needsUpdate = true;
  return tex;
}
function materialFor(surface) {
  const {
    colorTex,
    ormTex,
    extraTex,
    heightTex
  } = surface;
  const mat = new THREE.MeshPhysicalMaterial({
    map: colorTex,
    roughness: 1,
    roughnessMap: ormTex,
    metalness: 1,
    metalnessMap: ormTex,
    clearcoat: 1,
    clearcoatMap: ormTex,
    clearcoatRoughness: 1,
    clearcoatRoughnessMap: extraTex,
    iridescence: 1,
    iridescenceMap: extraTex,
    iridescenceIOR: 1.3,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 520,
    bumpMap: heightTex,
    bumpScale: surface.map.extent * .0025
  });
  // Wetness is transient. Interpolate the dry atlas toward wet lacquer in the
  // material, so curing the whole pot costs a uniform update each frame.
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, surface.uniforms);
    shader.fragmentShader = 'uniform float studioStep;\nuniform float studioMoisture;\nuniform float studioTime;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      vec4 surfaceHeight = texture2D(bumpMap, vBumpMapUv);
      vec4 surfaceExtra = texture2D(iridescenceMap, vIridescenceMapUv);
      float matchingStep = 1.0 - smoothstep(.1, .7, abs(surfaceHeight.b * 16.0 - studioStep));
      float moisture = studioMoisture * matchingStep;
      if (studioStep == 4.0 || studioStep == 10.0) {
        float applied = (floor(surfaceHeight.g * 255.0 + .5) * 256.0 + surfaceHeight.a * 255.0) / 16.0;
        moisture *= .3 * (1.0 - smoothstep(0.0, .75, studioTime - applied));
      }
      material.roughness = mix(material.roughness, .12, moisture);
      material.clearcoat = mix(material.clearcoat, 1.0, moisture);
      material.clearcoatRoughness = mix(material.clearcoatRoughness, .05, moisture);
      material.iridescenceThickness = mix(180.0, 520.0, surfaceExtra.b);
    `);
  };
  mat.customProgramCacheKey = () => 'lacquer-wet-film-v1';
  return mat;
}

// Only channels used by the active tool are snapshotted. Chunked typed arrays
// avoid a full atlas copy at pointerdown, including for a single placed chip.
class Stroke {
  constructor(channels, count, seed) {
    this.channels = channels;
    this.count = count;
    this.seed = seed;
    this.length = 0;
    this.chunks = [];
  }
  record(i, s) {
    const offset = this.length % 4096;
    if (!offset) this.chunks.push({
      ids: new Uint32Array(4096),
      values: new Float32Array(4096 * this.channels.length)
    });
    const block = this.chunks[this.chunks.length - 1];
    block.ids[offset] = i;
    for (let k = 0; k < this.channels.length; k++) {
      block.values[offset * this.channels.length + k] = s[this.channels[k]][i];
    }
    this.length++;
  }
}
export class LacquerSurface {
  constructor(mesh, carrier, recipe, {
    width = 1024,
    height = carrier.id === 'yuanbao' ? 1024 : 512
  } = {}) {
    this.mesh = mesh;
    this.carrier = carrier;
    this.recipe = recipe;
    this.colors = palette(recipe);
    this.map = rasterize(meshData(mesh.geometry), width, height);
    const {
        valid,
        P,
        A,
        extent
      } = this.map,
      size = width * height;
    if (!valid.length) throw new Error('载体没有可髹的 UV 表面');
    this.maxRadius = extent * .16;
    this.hash = new SpatialHash(this.map, this.maxRadius);
    this.order = spiralOrder(this.map, carrier.id);
    this.state = Object.fromEntries(fields.map(key => [key, new Float32Array(size)]));
    const s = this.state;
    s.thick = thicknesses(recipe);
    s.bodyRough = bodyRoughness[carrier.bodyMat] ?? .82;
    s.porcelain = carrier.bodyMat === 'porcelain';
    s.body = new Uint8Array(size * 3);
    s.detail = new Uint8Array(size);
    this.sums = Object.fromEntries([...fields, ...decorationFields].map(key => [key, 0]));
    this.maps = Object.fromEntries(mapKeys.map(key => [key, new Uint8Array(size * 4)]));
    this.packed = mapKeys.map(key => new Uint32Array(this.maps[key].buffer));
    this.sample = texelResult();
    const rgb = [0, 0, 0];
    for (const i of valid) {
      const j = i * 3,
        x = P[j],
        y = P[j + 1],
        z = P[j + 2];
      sampleBody(carrier.bodyMat, x, y, z, rgb);
      s.body[j] = rgb[0];
      s.body[j + 1] = rgb[1];
      s.body[j + 2] = rgb[2];
      s.H[i] = relief(x, y, z);
      s.detail[i] = 255 * noise(x * 34 + 3, y * 34, z * 34);
      this.sums.H += s.H[i] * A[i];
      this.compose(i);
    }
    for (const [source, targets] of this.map.gutter) {
      for (const dest of targets) {
        this.copy(source, dest);
      }
    }
    this.textures = mapKeys.map(key => texture(this.maps[key], width, height, !['tile', 'yuanbao'].includes(carrier.id)));
    [this.colorTex, this.ormTex, this.extraTex, this.heightTex] = this.textures;
    this.colorTex.colorSpace = THREE.SRGBColorSpace;
    this.uniforms = {
      studioStep: {
        value: -1
      },
      studioMoisture: {
        value: 1
      },
      studioTime: {
        value: 0
      }
    };
    this.previousMaterial = mesh.material;
    this.material = materialFor(this);
    mesh.material = this.material;
    this.marked = new Uint8Array(size);
    this.queue = new Uint32Array(size);
    this.head = 0;
    this.tail = 0;
    this.pending = 0;
    this.rowMin = new Int32Array(height).fill(width);
    this.rowMax = new Int32Array(height).fill(-1);
    this.saved = new Uint32Array(size);
    this.serial = 0;
    this.count = 0;
    this.revealed = 0;
    this.burned = 0;
    this.seed = Math.floor(Math.random() * 4294967296);
    this.undoStroke = null;
    this.stroke = null;
    this.demoState = null;
    this.lastPoint = null;
  }
  compose(i) {
    const s = this.state;
    composeTexel(s, i, this.colors, this.sample, 0);
    writeTexel(this.maps, i, this.sample, s.hue[i]);
    const j = 4 * i,
      tick = Math.min(65535, Math.round(s.waterTime[i] * 16));
    this.maps.heightMap[j + 1] = tick >>> 8;
    this.maps.heightMap[j + 2] = s.wet[i] && this.step ? Math.round(this.step.n * 255 / 16) : 0;
    this.maps.heightMap[j + 3] = tick & 255;
  }
  copy(src, dst) {
    for (const map of this.packed) {
      map[dst] = map[src];
    }
  }
  setStep(step, { resume = false } = {}) {
    this.endStroke();
    if (!resume) {
      this.clearWet();
      this.startTime = performance.now();
    }
    this.step = step;
    this.tool = step.tool;
    this.channel = stepField[step.id] || step.id;
    this.undoStroke = null;
    this.demoState = null;
    this.uniforms.studioStep.value = step.n;
    this.uniforms.studioMoisture.value = 1;
    this.material.bumpScale = this.map.extent * (step.n >= 6 ? .006 : .0025);
    if (step.goal.type === 'qiangjin' && !this.guideDist) {
      const size = this.map.A.length;
      for (const key of decorationFields) {
        this.state[key] = new Float32Array(size);
      }
      this.guideDist = new Float32Array(size).fill(Infinity);
      this.band = projectBand(this.map, this.carrier.id);
    }
  }
  setTool(tool) {
    if (tool === this.tool) return;
    this.endStroke();
    this.tool = tool;
  }
  updateGuideDistances(id) {
    if (id && id !== 'free') motifDistances(this.band, id, this.guideDist);
    else this.guideDist.fill(Infinity);
  }
  setGuide(id, { edited = false } = {}) {
    this.endStroke();
    this.undoStroke = null;
    this.demoState = null;
    if (edited && id !== this.guideId) this.serial++;
    this.guideId = id;
    if (!this.band) return;
    this.updateGuideDistances(id);
    const { P } = this.map, { ids } = this.band;
    const chalkWidth = this.maxRadius * .028;
    for (let k = 0; k < ids.length; k++) {
      const i = ids[k], d = this.guideDist[i];
      let chalk = 0;
      if (d < chalkWidth) {
        const j = 3 * i;
        chalk = (1 - smooth(.5, 1, d / chalkWidth)) *
          (.75 + .25 * noise(P[j] * 40, P[j + 1] * 40, P[j + 2] * 40));
      }
      if (this.state.guide[i] === Math.fround(chalk)) continue;
      this.put('guide', i, chalk);
      this.mark(i);
    }
  }
  beginStroke() {
    if (this.stroke || !this.step) return;
    this.stroke = new Stroke(strokeChannels(this.step), this.count, this.seed);
    this.serial++;
    this.lastPoint = null;
    this.lastStamp = null;
  }
  checkpoint(phase) {
    const keys = phase === 'finish' ? ['guide'] : new Set([...strokeChannels(this.step), 'wet', 'waterTime']);
    const cp = { channels: {}, sums: { ...this.sums } };
    const { valid } = this.map;
    for (const key of keys) {
      const channel = this.state[key];
      let copy = null;
      // Store only valid UV samples, allocating at the first non-zero value.
      for (let k = 0; k < valid.length; k++) {
        const value = channel[valid[k]];
        if (value !== 0) {
          if (!copy) copy = new Float32Array(valid.length);
          copy[k] = value;
        }
      }
      cp.channels[key] = copy;
    }
    for (const key of checkpointScalars) cp[key] = this[key];
    return cp;
  }
  hasChanges(cp) {
    return this.serial !== cp.serial;
  }
  restore(cp) {
    this.endStroke();
    const { valid } = this.map;
    for (const [key, copy] of Object.entries(cp.channels)) {
      const channel = this.state[key];
      for (let k = 0; k < valid.length; k++) {
        const i = valid[k], value = copy ? copy[k] : 0;
        if (channel[i] === value) continue;
        channel[i] = value;
        this.mark(i);
      }
    }
    this.sums = { ...cp.sums };
    const guideChanged = cp.guideId !== this.guideId;
    for (const key of checkpointScalars) this[key] = cp[key];
    // A replay may reuse a stroke serial that marked this texel before rewind.
    this.saved.fill(0);
    this.undoStroke = this.demoState = null;
    if (guideChanged) this.updateGuideDistances(this.guideId);
    this.flush(Infinity);
  }
  remember(i) {
    if (this.saved[i] === this.serial) return;
    this.saved[i] = this.serial;
    this.stroke.record(i, this.state);
  }
  mark(i) {
    if (this.marked[i]) return;
    this.marked[i] = 1;
    this.queue[this.tail] = i;
    this.tail = (this.tail + 1) % this.queue.length;
    this.pending++;
  }
  put(key, i, value) {
    const channel = this.state[key],
      prev = channel[i];
    if (value === prev) return;
    channel[i] = value;
    this.sums[key] += (channel[i] - prev) * this.map.A[i];
  }
  setDepth(i, value) {
    const before = exposure(this.state, i);
    this.put('R', i, value);
    const after = exposure(this.state, i),
      area = this.map.A[i];
    if (before !== after) {
      this.revealed += ((after === 1) - (before === 1)) * area;
      this.burned += ((after === -1) - (before === -1)) * area;
    }
  }
  place(point, normal, radius) {
    const random = randomSeed(this.seed++);
    let touched = false;
    stampCluster(this.hash, point, normal, radius, this.recipe.shell, random, (i, h, hue) => {
      this.remember(i);
      this.put('H', i, clamp(this.state.H[i] + h + (hue >= 0 ? .15 : 0)));
      if (hue >= 0) {
        this.put('shell', i, 1);
        this.put('hue', i, hue);
      }
      this.put('wet', i, 1);
      this.mark(i);
      touched = true;
    });
    if (touched) this.count++;
  }
  dab(point, normal, radius, flow = .22) {
    if (!this.step) return;
    if (!this.stroke) this.beginStroke();
    const minimum = this.tool === 'needle' ? .02 : .025;
    radius = Math.max(this.maxRadius * minimum, Math.min(this.maxRadius, radius));
    const previous = this.lastPoint,
      delta = previous ? point.clone().sub(previous) : new THREE.Vector3();
    const length = delta.length();
    const tangent = length ? delta.clone().addScaledVector(normal, -delta.dot(normal)).normalize() : new THREE.Vector3();
    if (tangent.lengthSq() < .5) tangent.copy(tangentFrame(normal)[0]);
    if (this.tool === 'needle') {
      const continuous = previous && length < this.maxRadius * .5 && this.lastNormal.dot(normal) > .6;
      this.incise(point, normal, continuous ? previous : point, radius);
    } else if (this.channel === 'shell') {
      const spacing = radius * 1.65;
      if (!this.lastStamp || point.distanceTo(this.lastStamp) >= spacing) {
        this.place(point, normal, radius);
        this.lastStamp = point.clone();
      }
    } else {
      // Interpolate frequent brush hits only. A pointer jump to another side
      // of an object must not draw a chord through the intervening air.
      const continuous = previous && length < radius * 6 && this.lastNormal.dot(normal) > .6;
      const samples = continuous ? Math.max(1, Math.ceil(length / (radius * .45))) : 1;
      const center = point.clone(),
        n = normal.clone();
      for (let k = 1; k <= samples; k++) {
        if (continuous) {
          center.lerpVectors(previous, point, k / samples);
          n.lerpVectors(this.lastNormal, normal, k / samples).normalize();
        }
        this.brush(center, n, tangent, radius, flow, this.tool === 'gild' && !continuous ? 0 : length / samples);
      }
    }
    this.lastPoint = point.clone();
    this.lastNormal = normal.clone();
  }
  cut(i, profile) {
    if (profile <= this.state.Q[i]) return;
    this.remember(i);
    this.put('Q', i, profile);
    this.put('Qm', i, this.state.Q[i] > .05 ? 1 : 0);
    this.mark(i);
  }
  incise(point, normal, start, radius) {
    const middle = point.clone().lerp(start, .5);
    const axis = point.clone().sub(start);
    const reach = axis.length() / 2 + radius * 1.5;
    axis.addScaledVector(normal, -axis.dot(normal));
    const length2 = axis.lengthSq();
    this.hash.visit(middle, normal, reach, (i, x, y, z) => {
      const depth = x * normal.x + y * normal.y + z * normal.z;
      x -= depth * normal.x;
      y -= depth * normal.y;
      z -= depth * normal.z;
      const t = length2 ? Math.min(.5, Math.max(-.5, (x * axis.x + y * axis.y + z * axis.z) / length2)) : 0;
      x -= t * axis.x;
      y -= t * axis.y;
      z -= t * axis.z;
      const d2 = x * x + y * y + z * z;
      if (d2 < radius * radius) this.cut(i, clamp(1.6 * (1 - Math.sqrt(d2) / radius)));
    });
  }
  brush(point, normal, tangent, radius, flow, length) {
    const s = this.state,
      key = this.channel,
      tool = this.tool,
      pos = this.map.P;
    const side = new THREE.Vector3().crossVectors(normal, tangent);
    const time = (performance.now() - this.startTime) / 1000;
    this.hash.visit(point, normal, tool === 'spatula' ? radius * 2.2 : radius, (i, x, y, z, d) => {
      let distance = d / radius;
      if (tool === 'spatula') {
        const along = x * tangent.x + y * tangent.y + z * tangent.z;
        distance = Math.sqrt((along / 2.2) ** 2 + Math.max(0, d * d - along * along) / (.6 * .6)) / radius;
      }
      if (distance >= 1) return;
      const f = 1 - smooth(.35, 1, distance),
        j = i * 3;
      if (tool === 'gild') {
        if (!(s.Qm[i] && s.G[i] < 1) && !s.guide[i]) return;
        this.remember(i);
        if (s.Qm[i]) this.put('G', i, clamp(s.G[i] + f * (.12 + .5 * length / radius)));
        if (s.guide[i]) this.put('guide', i, s.guide[i] * (1 - .6 * f));
        this.mark(i);
        return;
      }
      this.remember(i);
      if (key === 'R') {
        this.setDepth(i, clamp(s.R[i] + flow * .15 * f));
      } else if (key === 'P') {
        this.put('P', i, clamp(s.P[i] + length / radius * .40 * f));
      } else if (tool === 'brush') {
        const across = pos[j] * side.x + pos[j + 1] * side.y + pos[j + 2] * side.z;
        const bristle = .72 + .28 * noise(across * 40, 3, 9);
        this.put(key, i, clamp(s[key][i] + flow * f * bristle));
        this.put('wet', i, 1);
      } else if (tool === 'spatula') {
        this.put(key, i, clamp(s[key][i] + f));
        this.put('grain', i, .5 + .5 * noise(pos[j] * 6, pos[j + 1] * 6, pos[j + 2] * 6));
        this.put('wet', i, 1);
      } else this.put(key, i, clamp(s[key][i] + flow * f));
      if (tool === 'sandpaper-wet') {
        this.put('wet', i, .3);
        this.put('waterTime', i, time);
      }
      this.mark(i);
    });
  }
  endStroke() {
    if (this.stroke?.length) this.undoStroke = this.stroke;
    this.stroke = null;
    this.lastPoint = null;
    this.lastStamp = null;
  }
  get canUndo() {
    return Boolean(this.undoStroke || this.stroke?.length);
  }
  undo() {
    this.endStroke();
    const stroke = this.undoStroke;
    if (!stroke) return false;
    this.count = stroke.count;
    this.seed = stroke.seed;
    this.demoState = null;
    const {
      channels,
      chunks,
      length
    } = stroke;
    let remaining = length;
    for (const {
      ids,
      values
    } of chunks) {
      const count = Math.min(4096, remaining);
      for (let j = 0; j < count; j++) {
        const i = ids[j];
        for (let k = 0; k < channels.length; k++) {
          const key = channels[k],
            value = values[j * channels.length + k];
          if (key === 'R') this.setDepth(i, value);else this.put(key, i, value);
        }
        this.mark(i);
      }
      remaining -= count;
    }
    this.undoStroke = null;
    return true;
  }
  clearWet() {
    if (!this.sums.wet) return;
    this.state.wet.fill(0);
    this.sums.wet = 0;
    // A previous step can become active again. Erase its packed moisture
    // tags too, including their UV gutters, so dried areas stay dry on return.
    const heights = this.maps.heightMap;
    for (let i = 2; i < heights.length; i += 4) heights[i] = 0;
    this.heightTex.clearUpdateRanges();
    this.heightTex.userData.fullUpload = true;
    this.heightTex.needsUpdate = true;
  }
  cure(t) {
    this.uniforms.studioMoisture.value = 1 - clamp(t);
    if (t >= 1) this.clearWet();
  }
  metrics() {
    const total = this.map.totalArea,
      means = {};
    for (const key of fields) {
      means[key] = this.sums[key] / total;
    }
    const burn = Math.max(0, this.burned / total),
      goal = this.step.goal;
    let value = means[this.channel];
    if (goal.type === 'count') value = this.count;
    if (goal.type === 'reveal') value = Math.max(0, this.revealed / total);
    if (goal.type === 'qiangjin') {
      const incised = this.sums.Qm / total;
      const fill = clamp(this.sums.G / Math.max(this.sums.Qm, 1e-10));
      const enough = incised >= goal.min, gilding = this.tool === 'gild';
      return {
        incised, fill, tool: this.tool, value: gilding ? fill : incised,
        progress: gilding ? (enough ? clamp(fill / goal.fill) : 0) : clamp(incised / goal.min),
        done: enough && fill >= goal.fill, burn, meanR: means.R, count: this.count, means
      };
    }
    return {
      value,
      progress: clamp(value / goal.min),
      done: value + 1e-7 >= goal.min && !(burn > goal.maxBurn),
      burn,
      meanR: means.R,
      count: this.count,
      means
    };
  }
  markRow(i) {
    const width = this.map.width,
      y = Math.floor(i / width),
      x = i - y * width;
    if (x < this.rowMin[y]) this.rowMin[y] = x;
    if (x > this.rowMax[y]) this.rowMax[y] = x;
  }
  flush(budgetMs = 4.8) {
    this.uniforms.studioTime.value = (performance.now() - this.startTime) / 1000 || 0;
    if (!this.pending) return;
    const deadline = performance.now() + budgetMs,
      {
        gutter,
        width,
        height
      } = this.map;
    do {
      const batch = Math.min(256, this.pending);
      for (let k = 0; k < batch; k++) {
        const i = this.queue[this.head];
        this.head = (this.head + 1) % this.queue.length;
        this.marked[i] = 0;
        this.compose(i);
        this.markRow(i);
        const copies = gutter.get(i);
        if (copies) for (const dst of copies) {
          this.copy(i, dst);
          this.markRow(dst);
        }
      }
      this.pending -= batch;
    } while (this.pending && performance.now() < deadline);
    // One span per touched row. Wide updates are cheaper as a single DMA.
    let rows = 0;
    for (let y = 0; y < height; y++) {
      if (this.rowMax[y] >= 0) rows++;
    }
    for (const tex of this.textures) {
      if (rows <= 72 && !tex.userData.fullUpload) {
        for (let y = 0; y < height; y++) {
          if (this.rowMax[y] >= 0) tex.addUpdateRange((y * width + this.rowMin[y]) * 4, (this.rowMax[y] - this.rowMin[y] + 1) * 4);
        }
      } else {
        tex.clearUpdateRanges();
        tex.userData.fullUpload = true;
      }
      tex.needsUpdate = true;
    }
    this.rowMin.fill(width);
    this.rowMax.fill(-1);
  }
  sandingVariation(i) {
    const j = i * 3,
      {
        P,
        extent
      } = this.map,
      scale = 4 / extent;
    return .46 * (noise(P[j] * scale + 8, P[j + 1] * scale, P[j + 2] * scale) - .5);
  }
  demoCutLevel() {
    // Sample the actual dried relief and set the depth of the demonstration
    // pass just beyond the goal. This leaves islands of the outermost coat.
    const {
        valid,
        A
      } = this.map,
      s = this.state,
      bins = new Float64Array(256);
    const stride = Math.max(1, Math.floor(valid.length / 8192));
    let total = 0;
    for (let k = 0; k < valid.length; k += stride) {
      const i = valid[k],
        n = (s.c0[i] > .5) + (s.c1[i] > .5) + (s.c2[i] > .5);
      const threshold = n < 2 ? -.5 : s.H[i] + coatBelowTop(s, i) - this.sandingVariation(i);
      const b = Math.min(255, Math.floor(clamp((threshold + .5) / 2.2) * 255));
      bins[b] += A[i];
      total += A[i];
    }
    let accumulated = 0;
    for (let b = 0; b < 256; b++) {
      accumulated += bins[b];
      if (accumulated >= total * .5) return b / 255 * 2.2 - .5;
    }
    return .52;
  }
  demoDecoration(t) {
    if (!this.guideId || this.guideId === 'free') this.setGuide('yun');
    const { P, N, valid } = this.map, s = this.state;
    const width = this.maxRadius * .042;
    if (!this.demoState) {
      this.endStroke();
      this.beginStroke();
      const needsCut = this.metrics().incised < this.step.goal.min;
      const { flat, cx, cz } = this.band;
      const hits = [];
      for (let k = 0; k < valid.length; k++) {
        const i = valid[k];
        if (!(needsCut && this.guideDist[i] < width) && !s.Qm[i] && !s.guide[i]) continue;
        const j = i * 3, x = P[j] - cx;
        hits.push({ i, along: flat ? x : Math.atan2(P[j + 2] - cz, x) });
      }
      hits.sort((a, b) => a.along - b.along);
      const gild = Uint32Array.from(hits, hit => hit.i);
      const cut = needsCut ? gild.filter(i => this.guideDist[i] < width) : new Uint32Array();
      this.demoState = { cut, gild, cutCursor: 0, gildCursor: 0, split: needsCut ? .62 : 0 };
    }
    const demo = this.demoState;
    const cutEnd = demo.split ? Math.floor(clamp(t / demo.split) * demo.cut.length) : 0;
    while (demo.cutCursor < cutEnd) {
      const i = demo.cut[demo.cutCursor++];
      this.cut(i, clamp(1.6 * (1 - this.guideDist[i] / width)));
    }
    const gildEnd = Math.floor(clamp((t - demo.split) / (1 - demo.split)) * demo.gild.length);
    while (demo.gildCursor < gildEnd) {
      const i = demo.gild[demo.gildCursor++];
      if (!(s.Qm[i] && s.G[i] < 1) && !s.guide[i]) continue;
      this.remember(i);
      if (s.Qm[i]) this.put('G', i, 1);
      this.put('guide', i, 0);
      this.mark(i);
    }
    const gilding = !demo.split || t > demo.split;
    this.tool = gilding ? 'gild' : 'needle';
    const sequence = gilding ? demo.gild : demo.cut;
    const index = sequence[Math.max(0, (gilding ? gildEnd : cutEnd) - 1)];
    if (t >= 1) {
      this.endStroke();
      this.demoState = null;
    }
    if (index === undefined) return null;
    return {
      index, tool: this.tool, radius: gilding ? this.maxRadius * .72 : width,
      point: new THREE.Vector3().fromArray(P, 3 * index),
      normal: new THREE.Vector3().fromArray(N, 3 * index)
    };
  }
  demo(t) {
    if (this.step.goal.type === 'qiangjin') return this.demoDecoration(t);
    const {
        order,
        map,
        state: s
      } = this,
      key = this.channel;
    if (!this.demoState) {
      this.endStroke();
      this.beginStroke();
      this.demoState = {
        cursor: 0
      };
      if (key === 'R') this.demoState.plane = this.demoCutLevel();
      if (key === 'shell') {
        this.demoState.spots = scatter(map, Math.max(24, 40 - this.count), randomSeed(this.seed));
        // Show dots around the turning carrier, from foot to crown.
        this.demoState.spots.sort((a, b) => map.P[3 * a + 1] - map.P[3 * b + 1]);
      }
    }
    const demo = this.demoState,
      sequence = demo.spots || order;
    const end = Math.min(sequence.length, Math.floor(clamp(t) * sequence.length));
    const radius = key === 'shell' ? Math.min(this.maxRadius, Math.sqrt(map.totalArea / 40) * .73) : this.maxRadius * .72;
    const point = new THREE.Vector3(),
      normal = new THREE.Vector3();
    const time = (performance.now() - this.startTime) / 1000;
    for (let k = demo.cursor; k < end; k++) {
      const i = sequence[k],
        j = i * 3;
      if (demo.spots) {
        point.fromArray(map.P, j);
        normal.fromArray(map.N, j);
        this.place(point, normal, radius);
        continue;
      }
      // Integrate the overlapping passes of a constant-speed helical stroke.
      // Visiting the swept ribbon once avoids thousands of redundant dabs.
      this.remember(i);
      if (key === 'R') {
        const plane = demo.plane + this.sandingVariation(i);
        // Feather the pressure over tall inlay so the demonstration preserves
        // its thin mother-of-pearl face. Manual sanding remains unrestricted.
        this.setDepth(i, Math.max(s.R[i], depthAtPlane(Math.max(plane, s.H[i] - .027))));
      } else {
        this.put(key, i, 1);
        if (key === 'putty') this.put('grain', i, .5 + .5 * noise(map.P[j] * 6, map.P[j + 1] * 6, map.P[j + 2] * 6));
      }
      if (this.step.tool === 'brush' || key === 'putty') this.put('wet', i, 1);
      if (this.step.tool === 'sandpaper-wet') {
        this.put('wet', i, .3);
        this.put('waterTime', i, time);
      }
      this.mark(i);
    }
    demo.cursor = end;
    const idx = sequence[Math.max(0, end - 1)] * 3;
    point.fromArray(map.P, idx);
    normal.fromArray(map.N, idx);
    if (t >= 1) {
      this.endStroke();
      this.demoState = null;
    }
    return {
      point,
      normal,
      radius
    };
  }
  dispose() {
    if (this.mesh.material === this.material) this.mesh.material = this.previousMaterial;
    this.material.dispose();
    for (const tex of this.textures) {
      tex.dispose();
    }
  }
}
let worker,
  nextRequest = 0;
const requests = new Map();
export function releaseIdleFinishWorker() {
  if (!requests.size && worker) {
    worker.terminate();
    worker = null;
  }
}

function finishWorker() {
  if (!worker) {
    worker = new Worker(new URL('./finishWorker.js', import.meta.url), {
      type: 'module'
    });
    worker.onmessage = ({
      data: {
        id,
        maps,
        error
      }
    }) => {
      const request = requests.get(id);
      if (!request) return;
      requests.delete(id);
      if (error) request.reject(new Error(error));else request.resolve(maps);
    };
    worker.onerror = event => {
      for (const request of requests.values()) {
        request.reject(new Error(event.message));
      }
      requests.clear();
      worker.terminate();
      worker = null;
    };
  }
  return worker;
}
export async function makeFinishedTexture({
  carrier = 'tile',
  recipe,
  seed = 42,
  revealDepth = 'auto',
  size = 160,
  signal
}) {
  signal?.throwIfAborted();
  const options = {
    recipe,
    seed,
    revealDepth,
    size
  };
  if (carrier.paint) options.geometry = meshData(carrier.paint.geometry);else if ((carrier.id || carrier) !== 'tile') {
    const {
      createCarrier
    } = await import('./carriers.js');
    const model = await createCarrier(carrier.id || carrier, {
      bare: false
    });
    options.geometry = meshData(model.paint.geometry);
    model.dispose();
  }
  signal?.throwIfAborted();
  const client = finishWorker(),
    id = ++nextRequest;
  const cancel = () => {
    const request = requests.get(id);
    if (!request) return;
    requests.delete(id);
    request.reject(signal.reason);
    releaseIdleFinishWorker();
  };
  try {
    return await new Promise((resolve, reject) => {
      requests.set(id, { resolve, reject });
      signal?.addEventListener('abort', cancel, { once: true });
      client.postMessage({ id, options });
    });
  } finally {
    requests.delete(id);
    signal?.removeEventListener('abort', cancel);
  }
}
