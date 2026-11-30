import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RenderView } from './renderer.js';
import { applyLacquerMaps } from './finishedMaterial.js';
import { createCarrier, disposeTree } from './carriers.js';
import { woodFurniture } from './furniture.js';

const vector = () => new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;

async function loadWork(record) {
  const model = await createCarrier(record.carrier, { bare: false });
  try {
    const fields = [record.colorJpeg, record.ormPng, record.extraPng];
    const images = await Promise.all(fields.map(async url => {
      if (!/^data:image\/(jpeg|png);base64,/i.test(url)) throw new Error('作品贴图缺失');
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    }));
    const [color, orm, extra] = images.map(image => {
      const map = new THREE.Texture(image);
      if (!model.isGLB && record.carrier !== 'tile') map.wrapS = THREE.RepeatWrapping;
      map.needsUpdate = true;
      return map;
    });
    color.colorSpace = THREE.SRGBColorSpace;
    // Attach to the material already owned by the carrier for a single disposal path.
    applyLacquerMaps(model.paint.material, { color, orm, extra });
    return model;
  } catch (error) {
    model.dispose();
    throw error;
  }
}

export class CabinetStage {
  constructor(host, labels, inspect) {
    this.view = new RenderView(host);
    this.view.scene.background.set('#17130F');
    this.view.scene.environmentIntensity = .32;
    this.view.floor.visible = false;
    this.view.shadowBounds(15, new THREE.Vector3(0, 5.5, 0));
    this.labels = labels;
    this.items = [];
    this.inspect = inspect;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.events = new AbortController();
    this.shelves = new THREE.Group();
    const board = woodFurniture(new RoundedBoxGeometry(19.2, .31, 4.4, 2, .07), true);
    for (let row = 0; row < 3; row++) {
      const shelf = row ? board.clone() : board;
      shelf.position.y = 8.2 - row * 4.1 - .155;
      this.shelves.add(shelf);
    }
    this.view.scene.add(this.shelves);
    this.aim = vector();
    this.drag = null;
    this.generation = 0;
    this.view.onResize = () => this.frame(!!this.tween);
    this.bindPointer();
    this.frame(false);
  }

  async display(records, status) {
    const generation = ++this.generation;
    this.clearItems();
    this.view.canvas.removeAttribute('tabindex');
    this.view.canvas.removeAttribute('aria-label');
    this.frame(false);
    for (const [index, record] of records.entries()) {
      let model;
      try {
        model = await loadWork(record);
      } catch {
        if (generation === this.generation) status.textContent = '有作品未能载入，请重新打开展柜。';
        continue;
      }
      if (generation !== this.generation) { model.dispose(); return; }
      const pivot = new THREE.Group();
      pivot.visible = !this.selection;
      model.root.rotation.x = record.carrier === 'tile' ? 1.10 : 0;
      model.root.rotation.z = record.carrier === 'hairpin' ? -.38 : 0;
      const bounds = new THREE.Box3().setFromObject(model.root);
      const size = bounds.getSize(vector());
      const scale = Math.min(3.06 / size.y, 4.3 / size.x, 3.95 / size.z);
      model.root.scale.setScalar(scale);
      model.root.position.copy(bounds.getCenter(vector())).multiplyScalar(-scale);
      pivot.add(model.root);
      const row = Math.floor(index / 3);
      const columns = Math.min(3, records.length - 3 * row);
      const x = (index % 3 - (columns - 1) / 2) * 5.6;
      const shelfY = 8.2 - row * 4.1;
      pivot.position.set(x, shelfY + size.y * scale / 2, .1);
      this.view.scene.add(pivot);
      const label = document.createElement('button');
      label.type = 'button';
      label.textContent = record.name;
      label.addEventListener('click', () => this.inspect(item));
      this.labels.append(label);
      const item = {
        record, model, pivot, label, radius: size.length() * scale / 2,
        labelAnchor: new THREE.Vector3(x, shelfY - .15, 2.22)
      };
      this.items.push(item);
      this.draw();
    }
  }

  clearItems() {
    this.selection = null;
    this.drag = null;
    this.shelves.visible = true;
    for (const item of this.items) {
      item.model.dispose();
      item.pivot.removeFromParent();
      item.label.remove();
    }
    this.items.length = 0;
  }

  select(item, animate = true) {
    this.selection = item;
    this.labels.hidden = !!item;
    this.shelves.visible = !item;
    for (const work of this.items) {
      work.pivot.visible = !item || item === work;
      if (!item) work.pivot.rotation.set(0, 0, 0);
    }
    this.frame(animate);
  }

  frame(animate) {
    cancelAnimationFrame(this.tween);
    this.tween = 0;
    const { camera } = this.view;
    const selected = this.selection;
    const target = selected ? selected.pivot.position.clone() : new THREE.Vector3(0, 5.43, 0);
    const halfH = selected ? selected.radius * 1.28 : 6.8;
    const halfW = selected ? selected.radius * 1.3 : 10.6;
    const distance = Math.max(halfH, halfW / camera.aspect) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const end = new THREE.Vector3(0, selected ? .22 : .14, 1).normalize().multiplyScalar(distance).add(target);
    if (animate && !this.reduced.matches) {
      const start = performance.now(), from = camera.position.clone(), aim = this.aim.clone();
      const tick = now => {
        const t = Math.min(1, (now - start) / 1100), f = 1 - (1 - t) ** 3;
        camera.position.lerpVectors(from, end, f);
        this.aim.lerpVectors(aim, target, f);
        this.draw();
        this.tween = t < 1 ? requestAnimationFrame(tick) : 0;
      };
      this.tween = requestAnimationFrame(tick);
    } else {
      this.aim.copy(target);
      camera.position.copy(end);
      this.draw();
    }
  }

  draw() {
    const { camera, host } = this.view;
    camera.lookAt(this.aim);
    this.view.render(0);
    if (this.selection) return;
    for (const item of this.items) {
      const point = item.labelAnchor.clone().project(camera);
      item.label.style.left = (point.x + 1) * host.clientWidth / 2 + 'px';
      item.label.style.top = (1 - point.y) * host.clientHeight / 2 + 'px';
    }
  }

  bindPointer() {
    const { canvas, camera } = this.view;
    const opts = { signal: this.events.signal };
    const pick = event => {
      const rect = canvas.getBoundingClientRect();
      const pointer = new THREE.Vector2((event.clientX - rect.left) * 2 / rect.width - 1, 1 - (event.clientY - rect.top) * 2 / rect.height);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(this.items.map(i => i.pivot), true)[0];
      let root = hit?.object;
      while (root && root.parent !== this.view.scene) root = root.parent;
      return this.items.find(i => i.pivot === root);
    };
    canvas.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      this.drag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    }, opts);
    canvas.addEventListener('pointermove', e => {
      if (!e.isPrimary) return;
      const item = this.selection;
      if (item && this.drag) {
        item.pivot.rotation.order = 'YXZ';
        item.pivot.rotation.y += (e.clientX - this.drag.x) * .013;
        item.pivot.rotation.x = clamp(item.pivot.rotation.x + (e.clientY - this.drag.y) * .013, -1.55, 1.55);
        this.drag.x = e.clientX; this.drag.y = e.clientY;
        this.draw();
      }
      if (e.pointerType === 'mouse') canvas.style.cursor = item ? (this.drag ? 'grabbing' : 'grab') : pick(e) ? 'pointer' : 'default';
    }, opts);
    canvas.addEventListener('pointerup', e => {
      if (!e.isPrimary || !this.drag) return;
      const tap = Math.hypot(e.clientX - this.drag.startX, e.clientY - this.drag.startY) < 8;
      this.drag = null;
      if (tap && !this.selection) {
        const item = pick(e);
        if (item) this.inspect(item);
      }
    }, opts);
    canvas.addEventListener('lostpointercapture', () => { this.drag = null; }, opts);
    canvas.addEventListener('keydown', e => {
      if (!this.selection || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const r = this.selection.pivot.rotation;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') r.y += e.key === 'ArrowLeft' ? -.18 : .18;
      else r.x = clamp(r.x + (e.key === 'ArrowUp' ? -.18 : .18), -1.55, 1.55);
      this.draw();
    }, opts);
  }

  capture(width) {
    const { camera } = this.view;
    this.frame(false);
    // Frame the export independently of the portrait/landscape screen.
    const original = camera.position.clone();
    const distance = this.selection.radius * 1.32 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.sub(this.aim).normalize().multiplyScalar(distance).add(this.aim);
    try { return this.view.capture(width); }
    finally { camera.position.copy(original); this.draw(); }
  }

  dispose() {
    ++this.generation;
    cancelAnimationFrame(this.tween);
    this.events.abort();
    this.clearItems();
    disposeTree(this.shelves);
    this.view.canvas.style.cursor = '';
    this.view.canvas.removeAttribute('tabindex');
    this.view.canvas.removeAttribute('aria-label');
    this.view.dispose();
  }
}
