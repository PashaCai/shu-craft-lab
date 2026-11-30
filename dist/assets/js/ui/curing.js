import { CURING, MATERIAL } from '../data/content.js';

const gauge = (text, angle) => `<div class="curing-gauge">
  <svg viewBox="0 0 90 52" aria-hidden="true"><path class="gauge-arc" d="M8 44a37 37 0 0 1 74 0"/>
    <path class="gauge-ticks" d="M8 44h5m2-20 4 3M45 7v5m30 12-4 3m11 17h-5"/>
    <g transform="rotate(${angle} 45 44)"><path class="gauge-hand" d="M45 44V14"/><circle cx="45" cy="44" r="2"/></g>
  </svg><span>${text}</span></div>`;

export function curingDials() {
  return `<div class="curing-dials">${gauge(MATERIAL.curing.gauge.temp, 17)}${gauge(MATERIAL.curing.gauge.humidity, 46)}</div>`;
}

export function createCuring(host, step, onProgress, onDone) {
  const overlay = document.createElement('div');
  overlay.className = 'curing';
  const lastDay = step.real.includes('2 天') ? 2 : 3;
  overlay.innerHTML = `<div class="curing-mist" aria-hidden="true"></div>
    <div class="curing-note"><h2>${CURING.title}</h2><p>${CURING.text}</p></div>
    <aside class="curing-instruments">
      ${curingDials()}
      <p class="curing-day">${CURING.dayLabel(1)}</p>
      <button type="button" class="skip-cure">跳过</button>
    </aside>`;
  const day = overlay.querySelector('.curing-day');
  let frame = 0;
  let ended = false;
  const start = performance.now();
  function remove() {
    ended = true;
    cancelAnimationFrame(frame);
    overlay.remove();
  }
  function finish() {
    if (ended) return;
    remove();
    onProgress(1);
    onDone();
  }
  function tick(now) {
    const t = Math.min(1, (now - start) / 2400);
    if (t >= 1) return finish();
    const label = CURING.dayLabel(1 + Math.floor(t * lastDay));
    if (day.textContent !== label) day.textContent = label;
    onProgress(t);
    frame = requestAnimationFrame(tick);
  }
  overlay.addEventListener('click', finish);
  host.append(overlay);
  overlay.querySelector('button').focus({ preventScroll: true });
  frame = requestAnimationFrame(tick);
  return { cancel: remove, finish };
}
