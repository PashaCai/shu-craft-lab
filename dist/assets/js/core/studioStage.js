import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CARRIERS } from '../data/content.js';
import { RenderView } from './renderer.js';
import { createCarrier, disposeTree } from './carriers.js';
import { woodFurniture } from './furniture.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const positiveZ = new V3(0, 0, 1);
const paper = new THREE.Color('#F1ECE3'), ink = new THREE.Color('#17130F');
const goldDust = new THREE.Color('#D9B35A');
const pickerScale = [7.3, 2.75, 4.85, 6.0, 5.3, 7.4, 4.8, 7.6];

// One fixed-size pool. Particles inherit albedo from the exact pickup location.
class Dust {
  constructor(scene) {
    this.count = 160;
    this.next = 0;
    this.life = new Float32Array(this.count);
    this.velocity = new Float32Array(this.count * 3);
    const geom = new THREE.BufferGeometry();
    this.xyz = new THREE.BufferAttribute(new Float32Array(this.count * 3), 3);
    this.color = new THREE.BufferAttribute(new Float32Array(this.count * 4), 4);
    geom.setAttribute('position', this.xyz);
    geom.setAttribute('color', this.color);
    this.object = new THREE.Points(geom, new THREE.PointsMaterial({ size: .025, transparent: true, vertexColors: true, depthWrite: false }));
    this.object.frustumCulled = false;
    this.object.visible = false;
    scene.add(this.object);
  }
  emit(point, color, n) {
    for (let j = 0; j < n; j++) {
      const i = this.next++ % this.count, k = i * 3;
      this.life[i] = .8;
      this.xyz.setXYZ(i, point.x, point.y, point.z);
      this.color.setXYZW(i, color.r, color.g, color.b, .65);
      this.velocity[k] = (Math.random() - .5) * 1.5;
      this.velocity[k + 1] = .25 + Math.random() * .7;
      this.velocity[k + 2] = (Math.random() - .5) * 1.5;
    }
  }
  update(dt) {
    let live = false;
    for (let i = 0; i < this.count; i++) {
      if (!this.life[i]) continue;
      live = true;
      const k = i * 3;
      this.life[i] = Math.max(0, this.life[i] - dt);
      this.velocity[k + 1] -= 3.3 * dt;
      for (let c = 0; c < 3; c++) this.xyz.array[k + c] += dt * this.velocity[k + c];
      this.color.setW(i, this.life[i] * .82);
    }
    this.object.visible = live;
    if (live) this.xyz.needsUpdate = this.color.needsUpdate = true;
  }
}

export class StudioStage {
  constructor(host, handlers = {}) {
    this.view = new RenderView(host);
    this.handlers = handlers;
    this.scene = this.view.scene;
    this.canvas = this.view.canvas;
    this.camera = this.view.camera;
    this.events = new AbortController();
    this.pointers = new Map();
    this.ray = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDirty = false;
    this.aim = new V3();
    this.items = [];
    this.phase = 'loading';
    this.generation = 0;
    this.brush = .38;
    this.zoom = 1;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.bench = woodFurniture(new RoundedBoxGeometry(62, 1.1, 8.5, 3, .13), false);
    this.bench.position.y = -.55;
    this.pedestal = woodFurniture(new THREE.CylinderGeometry(1, .98, .52, 128), true);
    this.pedestal.position.y = -.26;
    this.pedestal.visible = false;
    this.scene.add(this.bench, this.pedestal);
    this.view.floor.position.y = -1.12;
    this.ring = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 72 }, (_, i) => {
        const a = 2 * Math.PI * i / 72;
        return new V3(Math.cos(a), Math.sin(a), 0);
      })),
      new THREE.LineBasicMaterial({ color: paper, transparent: true, opacity: .6, depthWrite: false })
    );
    this.ring.visible = false;
    this.glint = new THREE.PointLight(0xfff4e6, 0, 3.2);
    this.scene.add(this.ring, this.glint);
    this.dust = new Dust(this.scene);
    this.bindInput();
    this.view.onResize = () => {
      if (this.phase === 'picker') this.frameBench();
      if (this.phase === 'work' || this.phase === 'finished') this.orbit();
    };
    this.lastTime = performance.now();
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
  }

  async showPicker() {
    const generation = ++this.generation;
    this.stopGesture();
    this.finishFlight();
    this.unfinish();
    this.removeCarriers();
    this.phase = 'loading';
    this.turning = false;
    this.tool = null;
    this.orbitHeld = false;
    this.hoverId = null;
    this.pedestal.visible = false;
    this.bench.visible = true;
    this.bench.material.opacity = 1;
    this.bench.material.transparent = false;
    this.view.floor.position.y = -1.12;
    this.view.shadowBounds(34);
    const items = await Promise.all(CARRIERS.map(spec => createCarrier(spec.id)));
    if (generation !== this.generation) {
      items.forEach(item => item.dispose());
      return;
    }
    this.items = items;
    items.forEach((item, i) => {
      const scale = pickerScale[i] / Math.max(item.size.x, item.size.y, item.size.z);
      item.root.scale.setScalar(scale);
      item.root.position.set((i - 3.5) * 7.4, -item.box.min.y * scale, 0);
      item.baseline = item.root.position.y;
      this.scene.add(item.root);
    });
    this.phase = 'picker';
    this.frameBench();
  }

  frameBench() {
    this.camera.clearViewOffset();
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(27, 34.7 / (tan * this.camera.aspect));
    this.aim.set(0, 3.15, 0);
    this.camera.position.set(0, this.aim.y + distance * .245, distance * .97);
    this.camera.lookAt(this.aim);
    this.camera.updateMatrixWorld();
    this.lift = 12 * distance * tan / Math.max(1, this.view.host.clientHeight);
    const layout = this.items.map(({id, root}) => {
      const p = new V3(root.position.x, -1.55, 4.35).project(this.camera);
      return { id, x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
    });
    this.handlers.onBenchLayout?.(layout);
  }

  hover(id) {
    if (id === this.hoverId || this.phase !== 'picker') return;
    this.hoverId = id;
    this.handlers.onHover?.(id);
  }

  async select(id) {
    if (this.phase !== 'picker') return this.selected;
    const item = this.items.find(carrier => carrier.id === id);
    if (!item) return;
    this.selected = item;
    this.phase = 'flight';
    this.items.filter(other => other !== item).forEach(other => other.root.traverse(node => {
      if (node.material) { node.material.transparent = true; node.material.depthWrite = false; }
    }));
    this.bench.material.transparent = true;
    this.theta = 0;
    this.elevation = id === 'tile' ? .69 : (id === 'bowl' || id === 'cup') ? .44 : .23;
    this.zoom = 1;
    this.paintBounds = new THREE.Box3().setFromBufferAttribute(item.paint.geometry.attributes.position);
    this.maxRadius = this.paintBounds.getSize(new V3()).length() * .1;
    this.displayScale = 8 / Math.max(item.size.x, item.size.y, item.size.z);
    // Keep the selected vessel where it stood; move the camera to its station.
    const radius = .7 * Math.max(item.size.x, item.size.z) * this.displayScale;
    this.pedestal.scale.set(radius, 1, radius);
    this.pedestal.position.x = item.root.position.x;
    this.pedestal.visible = true;
    this.view.shadowBounds(12, new V3(item.root.position.x, 2, 0));
    const start = performance.now();
    const fromScale = item.root.scale.x;
    const fromCamera = this.camera.position.clone();
    const fromAim = this.aim.clone();
    const frame = this.workFrame();
    await new Promise(resolve => {
      this.flightResolve = resolve;
      this.fly = now => {
        const t = this.reduced ? 1 : clamp((now - start) / 1100, 0, 1);
        const s = 1 - (1 - t) ** 3;
        item.root.scale.setScalar(lerp(fromScale, this.displayScale, s));
        item.root.position.y = -item.box.min.y * item.root.scale.y;
        this.camera.position.lerpVectors(fromCamera, frame.eye, s);
        this.aim.lerpVectors(fromAim, frame.aim, s);
        this.frameOffset(frame.offset * s);
        this.camera.lookAt(this.aim);
        this.bench.material.opacity = 1 - s;
        for (const other of this.items) if (other !== item) other.root.traverse(node => {
          if (node.material) node.material.opacity = 1 - s;
        });
        if (t === 1) {
          this.items.filter(other => other !== item).forEach(other => other.dispose());
          this.items = [item];
          this.bench.visible = false;
          this.phase = 'work';
          this.view.floor.position.y = -.53;
          this.finishFlight();
        }
      };
    });
    return this.selected;
  }

  finishFlight() {
    this.fly = null;
    this.flightResolve?.();
    this.flightResolve = null;
  }

  workFrame(capture = false) {
    const { root, box, size, id } = this.selected;
    const h = size.y * this.displayScale, w = Math.max(size.x, size.z) * this.displayScale;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const aspect = capture ? 4 / 3 : this.camera.aspect;
    let distance = Math.max(9.8, (h + w * .28 + 1) / (1.42 * tan), w / (tan * aspect * 1.18));
    let offset = 0;
    if (w > h * 1.09) {
      const host = this.view.host;
      const style = getComputedStyle(host);
      const left = parseFloat(style.paddingLeft), right = parseFloat(style.paddingRight);
      const width = host.clientWidth, height = host.clientHeight;
      if (capture || left + right > 0) {
        const available = capture ? height * aspect * .82 : Math.max(160, width - left - right);
        const focal = height / (2 * tan);
        // Fit the swept volume of both vessel and turntable. For the square
        // tile, the corners travel slightly beyond the rim when rotated.
        const r = w * (id === 'tile' ? Math.SQRT1_2 : .7);
        const near = Math.abs(Math.sin(this.elevation)) * (h * .53 + .52);
        distance = Math.max(distance, Math.hypot(2 * focal * r / available, r * Math.cos(this.elevation)) + near);
        offset = capture ? 0 : (right - left) / 2;
      }
    }
    const aim = new V3(root.position.x, h * .47, 0);
    if (id === 'hairpin') {
      const headCenter = this.paintBounds.getCenter(new V3()).y - box.min.y;
      aim.y = lerp(aim.y, headCenter * this.displayScale, clamp((1 - this.zoom) / .52, 0, 1));
    }
    const eye = new V3(Math.sin(this.theta) * Math.cos(this.elevation), Math.sin(this.elevation), Math.cos(this.theta) * Math.cos(this.elevation));
    return { aim, eye: eye.multiplyScalar(distance * this.zoom).add(aim), offset };
  }

  frameOffset(x) {
    if (Math.abs(x) < .01) { this.camera.clearViewOffset(); return; }
    const { clientWidth: w, clientHeight: h } = this.view.host;
    this.camera.setViewOffset(w, h, x, 0, w, h);
  }

  orbit() {
    if (!this.selected) return;
    const { eye, aim, offset } = this.workFrame();
    this.frameOffset(offset);
    this.aim.copy(aim);
    this.camera.position.copy(eye);
    this.camera.lookAt(aim);
    this.camera.updateMatrixWorld();
    // As the camera passes below the bench its underside must not mask the foot.
    this.pedestal.visible = eye.y > .02;
    this.view.floor.visible = this.pedestal.visible;
    if (this.view.bokeh) this.view.bokeh.uniforms.focus.value = eye.distanceTo(aim);
  }

  setMaterial(material) { if (this.selected) this.selected.paint.material = material; }
  setBrush(fraction, maxRadius) {
    this.brush = clamp(Number(fraction), 0, 1);
    if (maxRadius > 0) this.maxRadius = maxRadius;
    this.pointerDirty = true;
  }
  get radius() {
    return this.maxRadius * (this.tool === 'needle' ? lerp(.02, .07, this.brush) : lerp(.135, 1, this.brush));
  }
  setTurning(value) { this.turning = Boolean(value); }
  setTool(tool) {
    this.stopGesture();
    this.tool = tool;
    this.pointerDirty = true;
    this.ring.visible = false;
    this.canvas.style.cursor = '';
  }
  setOrbitMode(value) {
    if (value && this.gesture === 'paint') this.stopGesture();
    this.orbitHeld = value;
    this.pointerDirty = true;
    if (value) this.ring.visible = false;
  }

  hitAt(pointer) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.ray.setFromCamera(new THREE.Vector2(
      (pointer.x - rect.left) / rect.width * 2 - 1,
      -(pointer.y - rect.top) / rect.height * 2 + 1
    ), this.camera);
    const hits = this.ray.intersectObjects(this.items.map(item => item.root), true);
    return hits[0] || null;
  }

  ringAt(point, normal, radius = this.radius) {
    const paint = this.selected.paint;
    const worldNormal = normal.clone().transformDirection(paint.matrixWorld);
    this.ring.position.copy(paint.localToWorld(point.clone())).addScaledVector(worldNormal, .015);
    this.ring.quaternion.setFromUnitVectors(positiveZ, worldNormal);
    this.ring.scale.setScalar(radius * paint.getWorldScale(new V3()).x);
    this.ring.visible = true;
  }
  lacquerColor(index) {
    const color = new THREE.Color('#B8A083');
    const data = this.selected.paint.material.map?.image?.data;
    if (data && index != null) {
      const i = 4 * index;
      color.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, THREE.SRGBColorSpace);
    }
    return color;
  }

  showDemoHit(point, normal, radius, tool, index) {
    if (!point || !normal || !this.selected) return;
    const vec = p => p.isVector3 ? p : new V3(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]);
    const local = vec(point), n = vec(normal);
    this.ringAt(local, n, radius);
    if (tool?.startsWith('sandpaper')) {
      const color = tool === 'sandpaper-coarse' ? new THREE.Color('#C9A57A') : new THREE.Color('#6B625A');
      this.dust.emit(this.ring.position, color, 2);
    } else if (tool === 'needle') {
      this.dust.emit(this.ring.position, this.lacquerColor(index), 1);
    } else if (tool === 'gild') {
      this.dust.emit(this.ring.position, goldDust, 2);
    } else if (tool === 'polish') {
      this.glint.position.copy(this.ring.position).addScaledVector(n.clone().transformDirection(this.selected.paint.matrixWorld), .48);
      this.glint.intensity = 1.35;
    }
  }

  inspect(pointer, apply) {
    const hit = this.hitAt(pointer);
    if (this.phase === 'picker') {
      this.hover(hit?.object.userData.carrierId || null);
      this.canvas.style.cursor = hit ? 'pointer' : '';
      return;
    }
    if (!this.tool || this.orbitHeld || hit?.object !== this.selected?.paint) {
      this.ring.visible = false;
      this.lastDab = null;
      this.canvas.style.cursor = this.gesture === 'orbit' ? 'grabbing' : 'grab';
      return;
    }
    const point = hit.object.worldToLocal(hit.point.clone());
    const normal = (hit.normal || hit.face.normal).clone().normalize();
    this.ringAt(point, normal);
    const cursor = new URL('../../img/cursors/' + this.tool + '.svg', import.meta.url);
    const hotspot = this.tool === 'needle' ? '3 28' : this.tool === 'gild' ? '14 24' : '12 12';
    this.canvas.style.cursor = 'url("' + cursor.href + '") ' + hotspot + ', crosshair';
    if (!apply) return;
    const direction = this.lastDab ? point.clone().sub(this.lastDab) : new V3();
    const travel = direction.length();
    if (this.tool === 'tweezers' && this.lastDab && travel < this.radius * 1.6) return;
    if (!travel && this.lastDab) return;
    this.handlers.onDab?.(point, normal, this.radius, travel, direction.normalize());
    this.lastDab = point;
    if (this.tool === 'needle' || this.tool.startsWith('sandpaper')) {
      const map = hit.object.material.map?.image;
      const index = map && hit.uv ? clamp(Math.floor(hit.uv.y * map.height), 0, map.height - 1) * map.width
        + clamp(Math.floor(hit.uv.x * map.width), 0, map.width - 1) : null;
      const n = this.tool === 'needle' ? 1 : Math.min(40 - this.emitted, this.tool === 'sandpaper-wet' ? 1 : 5);
      this.dust.emit(hit.point, this.lacquerColor(index), n);
      this.emitted += n;
    } else if (this.tool === 'gild') this.dust.emit(hit.point, goldDust, 2);
    if (this.tool === 'polish') {
      this.glint.position.copy(hit.point).addScaledVector(normal.transformDirection(hit.object.matrixWorld), .48);
      this.glint.intensity = 1.35;
    }
  }

  stopGesture() {
    if (this.gesture === 'paint') this.handlers.onStrokeEnd?.();
    this.gesture = null;
    this.lastDab = this.previousScreen = null;
  }

  paintTo(pointer) {
    if (this.previousScreen) {
      const spacing = Math.max(4, this.radius * this.displayScale * this.view.host.clientHeight / this.camera.position.distanceTo(this.aim));
      const distance = this.previousScreen.distanceTo(pointer);
      const samples = clamp(Math.ceil(distance / spacing), 1, this.tool === 'needle' ? 128 : 8);
      for (let i = 1; i < samples; i++) this.inspect(this.previousScreen.clone().lerp(pointer, i / samples), true);
    }
    this.inspect(pointer, true);
    this.previousScreen = pointer.clone();
  }

  bindInput() {
    const listen = (type, cb, extra) => this.canvas.addEventListener(type, cb, { signal: this.events.signal, ...extra });
    const pt = e => new THREE.Vector2(e.clientX, e.clientY);
    const pinchPair = () => [...this.pointers.values()].slice(0, 2);
    listen('contextmenu', e => e.preventDefault());
    listen('pointerdown', e => {
      if (e.button !== 0 && e.button !== 2) return;
      this.canvas.setPointerCapture(e.pointerId);
      this.pointer.copy(pt(e));
      this.pointers.set(e.pointerId, pt(e));
      this.down = this.pointer.clone();
      this.inside = true;
      if (this.pointers.size === 2) {
        this.stopGesture();
        this.gesture = 'pinch';
        return;
      }
      if (this.pointers.size !== 1) return;
      const hit = this.hitAt(this.pointer);
      if (this.phase === 'picker') {
        this.gesture = 'pick';
        this.pickId = hit?.object.userData.carrierId;
        this.hover(this.pickId || null);
      } else if (this.phase === 'work' || this.phase === 'finished') {
        this.gesture = this.tool && !this.orbitHeld && e.button === 0 && hit?.object === this.selected.paint ? 'paint' : 'orbit';
        if (this.gesture === 'paint') {
          this.lastDab = null;
          this.handlers.onStrokeStart?.();
          this.inspect(this.pointer, true);
          this.previousScreen = this.pointer.clone();
        } else {
          this.ring.visible = false;
          this.canvas.style.cursor = 'grabbing';
        }
      }
    });
    listen('pointermove', e => {
      const moved = pt(e);
      this.pointer.copy(moved);
      this.inside = true;
      this.pointerDirty = true;
      if (!this.pointers.has(e.pointerId)) return;
      const previous = this.pointers.get(e.pointerId);
      if (this.gesture === 'pinch' && this.pointers.size === 2 && this.selected) {
        const [a, b] = pinchPair();
        const distance = Math.max(2, a.distanceTo(b));
        const delta = moved.clone().sub(previous);
        this.pointers.set(e.pointerId, moved);
        const [c, d] = pinchPair();
        this.zoom = clamp(this.zoom * distance / Math.max(2, c.distanceTo(d)), .28, 2.3);
        this.rotate(delta.x * .5, delta.y * .5);
      } else {
        if (this.gesture === 'orbit') this.rotate(moved.x - previous.x, moved.y - previous.y);
        this.pointers.set(e.pointerId, moved);
      }
    });
    const up = (e, cancel) => {
      if (!this.pointers.has(e.pointerId)) return;
      const point = pt(e);
      if (!cancel && this.gesture === 'paint') {
        if (this.tool === 'needle') this.paintTo(point);
        else this.inspect(point, true);
      }
      if (!cancel && this.gesture === 'pick' && this.pickId && this.down.distanceTo(point) < 9) this.handlers.onPick?.(this.pickId);
      this.pointers.delete(e.pointerId);
      this.stopGesture();
      this.pointerDirty = true;
      if (e.pointerType === 'touch') {
        this.inside = false;
        this.ring.visible = false;
      }
    };
    listen('pointerup', e => up(e, false));
    listen('pointercancel', e => up(e, true));
    listen('lostpointercapture', e => up(e, true));
    listen('pointerleave', () => {
      if (this.pointers.size) return;
      this.inside = false;
      this.ring.visible = false;
      if (this.phase === 'picker') this.hover(null);
    });
    listen('wheel', e => {
      if (!this.selected || this.phase === 'flight') return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      this.zoom = clamp(this.zoom * Math.exp(delta * .0012), .28, 2.3);
      this.orbit();
      this.pointerDirty = true;
    }, { passive: false });
    window.addEventListener('blur', () => {
      this.stopGesture();
      this.pointers.clear();
      this.setOrbitMode(false);
    }, { signal: this.events.signal });
  }

  rotate(dx, dy) {
    this.theta -= dx * .009;
    this.elevation = clamp(this.elevation + dy * .008, -1.48, 1.48);
    this.orbit();
  }

  frame(now) {
    const elapsed = (now - this.lastTime) / 1000;
    const dt = Math.min(.08, elapsed);
    this.lastTime = now;
    this.emitted = 0;
    if (this.phase === 'picker') {
      for (const item of this.items) {
        if (!this.reduced) item.root.rotation.y += dt * .16;
        const y = item.baseline + (this.hoverId === item.id ? this.lift : 0);
        item.root.position.y = lerp(item.root.position.y, y, this.reduced ? 1 : 1 - Math.exp(-dt * 15));
      }
    }
    this.fly?.(now);
    if (this.turning && this.selected) {
      const radians = dt * (this.phase === 'finished' ? .18 : .6);
      this.selected.root.rotation.y += radians;
      this.pedestal.rotation.y += radians;
    }
    if (this.inside && (this.pointerDirty || (this.turning && this.gesture === 'paint')) && !['orbit', 'pinch'].includes(this.gesture)) {
      this.scene.updateMatrixWorld(true);
      const apply = this.gesture === 'paint';
      if (apply) this.paintTo(this.pointer);
      else {
        this.inspect(this.pointer, false);
        this.previousScreen = null;
      }
      this.pointerDirty = false;
    }
    if (this.phase === 'finished') {
      const t = this.reduced ? 1 : clamp((now - this.finishTime) / 900, 0, 1);
      this.scene.background.lerpColors(paper, ink, t);
      this.spot.intensity = 85 * t;
      this.view.key.intensity = lerp(2.0, 1.3, t);
      // On the dark ground the white room reflection reads as glass; let the
      // spotlight carry the gloss instead.
      this.scene.environmentIntensity = lerp(.5, .22, t);
    }
    this.glint.intensity *= Math.exp(-dt * 7);
    this.dust.update(dt);
    this.handlers.onFrame?.(dt);
    this.view.render(elapsed);
    this.raf = requestAnimationFrame(this.frame);
  }

  finish() {
    this.workPose = {
      zoom: this.zoom, theta: this.theta, elevation: this.elevation,
      turning: this.turning, tool: this.tool,
      carrierAngle: this.selected.root.rotation.y, pedestalAngle: this.pedestal.rotation.y
    };
    this.setTool(null);
    this.phase = 'finished';
    this.zoom = 1;
    this.elevation = this.selected.id === 'tile' ? .69 : .27;
    this.orbit();
    this.turning = !this.reduced;
    this.finishTime = performance.now();
    this.spot = new THREE.SpotLight(0xfff4e6, 0, 60, .42, .75);
    this.spot.position.copy(this.aim).add(new V3(-7, 11, 9));
    this.spot.target.position.copy(this.aim);
    this.scene.add(this.spot, this.spot.target);
    this.view.enableDepth(this.camera.position.distanceTo(this.aim));
  }

  unfinish() {
    if (this.phase !== 'finished') return;
    const pose = this.workPose;
    this.phase = 'work';
    this.spot.target.removeFromParent();
    this.spot.removeFromParent();
    this.spot.dispose();
    this.spot = null;
    this.view.disableDepth();
    this.scene.background.copy(paper);
    this.view.key.intensity = 2.0;
    this.scene.environmentIntensity = .5;
    this.zoom = pose.zoom;
    this.theta = pose.theta;
    this.elevation = pose.elevation;
    this.turning = pose.turning;
    this.selected.root.rotation.y = pose.carrierAngle;
    this.pedestal.rotation.y = pose.pedestalAngle;
    this.setTool(pose.tool);
    this.orbit();
    this.workPose = null;
  }

  capture(width = 2048) {
    // Export has its own uninterrupted frame, independent of the live sidebars.
    const { eye, aim } = this.workFrame(true);
    this.camera.clearViewOffset();
    this.camera.position.copy(eye);
    this.camera.lookAt(aim);
    if (this.view.bokeh) this.view.bokeh.uniforms.focus.value = eye.distanceTo(aim);
    try { return this.view.capture(width); }
    finally { this.orbit(); }
  }
  removeCarriers() {
    this.items.forEach(item => item.dispose());
    this.items = [];
    this.selected = null;
    this.view.floor.visible = true;
    this.ring.visible = false;
  }
  dispose() {
    this.generation++;
    cancelAnimationFrame(this.raf);
    this.events.abort();
    this.stopGesture();
    this.finishFlight();
    this.removeCarriers();
    [this.ring, this.bench, this.pedestal, this.dust.object].forEach(disposeTree);
    this.glint.dispose();
    this.spot?.dispose();
    this.view.dispose();
  }
}
