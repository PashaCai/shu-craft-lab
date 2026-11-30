import { TECHNIQUES, CHENGDU, PHOTOS, LACQUER_COLORS, RECIPES, SITE } from '../data/content.js';
import { createLightbox, photoButton } from '../ui/lightbox.js';

function comparison() {
  const board = RECIPES.find(recipe => recipe.id === 'board');
  const pigment = id => LACQUER_COLORS.find(color => color.id === id).hex;
  const layers = board.layers.map(pigment);
  const base = pigment(board.base);
  // Offset each coat along the same two raised daubs, then cut all at one height.
  const curve = 'M1 127 C37 127 43 126 51 114 S62 90 76 90 S98 117 113 123 S141 129 154 118 S169 101 184 101 S204 122 217 125 S242 127 255 127 V200 H1Z';
  const wavy = [base, ...layers].map((color, index) =>
    `<path d="${curve}" fill="${color}" transform="translate(0,${-10 * index})"/>`).reverse().join('');
  const plan = [[76, 36, 24], [184, 25, 14]].map(([x, rx, inner]) => `
    <ellipse cx="${x}" cy="24" rx="${rx}" ry="${rx * .39}" fill="${layers[1]}"/>
    <ellipse cx="${x}" cy="24" rx="${inner}" ry="${inner * .36}" fill="${layers[0]}"/>`).join('');
  return `<section class="tech-compare" aria-labelledby="compare-title">
    <h3 id="compare-title">犀皮与剔犀</h3>
    <div class="compare-pair">
      <figure><figcaption>犀皮 <small>磨显</small></figcaption>
        <svg viewBox="0 0 256 162" role="img" aria-label="犀皮俯视可见色环。剖面中，起伏的色漆层被水平磨开。">
          <defs><clipPath id="compare-ground"><rect x="1" y="99" width="254" height="48"/></clipPath>
          <clipPath id="compare-uncut"><rect x="1" y="53" width="254" height="46"/></clipPath></defs>
          <g class="diagram-strata"><rect x="1" y="6" width="254" height="36" fill="${layers[2]}"/>${plan}</g>
          <g class="diagram-strata" clip-path="url(#compare-uncut)" opacity=".16">${wavy}</g>
          <g class="diagram-strata" clip-path="url(#compare-ground)">${wavy}</g>
          <path class="diagram-cut" d="M1 99H255"/><path class="diagram-base" d="M1 148H255"/>
        </svg>
      </figure>
      <figure><figcaption>剔犀 <small>雕刻</small></figcaption>
        <svg viewBox="0 0 256 162" role="img" aria-label="剔犀的刀口显出色线。剖面中，平行漆层被刻出 V 形刀口。">
          <defs><clipPath id="compare-carved"><path d="M1 94H89L128 134L167 94H255V147H1Z"/></clipPath></defs>
          <g class="diagram-strata"><rect x="1" y="6" width="254" height="36" fill="${layers[2]}"/>
            <rect x="89" y="6" width="78" height="36" fill="${layers[1]}"/>
            <rect x="103" y="6" width="50" height="36" fill="${layers[0]}"/>
            <rect x="116" y="6" width="24" height="36" fill="${base}"/></g>
          <g class="diagram-strata" clip-path="url(#compare-carved)">
            ${[...layers].reverse().concat(base).map((color, i) => `<rect x="1" y="${94 + i * 13}" width="254" height="14" fill="${color}"/>`).join('')}
          </g><path class="diagram-cut" d="M1 94H89L128 134L167 94H255"/><path class="diagram-base" d="M1 148H255"/>
        </svg>
      </figure>
    </div>
    <a class="tech-studio-link" href="#studio">去亲手做 →</a>
  </section>`;
}

export function mountTechnique(view, signal) {
  const page = document.createElement('article');
  page.className = 'technique-page route-enter';
  const lightbox = createLightbox(signal);
  const heading = document.createElement('h1');
  heading.className = 'editorial-sr';
  heading.textContent = SITE.nav.find(item => item.id === 'technique').label;
  page.append(heading);
  for (const technique of TECHNIQUES) {
    const section = document.createElement('section');
    section.className = 'tech-entry';
    section.innerHTML = `<div class="tech-layout">
      <div class="tech-copy"><h2>${technique.name}</h2>
        ${technique.alias ? `<p class="tech-alias">${technique.alias}</p>` : ''}
        <p class="tech-body">${technique.text}</p>
        ${technique.quote ? `<blockquote>${technique.quote}<cite>${technique.quoteSource}</cite></blockquote>` : ''}
        ${technique.note ? `<p class="tech-note">${technique.note}</p>` : ''}
      </div><div class="tech-collage"></div>
    </div>${technique.studio ? comparison() : ''}`;
    const collage = section.querySelector('.tech-collage');
    const photos = technique.photos.map(id => PHOTOS.find(photo => photo.id === id));
    const visible = photos.slice(0, 3);
    collage.dataset.count = visible.length;
    collage.append(...visible.map(photoButton));
    collage.addEventListener('click', event => {
      const button = event.target.closest('[data-photo]');
      if (button) lightbox.open(photos, button.dataset.photo);
    }, { signal });
    page.append(section);
  }
  const chengdu = document.createElement('section');
  chengdu.className = 'tech-chengdu';
  chengdu.innerHTML = `<h2>${CHENGDU.title}</h2><p>${CHENGDU.lead}</p>
    <div class="chengdu-methods">${CHENGDU.items.map(method => `
      <section><h3>${method.name}</h3><p>${method.text}</p></section>`).join('')}</div>
    <p class="chengdu-inheritors">${CHENGDU.inheritors}</p>`;
  page.append(chengdu);
  view.append(page);
  return lightbox.dispose;
}
