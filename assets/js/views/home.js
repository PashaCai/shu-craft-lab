import * as THREE from 'three';
import { SITE, CARRIERS } from '../data/content.js';
import { RenderView } from '../core/renderer.js';
import { createPileWorld, pieceBody, pileCenter, floatPieces, grabBody } from '../core/physics.js';
import { PileCarriers, pileTypes } from '../core/pileCarriers.js';

const types = Object.keys(pileTypes);
const names = new Map(CARRIERS.map(c => [c.id, c.name]));
const random = (min, max) => min + Math.random() * (max - min);
let visited = false;

export function mountHome(host, signal) {
  const page = document.createElement('section');
  page.className = 'pile-page route-enter';
  page.innerHTML = `<div class="pile-stage"></div>
    <div class="pile-copy"><h1></h1><p>${SITE.heroLead}</p><a href="#make/studio">${SITE.heroCta} →</a>
      <div class="pile-links">${SITE.heroLinks.map(link => `<a href="${link.href}">${link.label}</a>`).join('')}</div>
    </div>
    <p class="pile-hint">${SITE.heroHint}</p><output class="pile-label" aria-live="off"></output>
    <div class="pile-tools" role="group" aria-label="漆器堆">
      <button type="button" data-pile="reset">再来一堆</button><button type="button" data-pile="scatter">散开</button>
      <button type="button" data-pile="gather">聚拢</button><button type="button" data-pile="drop" aria-pressed="false">落下</button>
      <button type="button" data-pile="paper" aria-label="漆黑背景" aria-pressed="false">宣纸 / 漆黑</button>
    </div>`;
  page.querySelector('h1').textContent = SITE.heroTitle;
  host.append(page);
  const stage = page.querySelector('.pile-stage'), label = page.querySelector('.pile-label');
  const drop = page.querySelector('[data-pile="drop"]'), paper = page.querySelector('[data-pile="paper"]');
  const tools = page.querySelector('.pile-tools');
  let view;
  try { view = new RenderView(stage); }
  catch (error) {
    page.querySelector('.pile-hint').textContent = error.message;
    tools.hidden = stage.hidden = true;
    return;
  }
  const { camera, scene, canvas } = view;
  canvas.setAttribute('aria-label', '漆器堆，按回车抛入漆器');
  canvas.tabIndex = 0;
  const center = new THREE.Vector3().copy(pileCenter);
  const aim = new THREE.Vector3(), direction = new THREE.Vector3();
  const plane = new THREE.Plane(), ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const objects = new THREE.Group();
  scene.add(objects);
  const world = createPileWorld(), catalog = new PileCarriers(signal);
  const pieces = [];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let falling = false, dark = false, ready = false, closed = false;
  let held = null, blank = null, hover = null, frame = 0, last = 0, simTime = 0;
  let pending = [], nextEntry = 0, enteringAt = 0, atRest = false;
  const listeners = { signal };

  function frameCamera() {
    const w = stage.clientWidth, h = stage.clientHeight;
    const mobile = matchMedia('(max-width: 700px)').matches;
    const distance = mobile ? Math.max(17, 17.5 * h / w) : Math.max(19.5, 22.5 * h / w);
    camera.position.set(0, center.y + distance * .13, distance);
    camera.lookAt(center);
    camera.setViewOffset(w, h, mobile ? 0 : -w * .18, mobile ? 0 : h * .015, w, h);
    camera.updateMatrixWorld();
    if (view.bokeh) view.bokeh.uniforms.focus.value = camera.position.distanceTo(center);
  }
  view.onResize = frameCamera;
  frameCamera();
  view.shadowBounds(10, center);
  view.enableDepth(camera.position.distanceTo(center));
  // Preserve the paper behind the canvas through the otherwise opaque bokeh pass.
  scene.background = null;
  const bokeh = view.bokeh.materialBokeh;
  bokeh.fragmentShader = bokeh.fragmentShader.replace('gl_FragColor.a = 1.0;', '');
  world.addEventListener('preStep', () => {
    if (!falling) floatPieces(pieces, held?.piece, simTime, motion.matches);
  });

  function dropMode(value) {
    falling = value;
    atRest = false;
    world.gravity.set(0, value ? -13 : 0, 0);
    // Floating pieces cast no floor shadow (it read as detached smudges);
    // the paper and its contact shadows appear only once they fall.
    if (view.floor) view.floor.visible = value;
    drop.setAttribute('aria-pressed', String(value));
  }
  function release(velocity = false) {
    if (!held) return;
    const { joint, piece, id, speed, movedAt } = held;
    joint.release();
    if (velocity && performance.now() - movedAt < 150) {
      piece.body.velocity.copy(speed);
      piece.freeUntil = simTime + .85;
      piece.flung = speed.length() > 3;
    }
    held = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.style.cursor = '';
  }
  function remove(piece) {
    if (held?.piece === piece) release();
    world.removeBody(piece.body);
    piece.root.removeFromParent();
    for (const material of piece.fadeMaterials || []) material.dispose();
    pieces.splice(pieces.indexOf(piece), 1);
  }
  function fade(piece) {
    piece.removing = true;
    piece.fadeStart = simTime;
    piece.fadeMaterials = [];
    piece.root.traverse(node => {
      if (!node.isMesh) return;
      const mat = node.material.clone();
      mat.transparent = true;
      mat.depthWrite = false;
      node.castShadow = false;
      node.material = mat;
      piece.fadeMaterials.push(mat);
    });
  }
  function spawn(id, point) {
    if (pieces.length >= 36) remove(pieces.find(p => p !== held?.piece));
    const { root, recipe, dimensions } = catalog.instantiate(id);
    const body = pieceBody(id, dimensions);
    body.position.copy(point);
    body.quaternion.setFromEuler(random(-1, 1), random(-Math.PI, Math.PI), random(-1.5, 1.5));
    if (!motion.matches) body.angularVelocity.set(random(-.7,.7), random(-.8,.8), random(-.5,.5));
    const radius = id === 'hairpin' ? dimensions.y * .2 : dimensions.length() * .3;
    const piece = { id, body, root, recipe, radius, phase: random(0, 2 * Math.PI), freeUntil: 0 };
    root.userData.piece = piece;
    root.position.copy(body.position);
    root.quaternion.copy(body.quaternion);
    objects.add(root);
    world.addBody(body);
    pieces.push(piece);
    return piece;
  }

  function reset(enter) {
    release();
    dropMode(false);
    for (const piece of pieces.slice()) remove(piece);
    showLabel(null);
    const ids = types.flatMap(id => Array(pileTypes[id].count).fill(id));
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const angle = random(0, 2 * Math.PI);
    pending = ids.map((id, i) => {
      const r = Math.sqrt((i + .7) / ids.length), a = angle + i * 2.4;
      const point = new THREE.Vector3(r * Math.cos(a) * 3.6, center.y + r * Math.sin(a) * 2.9, random(-1.15, 1.15));
      return { id, point };
    });
    enteringAt = enter && !motion.matches ? performance.now() : -Infinity;
    nextEntry = 0;
    if (motion.matches) {
      addEntries(performance.now());
      // Place the initial collection in equilibrium before its first frame.
      for (let step = 0; step < 150; step++) world.step(1 / 60);
      for (const p of pieces) { p.body.velocity.setZero(); p.body.angularVelocity.setZero(); }
      atRest = true;
    }
  }
  function addEntries(now) {
    while (nextEntry < pending.length && now >= enteringAt + nextEntry * 40) {
      const { id, point } = pending[nextEntry++];
      if (Number.isFinite(enteringAt)) point.y += 6.4;
      const piece = spawn(id, point);
      if (Number.isFinite(enteringAt)) piece.body.velocity.y = -4.5;
    }
  }
  function setRay(x, y) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height);
    ray.setFromCamera(pointer, camera);
  }
  function hit() {
    const item = ray.intersectObject(objects, true)[0];
    if (!item) return null;
    let node = item.object;
    while (node && !node.userData.piece) node = node.parent;
    const piece = node?.userData.piece;
    return piece && !piece.removing ? { piece, point: item.point } : null;
  }
  function showLabel(piece) {
    const value = piece ? names.get(piece.id) + ' · ' + piece.recipe.name : '';
    if (label.value !== value) label.value = value;
  }
  function throwPiece() {
    if (!ready) return;
    atRest = false;
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(direction), center);
    if (!ray.ray.intersectPlane(plane, aim)) return;
    aim.addScaledVector(ray.ray.direction, -3.8);
    const piece = spawn(types[Math.floor(Math.random() * types.length)], aim);
    direction.copy(center).sub(aim).multiplyScalar(1.05).addScaledVector(ray.ray.direction, 3);
    piece.body.velocity.copy(direction);
    piece.freeUntil = simTime + .32;
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !ready) return;
    setRay(event.clientX, event.clientY);
    const selection = hit();
    canvas.setPointerCapture(event.pointerId);
    if (!selection) {
      blank = { id: event.pointerId, x: event.clientX, y: event.clientY };
      return;
    }
    atRest = false;
    const { piece, point } = selection;
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(direction), point);
    piece.flung = false;
    held = { id: event.pointerId, piece, joint: grabBody(world, piece.body, point),
      point, speed: new THREE.Vector3(), movedAt: performance.now() };
    showLabel(piece);
    canvas.style.cursor = 'grabbing';
  }, listeners);
  canvas.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    hover = { x: event.clientX, y: event.clientY };
    if (!held || held.id !== event.pointerId) return;
    setRay(event.clientX, event.clientY);
    if (!ray.ray.intersectPlane(plane, aim)) return;
    const now = performance.now(), dt = Math.max(.008, (now - held.movedAt) / 1000);
    direction.copy(aim).sub(held.point).divideScalar(dt).clampLength(0, 50);
    held.speed.lerp(direction, .7);
    held.movedAt = now;
    held.point.copy(aim);
    held.joint.move(aim);
  }, listeners);
  canvas.addEventListener('pointerup', event => {
    if (held?.id === event.pointerId) release(true);
    if (blank?.id === event.pointerId) {
      if (Math.hypot(event.clientX - blank.x, event.clientY - blank.y) < 7) {
        setRay(event.clientX, event.clientY);
        throwPiece();
      }
      blank = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    }
  }, listeners);
  canvas.addEventListener('lostpointercapture', () => { release(); blank = null; }, listeners);
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    if (!held) showLabel(null);
  }, listeners);
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pointer.set(.18, .2);
      ray.setFromCamera(pointer, camera);
      throwPiece();
    }
  }, listeners);
  tools.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.pile;
    if (action === 'paper') {
      dark = !dark;
      document.body.classList.toggle('pile-dark', dark);
      paper.setAttribute('aria-pressed', String(dark));
    }
    if (!ready) return;
    if (action === 'reset') reset(true);
    if (action === 'drop') dropMode(!falling);
    if (action !== 'gather' && action !== 'scatter') return;
    dropMode(false);
    for (const piece of pieces) {
      const point = piece.body.position;
      direction.set(point.x - center.x, point.y - center.y, point.z - center.z);
      direction.normalize().multiplyScalar(action === 'scatter' ? random(3.4, 5.8) : -2.4);
      piece.body.velocity.copy(direction);
      piece.freeUntil = simTime + (action === 'scatter' ? .6 : 0);
    }
  }, listeners);

  function draw(now) {
    const elapsed = last ? Math.max(0, (now - last) / 1000) : 1 / 60;
    last = now;
    const dt = Math.min(elapsed, .075);
    addEntries(now);
    simTime += dt;
    if (!atRest) world.step(1 / 60, dt, 5);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.root.position.copy(p.body.position);
      p.root.quaternion.copy(p.body.quaternion);
      if (p.flung && !p.removing) {
        aim.copy(p.root.position).project(camera);
        if (Math.abs(aim.x) > .99 || Math.abs(aim.y) > .99) fade(p);
        else if (simTime > p.freeUntil + 1) p.flung = false;
      }
      if (p.removing) {
        const opacity = Math.max(0, 1 - (simTime - p.fadeStart) / .2);
        for (const mat of p.fadeMaterials) mat.opacity = opacity;
        if (opacity === 0) remove(p);
      }
    }
    if (hover && !held) {
      setRay(hover.x, hover.y);
      const selected = hit()?.piece;
      showLabel(selected);
      canvas.style.cursor = selected ? 'grab' : '';
    }
    if (view.composer && view.frames >= 5 && view.frameTime + elapsed > .9 &&
        (view.frames + 1) / (view.frameTime + elapsed) < 40) view.disableDepth();
    view.render(elapsed);
    frame = requestAnimationFrame(draw);
  }
  function cleanup() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(frame);
    release();
    for (const piece of pieces.slice()) remove(piece);
    catalog.dispose();
    document.body.classList.remove('pile-dark');
    canvas.removeAttribute('tabindex');
    canvas.removeAttribute('aria-label');
    view.dispose();
  }
  signal.addEventListener('abort', cleanup, { once: true });
  catalog.load().then(() => {
    if (closed) return;
    ready = true;
    reset(!visited);
    visited = true;
    frame = requestAnimationFrame(draw);
  });
  return cleanup;
}
