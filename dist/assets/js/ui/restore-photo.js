import { createLightbox } from './lightbox.js';

export function restorePhotoURL(id, thumb = false) {
  return new URL(`../../restore/${thumb ? 'thumb/' : ''}${id}.jpg`, import.meta.url).href;
}

export function photoButton(photo, caption, glint = false) {
  return `<button type="button" class="photo-thumb${glint ? ' restore-glint' : ''}" data-photo="${photo}"
    aria-haspopup="dialog"><img src="${restorePhotoURL(photo, true)}" alt="${caption}" loading="lazy" decoding="async"></button>`;
}

export function mountRestoreGallery(page, signal, label) {
  const lightbox = createLightbox(signal, { label });
  page.addEventListener('click', event => {
    const photo = event.target.closest('button[data-photo]');
    const gallery = photo?.closest('[data-gallery]');
    if (!gallery) return;
    const items = [...gallery.querySelectorAll('button[data-photo]')].map(button => ({
      id: button.dataset.photo, title: button.querySelector('img').alt,
      src: restorePhotoURL(button.dataset.photo), note: ''
    }));
    lightbox.open(items, photo.dataset.photo);
  }, { signal });
}

export function enablePhotoGlint(signal) {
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
}
