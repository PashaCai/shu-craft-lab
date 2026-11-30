import { SITE, VISIT } from '../data/content.js';

export function mountTitle(container, route) {
  const page = document.createElement('section');
  page.className = 'title-page route-enter';
  const title = document.createElement('h1');
  title.textContent = route.id === 'visit' ? VISIT.title : route.label;
  if (route.id === 'home') {
    title.className = 'hero-title';
    title.textContent = SITE.heroTitle;
  }
  page.append(title);
  container.append(page);
}
