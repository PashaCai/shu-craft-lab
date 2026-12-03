import { SITE } from '../data/content.js';

export const pages = SITE.nav.flatMap(section => (section.pages ?? [section]).map(page => ({
  id: page.id, label: page.label, section,
  route: section.pages ? `#${section.id}/${page.id}` : '#' + section.id
})));

export const getPage = id => pages.find(page => page.id === id);

export function resolveRoute(hash, lastInSection = () => null) {
  const id = hash.slice(1);
  const canonical = Object.hasOwn(SITE.legacyRoutes, id) ? '#' + SITE.legacyRoutes[id] : hash;
  const page = pages.find(item => item.route === canonical);
  if (page) return page;
  const section = SITE.nav.find(item => item.id === id && item.pages);
  if (!section) return getPage('home');
  const remembered = getPage(lastInSection(id));
  return remembered?.section === section ? remembered : getPage(section.pages[0].id);
}
