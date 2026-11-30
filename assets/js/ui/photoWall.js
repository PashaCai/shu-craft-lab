import { PHOTOS } from '../data/content.js';
import { createLightbox, photoButton } from './lightbox.js';

const filters = [
  ['all', '全部'], ['xipi', '犀皮漆'], ['tihong', '剔红'], ['miaojin', '描金'],
  ['sajin', '洒金'], ['danke', '蛋壳镶嵌'], ['ciTai', '瓷胎'], ['jili', '肌理'],
  ['gourd', '葫芦'], ['tiles', '色板'], ['process', '流程']
];

export function mountPhotoWall(host, signal) {
  const lightbox = createLightbox(signal);
  const section = document.createElement('section');
  section.className = 'photo-wall';
  section.setAttribute('aria-label', '工作室实物');
  section.innerHTML = `<div class="wall-filters" role="group" aria-label="筛选工作室实物">
      ${filters.map(([id, label]) => `<button type="button" data-tag="${id}">${label}</button>`).join('')}
    </div><div class="wall-masonry"></div>`;
  const chips = section.querySelector('.wall-filters');
  const gallery = section.querySelector('.wall-masonry');
  let collection;
  function filter(tag) {
    for (const chip of chips.children) chip.setAttribute('aria-pressed', chip.dataset.tag === tag);
    collection = PHOTOS.filter(photo => tag === 'all' || photo.tags.includes(tag));
    gallery.replaceChildren(...collection.map(photo => {
      const figure = document.createElement('figure');
      const caption = document.createElement('figcaption');
      caption.innerHTML = `<b>${photo.title}</b>${photo.note ? `<span>${photo.note}</span>` : ''}`;
      figure.append(photoButton(photo), caption);
      return figure;
    }));
  }
  chips.addEventListener('click', event => {
    const chip = event.target.closest('button');
    if (chip) filter(chip.dataset.tag);
  }, { signal });
  gallery.addEventListener('click', event => {
    const button = event.target.closest('[data-photo]');
    if (button) lightbox.open(collection, button.dataset.photo);
  }, { signal });
  filter('all');
  host.append(section);
  return () => {
    lightbox.dispose();
    section.remove();
  };
}
