import { RESTORE } from '../data/content.js';
import { enablePhotoGlint, mountRestoreGallery, photoButton } from '../ui/restore-photo.js';
import { mountRestoreFilm } from '../ui/restore-film.js';
import { mountRestorePlaque } from '../ui/restore-plaque.js';

function opening() {
  return `<section class="restore-hero restore-wrap" aria-labelledby="restore-title">
    <header><p class="restore-kicker">${RESTORE.kicker}</p><h1 id="restore-title">${RESTORE.title}</h1></header>
    <figure data-gallery="hero">${photoButton(RESTORE.heroPhoto, RESTORE.heroCaption, true)}
      <figcaption>${RESTORE.heroCaption}</figcaption></figure>
    <div class="restore-intro"><p>${RESTORE.lead}</p><p>${RESTORE.founder}</p></div>
  </section>`;
}

function sites() {
  return `<section class="restore-sites restore-wrap" aria-labelledby="restore-sites-title">
    <h2 class="restore-heading" id="restore-sites-title">${RESTORE.sitesTitle}</h2>
    <div class="restore-signs">${RESTORE.sites.map((site, i) => `
      <div class="restore-site" style="--column:${i + 1}">
        <button type="button" class="restore-sign" id="sign-${site.id}" data-site="${site.id}"
          aria-label="${site.name} · ${site.place}" aria-expanded="false" aria-controls="site-${site.id}">
          <span class="restore-board"><i aria-hidden="true"></i><i aria-hidden="true"></i>
            <b aria-hidden="true">${[...site.name].map(c => `<span>${c}</span>`).join('')}</b></span>
          <span class="restore-sign-place">${site.place}<span aria-hidden="true"></span></span>
        </button>
        <div id="site-${site.id}" class="restore-site-panel" role="region" aria-labelledby="sign-${site.id}"
          data-gallery="${site.id}" hidden>
          <p>${site.text}</p><div class="restore-site-photos">${site.photos.map(({ photo, caption }) =>
            `<figure>${photoButton(photo, caption)}<figcaption>${caption}</figcaption></figure>`).join('')}</div>
        </div>
      </div>`).join('')}</div>
  </section>`;
}

export function mountRestore(view, signal) {
  const page = document.createElement('article');
  page.className = 'restore-page route-enter';
  page.innerHTML = `${opening()}<section id="restore-film"></section>${sites()}<section id="restore-plaque"></section>`;
  view.append(page);
  const filmSection = page.querySelector('#restore-film');
  const film = mountRestoreFilm(filmSection, signal);
  mountRestorePlaque(page.querySelector('#restore-plaque'), signal);
  mountRestoreGallery(page, signal, RESTORE.kicker);
  enablePhotoGlint(signal);

  page.addEventListener('click', event => {
    const sign = event.target.closest('button[data-site]');
    if (!sign) return;
    const open = sign.getAttribute('aria-expanded') === 'false';
    for (const other of page.querySelectorAll('button[data-site]')) {
      const active = other === sign && open;
      other.setAttribute('aria-expanded', active);
      document.getElementById(other.getAttribute('aria-controls')).hidden = !active;
    }
  }, { signal });

  let frame = 0;
  const masthead = document.querySelector('.masthead');
  function updateHeader() {
    frame = 0;
    const { top, bottom } = filmSection.getBoundingClientRect();
    const header = masthead.getBoundingClientRect();
    const middle = (header.top + header.bottom) / 2;
    document.body.classList.toggle('restore-dark-header', top <= middle && bottom > middle);
  }
  function queueHeader() { if (!frame) frame = requestAnimationFrame(updateHeader); }
  window.addEventListener('scroll', queueHeader, { signal, passive: true });
  window.addEventListener('resize', queueHeader, { signal });
  if (history.state?.playRestoreFilm) {
    const { playRestoreFilm, ...state } = history.state;
    history.replaceState(state, '');
    film.playFromWall();
  }
  updateHeader();
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    document.body.classList.remove('restore-dark-header');
  }, { once: true });
}
