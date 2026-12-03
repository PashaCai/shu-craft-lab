import { RESTORE } from '../data/content.js';
import { createLightbox } from './lightbox.js';
import { restorePhotoURL } from './restore-photo.js';

export function mountRestoreWall(section, signal, playFromWall) {
  const { honors, honorGroups, film } = RESTORE;
  section.classList.add('restore-wall');
  section.setAttribute('aria-labelledby', 'restore-wall-title');
  section.innerHTML = `<div class="restore-wall-inner">
    <header class="restore-wall-heading">
      <h1 id="restore-wall-title">${RESTORE.honorsTitle}</h1>
      <button class="restore-wall-switch" type="button"></button>
      <p>${RESTORE.honorsLead}</p>
    </header>
    <div class="restore-wall-filters" role="group" aria-labelledby="restore-wall-title">
      ${honorGroups.map(group => `<button type="button" data-group="${group.id}"
        aria-pressed="${group.id === 'all'}">${group.name}</button>`).join('')}
    </div>
    <div class="restore-wall-surface"><div class="restore-wall-grid"></div></div>
  </div>`;
  const surface = section.querySelector('.restore-wall-surface');
  const grid = section.querySelector('.restore-wall-grid');
  const filters = section.querySelector('.restore-wall-filters');
  const light = section.querySelector('.restore-wall-switch');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(any-pointer: coarse), (hover: none)');
  let group = 'all', lit;

  for (const item of honors) {
    const certificate = item.photo?.startsWith('cert-');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'restore-wall-piece';
    button.dataset.honor = item.id;
    button.dataset.shape = certificate && item.id !== 'inheritor' ? 'portrait' : 'wide';
    if (certificate) button.classList.add('is-certificate');
    if (!item.film) button.setAttribute('aria-haspopup', 'dialog');
    button.innerHTML = `<span class="restore-wall-art"><img loading="lazy" decoding="async" alt=""
      src="${item.film ? film.poster : restorePhotoURL(item.photo, true)}">
      ${item.film ? '<span class="restore-wall-play" aria-hidden="true">▶</span>' : ''}</span>
      <span class="restore-wall-tag"><strong>${item.title}</strong><small>${item.kind}</small></span>`;
    grid.append(button);
  }
  const pieces = [...grid.children];

  function setLight(on) {
    lit = on;
    surface.classList.toggle('is-lit', on);
    light.textContent = on ? RESTORE.honorsDark : RESTORE.honorsLight;
  }
  function defaultLight() { setLight(touch.matches || navigator.maxTouchPoints > 0 || reduced.matches); }
  defaultLight();
  light.addEventListener('click', () => setLight(!lit), { signal });
  touch.addEventListener('change', defaultLight, { signal });

  function aim(clientX, clientY) {
    const bounds = surface.getBoundingClientRect();
    const nearby = pieces.filter(piece => !piece.hidden).filter(piece => {
      const rect = piece.querySelector('.restore-wall-art').getBoundingClientRect();
      const dx = Math.max(rect.left - clientX, 0, clientX - rect.right);
      const dy = Math.max(rect.top - clientY, 0, clientY - rect.bottom);
      return dx * dx + dy * dy < 130 * 130;
    });
    surface.style.setProperty('--x', (clientX - bounds.left) + 'px');
    surface.style.setProperty('--y', (clientY - bounds.top) + 'px');
    pieces.forEach(piece => piece.classList.toggle('in-beam', nearby.includes(piece)));
  }
  let beamFrame = 0, pointerX, pointerY;
  surface.addEventListener('pointermove', event => {
    if (lit) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!beamFrame) beamFrame = requestAnimationFrame(() => {
      beamFrame = 0;
      aim(pointerX, pointerY);
    });
  }, { signal });
  grid.addEventListener('focusin', event => {
    const piece = event.target.closest('[data-honor]');
    if (!piece) return;
    cancelAnimationFrame(beamFrame);
    beamFrame = 0;
    const rect = piece.querySelector('.restore-wall-art').getBoundingClientRect();
    aim(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }, { signal });

  const animations = new Set();
  function animate(el, frames, onFinish) {
    const animation = el.animate(frames, { duration: 300, easing: 'cubic-bezier(.2,.7,.2,1)' });
    animations.add(animation);
    animation.onfinish = animation.oncancel = () => {
      animations.delete(animation);
      onFinish?.();
    };
  }
  function stopAnimations() {
    for (const animation of animations) animation.cancel();
    animations.clear();
    surface.querySelectorAll('.restore-wall-ghost').forEach(ghost => ghost.remove());
  }
  reduced.addEventListener('change', () => {
    if (reduced.matches) stopAnimations();
    defaultLight();
  }, { signal });
  function selectGroup(id) {
    if (group === id) return;
    group = id;
    const before = pieces.map(piece => piece.hidden ? null : piece.getBoundingClientRect());
    const bounds = surface.getBoundingClientRect();
    stopAnimations();
    [...filters.children].forEach(button => button.setAttribute('aria-pressed', button.dataset.group === id));
    pieces.forEach((piece, index) => {
      piece.hidden = id !== 'all' && honors[index].group !== id;
    });
    if (reduced.matches) return;
    const after = pieces.map(piece => piece.hidden ? null : piece.getBoundingClientRect());
    const height = surface.getBoundingClientRect().height;
    if (bounds.height !== height) animate(surface, [{ height: bounds.height + 'px' }, { height: height + 'px' }]);
    pieces.forEach((piece, index) => {
      const first = before[index], last = after[index];
      if (first && !last) {
        // Keep a departing frame at its old wall position while its neighbours rehang.
        const ghost = piece.cloneNode(true);
        ghost.removeAttribute('data-honor');
        ghost.classList.add('restore-wall-ghost');
        ghost.hidden = false;
        ghost.inert = true;
        ghost.setAttribute('aria-hidden', 'true');
        Object.assign(ghost.style, { left: first.left - bounds.left + 'px', top: first.top - bounds.top + 'px',
          width: first.width + 'px', height: first.height + 'px' });
        surface.append(ghost);
        animate(ghost, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.9)' }], () => ghost.remove());
      } else if (last) {
        const start = first
          ? { transform: `translate(${first.left - last.left}px, ${first.top - last.top}px)` }
          : { opacity: 0, transform: 'scale(.9)' };
        animate(piece, [start, { opacity: 1, transform: 'none' }]);
      }
    });
  }
  filters.addEventListener('click', event => {
    const button = event.target.closest('[data-group]');
    if (button) selectGroup(button.dataset.group);
  }, { signal });

  const closeup = createLightbox(signal, {
    label: RESTORE.honorsTitle,
    renderItem(item, { dialog, caption, frame }) {
      dialog.classList.add('restore-wall-closeup');
      frame.classList.add('restore-glint');
      caption.querySelector('dl')?.remove();
      const oldPlay = frame.querySelector('button');
      if (oldPlay?.matches(':focus')) dialog.querySelector('.lightbox-nav button').focus({ preventScroll: true });
      oldPlay?.remove();
      const fields = document.createElement('dl');
      for (const [key, label] of Object.entries(RESTORE.labelFields)) {
        if (!item[key]) continue;
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = item[key];
        fields.append(dt, dd);
      }
      caption.querySelector('h2').after(fields);
      if (item.film) {
        const play = document.createElement('button');
        play.type = 'button';
        play.className = 'restore-wall-play';
        play.textContent = '▶';
        play.setAttribute('aria-label', film.title);
        play.onclick = () => { dialog.close(); playFromWall(); };
        frame.append(play);
      }
    }
  });
  grid.addEventListener('click', event => {
    const piece = event.target.closest('[data-honor]');
    if (!piece) return;
    const item = honors.find(entry => entry.id === piece.dataset.honor);
    if (item.film) { playFromWall(); return; }
    const collection = honors.filter(entry => group === 'all' || entry.group === group);
    closeup.open(collection.map(entry => ({ ...entry, note: entry.text,
      src: entry.film ? film.poster : restorePhotoURL(entry.photo) })), item.id);
  }, { signal });
  return () => {
    cancelAnimationFrame(beamFrame);
    stopAnimations();
    closeup.dispose();
  };
}
