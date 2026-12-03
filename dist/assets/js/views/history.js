import * as THREE from 'three';
import { HISTORY } from '../data/content.js';
import { createHistoricalCarrier, disposeTree } from '../core/carriers.js';
import { noise3 } from '../core/bodyTextures.js';
import { RenderView } from '../core/renderer.js';
import { releaseIdleFinishWorker } from '../core/surface.js';

function stonePlinth() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (size * y + x) * 4;
    const fleck = 5 * noise3(x * 1.79, y * 1.83, 7) + 5 * noise3(x * .09, y * .09, 21);
    pixels.set([208 + fleck, 200 + fleck, 186 + fleck, 255], i);
  }
  const stone = new THREE.DataTexture(pixels, size, size);
  stone.colorSpace = THREE.SRGBColorSpace;
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.repeat.set(8, 2);
  stone.generateMipmaps = true;
  stone.minFilter = THREE.LinearMipmapLinearFilter;
  stone.magFilter = THREE.LinearFilter;
  stone.needsUpdate = true;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.9, 5.9, 1.65, 112),
    new THREE.MeshStandardMaterial({ map: stone, roughness: .91, bumpMap: stone, bumpScale: .018 }));
  plinth.castShadow = plinth.receiveShadow = true;
  plinth.position.y = .825;
  return plinth;
}

const PLINTH_TOP = 1.65;

function placeArtifact(model) {
  // group: rises in on fade; tilt: the object's display pose; pin: an upright mount.
  const group = new THREE.Group(), tilt = new THREE.Group();
  group.add(tilt);
  tilt.add(model.root);
  const box = new THREE.Box3().setFromObject(model.root, true);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const scale = Math.min(9.2 / Math.max(size.x, size.z), 8.6 / size.y);
  model.root.scale.multiplyScalar(scale);
  model.root.position.add(new THREE.Vector3(-center.x, -box.min.y, -center.z).multiplyScalar(scale));
  group.rotation.y = -.25;
  let baseY = PLINTH_TOP, pin = null;
  // Art direction: a long, thin find (the bow) lying flat reads as a crack on
  // the plinth. Mount it like a museum display: tilted to the viewer and held
  // on a slim brass pin. Only objects long in one direction qualify; a flat
  // round dish stays seated on the plinth.
  if (size.x > 4 * Math.max(size.y, size.z)) {
    tilt.rotation.set(.12, 0, .34);
    group.updateMatrixWorld(true);
    const lowest = new THREE.Box3().setFromObject(tilt, true).min.y;
    baseY = PLINTH_TOP - lowest + 1.1;
    const mid = new THREE.Vector3(0, size.y * scale / 2, 0).applyEuler(tilt.rotation);
    const height = baseY + mid.y - PLINTH_TOP;
    pin = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, height, 16),
      new THREE.MeshStandardMaterial({ color: 0xB8893A, metalness: .8, roughness: .35 }));
    pin.position.set(mid.x, PLINTH_TOP - baseY + height / 2, mid.z);
    pin.castShadow = true;
    group.add(pin);
  }
  const materials = new Set();
  group.traverse(node => {
    if (node.isMesh) for (const material of [].concat(node.material)) materials.add(material);
  });
  return { group, materials, baseY, opacity: 0, dispose() {
    model.dispose();
    if (pin) { pin.geometry.dispose(); pin.material.dispose(); }
    group.removeFromParent();
  } };
}

function present(artifact, opacity) {
  artifact.opacity = opacity;
  artifact.group.position.y = artifact.baseY - (1 - opacity) * .85;
  for (const material of artifact.materials) {
    const blending = opacity < 1;
    if (blending !== material.transparent) {
      material.transparent = blending;
      material.depthWrite = !blending;
      material.needsUpdate = true;
    }
    material.opacity = opacity;
  }
}

export function mountHistory(host, signal) {
  const page = document.createElement('section');
  page.className = 'history-page route-enter';
  page.innerHTML = `<figure class="history-stage">
      <div class="history-stage-canvas" role="img"></div><h1>漆史</h1>
    </figure>
    <div class="history-column">
      <nav class="history-timeline" aria-label="漆史时间轴">
        ${HISTORY.map((item,i) => `<button type="button" data-era="${i}" aria-label="${item.era} · ${item.title}" title="${item.era} · ${item.title}"></button>`).join('')}
      </nav>
      ${HISTORY.map(item => `<article class="history-entry" data-model="${item.model}">
        <div class="history-entry-text">
          <div class="history-era">${item.era}</div><p class="history-place">${item.place}</p>
          <h2>${item.title}</h2><p>${item.text}</p>${item.note ? `<p class="history-note">${item.note}</p>` : ''}
        </div>
        ${item.quote ? `<blockquote>${item.quote}<cite aria-label="${item.quoteSource}">髹饰录</cite></blockquote>` : ''}
      </article>`).join('')}
    </div>`;
  host.append(page);
  const canvasHost = page.querySelector('.history-stage-canvas');
  const stage = page.querySelector('.history-stage');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 760px)');
  const buttons = [...page.querySelectorAll('[data-era]')];
  const entries = [...page.querySelectorAll('.history-entry')];
  let active = -1, loading, current, previous, frame = 0, lastTime = 0, needsSelection = true;
  let swappedAt = 0, previousOpacity = 1, disposed = false;
  let renderView;
  try { renderView = new RenderView(canvasHost); }
  catch (error) { canvasHost.textContent = error.message; }
  const plinth = renderView && stonePlinth();
  if (renderView) {
    renderView.canvas.style.touchAction = 'pan-y';
    renderView.scene.add(plinth);
    renderView.shadowBounds(11);
    renderView.onResize = () => {
      const distance = Math.max(27, 25 / renderView.camera.aspect);
      renderView.camera.position.set(0, 4.6 + distance * .32, distance);
      renderView.camera.lookAt(0, 4.6, 0);
      requestDraw();
    };
    renderView.onResize();
  }
  async function select(index) {
    if (index === active) return;
    active = index;
    loading?.abort();
    loading = new AbortController();
    const request = loading.signal;
    buttons.forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    const item = HISTORY[index];
    if (!renderView) return;
    let model;
    try { model = await createHistoricalCarrier(item.model, { signal: request }); }
    catch (error) { if (request.aborted) return; throw error; }
    if (signal.aborted || disposed || request.aborted) { model.dispose(); return; }
    previous?.dispose();
    previous = current;
    previousOpacity = previous?.opacity ?? 1;
    current = placeArtifact(model);
    renderView.scene.add(current.group);
    swappedAt = performance.now();
    present(current, motion.matches ? 1 : 0);
    stage.dataset.model = item.model;
    canvasHost.setAttribute('aria-label', item.title);
    requestDraw();
  }
  function readingLine() {
    const top = mobile.matches ? stage.getBoundingClientRect().bottom : 0;
    return top + (innerHeight - top) / 2;
  }
  function closestEntry() {
    const line = readingLine();
    let best = 0, nearest = Infinity;
    entries.forEach((entry, i) => {
      const rect = entry.getBoundingClientRect(), distance = Math.max(rect.top - line, line - rect.bottom, 0);
      if (distance < nearest) { best = i; nearest = distance; }
    });
    return best;
  }
  function requestDraw() {
    if (!frame && !signal.aborted && !disposed) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (needsSelection) { needsSelection = false; void select(closestEntry()); }
    if (!renderView) return;
    const dt = lastTime ? Math.min((now - lastTime) / 1000, .05) : 0;
    lastTime = now;
    const t = motion.matches ? 1 : Math.max(0, Math.min(1, (now - swappedAt) / 400));
    if (current) {
      if (current.opacity < 1) present(current, t * t * (3 - 2 * t));
      if (!motion.matches) current.group.rotation.y += dt * .105;
    }
    if (previous) {
      if (t >= 1) { previous.dispose(); previous = null; }
      else present(previous, previousOpacity * (1 - t));
    }
    renderView.render(dt);
    if (!motion.matches && !document.hidden) requestDraw();
  }
  function updateSelection() { needsSelection = true; requestDraw(); }
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    const rect = entries[i].getBoundingClientRect();
    const band = mobile.matches ? stage.getBoundingClientRect().bottom : 0;
    const center = rect.top + rect.height / 2 - readingLine();
    const top = mobile.matches ? Math.min(center, rect.top - band) : center;
    window.scrollBy({ top, behavior: motion.matches ? 'instant' : 'smooth' });
  }, { signal }));
  window.addEventListener('scroll', updateSelection, { passive: true, signal });
  window.addEventListener('resize', updateSelection, { signal });
  motion.addEventListener('change', requestDraw, { signal });
  document.addEventListener('visibilitychange', requestDraw, { signal });
  requestDraw();
  return () => {
    disposed = true;
    loading?.abort();
    releaseIdleFinishWorker();
    cancelAnimationFrame(frame);
    current?.dispose();
    previous?.dispose();
    if (plinth) disposeTree(plinth);
    renderView?.dispose();
  };
}
