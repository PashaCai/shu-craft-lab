import { SITE, RESTORE } from './data/content.js';

const routes = {
  home: () => import('./views/home.js').then(m => m.mountHome),
  history: () => import('./views/history.js').then(m => m.mountHistory),
  material: () => import('./views/material.js').then(m => m.mountMaterial),
  technique: () => import('./views/technique.js').then(m => m.mountTechnique),
  restore: () => import('./views/restore.js').then(m => m.mountRestore),
  studio: () => import('./views/studio.js').then(m => m.mountStudio),
  cabinet: () => import('./views/cabinet.js').then(m => m.mountCabinet),
  visit: () => import('./views/visit.js').then(m => m.mountVisit)
};

const view = document.querySelector('#view');
const nav = document.querySelector('.site-nav');
const leave = document.querySelector('#leave-studio');
const guide = document.querySelector('.guide');
let controller;
let unmount;
let lastRoute;

document.querySelector('#brand-name').textContent = SITE.name;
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
    restore: RESTORE.plaque.steps.map(step => step.verb).join(' → ') + '\n' + RESTORE.honorsLead,
    cabinet: '点展架上的作品查看和转动。切换到「工作室实物」可按技法筛选照片。',
    visit: '点按或悬停在流程板的编号上，查看工序与工作室所需时间。'
  };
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
  const item = SITE.nav.find(route => route.id === location.hash.slice(1)) || SITE.nav[0];
  if (item.id === lastRoute) return;
  lastRoute = item.id;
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
  const inStudio = item.id === 'studio';
  nav.hidden = inStudio;
  leave.hidden = !inStudio;
  document.title = item.label + ' · ' + SITE.name;
  for (const link of nav.children) {
    if (link.hash === '#' + item.id) {
      link.setAttribute('aria-current', 'page');
      nav.scrollLeft = link.offsetLeft - (nav.clientWidth - link.clientWidth) / 2;
    }
    else link.removeAttribute('aria-current');
  }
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
