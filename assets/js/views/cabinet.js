import { CARRIERS, FINISH } from '../data/content.js';
import { CabinetStage } from '../core/cabinetStage.js';
import { motifName, readCabinet, removeFromCabinet } from '../ui/cabinetStore.js';
import { printProcessSheet, saveFinishedImage } from '../ui/printSheet.js';
import { mountPhotoWall } from '../ui/photoWall.js';

export function mountCabinet(host, signal) {
  const cabinet = document.createElement('div');
  cabinet.className = 'cabinet route-enter';
  cabinet.innerHTML = `<header class="cabinet-head"><h1>展柜</h1>
    <div class="cabinet-tabs" aria-label="展柜分类">
      <button type="button" data-tab="mine">我的漆器</button>
      <button type="button" data-tab="photos">工作室实物</button>
    </div></header><section class="cabinet-content"></section>`;
  host.append(cabinet);
  const panel = cabinet.querySelector('.cabinet-content');
  const tabs = cabinet.querySelector('.cabinet-tabs');
  let tabEvents, stage, page = 0;

  function switchTab(which) {
    tabEvents?.abort();
    tabEvents = new AbortController();
    stage?.dispose();
    stage = null;
    panel.replaceChildren();
    cabinet.dataset.tab = which;
    document.body.classList.toggle('cabinet-dark', which === 'mine');
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', tab.dataset.tab === which);
    if (which === 'photos') mountPhotoWall(panel, tabEvents.signal);
    else displayCabinet(tabEvents.signal);
  }

  function displayCabinet(tabSignal) {
    panel.innerHTML = `<div class="cabinet-room">
      <div class="cabinet-display"><div class="cabinet-stage"></div><div class="shelf-labels"></div></div>
      <div class="cabinet-aside"><div class="cabinet-empty" hidden><h2>展柜还空着</h2><a href="#studio">去做第一件 →</a></div>
        <div class="cabinet-details" hidden><button class="return-shelves" type="button">‹ 返回展架</button>
          <h2></h2><p class="cabinet-recipe"></p><time></time>
          <div class="cabinet-actions"><button data-action="image">${FINISH.actions.image}</button>
          <button data-action="sheet">${FINISH.actions.sheet}</button><button data-action="remove">移出展柜</button></div>
        </div><p class="cabinet-status" role="status"></p></div>
      <div class="cabinet-pager" hidden><button data-page="-1" aria-label="上一组作品">‹</button><span></span><button data-page="1" aria-label="下一组作品">›</button></div>
    </div>`;
    const room = panel.firstElementChild;
    const empty = room.querySelector('.cabinet-empty');
    const details = room.querySelector('.cabinet-details');
    const status = room.querySelector('.cabinet-status');
    const labels = room.querySelector('.shelf-labels');
    const pager = room.querySelector('.cabinet-pager');
    const canvasHost = room.querySelector('.cabinet-stage');
    let records = [], selected;
    try { stage = new CabinetStage(canvasHost, labels, inspect); }
    catch { status.textContent = '当前浏览器无法使用 WebGL 2。'; }

    function refresh() {
      try { records = readCabinet(); }
      catch { status.textContent = '无法读取本地展柜。'; return; }
      page = Math.max(0, Math.min(page, Math.ceil(records.length / 9) - 1));
      selected = null;
      details.hidden = true;
      empty.hidden = records.length > 0;
      room.dataset.mode = records.length ? 'shelves' : 'empty';
      labels.hidden = false;
      pager.hidden = records.length <= 9;
      pager.querySelector('span').textContent = (page + 1) + ' / ' + Math.ceil(records.length / 9);
      pager.firstElementChild.disabled = page === 0;
      pager.lastElementChild.disabled = 9 * (page + 1) >= records.length;
      if (stage) {
        status.textContent = '';
        void stage.display(records.slice(page * 9, page * 9 + 9), status);
      }
    }
    function inspect(item) {
      selected = item;
      const { name, recipe, date, motif } = item.record;
      room.dataset.mode = 'inspect';
      details.querySelector('h2').textContent = name;
      details.querySelector('.cabinet-recipe').textContent = [recipe.name, motifName(motif)].filter(Boolean).join(' · ');
      details.querySelector('time').textContent = date;
      details.hidden = false;
      pager.hidden = true;
      stage.select(item);
      stage.view.canvas.tabIndex = 0;
      stage.view.canvas.setAttribute('aria-label', '转动作品，可用方向键');
      details.querySelector('button').focus({ preventScroll: true });
    }
    function back() {
      const label = selected.label;
      selected = null;
      room.dataset.mode = 'shelves';
      details.hidden = true;
      stage.select(null);
      stage.view.canvas.removeAttribute('tabindex');
      stage.view.canvas.removeAttribute('aria-label');
      pager.hidden = records.length <= 9;
      label.focus({ preventScroll: true });
    }
    room.querySelector('.return-shelves').addEventListener('click', back);
    room.querySelector('.cabinet-actions').addEventListener('click', async event => {
      const action = event.target.dataset.action;
      if (!action || !selected) return;
      const { record } = selected;
      try {
        if (action === 'remove') {
          removeFromCabinet(record.id);
          refresh();
          (empty.hidden ? tabs.firstElementChild : empty.querySelector('a')).focus({ preventScroll: true });
          return;
        }
        event.target.disabled = true;
        const work = { ...record, carrier: CARRIERS.find(c => c.id === record.carrier), image: stage.capture(action === 'image' ? 2048 : 1200) };
        if (action === 'image') await saveFinishedImage(work);
        else await printProcessSheet(work);
      } catch {
        status.textContent = '操作未完成，请重试。';
      } finally { event.target.disabled = false; }
    });
    pager.addEventListener('click', event => {
      if (!event.target.dataset.page) return;
      page += Number(event.target.dataset.page);
      refresh();
    });
    window.addEventListener('storage', e => {
      if (e.key === null || e.key === 'shuzuo.cabinet.v1') refresh();
    }, { signal: tabSignal });
    refresh();
  }

  tabs.addEventListener('click', event => {
    const which = event.target.dataset.tab;
    if (which && which !== cabinet.dataset.tab) switchTab(which);
  });
  switchTab('mine');
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    tabEvents.abort();
    stage?.dispose();
    document.body.classList.remove('cabinet-dark');
    cabinet.remove();
  }
  signal.addEventListener('abort', dispose, { once: true });
  return dispose;
}
