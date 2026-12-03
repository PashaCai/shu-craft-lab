import { RESTORE, SITE } from '../data/content.js';
import { createLightbox } from '../ui/lightbox.js';
import { restorePhotoURL } from '../ui/restore-photo.js';
import { mountRestoreFilm } from '../ui/restore-film.js';
import { mountRestorePlaque } from '../ui/restore-plaque.js';
import { mountRestoreWall } from '../ui/restore-wall.js';

function photoButton(photo, caption, glint = false) {
  return `<button type="button" class="photo-thumb${glint ? ' restore-glint' : ''}" data-photo="${photo}"
    aria-haspopup="dialog"><img src="${restorePhotoURL(photo, true)}" alt="${caption}" loading="lazy" decoding="async"></button>`;
}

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

function workshop() {
  const w = RESTORE.workshop;
  const visit = SITE.nav.find(item => item.id === 'visit');
  return `<section class="restore-workshop restore-wrap" aria-labelledby="restore-workshop-title">
    <h2 id="restore-workshop-title" class="restore-heading">${w.title}</h2>
    <div class="restore-workshop-intro"><figure data-gallery="workshop">${photoButton(w.photo, w.caption)}
      <figcaption>${w.caption}</figcaption></figure><div><p>${w.heritage}</p><p>${w.text}</p></div></div>
    <div class="restore-courses"><h3 id="restore-courses-title">${w.coursesTitle}</h3>
      <table aria-labelledby="restore-courses-title"><tbody>${w.courses.map(course =>
        `<tr><th scope="row">${course.name}</th><td>${course.time}</td><td>${course.text}</td></tr>`).join('')}</tbody></table>
      <p>${w.courseNote}</p></div>
    <h3>${w.worksTitle}</h3><div class="restore-works" data-gallery="works">${w.works.map(work =>
      `<figure>${photoButton(work.photo, work.name)}<figcaption><b>${work.name}</b><p>${work.text}</p></figcaption></figure>`).join('')}</div>
    <div class="restore-campus" data-gallery="campus">${w.campus.map(({ photo, caption }) =>
      `<figure>${photoButton(photo, caption)}<figcaption>${caption}</figcaption></figure>`).join('')}</div>
    <div class="restore-address"><p>${w.address}</p><a href="#visit">${visit.label} →</a></div>
    <footer class="restore-sources">${RESTORE.sources}</footer>
  </section>`;
}

export function mountRestore(view, routeSignal) {
  const events = new AbortController();
  const { signal } = events;
  const page = document.createElement('article');
  page.className = 'restore-page route-enter';
  page.innerHTML = `${opening()}<section id="restore-film"></section>${sites()}
    <section id="restore-plaque"></section><section id="restore-wall"></section>${workshop()}`;
  view.append(page);
  const filmSection = page.querySelector('#restore-film');
  const wallSection = page.querySelector('#restore-wall');
  const film = mountRestoreFilm(filmSection, signal);
  const disposePlaque = mountRestorePlaque(page.querySelector('#restore-plaque'), signal);
  const disposeWall = mountRestoreWall(wallSection, signal, film.playFromWall);
  const lightbox = createLightbox(signal, { label: RESTORE.kicker });

  page.addEventListener('click', event => {
    const sign = event.target.closest('button[data-site]');
    if (sign) {
      const open = sign.getAttribute('aria-expanded') === 'false';
      for (const other of page.querySelectorAll('button[data-site]')) {
        const active = other === sign && open;
        other.setAttribute('aria-expanded', active);
        document.getElementById(other.getAttribute('aria-controls')).hidden = !active;
      }
      return;
    }
    const photo = event.target.closest('button[data-photo]');
    const gallery = photo?.closest('[data-gallery]');
    if (gallery) {
      const items = [...gallery.querySelectorAll('button[data-photo]')].map(button => ({
        id: button.dataset.photo, title: button.querySelector('img').alt,
        src: restorePhotoURL(button.dataset.photo), note: ''
      }));
      lightbox.open(items, photo.dataset.photo);
    }
  }, { signal });

  // The close-up lightbox lives in the top layer, outside the route element.
  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const frame = event.target.closest('.restore-glint');
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    frame.style.setProperty('--glint-x', (100 * (event.clientX - rect.left) / rect.width) + '%');
    frame.classList.add('glint-visible');
  }, { signal, passive: true });
  document.addEventListener('pointerout', event => {
    const frame = event.target.closest('.restore-glint');
    if (frame && !frame.contains(event.relatedTarget)) frame.classList.remove('glint-visible');
  }, { signal });

  // Match the persistent masthead to whichever paper or lacquer section passes under it.
  let frame = 0;
  function updateHeader() {
    frame = 0;
    const dark = [filmSection, wallSection].some(section => {
      const { top, bottom } = section.getBoundingClientRect();
      return top <= 40 && bottom > 40;
    });
    document.body.classList.toggle('restore-dark-header', dark);
  }
  function queueHeader() { if (!frame) frame = requestAnimationFrame(updateHeader); }
  window.addEventListener('scroll', queueHeader, { signal, passive: true });
  window.addEventListener('resize', queueHeader, { signal });
  updateHeader();
  function cleanup() {
    if (signal.aborted) return;
    events.abort();
    cancelAnimationFrame(frame);
    film.cleanup();
    disposePlaque();
    disposeWall();
    lightbox.dispose();
    document.body.classList.remove('restore-dark-header', 'restore-cinema');
    page.remove();
    routeSignal.removeEventListener('abort', cleanup);
  }
  routeSignal.addEventListener('abort', cleanup, { once: true });
  return cleanup;
}
