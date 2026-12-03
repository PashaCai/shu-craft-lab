import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RenderView } from './renderer.js';
import { applyLacquerMaps } from './finishedMaterial.js';
import { createCarrier, disposeTree } from './carriers.js';
import { woodFurniture } from './furniture.js';
import { CabinetControls } from './cabinetControls.js';
import { CABINET } from '../data/content.js';

const vector = () => new THREE.Vector3();
const { lerp, smoothstep, degToRad } = THREE.MathUtils;

async function loadWork(record) {
  const model = await createCarrier(record.carrier, { bare: false });
  try {
    const fields = [record.colorJpeg, record.ormPng, record.extraPng];
    const images = await Promise.all(fields.map(async url => {
      const img = new Image();
      // A malformed local record must never turn into a network request.
      // Let the same native decoder report missing and corrupt textures.
      img.src = /^data:image\/(jpeg|png);base64,/i.test(url) ? url : 'data:,';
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
  constructor(host, labels, callbacks) {
    this.view = new RenderView(host);
    this.labels = labels;
    this.callbacks = callbacks;
    this.items = [];
    this.generation = 0;
    this.events = new AbortController();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.selection = this.pending = this.flight = null;
    this.progress = 0;
    this.zoom = 1;
    this.end = vector();
    this.ink = new THREE.Color('#17130F');
    const { scene, key, fill, floor } = this.view;
    scene.background = this.ink;
    scene.environmentIntensity = .32;
    floor.visible = false;
    this.view.shadowBounds(15, new THREE.Vector3(0, 5.5, 0));
    key.layers.enable(1);
    fill.layers.enable(1);
    this.spot = new THREE.SpotLight(0xffddb5, 0, 0, .53, .65);
    this.spot.layers.set(1);
    scene.add(this.spot, this.spot.target);

    this.shelves = new THREE.Group();
    const board = woodFurniture(new RoundedBoxGeometry(19.2, .31, 4.4, 2, .07), true);
    for (let row = 0; row < 3; row++) {
      const shelf = row ? board.clone() : board;
      shelf.position.y = 8.2 - row * 4.1 - .155;
      this.shelves.add(shelf);
    }
    scene.add(this.shelves);

    // The fixed camera sees all three shelves at the same depth. Cache that
    // plane once per pickup so only the near, in-focus model needs live draws.
    this.backdrop = document.createElement('canvas');
    this.backdrop.setAttribute('aria-hidden', 'true');
    this.backdrop.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    this.backdrop.hidden = true;
    host.before(this.backdrop);
    this.controls = new CabinetControls(this);
    this.view.onResize = () => this.layout();
    this.reduced.addEventListener('change', () => {
      this.controls.stop();
      if (this.flight) this.advance(performance.now());
      this.draw();
      this.schedule();
    }, { signal: this.events.signal });
    this.layout();
  }

  async display(records) {
    const generation = ++this.generation;
    this.clearItems();
    this.draw();
    for (const [index, record] of records.entries()) {
      let model;
      try {
        model = await loadWork(record);
      } catch (error) {
        if (generation !== this.generation) return;
        this.callbacks.onLoadError?.(error);
        continue;
      }
      if (generation !== this.generation) { model.dispose(); return; }
      model.root.rotation.x = record.carrier === 'tile' ? 1.10 : 0;
      model.root.rotation.z = record.carrier === 'hairpin' ? -.38 : 0;
      const bounds = new THREE.Box3().setFromObject(model.root, true);
      const size = bounds.getSize(vector());
      model.root.position.copy(bounds.getCenter(vector())).negate();
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.add(model.root);
      this.view.scene.add(pivot);
      const row = Math.floor(index / 3);
      const columns = Math.min(3, records.length - 3 * row);
      const label = document.createElement('button');
      label.type = 'button';
      label.textContent = record.name;
      const item = {
        record, model, pivot, label, size, home: vector(), labelAnchor: vector(),
        column: index % 3 - (columns - 1) / 2, shelfY: 8.2 - row * 4.1
      };
      label.addEventListener('click', () => this.select(item));
      this.labels.append(label);
      this.items.push(item);
      this.layout();
    }
  }

  layout() {
    const { camera, host } = this.view;
    const distance = 7.08 / Math.tan(degToRad(camera.fov / 2));
    const aim = new THREE.Vector3(0, 5.45, 0);
    camera.position.set(0, .13, 1).normalize().multiplyScalar(distance).add(aim);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    // Keep all three rows in frame on portrait screens by narrowing the shelf
    // and its three slots independently of the camera's vertical framing.
    const rackWidth = Math.min(1, 13.1 * camera.aspect * .92 / 19.2);
    this.shelves.scale.x = rackWidth;
    for (const item of this.items) {
      const { size } = item;
      item.shelfScale = Math.min(3.06 / size.y, 4.3 * rackWidth / size.x, 3.95 / size.z);
      item.home.set(item.column * 5.6 * rackWidth, item.shelfY + size.y * item.shelfScale / 2, .1);
      item.labelAnchor.set(item.home.x, item.shelfY - .16, 2.22);
      const label = item.labelAnchor.clone().project(camera);
      item.label.style.left = (label.x + 1) * host.clientWidth / 2 + 'px';
      item.label.style.top = (1 - label.y) * host.clientHeight / 2 + 'px';
      if (item !== this.selection) {
        item.pivot.position.copy(item.home);
        item.pivot.scale.setScalar(item.shelfScale);
      }
    }
    if (this.selection) {
      this.frameWork();
      this.cacheShelves();
    }
    this.draw();
  }

  frameWork() {
    const { camera } = this.view;
    const mobile = matchMedia('(max-width: 760px)').matches;
    const depth = 11;
    const span = 2 * depth * Math.tan(degToRad(camera.fov / 2));
    this.end.set(mobile ? 0 : -.16 * span * camera.aspect, mobile ? .215 * span : -.015 * span, -depth);
    camera.localToWorld(this.end);
    const { size } = this.selection;
    this.heldScale = Math.min(
      span * (mobile ? .49 : .55) / size.y,
      span * camera.aspect * (mobile ? .84 : .57) / size.x,
      span * .83 / size.z
    );
  }

  cacheShelves() {
    const { view, backdrop } = this;
    view.camera.layers.set(0);
    view.scene.background = this.ink;
    view.render(0);
    if (backdrop.width !== view.canvas.width) backdrop.width = view.canvas.width;
    if (backdrop.height !== view.canvas.height) backdrop.height = view.canvas.height;
    // Copy immediately while the renderer's drawing buffer is valid.
    backdrop.getContext('2d').drawImage(view.canvas, 0, 0);
    backdrop.hidden = false;
    view.camera.layers.set(1);
    view.scene.background = null;
  }

  select(item) {
    if (item && !this.items.includes(item)) return;
    if (this.selection) {
      if (item === this.selection && this.flight?.to !== 0) return;
      this.pending = item;
      if (this.flight?.to === 0) return;
      this.callbacks.onReturn?.(this.selection);
      this.startFlight(0);
    } else if (item) {
      this.selection = item;
      // The held piece's own nameplate would float over the empty slot.
      item.label.hidden = true;
      this.controls.reset();
      item.pivot.traverse(node => node.layers.set(1));
      this.frameWork();
      this.cacheShelves();
      // Nameplates stay on the far plane. A pot may pass in front of one;
      // the remaining visible buttons still receive pointer and keyboard input.
      const { canvas, host } = this.view;
      host.before(this.labels);
      host.style.pointerEvents = 'none';
      this.labels.style.pointerEvents = 'auto';
      this.labels.style.touchAction = 'none';
      this.labels.style.cursor = 'grab';
      canvas.tabIndex = 0;
      canvas.setAttribute('aria-label', CABINET.holdHint);
      this.callbacks.onSelect?.(item);
      canvas.focus({ preventScroll: true });
      this.startFlight(1);
    }
  }

  startFlight(to) {
    this.controls.stop();
    const from = this.progress;
    this.flight = {
      from, to, start: performance.now(), duration: Math.abs(to - from) * (to ? 900 : 700),
      orientation: this.selection.pivot.quaternion.clone(), zoom: this.zoom
    };
    this.advance(this.flight.start);
    this.draw();
    this.schedule();
  }

  advance(now) {
    const flight = this.flight;
    if (!flight) return;
    const t = this.reduced.matches || !flight.duration ? 1 : Math.min(1, (now - flight.start) / flight.duration);
    this.progress = lerp(flight.from, flight.to, 1 - (1 - t) ** 2);
    if (!flight.to) {
      this.selection.pivot.quaternion.copy(flight.orientation).slerp(identity, smoothstep(t, 0, 1));
      this.zoom = lerp(flight.zoom, 1, smoothstep(t, 0, 1));
    }
    if (t < 1) return;
    this.flight = null;
    if (flight.to) this.controls.lastInteraction = now;
    else this.finishReturn();
  }

  finishReturn() {
    const item = this.selection;
    item.pivot.traverse(node => node.layers.set(0));
    item.pivot.position.copy(item.home);
    item.pivot.scale.setScalar(item.shelfScale);
    this.releaseSelection();
    this.callbacks.onRest?.(item);
    const next = this.pending;
    this.pending = null;
    if (next) this.select(next);
    else item.label.focus({ preventScroll: true });
  }

  releaseSelection() {
    if (this.selection) this.selection.label.hidden = false;
    this.selection = null;
    this.progress = 0;
    this.zoom = 1;
    this.spot.intensity = 0;
    this.backdrop.hidden = true;
    this.view.camera.layers.set(0);
    this.view.scene.background = this.ink;
    this.view.host.after(this.labels);
    this.view.host.style.pointerEvents = '';
    this.labels.style.pointerEvents = '';
    this.labels.style.touchAction = '';
    this.labels.style.cursor = '';
    this.view.canvas.removeAttribute('tabindex');
    this.view.canvas.removeAttribute('aria-label');
    this.view.canvas.style.cursor = '';
  }

  pose() {
    const { selection: item, progress } = this;
    const travel = smoothstep(progress, .22, 1);
    const raised = smoothstep(progress, 0, .22) * (1 - travel);
    const { pivot, home, shelfScale, size } = item;
    // One path parameter drives both journeys, including an interrupted pickup.
    pivot.position.lerpVectors(home, this.end, travel);
    pivot.position.y += size.y * shelfScale * .4 * raised + Math.sin(travel * Math.PI) * .72;
    pivot.scale.setScalar(lerp(shelfScale, this.heldScale, travel) * this.zoom);
    this.spot.target.position.copy(pivot.position);
    this.spot.position.copy(pivot.position).add(lampOffset);
    this.spot.intensity = 38 * progress;
    this.backdrop.style.filter = 'brightness(' + lerp(1, .35, progress) + ') blur(' +
      (this.reduced.matches ? 0 : 1.8 * progress) + 'px)';
  }

  draw() {
    if (this.selection) this.pose();
    this.view.render(0);
    if (!this.selection) return;
    const { camera, host } = this.view;
    const { pivot, size } = this.selection;
    const center = pivot.position.clone().project(camera);
    // Project the rotated bounding box for the hint beneath the work.
    let bottom = 0;
    const point = vector();
    for (const x of [-.5, .5]) for (const y of [-.5, .5]) for (const z of [-.5, .5]) {
      point.set(size.x * x, size.y * y, size.z * z).applyMatrix4(pivot.matrixWorld).project(camera);
      bottom = Math.max(bottom, (1 - point.y) * host.clientHeight / 2);
    }
    this.callbacks.onProject?.({
      x: (center.x + 1) * host.clientWidth / 2, y: (1 - center.y) * host.clientHeight / 2, bottom
    });
  }

  schedule() {
    if (this.animation || !this.selection || this.reduced.matches) return;
    this.animation = requestAnimationFrame(now => {
      this.animation = 0;
      const dt = Math.min(.07, Math.max(0, now - (this.lastFrame || now)) / 1000);
      this.lastFrame = now;
      if (this.flight) {
        this.advance(now);
        this.draw();
      } else if (this.controls.step(dt, now)) this.draw();
      this.schedule();
    });
  }

  pick(event) {
    const { canvas, camera } = this.view;
    const rect = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      (event.clientX - rect.left) * 2 / rect.width - 1, 1 - (event.clientY - rect.top) * 2 / rect.height
    );
    const ray = new THREE.Raycaster();
    ray.layers.enable(1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(this.items.map(item => item.pivot), true)[0];
    let root = hit?.object;
    while (root && root.parent !== this.view.scene) root = root.parent;
    return this.items.find(item => item.pivot === root) || null;
  }

  capture(width) {
    const { view, selection: item } = this;
    if (!item) throw new Error('No cabinet selection');
    // The print camera sees only the work. The display camera never leaves
    // the shelves, even when exporting during a flight or at a different zoom.
    const displayCamera = view.camera;
    const printCamera = displayCamera.clone();
    const distance = item.size.length() * item.pivot.scale.x * .56 / Math.sin(degToRad(printCamera.fov / 2));
    printCamera.position.set(0, .13, 1).normalize().multiplyScalar(distance).add(item.pivot.position);
    printCamera.lookAt(item.pivot.position);
    try {
      view.camera = printCamera;
      view.scene.background = this.ink;
      return view.capture(width);
    } finally {
      view.camera = displayCamera;
      view.scene.background = null;
      this.draw();
    }
  }

  clearItems() {
    cancelAnimationFrame(this.animation);
    this.animation = this.lastFrame = 0;
    this.flight = this.pending = null;
    this.releaseSelection();
    this.controls.reset();
    for (const item of this.items) {
      item.model.dispose();
      item.pivot.removeFromParent();
      item.label.remove();
    }
    this.items.length = 0;
  }

  dispose() {
    ++this.generation;
    this.events.abort();
    this.clearItems();
    this.backdrop.remove();
    this.backdrop.width = this.backdrop.height = 1;
    disposeTree(this.shelves);
    this.spot.dispose();
    this.view.dispose();
  }
}

const identity = new THREE.Quaternion();
const lampOffset = new THREE.Vector3(-3.4, 4.5, 4.7);
