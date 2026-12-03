import { SITE, RESTORE, CABINET } from './data/content.js';
import { getPage, pages, resolveRoute } from './core/routes.js';

const routes = {
  home: () => import('./views/home.js').then(m => m.mountHome),
  history: () => import('./views/history.js').then(m => m.mountHistory),
  material: () => import('./views/material.js').then(m => m.mountMaterial),
  technique: () => import('./views/technique.js').then(m => m.mountTechnique),
  about: () => import('./views/about.js').then(m => m.mountAbout),
  restore: () => import('./views/restore.js').then(m => m.mountRestore),
  honors: () => import('./views/honors.js').then(m => m.mountHonors),
  studio: () => import('./views/studio.js').then(m => m.mountStudio),
  cabinet: () => import('./views/cabinet.js').then(m => m.mountCabinet),
  visit: () => import('./views/visit.js').then(m => m.mountVisit)
};

const view = document.querySelector('#view');
const nav = document.querySelector('.site-nav');
const sectionNav = document.querySelector('.section-nav');
const footer = document.querySelector('.next-page');
const leave = document.querySelector('#leave-studio');
const guide = document.querySelector('.guide');
let controller;
let unmount;
let lastRoute;
const recentPages = new Map();
const storageKey = section => 'shuzuo.lastPage.' + section;

function lastInSection(section) {
  try { return sessionStorage.getItem(storageKey(section)) ?? recentPages.get(section); }
  catch { return recentPages.get(section); }
}

function updateNavigation(page) {
  const { section } = page;
  const inStudio = page.id === 'studio';
  nav.hidden = inStudio;
  leave.hidden = !inStudio;
  for (const link of nav.children) {
    if (link.hash === '#' + section.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  sectionNav.hidden = !section.pages || inStudio;
  document.body.classList.toggle('has-section-bar', !sectionNav.hidden);
  if (!sectionNav.hidden) {
    if (sectionNav.dataset.section !== section.id) {
      sectionNav.dataset.section = section.id;
      sectionNav.setAttribute('aria-label', section.label);
      const label = document.createElement('small');
      label.textContent = section.label;
      sectionNav.replaceChildren(label);
      for (const child of section.pages) {
        const link = document.createElement('a');
        link.href = getPage(child.id).route;
        link.textContent = child.label;
        sectionNav.append(link);
      }
    }
    for (const link of sectionNav.querySelectorAll('a')) {
      if (link.hash === page.route) {
        link.setAttribute('aria-current', 'page');
        sectionNav.scrollLeft = link.offsetLeft - (sectionNav.clientWidth - link.offsetWidth) / 2;
      } else link.removeAttribute('aria-current');
    }
  }
  footer.hidden = inStudio;
  if (!inStudio) {
    const next = pages[(pages.indexOf(page) + 1) % pages.length];
    footer.firstElementChild.href = next.route;
    footer.querySelector('strong').textContent = next.label + ' →';
  }
}

document.querySelector('#brand-name').textContent = SITE.name;
footer.querySelector('small').textContent = SITE.nextLabel;
for (const item of SITE.nav) {
  const link = document.createElement('a');
  link.href = '#' + item.id;
  link.textContent = item.label;
  nav.append(link);
}

function showGuide() {
  const help = {
    carrier: '点击长台上的器物选胎。',
    recipe: '选择配方，或在「自己配」中更换漆色与螺钿。',
    work: '左键拖动使用工具，拖动空白处或按住空格旋转。右键拖动也可旋转，滚轮缩放。\n触屏单指用工具，双指旋转和缩放。\nT 转台　Z 撤销　Enter 下一道',
    finish: '给作品起名，可存入展柜、保存成品图或打印工艺单。',
    home: SITE.heroHint,
    history: '向下阅读漆史，展台会随年代更换器物。也可点时间轴跳转。',
    material: '在「漆不挑胎」中选一种胎，拖动「髹漆」滑杆看朱漆覆盖瓶身。',
    technique: '点照片看大图，左右方向键换图，Esc 关闭。',
    restore: RESTORE.plaque.steps.map(step => step.verb).join(' → '),
    honors: RESTORE.honorsLead,
    cabinet: CABINET.pickHint + '\n' + CABINET.holdHint,
    visit: '点按或悬停在流程板的编号上，查看工序与工作室所需时间。'
  };
  help.about = help.technique;
  document.querySelector('#guide-content').textContent = lastRoute === 'studio'
    ? help[view.dataset.studioPhase] || help.carrier
    : help[lastRoute];
  guide.showModal();
}
document.querySelector('#guide-button').addEventListener('click', showGuide);
guide.addEventListener('click', event => {
  if (event.target !== guide) return;
  const rect = guide.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) guide.close();
});

async function renderRoute() {
  const item = resolveRoute(location.hash, lastInSection);
  let state = history.state;
  if (item.id === 'studio') {
    const previous = lastRoute === 'studio' ? resolveRoute(leave.hash) : getPage(lastRoute);
    const origin = getPage(state?.studioOrigin) ?? previous ?? getPage('home');
    leave.href = origin.route;
    state = { ...state, studioOrigin: origin.id };
  }
  if (item.route !== location.hash || state?.studioOrigin !== history.state?.studioOrigin) {
    history.replaceState(state, '', item.route);
  }
  if (item.id === lastRoute) return;
  lastRoute = item.id;
  if (item.section.pages) {
    recentPages.set(item.section.id, item.id);
    try { sessionStorage.setItem(storageKey(item.section.id), item.id); }
    catch { /* Keep the current tab usable when browser storage is unavailable. */ }
  }
  guide.close();
  controller?.abort();
  unmount?.();
  unmount = null;
  controller = new AbortController();
  const { signal } = controller;
  view.replaceChildren();
  delete view.dataset.studioPhase;
  document.body.classList.remove('studio-finished');
  document.body.dataset.route = item.id;
  updateNavigation(item);
  document.title = [item.label, item.section.pages && item.section.label, SITE.name].filter(Boolean).join(' · ');
  window.scrollTo(0, 0);
  view.focus({ preventScroll: true });
  const mount = await routes[item.id]();
  if (signal.aborted) return;
  const cleanup = await mount(view, signal);
  if (signal.aborted) cleanup?.();
  else unmount = cleanup;
}
window.addEventListener('hashchange', renderRoute);
renderRoute();
