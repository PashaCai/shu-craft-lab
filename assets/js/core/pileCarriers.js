import * as THREE from 'three';
import { LACQUER_COLORS, RECIPES } from '../data/content.js';
import { createCarrier } from './carriers.js';
import { makeFinishedTexture, releaseIdleFinishWorker } from './surface.js';
import { applyFinishedMaps } from './finishedMaterial.js';

// Art direction: like a bag of sweets, the pieces read as one family of
// similar sizes — no single vase may dominate the pile.
export const pileTypes = {
  bead: { count: 9, length: 1.45 }, gourd: { count: 3, length: 2.3 },
  yuanbao: { count: 3, length: 2.05 }, cup: { count: 2, length: 1.8 },
  hairpin: { count: 2, length: 2.9 }, tile: { count: 2, length: 1.8 },
  vase: { count: 2, length: 2.3 }
};

// Re-index the full profile at display resolution. The original normals and
// arc-length UVs keep the silhouette and lacquer in register with the studio.
function shelfDetail(geometry) {
  if (geometry.type !== 'LatheGeometry') return;
  const { segments, points } = geometry.parameters;
  const rows = points.length;
  if (rows < 60) return;
  const indices = [];
  for (let c = 0; c < segments; c += 3) {
    const next = Math.min(segments, c + 3);
    for (let r = 0; r < rows - 1; r += 3) {
      const end = Math.min(rows - 1, r + 3), a = c * rows, b = next * rows;
      indices.push(a + r, b + r, a + end, b + r, b + end, a + end);
    }
  }
  geometry.setIndex(indices);
}

export class PileCarriers {
  constructor(signal) {
    this.signal = signal;
    this.templates = new Map();
    this.variants = new Map();
    this.jobs = [];
    this.closed = false;
    this.running = false;
  }

  async load() {
    await Promise.all(Object.keys(pileTypes).map(async id => {
      const model = await createCarrier(id, { bare: false });
      if (this.closed) return model.dispose();
      model.root.traverse(node => { if (node.isMesh) shelfDetail(node.geometry); });
      this.templates.set(id, model);
      this.variants.set(id, []);
    }));
  }

  variant(id) {
    const entries = this.variants.get(id);
    const recipe = RECIPES[Math.floor(Math.random() * RECIPES.length)];
    const seed = Math.floor(Math.random() * 0x7fffffff);
    if (entries.length >= 5) {
      const matching = entries.filter(entry => entry.recipe === recipe);
      const pool = matching.length ? matching : entries;
      return pool[seed % pool.length];
    }
    const top = LACQUER_COLORS.find(pigment => pigment.id === recipe.layers[2]);
    const material = new THREE.MeshPhysicalMaterial({
      color: top.hex, roughness: .18, clearcoat: 1, clearcoatRoughness: .04
    });
    const entry = { id, recipe, seed, material };
    entries.push(entry);
    this.jobs.push(entry);
    void this.bake();
    return entry;
  }

  async bake() {
    if (this.running) return;
    this.running = true;
    try {
      while (!this.closed && this.jobs.length) {
        const { id, recipe, seed, material } = this.jobs.shift();
        const carrier = this.templates.get(id);
        const wrap = carrier.paint.geometry.type === 'LatheGeometry';
        const atlas = await makeFinishedTexture({ carrier, recipe, seed, signal: this.signal, size: wrap ? [256, 160] : [256, 256] });
        if (this.closed) break;
        applyFinishedMaps(material, atlas, { wrap, bumpScale: .006 });
      }
    } catch (error) {
      if (!this.signal.aborted) throw error;
    } finally {
      this.running = false;
    }
  }

  instantiate(id) {
    const model = this.templates.get(id), variant = this.variant(id);
    const copy = model.root.clone();
    copy.getObjectByName('paint').material = variant.material;
    const scale = pileTypes[id].length * (.85 + Math.random() * .3) / Math.max(...model.size.toArray());
    copy.scale.setScalar(scale);
    model.box.getCenter(copy.position).multiplyScalar(-scale);
    const root = new THREE.Group();
    root.add(copy);
    return { root, recipe: variant.recipe, dimensions: model.size.clone().multiplyScalar(scale) };
  }

  dispose() {
    this.closed = true;
    this.jobs.length = 0;
    releaseIdleFinishWorker();
    for (const model of this.templates.values()) model.dispose();
    for (const entries of this.variants.values()) {
      for (const { material } of entries) {
        const textures = new Set(Object.values(material).filter(value => value?.isTexture));
        for (const texture of textures) texture.dispose();
        material.dispose();
      }
    }
    this.templates.clear();
    this.variants.clear();
  }
}
