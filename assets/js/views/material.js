import * as THREE from 'three';
import { MATERIAL, LACQUER_COLORS } from '../data/content.js';
import { RenderView } from '../core/renderer.js';
import { createCarrier, rawMaterial } from '../core/carriers.js';
import { curingDials } from '../ui/curing.js';

function treeDrawing() {
  // Broken strokes follow the length of the bark. A single closed cut and a
  // suspended drop are repeated at the three tapping sites.
  const furrows = [];
  for (let n = 0; n < 74; n++) {
    const x = 120 + ((n * 67) % 220), y = -20 + ((n * 157) % 420);
    const length = 32 + (n * 43 % 118);
    furrows.push(`<path d="M${x},${y}q${(n % 7) - 4},${length * .32} -7,${length * .52}t-4,${length * .48}"
      stroke-width="${n % 8 === 0 ? 1.9 : .85}" opacity="${.24 + (n % 6) * .075}"/>`);
  }
  const cuts = [[198,103,0],[191,201,2],[175,295,4]].map(([x,y,delay]) =>
    `<g transform="translate(${x} ${y})"><path fill="var(--ink-2)" d="M-7 20Q27 10 79-25L77-20Q40 9 -2 24Z"/>
      <path d="M-3 23Q37 13 79-21" fill="none" stroke="var(--paper)" stroke-width="1.2"/>
      <path class="sap-drop" style="animation-delay:-${delay}s" d="M-2 21C-4 26 -5 32 -8 38C-12 49 -5 54 0 50C6 45 1 37 -1 31Q-3 26 0 20Z"/>
    </g>`).join('');
  const trunk = 'M155-18C171 44 145 93 150 149S125 245 134 295S116 367 104 424L288 424C275 366 289 309 288 272S309 185 301 129S325 49 318-18Z';
  return `<svg class="lacquer-tree" viewBox="0 0 430 408" role="img" aria-label="漆树树干的三道割口渗出生漆">
    <defs><clipPath id="trunk-outline"><path d="${trunk}"/></clipPath></defs>
    <path d="${trunk}" fill="var(--paper-2)" stroke="var(--mute)" stroke-width="1.4"/>
    <g clip-path="url(#trunk-outline)" fill="none" stroke="var(--ink-2)" stroke-linecap="round">
      <path d="M161 -12Q190 32 165 101T148 235T126 422M312 -9Q287 54 292 110T278 216T265 422" stroke-width="7" opacity=".12"/>
      ${furrows.join('')}</g>${cuts}</svg>`;
}

function coatedBody(type, geometry, level, range) {
  const material = rawMaterial(type, geometry);
  const baseCoat = material.clearcoat;
  material.clearcoat = 1;
  material.clearcoatRoughness = .04;
  const lacquerColor = new THREE.Color(LACQUER_COLORS.find(c => c.id === 'zhu').hex);
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { lacquerLevel: level, heightRange: { value: range },
      rawClearcoat: { value: baseCoat }, lacquerColor: { value: lacquerColor } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float lacquerLevel;
        uniform vec2 heightRange;
        varying float bodyHeight;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        bodyHeight = (position.y - heightRange.x) / heightRange.y;
        float edge = lacquerLevel - bodyHeight;
        float film = 1.0 - smoothstep(-.003, .003, -edge);
        float bead = 1.0 - smoothstep(.001, .017, abs(edge));
        transformed += normal * (.028 * film + .055 * bead);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float lacquerLevel;
        uniform float rawClearcoat;
        uniform vec3 lacquerColor;
        varying float bodyHeight;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float edge = lacquerLevel - bodyHeight;
        float film = smoothstep(-.002, .002, edge);
        float rim = 1.0 - smoothstep(.0, .014, abs(edge));
        diffuseColor.rgb = mix(diffuseColor.rgb, lacquerColor * (1.0 - .2 * rim), film);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .18, film);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - film;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat = mix(rawClearcoat, 1.0, film);`);
  };
  return material;
}

export function mountMaterial(host, signal) {
  const page = document.createElement('div');
  page.className = 'material-page route-enter';
  const { lacquer, curing, safety, bodiesIntro, bodies } = MATERIAL;
  page.innerHTML = `<section class="material-intro">
    <div><h1>${lacquer.title}</h1><p>${lacquer.text}</p>
      <table aria-label="生漆"><tbody>${lacquer.facts.map(f => `<tr><th scope="row">${f.k}</th><td>${f.v}</td></tr>`).join('')}</tbody></table>
    </div>${treeDrawing()}</section>
    <section class="material-curing"><div><h2>${curing.title}</h2><p>${curing.text}</p></div>
      <div class="material-meter">${curingDials()}<p>${curing.gauge.days}</p></div></section>
    <aside class="material-safety"><h2>${safety.title}</h2><p>${safety.text}</p></aside>
    <section class="body-study"><h2>${bodiesIntro.title}</h2><p>${bodiesIntro.text}</p>
      <div class="body-exhibit">
        <div class="body-choices" role="group" aria-label="胎体材质">${bodies.map((body,i) =>
          `<button type="button" data-body="${body.id}" aria-pressed="${i === 0}">${body.name}</button>`).join('')}</div>
        <div class="body-display"><div class="body-canvas" role="img" aria-label="木胎花瓶"></div>
          <p class="body-caption" aria-live="polite">${bodies[0].text}</p>
          <label class="lacquer-range">髹漆<input type="range" min="0" max="100" value="55"><output>55%</output></label>
        </div></div></section>`;
  host.append(page);
  const preview = page.querySelector('.body-canvas');
  const description = page.querySelector('.body-caption'), buttons = [...page.querySelectorAll('[data-body]')];
  const slider = page.querySelector('input[type=range]'), output = page.querySelector('output');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const level = { value: -.02 + 55 * .0104 };
  const maps = new Map();
  let type = bodies[0].id, frame = 0, last = 0, stage, carrier, visible = false, disposed = false;
  function draw(now) {
    frame = 0;
    if (!stage || !carrier || !visible || document.hidden || disposed) return;
    if (!motion.matches && last) carrier.root.rotation.y += Math.min((now - last) / 1000, .08) * .17;
    last = now;
    stage.render(0);
    if (!motion.matches) requestDraw();
  }
  function requestDraw() {
    if (!frame && !disposed && visible) frame = requestAnimationFrame(draw);
  }
  function updateMaterial() {
    const body = bodies.find(b => b.id === type);
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.body === type));
    description.textContent = body.text;
    preview.setAttribute('aria-label', body.name + '花瓶');
    if (!carrier) return;
    if (!maps.has(type)) maps.set(type, coatedBody(type, carrier.paint.geometry, level, new THREE.Vector2(carrier.box.min.y, carrier.size.y)));
    carrier.paint.material = maps.get(type);
    requestDraw();
  }
  for (const button of buttons) button.addEventListener('click', () => { type = button.dataset.body; updateMaterial(); }, { signal });
  slider.addEventListener('input', () => {
    level.value = -.02 + Number(slider.value) * .0104;
    output.value = slider.value + '%';
    requestDraw();
  }, { signal });
  async function init() {
    try { stage = new RenderView(preview); }
    catch (error) { preview.textContent = error.message; return; }
    stage.canvas.style.touchAction = 'pan-y';
    stage.shadowBounds(12, new THREE.Vector3(0, 6, 0));
    stage.onResize = () => {
      const d = Math.max(35, 26 / stage.camera.aspect);
      stage.camera.position.set(0, 7 + d * .15, d);
      stage.camera.lookAt(0, 7.1, 0);
      requestDraw();
    };
    stage.onResize();
    const result = await createCarrier('vase', { bare: false });
    if (signal.aborted || disposed) { result.dispose(); return; }
    carrier = result;
    stage.scene.add(carrier.root);
    updateMaterial();
  }
  let started = false;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible || disposed) return;
    if (!started) { started = true; void init(); }
    requestDraw();
  }, { rootMargin: '100px 0px' });
  observer.observe(preview);
  document.addEventListener('visibilitychange', requestDraw, { signal });
  motion.addEventListener('change', requestDraw, { signal });
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    for (const material of maps.values()) { material.map.dispose(); material.dispose(); }
    carrier?.dispose();
    stage?.dispose();
  };
}
