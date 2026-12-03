const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const separation = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class CabinetControls {
  constructor(stage) {
    this.stage = stage;
    this.pointers = new Map();
    this.reset();
    const { canvas } = stage.view;
    const options = { signal: stage.events.signal };
    for (const surface of [canvas, stage.labels]) {
      surface.addEventListener('pointerdown', event => this.down(event), options);
      surface.addEventListener('pointermove', event => this.move(event), options);
      surface.addEventListener('pointerup', event => this.up(event), options);
      for (const type of ['pointercancel', 'lostpointercapture']) {
        surface.addEventListener(type, event => this.pointers.delete(event.pointerId), options);
      }
      surface.addEventListener('wheel', event => {
        if (!this.ready()) return;
        event.preventDefault();
        const units = [1, 16, stage.view.host.clientHeight][event.deltaMode] || 1;
        this.scale(Math.exp(-event.deltaY * units * .0016));
      }, { ...options, passive: false });
      surface.addEventListener('dblclick', event => {
        if (!this.ready()) return;
        event.preventDefault();
        this.upright();
      }, options);
    }
    window.addEventListener('keydown', event => this.key(event), options);
  }

  ready() { return this.stage.selection && !this.stage.flight; }

  reset() {
    this.stop();
    this.pointers.clear();
    this.lastTap = null;
    this.interacted = false;
    this.lastInteraction = performance.now();
  }

  stop() { this.pitchSpeed = this.yawSpeed = 0; }

  change() {
    this.lastInteraction = performance.now();
    if (!this.interacted) {
      this.interacted = true;
      this.stage.callbacks.onInteract?.();
    }
    this.stage.draw();
  }

  scale(factor) {
    this.stage.zoom = clamp(this.stage.zoom * factor, .7, 1.6);
    this.change();
  }

  upright() {
    this.stop();
    this.stage.zoom = 1;
    this.stage.selection.pivot.rotation.set(0, 0, 0, 'YXZ');
    this.change();
  }

  down(event) {
    if (event.button !== 0) return;
    const { canvas } = this.stage.view;
    if (event.target.closest('button')) {
      if (!this.stage.selection || this.stage.pick(event) !== this.stage.selection) return;
      event.preventDefault();
    }
    this.stop();
    this.lastInteraction = performance.now();
    this.pointers.set(event.pointerId, {
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
      moved: false, time: event.timeStamp
    });
    if (this.pointers.size > 1) for (const point of this.pointers.values()) point.moved = true;
    canvas.setPointerCapture(event.pointerId);
    if (this.stage.selection) this.stage.labels.style.cursor = 'grabbing';
  }

  move(event) {
    const point = this.pointers.get(event.pointerId);
    const { stage } = this;
    if (!point) {
      if (event.pointerType === 'mouse') stage.view.canvas.style.cursor = stage.selection ? 'grab' :
        (stage.pick(event) ? 'pointer' : 'default');
      return;
    }
    const other = [...this.pointers.values()].find(p => p !== point);
    const previousSpan = other ? separation(point, other) : 0;
    const dx = event.clientX - point.x, dy = event.clientY - point.y;
    const dt = Math.max(.008, (event.timeStamp - point.time) / 1000);
    point.x = event.clientX;
    point.y = event.clientY;
    point.time = event.timeStamp;
    point.moved ||= Math.hypot(point.x - point.startX, point.y - point.startY) > 5;
    if (!this.ready() || !point.moved) return;
    if (other) {
      if (previousSpan > 4) this.scale(separation(point, other) / previousSpan);
      return;
    }
    const rotation = stage.selection.pivot.rotation;
    rotation.y += dx * .011;
    rotation.x += dy * .011;
    this.yawSpeed = clamp(dx * .011 / dt, -6, 6);
    this.pitchSpeed = clamp(dy * .011 / dt, -6, 6);
    this.change();
  }

  up(event) {
    const point = this.pointers.get(event.pointerId);
    if (!point) return;
    this.pointers.delete(event.pointerId);
    const { stage } = this;
    stage.view.canvas.style.cursor = stage.selection ? 'grab' : '';
    stage.labels.style.cursor = stage.selection ? 'grab' : '';
    this.lastInteraction = performance.now();
    if (point.moved || Math.hypot(event.clientX - point.startX, event.clientY - point.startY) > 5) {
      if (event.timeStamp - point.time > 100) this.stop();
      return;
    }
    const item = stage.pick(event);
    if (item !== stage.selection) { stage.select(item); return; }
    if (!this.ready() || event.pointerType !== 'touch') return;
    const tap = { x: point.x, y: point.y, time: event.timeStamp };
    if (this.lastTap && tap.time - this.lastTap.time < 350 && separation(tap, this.lastTap) < 28) {
      this.upright();
      this.lastTap = null;
    } else this.lastTap = tap;
  }

  key(event) {
    const { stage } = this;
    if (!stage.selection || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        document.querySelector('dialog[open]') || event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      stage.select(null);
      return;
    }
    if (!this.ready() || !stage.view.host.parentElement.contains(event.target)) return;
    const rotation = stage.selection.pivot.rotation;
    switch (event.key) {
      case 'ArrowLeft': rotation.y -= .18; break;
      case 'ArrowRight': rotation.y += .18; break;
      case 'ArrowUp': rotation.x -= .18; break;
      case 'ArrowDown': rotation.x += .18; break;
      case '+': case '=': this.scale(1.12); break;
      case '-': this.scale(1 / 1.12); break;
      default: return;
    }
    event.preventDefault();
    this.stop();
    if (event.key.startsWith('Arrow')) this.change();
  }

  step(dt, now) {
    if (this.pointers.size || document.querySelector('dialog[open]')) return false;
    const rotation = this.stage.selection.pivot.rotation;
    if (Math.max(Math.abs(this.pitchSpeed), Math.abs(this.yawSpeed)) > .015) {
      rotation.x += this.pitchSpeed * dt;
      rotation.y += this.yawSpeed * dt;
      const damping = Math.exp(-6.8 * dt);
      this.pitchSpeed *= damping;
      this.yawSpeed *= damping;
      return true;
    }
    if (now - this.lastInteraction < 3000) return false;
    rotation.y += .13 * dt;
    return true;
  }
}
