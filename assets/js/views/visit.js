import { PHOTOS, SOURCES, STEPS, VISIT } from '../data/content.js';
import { photoURL } from '../ui/lightbox.js';
import { mountPhotoWall } from '../ui/photoWall.js';

// The final step occupies the entire left-hand group of seven finished samples.
const positions = [
  [67.5, 24.5], [67.5, 34.1], [67.5, 43.7], [67.5, 54.3], [67.5, 65.1],
  [50.4, 24.5], [50.6, 34.1], [50.6, 44.0], [50.8, 54.3], [50.6, 65.1],
  [34, (24.4 + 65.4) / 2]
];

export function visitBoard() {
  const board = PHOTOS.find(photo => photo.id === 'process-board');
  return `<div class="visit-board-layout">
    <header class="visit-intro"><h1>${VISIT.title}</h1><p>${VISIT.lead}</p>
      <div class="visit-board-note"><h2>${board.title}</h2>
        <p>${VISIT.boardNote}</p>
      </div>
    </header>
    <figure class="visit-board"><img src="${photoURL(board.id)}" width="540" height="720" alt="${board.title}，${board.note}">
      ${STEPS.filter(step => !step.extra).map((step, i) => {
        const [x, y] = positions[i];
        return `<button type="button" class="board-point" style="--x:${x}%;--y:${y}%" data-step="${i}"
          aria-label="第 ${step.n} 道 · ${step.name}" aria-describedby="board-time-${i}" aria-expanded="false">
          ${step.n}</button><span class="board-tooltip" id="board-time-${i}" role="tooltip" hidden
          style="--x:${x}%;--y:${y}%"><b>${step.name}</b>${step.real}</span>`;
      }).join('')}
    </figure>
  </div>`;
}

export function mountVisit(view, signal) {
  const page = document.createElement('article');
  const list = items => items.map(item => `<li>${item}</li>`).join('');
  page.className = 'visit-page route-enter';
  page.innerHTML = `${visitBoard()}
  <section class="photo-wall" aria-labelledby="visit-photos-title"></section>
  <section class="visit-comparison"><h2>线上与线下</h2>
    <table><thead><tr><th scope="col">工序</th><th scope="col">线上</th><th scope="col">线下</th></tr></thead>
    <tbody>${VISIT.compare.map(row => `<tr><th scope="row">${row.k}</th><td>${row.online}</td><td>${row.offline}</td></tr>`).join('')}</tbody></table>
  </section>
  <div class="visit-lists"><section><h2>带上什么</h2><ol>${list(VISIT.bring)}</ol></section>
    <section><h2>安全须知</h2><ol>${list(VISIT.safety)}</ol></section></div>
  <footer class="visit-sources"><h2>资料来源</h2><ul>${SOURCES.map(source =>
    `<li><a href="${source.url}" target="_blank" rel="noopener noreferrer">${source.title}</a></li>`).join('')}</ul>
    <p>照片摄于线下漆艺工作室</p>
  </footer>`;
  mountPhotoWall(page.querySelector('.photo-wall'), signal);
  const figure = page.querySelector('.visit-board');
  const points = [...figure.querySelectorAll('.board-point')];
  const tips = [...figure.querySelectorAll('.board-tooltip')];
  let active = null;
  function reveal(point) {
    if (point === active) return;
    if (active) {
      tips[active.dataset.step].hidden = true;
      active.setAttribute('aria-expanded', 'false');
    }
    active = point;
    if (point) {
      tips[point.dataset.step].hidden = false;
      point.setAttribute('aria-expanded', 'true');
    }
  }
  for (const point of points) {
    point.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') reveal(point);
    }, { signal });
    point.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse' && !point.matches(':focus-visible')) reveal(null);
    }, { signal });
    point.addEventListener('focus', () => reveal(point), { signal });
    point.addEventListener('blur', () => reveal(null), { signal });
    point.addEventListener('click', () => reveal(point), { signal });
  }
  document.addEventListener('pointerdown', event => {
    if (active && !event.target.closest('.board-point')) reveal(null);
  }, { signal });
  figure.addEventListener('keydown', event => {
    if (event.key === 'Escape') reveal(null);
  }, { signal });
  view.append(page);
}
