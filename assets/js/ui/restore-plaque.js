import { RESTORE } from '../data/content.js';
import { createPlaqueSurface } from './restore-plaque-surface.js';

const plaque = RESTORE.plaque;

function clock(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function mountRestorePlaque(section, signal) {
  section.classList.add('restore-plaque');
  section.setAttribute('aria-labelledby', 'restore-plaque-title');
  section.innerHTML = `<div class="plaque-inner"><header class="plaque-heading">
      <h2 id="restore-plaque-title">${plaque.title}</h2><p>${plaque.note}</p>
    </header><div class="plaque-layout"><div class="plaque-work">
      <div class="plaque-steps">${plaque.steps.map((step, i) => `<button type="button"
        data-plaque-step="${step.id}"><span>${String(i + 1).padStart(2, '0')}</span>${step.name}</button>`).join('')}</div>
      <div class="plaque-bench"><div class="plaque-face">
        <canvas role="img" aria-label="${plaque.text}" aria-describedby="plaque-tool-text"></canvas>
        <div class="plaque-brush" hidden aria-hidden="true"></div>
      </div></div>
      <div class="plaque-instruction"><div class="plaque-tool"><h3></h3><span></span></div>
        <p id="plaque-tool-text"></p>
        <div class="plaque-actions">
          <button type="button" class="plaque-demo"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M5.5 3.5 15.5 10l-10 6.5z"/></svg>
            <span>${plaque.demo ?? plaque.note.split('：')[0]}</span></button>
          <button type="button" class="plaque-restart"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 7a6.4 6.4 0 1 1-.4 5M4 2.5V7h4.5"/></svg>
            <span>${plaque.restart ?? plaque.logEmpty.split('。')[1]}</span></button>
          <span class="plaque-progress"><progress max="100"></progress><span></span></span>
        </div>
      </div><p class="plaque-done" role="status" hidden>${plaque.done}</p>
    </div><aside class="plaque-notes">
      <h3>${plaque.principlesTitle}</h3><div class="plaque-principles">${plaque.principles.map(item =>
        `<div data-principle="${item.id}"><h4>${item.name}</h4><p>${item.text}</p></div>`).join('')}</div>
      <div class="plaque-file"><h3>${plaque.logTitle}</h3><p>${plaque.logEmpty}</p><ol aria-live="polite"></ol></div>
    </aside></div></div>`;

  const get = selector => section.querySelector(selector);
  const canvas = get('canvas'), brush = get('.plaque-brush');
  const choices = [...section.querySelectorAll('[data-plaque-step]')];
  const cards = [...section.querySelectorAll('[data-principle]')];
  const note = get('.plaque-file'), log = note.querySelector('ol');
  const demo = get('.plaque-demo'), meter = get('progress'), percent = get('.plaque-progress span');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const events = { signal: listeners.signal };
  const durations = [];
  let selected = 0, point = null, pointerId = null, started = null;
  let surface, drawFrame = 0, demoFrame = 0, ready, disposed = false;

  function render() {
    drawFrame = 0;
    if (!surface) return;
    const id = plaque.steps[selected].id;
    surface.draw(id === 'uv', point ?? { x: .48, y: .71 });
    const value = Math.min(100, Math.round(100 * surface.progress(id)));
    meter.value = value;
    percent.textContent = value + '%';
  }

  function invalidate() {
    if (!drawFrame && !disposed) drawFrame = requestAnimationFrame(render);
  }

  function prepare() {
    if (!ready) {
      function init() {
        if (disposed) return;
        surface = createPlaqueSurface(canvas, plaque.text);
        sync();
      }
      ready = document.fonts.load('900 105px "Noto Serif SC"', plaque.text).then(init, init);
    }
    return ready;
  }

  function sync() {
    const current = plaque.steps[selected];
    for (const [i, button] of choices.entries()) {
      button.disabled = i > durations.length;
      button.classList.toggle('is-complete', i < durations.length);
      button.setAttribute('aria-pressed', String(i === selected));
    }
    for (const card of cards) card.classList.toggle('is-active', card.dataset.principle === current.principle);
    get('.plaque-tool h3').textContent = current.tool;
    get('.plaque-tool span').textContent = current.verb;
    get('#plaque-tool-text').textContent = current.text;
    demo.disabled = !surface || selected !== durations.length || Boolean(demoFrame);
    meter.setAttribute('aria-label', current.name);
    get('.plaque-done').hidden = durations.length < plaque.steps.length;
    note.querySelector('p').hidden = durations.length > 0;
    invalidate();
  }

  function endStroke() {
    if (pointerId !== null && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    pointerId = null;
  }

  function setPoint(next) {
    point = next;
    const uv = plaque.steps[selected].id === 'uv';
    brush.hidden = !point || (!uv && selected < durations.length);
    if (point) {
      brush.style.left = (100 * point.x) + '%';
      brush.style.top = (100 * point.y) + '%';
      brush.classList.toggle('is-uv', uv);
    }
  }

  function finishStep() {
    const step = plaque.steps[selected], elapsed = performance.now() - started;
    durations.push(elapsed);
    const row = document.createElement('li');
    row.textContent = [String(durations.length).padStart(2, '0'), step.name, step.tool, clock(elapsed)].join(' · ');
    log.append(row);
    if (!motion.matches) {
      const record = get('[data-principle="record"]');
      record.animate([{ backgroundColor: 'var(--paper)' }, { backgroundColor: '#dfc8ae', offset: .28 },
        { backgroundColor: 'var(--paper)' }], { duration: 580 });
    }
    started = null;
    endStroke();
    selected = Math.min(durations.length, plaque.steps.length - 1);
    setPoint(null);
    sync();
  }

  function stopDemo() { cancelAnimationFrame(demoFrame); demoFrame = 0; }
  function reset() {
    stopDemo();
    endStroke();
    durations.length = 0;
    selected = 0;
    started = null;
    setPoint(null);
    surface?.reset();
    log.replaceChildren();
    sync();
  }

  function startDemo() {
    if (disposed || demoFrame || selected !== durations.length) return;
    endStroke();
    const id = plaque.steps[selected].id, begin = performance.now();
    started ??= begin;
    let previous = 0;
    // Nine overlapping passes use precisely the manual brush and the same masks.
    function scanPosition(t, row) {
      const u = t * 9 - row;
      return { x: row % 2 ? 1 - u : u, y: (row + .5) / 9 };
    }
    function advance(now) {
      const t = motion.matches ? 1 : Math.min(1, (now - begin) / 1550);
      for (let row = Math.floor(previous * 9); row < Math.ceil(t * 9); row++) {
        const from = scanPosition(Math.max(previous, row / 9), row);
        const to = scanPosition(Math.min(t, (row + 1) / 9), row);
        surface.brush(id, from, to);
        setPoint(to);
      }
      previous = t;
      if (t < 1) {
        demoFrame = requestAnimationFrame(advance);
        invalidate();
      } else {
        demoFrame = 0;
        if (surface.complete(id)) finishStep();
        else sync();
      }
    }
    demoFrame = requestAnimationFrame(advance);
    sync();
  }

  choices.forEach((button, i) => button.addEventListener('click', () => {
    if (demoFrame || i > durations.length) return;
    endStroke();
    selected = i;
    setPoint(null);
    sync();
  }, events));
  demo.addEventListener('click', startDemo, events);
  get('.plaque-restart').addEventListener('click', reset, events);

  function move(event) {
    if (!surface || demoFrame || !event.isPrimary) return;
    const rect = canvas.getBoundingClientRect();
    const next = { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
    const id = plaque.steps[selected].id;
    const operating = selected === durations.length &&
      (event.pointerId === pointerId || (id === 'uv' && event.pointerType !== 'touch'));
    if (operating) {
      started ??= performance.now();
      surface.brush(id, point ?? next, next);
    }
    setPoint(next);
    if (operating && surface.complete(id)) finishStep();
    invalidate();
  }
  canvas.addEventListener('pointermove', move, events);
  canvas.addEventListener('pointerdown', event => {
    if (demoFrame || !event.isPrimary || event.button !== 0) return;
    if (!surface) { prepare(); return; }
    pointerId = event.pointerId;
    canvas.setPointerCapture(pointerId);
    setPoint(null);
    move(event);
  }, events);
  function release(event) {
    if (event.pointerId !== pointerId) return;
    endStroke();
    if (event.pointerType === 'touch') setPoint(null);
    invalidate();
  }
  canvas.addEventListener('pointerup', release, events);
  canvas.addEventListener('pointercancel', release, events);
  canvas.addEventListener('lostpointercapture', release, events);
  canvas.addEventListener('pointerleave', () => {
    if (pointerId === null && !demoFrame) { setPoint(null); invalidate(); }
  }, events);

  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); prepare(); }
  }, { rootMargin: '500px' });
  observer.observe(canvas);
  const resize = new ResizeObserver(() => { surface?.resize(); invalidate(); });
  resize.observe(canvas);
  sync();

  function dispose() {
    if (disposed) return;
    disposed = true;
    listeners.abort();
    observer.disconnect();
    resize.disconnect();
    endStroke();
    stopDemo();
    cancelAnimationFrame(drawFrame);
    surface = null;
    signal.removeEventListener('abort', dispose);
  }
  signal.addEventListener('abort', dispose, { once: true });
  return dispose;
}
