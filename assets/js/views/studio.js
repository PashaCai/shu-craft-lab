import { CARRIERS, FINISH, LACQUER_COLORS, QIANGJIN, SITE, STEPS, STEP_NAV } from '../data/content.js';
import { MOTIF_ASPECT, motifCell } from '../data/motifs.js';
import { StudioStage } from '../core/studioStage.js';
import { LacquerSurface } from '../core/surface.js';
import { createDock } from '../ui/dock.js';
import { createCrossSection } from '../ui/crossSection.js';
import { createCuring } from '../ui/curing.js';
import { recipePicker } from '../ui/recipePicker.js';
import { saveToCabinet } from '../ui/cabinetStore.js';
import { saveFinishedImage, printProcessSheet } from '../ui/printSheet.js';

const carriers = new Map(CARRIERS.map(c => [c.id, c]));
const seal = '<img class="confirmation-seal" src="./assets/img/seal.svg" alt="完成">';
const nextPaint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
function localDate() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function guideCards(recipe) {
  const ground = LACQUER_COLORS.find(color => color.id === recipe.layers[2]).hex;
  const cards = QIANGJIN.motifs.map(({ id, name }) => {
    const cell = motifCell(id);
    const width = MOTIF_ASPECT * 3;
    const paths = cell.map(line => 'M' + line.map(([u, v]) => `${u.toFixed(3)},${(-v).toFixed(3)}`).join('L')).join('');
    const lines = id === 'free' ? '<path d="M1.5 .35L3.3 -.35"/>' :
      `<defs><path id="cell-${id}" d="${paths}"/></defs>` +
      [0, 1, 2].map(i => `<use href="#cell-${id}" x="${i * MOTIF_ASPECT}"/>`).join('');
    return `<button type="button" data-motif="${id}" aria-pressed="false">
      <svg viewBox="0 -.7 ${width} 1.4" aria-hidden="true"><g fill="none" stroke="#D9B35A" stroke-width=".045" stroke-linejoin="round" stroke-linecap="round">${lines}</g></svg>
      <span>${name}</span></button>`;
  }).join('');
  return `<div class="motif-panel" style="--motif-ground:${ground}" role="group" aria-labelledby="motif-title">
    <h2 id="motif-title">${QIANGJIN.guideTitle}</h2><div class="motif-cards">${cards}</div>
    <p class="motif-text" aria-live="polite"></p><p>${QIANGJIN.guideHint}</p></div>`;
}

export function mountStudio(container, signal) {
  const studio = document.createElement('div');
  studio.className = 'studio route-enter';
  studio.innerHTML = '<div class="studio-stage"></div><div class="studio-ui"></div>';
  container.replaceChildren(studio);
  const host = studio.querySelector('.studio-stage');
  const ui = studio.querySelector('.studio-ui');
  const events = new AbortController();
  const checkpoints = [];
  let stage, surface, selected, carrier, recipe, step, dock, section, cure, demo;
  let phase, workId, workName, date, stamp, burnNote, metrics, tool, motif;
  let brush = .44, turning = false, done = false, drawing = false;
  let generation = 0, lastUi = 0;
  let benchPositions = [];
  let disposed = false;

  function setPhase(name) {
    phase = name;
    container.dataset.studioPhase = name;
    studio.dataset.phase = name;
    document.body.classList.toggle('studio-finished', name === 'finish');
  }
  function available() {
    return phase === 'work' && !demo && !cure && !disposed;
  }
  function stopStroke() {
    if (!drawing) return;
    drawing = false;
    surface?.endStroke();
    if (available()) update();
  }
  function benchLayout(positions) {
    benchPositions = positions;
    if (phase !== 'carrier') return;
    for (const { id, x, y } of positions) {
      const b = ui.querySelector(`[data-carrier="${id}"]`);
      if (!b) continue;
      b.style.setProperty('--bench-x', x * 100 + '%');
      b.style.setProperty('--bench-y', y * 100 + '%');
    }
  }
  function hover(id) {
    if (phase !== 'carrier') return;
    const card = id && carriers.get(id);
    ui.querySelectorAll('[data-carrier]').forEach(b => b.classList.toggle('bench-hover', b.dataset.carrier === id));
    const detail = ui.querySelector('.carrier-detail');
    detail.hidden = !card;
    if (!card) return;
    detail.querySelector('h2').textContent = card.name + ' · ' + card.body;
    detail.querySelector('p').textContent = card.text;
  }
  async function choose(id) {
    if (phase !== 'carrier' || !carriers.has(id)) return;
    const current = generation;
    carrier = carriers.get(id);
    setPhase('selecting');
    ui.querySelectorAll('[data-carrier]').forEach(b => { b.disabled = true; });
    selected = await stage.select(id);
    if (disposed || current !== generation) return;
    showRecipe();
  }
  function showRecipe() {
    dock?.cancelConfirm();
    dock = section = null;
    checkpoints.length = 0;
    surface?.dispose();
    surface = null;
    stage.setTool(null);
    stage.setTurning(false);
    turning = false;
    delete studio.dataset.step;
    setPhase('recipe');
    ui.replaceChildren();
    recipePicker(ui, startWork);
  }
  async function showPicker() {
    const current = ++generation;
    stopStroke();
    cure?.cancel();
    cure = demo = null;
    dock?.cancelConfirm();
    dock = section = null;
    checkpoints.length = 0;
    surface?.dispose();
    surface = selected = null;
    turning = false;
    brush = .44;
    benchPositions = [];
    delete studio.dataset.step;
    setPhase('carrier');
    stage.setTool(null);
    stage.setOrbitMode(false);
    stage.setTurning(false);
    ui.innerHTML = `<div class="carrier-title"><h1>选胎</h1></div>
      <div class="bench-labels" role="group" aria-label="选胎">${CARRIERS.map((c, i) => `<button type="button" data-carrier="${c.id}" style="--bench-x:${(i + .5) * 12.5}%;--bench-y:68%" disabled>${c.name}</button>`).join('')}</div>
      <section class="carrier-detail" hidden><h2></h2><p></p></section>`;
    ui.querySelectorAll('[data-carrier]').forEach(b => {
      const id = b.dataset.carrier;
      b.onfocus = b.onpointerenter = () => { stage.hover(id); hover(id); };
      b.onblur = b.onpointerleave = () => { stage.hover(null); hover(null); };
      b.onclick = () => choose(id);
    });
    await stage.showPicker();
    if (disposed || current !== generation || phase !== 'carrier') return;
    benchLayout(benchPositions);
    ui.querySelectorAll('[data-carrier]').forEach(b => { b.disabled = false; });
  }
  async function startWork(chosenRecipe) {
    if (phase !== 'recipe') return;
    const current = generation;
    setPhase('preparing');
    recipe = chosenRecipe;
    workId = globalThis.crypto?.randomUUID?.() || `work-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    workName = '';
    studio.setAttribute('aria-busy', 'true');
    await nextPaint();
    if (disposed || current !== generation) return;
    surface = new LacquerSurface(selected.paint, carrier, recipe);
    stage.setBrush(brush, surface.maxRadius);
    studio.removeAttribute('aria-busy');
    presentStep(0);
  }
  function presentStep(i, resume = false) {
    const fromFinish = phase === 'finish';
    setPhase('work');
    step = STEPS[i];
    studio.dataset.step = step.id;
    if (fromFinish) stage.unfinish();
    dock?.cancelConfirm();
    dock = section = null;
    done = false;
    surface.setStep(step, { resume });
    if (!resume) {
      checkpoints.length = i;
      checkpoints.push(surface.checkpoint());
      if (step.goal.type === 'qiangjin') surface.setGuide(QIANGJIN.motifs[0].id);
    }
    if (!resume || !step.tools?.includes(tool)) tool = step.tool;
    surface.setTool(tool);
    stage.setTool(tool);
    ui.innerHTML = `<ol class="step-rail" aria-label="${STEPS.length} 道工序">${STEPS.map(s => `<li class="${s.n < step.n ? 'passed' : ''} ${s.extra ? 'extra' : ''}" ${s.n === step.n ? 'aria-current="step"' : ''}><span>${s.name}</span></li>`).join('')}</ol>
      <section class="step-copy">
        <div class="step-number">${String(step.n).padStart(2, '0')} / ${STEPS.length} <span class="stamp-place" aria-live="polite"></span></div>
        <h1>${step.name}</h1><p>${step.text}</p>
        <details class="step-why"><summary>为什么？</summary><p>${step.why}</p></details>
        <span class="real-time">工作室里：${step.real}</span><p class="burn-note" role="status"></p>
        ${step.goal.type === 'qiangjin' ? guideCards(recipe) : ''}
      </section>
      <button class="studio-restart" type="button">重新开始</button>`;
    stamp = ui.querySelector('.stamp-place');
    burnNote = ui.querySelector('.burn-note');
    ui.querySelector('.studio-restart').onclick = showPicker;
    section = createCrossSection(carrier, recipe);
    dock = createDock(step, brush, {
      toggle, undo, demo: demonstrate, next: advance, prev: previousStep, reset: resetStep, selectTool,
      brush(value) { brush = value; stage.setBrush(value, surface.maxRadius); }
    });
    ui.append(section.element, dock.element);
    if (step.goal.type === 'qiangjin') {
      ui.querySelector('.motif-cards').onclick = event => {
        const card = event.target.closest('[data-motif]');
        if (available() && card && card.dataset.motif !== motif) chooseMotif(card.dataset.motif);
      };
      showMotif(surface.guideId);
    }
    update();
  }
  function chooseMotif(id) {
    stopStroke();
    surface.setGuide(id, { edited: true });
    showMotif(id);
    update();
  }
  function showMotif(id) {
    motif = id;
    for (const button of ui.querySelectorAll('[data-motif]')) {
      button.setAttribute('aria-pressed', String(button.dataset.motif === id));
    }
    ui.querySelector('.motif-text').textContent = QIANGJIN.motifs.find(card => card.id === id).text;
  }
  function selectTool(id) {
    if (!available() || !step.tools?.includes(id) || tool === id) return;
    stopStroke();
    tool = id;
    surface.setTool(id);
    stage.setTool(id);
    update();
  }
  function update() {
    if (!dock || phase !== 'work' || !surface) return;
    metrics = surface.metrics();
    dock.update(metrics, { tool, turning: turning || !!demo, locked: !!(demo || cure), demonstrating: !!demo,
      canUndo: surface.canUndo, changed: surface.hasChanges(checkpoints[step.n - 1]) });
    section.update(step, metrics);
    if (metrics.done !== done) {
      done = metrics.done;
      stamp.innerHTML = done ? seal : '';
    }
    if (step.id === 'reveal') {
      const warning = metrics.burn > step.goal.maxBurn ? '磨穿了——可以撤销上一笔' : metrics.burn > .02 ? '小心，快磨穿了' : '';
      if (burnNote.textContent !== warning) burnNote.textContent = warning;
    }
  }
  function toggle() {
    if (!available()) return;
    turning = !turning;
    stage.setTurning(turning);
    update();
  }
  function undo() {
    if (!available()) return;
    stopStroke();
    surface.undo();
    update();
  }
  function resetStep() {
    if (!available()) return;
    const i = step.n - 1;
    stopStroke();
    surface.restore(checkpoints[i]);
    if (step.goal.type === 'qiangjin') surface.setGuide(motif);
    presentStep(i, true);
  }
  function previousStep() {
    if (!available()) return;
    const i = step.n - 1;
    stopStroke();
    surface.restore(checkpoints[i]);
    checkpoints.length = i;
    if (i === 0) showRecipe();
    else presentStep(i - 1, true);
  }
  function demonstrate() {
    if (!available()) return;
    stopStroke();
    if (step.goal.type === 'qiangjin' && motif === 'free') chooseMotif(QIANGJIN.motifs[0].id);
    for (const button of ui.querySelectorAll('[data-motif]')) button.disabled = true;
    demo = { start: performance.now() };
    stage.setTool(null);
    stage.setTurning(true);
    surface.demo(0);
    tool = surface.tool;
    update();
  }
  function onFrame() {
    if (!surface || disposed) return;
    const now = performance.now();
    if (demo) {
      const t = Math.min(1, (now - demo.start) / 3600);
      const hit = surface.demo(t);
      if (hit) {
        if (hit.tool) tool = hit.tool;
        stage.showDemoHit(hit.point, hit.normal, hit.radius, tool, hit.index);
      }
      if (t >= 1) {
        demo = null;
        stage.setTurning(turning);
        surface.setTool(tool);
        stage.setTool(tool);
        for (const button of ui.querySelectorAll('[data-motif]')) button.disabled = false;
        update();
      }
    }
    surface.flush();
    if (now - lastUi >= 90 && phase === 'work') {
      lastUi = now;
      update();
    }
  }
  function advance() {
    if (!available() || !surface.metrics().done) return;
    stopStroke();
    stage.setTool(null);
    const next = () => {
      cure = null;
      stage.setTurning(turning);
      if (step.n === STEPS.length) finish();
      else presentStep(step.n);
    };
    if (!step.cure) return next();
    stage.setTurning(false);
    const activeUI = [...ui.children];
    activeUI.forEach(node => { node.hidden = true; });
    cure = createCuring(ui, step, t => surface.cure(t), next);
    update();
  }
  function finish() {
    checkpoints[STEPS.length] = surface.checkpoint('finish');
    surface.setGuide(null);
    surface.flush(Infinity);
    setPhase('finish');
    stage.finish();
    date = localDate();
    ui.innerHTML = `<section class="finish-copy"><h1>${FINISH.title}</h1>
      <input class="work-name" maxlength="64" aria-label="给它起个名字" placeholder="给它起个名字">
      <time datetime="${date}">${date}</time><p>${FINISH.text}</p></section>
      <div class="finish-actions">${Object.entries(FINISH.actions).map(([action, text]) =>
        `<button type="button" data-action="${action}">${text}</button>`).join('')}
        <button type="button" data-action="prev">${STEP_NAV.prevFinish}</button>
      </div><div class="finish-status" role="status"></div>`;
    const input = ui.querySelector('input');
    const status = ui.querySelector('.finish-status');
    const save = ui.querySelector('[data-action="save"]');
    let busy = false;
    input.value = workName;
    input.oninput = () => { workName = input.value; save.disabled = false; status.replaceChildren(); };
    ui.querySelector('.finish-actions').onclick = async event => {
      const button = event.target.closest('button');
      if (!button || busy) return;
      const action = button.dataset.action;
      if (action === 'again') return showPicker();
      if (action === 'prev') {
        surface.restore(checkpoints.pop());
        presentStep(STEPS.length - 1, true);
        return;
      }
      const work = { id: workId, name: input.value.trim() || carrier.name, date, carrier, recipe, motif };
      busy = true;
      try {
        if (action === 'save') {
          saveToCabinet(work, surface);
          status.innerHTML = seal + `<span>已存入展柜</span><a href="#make/cabinet">${SITE.cabinetLink}</a>`;
          save.disabled = true;
        } else {
          const image = stage.capture(2048);
          if (action === 'image') await saveFinishedImage({ ...work, image });
          else await printProcessSheet({ ...work, image });
        }
      } catch (error) {
        status.textContent = error.name === 'QuotaExceededError' ? '展柜满了' : action === 'save' ? '暂时无法存入展柜' : '暂时无法导出';
      } finally {
        busy = false;
      }
    };
  }
  function keydown(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey ||
        document.querySelector('dialog[open]') || event.target.matches('input:not([type="range"]), textarea, [contenteditable="true"]')) return;
    if (!available()) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') dock.cancelConfirm();
    if ((key === 'enter' || key === ' ') && event.target.closest('.prev-step, .reset-step')) return;
    if (key === ' ') {
      event.preventDefault();
      stopStroke();
      stage.setOrbitMode(true);
    } else if (!event.repeat) {
      if ((key === '1' || key === '2') && step.tools) { event.preventDefault(); selectTool(step.tools[Number(key) - 1]); }
      if (key === 't') { event.preventDefault(); toggle(); }
      if (key === 'z') { event.preventDefault(); undo(); }
      if (key === 'enter' && surface.metrics().done) { event.preventDefault(); advance(); }
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    generation++;
    events.abort();
    signal?.removeEventListener('abort', dispose);
    cure?.cancel();
    dock?.cancelConfirm();
    checkpoints.length = 0;
    demo = null;
    stopStroke();
    surface?.dispose();
    stage?.dispose();
    document.body.classList.remove('studio-finished');
    delete container.dataset.studioPhase;
    studio.remove();
  }
  try {
    stage = new StudioStage(host, {
      onBenchLayout: benchLayout, onHover: hover, onPick: choose, onFrame,
      onStrokeStart() { if (available()) { surface.beginStroke(); drawing = true; } },
      onDab(point, normal, radius) { if (drawing && available()) surface.dab(point, normal, radius); },
      onStrokeEnd: stopStroke
    });
  } catch {
    ui.innerHTML = '<div class="carrier-title"><h1>选胎</h1><p role="status">当前浏览器无法使用 WebGL 2。</p></div>';
    return dispose;
  }
  window.addEventListener('keydown', keydown, { signal: events.signal });
  matchMedia('(max-width: 760px)').addEventListener('change', event => {
    if (phase === 'work' && step.goal.type === 'qiangjin' && section) section.element.open = !event.matches;
  }, { signal: events.signal });
  window.addEventListener('keyup', e => { if (e.code === 'Space') stage.setOrbitMode(false); }, { signal: events.signal });
  window.addEventListener('blur', () => { stage.setOrbitMode(false); stopStroke(); }, { signal: events.signal });
  if (signal?.aborted) { dispose(); return dispose; }
  signal?.addEventListener('abort', dispose, { once: true });
  void showPicker();
  return dispose;
}
