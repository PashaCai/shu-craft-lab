import { CABINET, CARRIERS, FINISH, LACQUER_COLORS, STEP_NAV } from '../data/content.js';
import { CabinetStage } from '../core/cabinetStage.js';
import { getPage } from '../core/routes.js';
import { motifName, readCabinet, removeFromCabinet } from '../ui/cabinetStore.js';
import { printProcessSheet, saveFinishedImage } from '../ui/printSheet.js';

export function mountCabinet(host, signal) {
  const cabinet = document.createElement('section');
  cabinet.className = 'cabinet route-enter';
  cabinet.innerHTML = `<div class="cabinet-room" data-mode="shelves">
    <div class="cabinet-stage"></div><div class="shelf-labels"></div>
    <header class="cabinet-head"><h1>${getPage('cabinet').label}</h1><p>${CABINET.pickHint}</p></header>
    <div class="cabinet-empty" hidden><h2>${CABINET.empty}</h2><a href="#make/studio">${CABINET.emptyLink}</a></div>
    <svg class="cabinet-leader" aria-hidden="true"><line/></svg>
    <p class="cabinet-hold-hint">${CABINET.holdHint}</p>
    <aside class="cabinet-details" aria-labelledby="cabinet-work-title" inert>
      <div class="cabinet-details-head">
        <img src="./assets/img/seal.svg" alt="" width="25" height="25">
        <h2 id="cabinet-work-title"></h2>
        <button class="return-shelves" type="button">${CABINET.putBack}</button>
        <p class="cabinet-date">${CABINET.label.date} · <time></time></p>
      </div>
      <dl>
        <div><dt>${CABINET.label.carrier}</dt><dd class="cabinet-carrier"></dd></div>
        <div><dt>${CABINET.label.recipe}</dt><dd><span class="cabinet-recipe"></span>
          <ul class="cabinet-colors"></ul><span class="cabinet-shell"></span></dd></div>
        <div class="cabinet-motif"><dt>${CABINET.label.motif}</dt><dd></dd></div>
        <div><dt>${CABINET.label.process}</dt><dd>${CABINET.process}</dd></div>
      </dl>
      <div class="cabinet-actions">
        <button type="button" data-action="image">${FINISH.actions.image}</button>
        <button type="button" data-action="sheet">${FINISH.actions.sheet}</button>
        <button type="button" data-action="remove">${CABINET.remove}</button>
      </div>
    </aside>
    <div class="cabinet-pager" hidden><button type="button" data-page="-1">‹</button><span></span><button type="button" data-page="1">›</button></div>
    <p class="cabinet-status" role="status"></p>
  </div>`;
  host.append(cabinet);
  document.body.classList.add('cabinet-dark');
  const room = cabinet.querySelector('.cabinet-room');
  const empty = room.querySelector('.cabinet-empty');
  const details = room.querySelector('.cabinet-details');
  const leader = room.querySelector('.cabinet-leader line');
  const holdHint = room.querySelector('.cabinet-hold-hint');
  const pager = room.querySelector('.cabinet-pager');
  const status = room.querySelector('.cabinet-status');
  const labels = room.querySelector('.shelf-labels');
  const remove = details.querySelector('[data-action="remove"]');
  const mobile = matchMedia('(max-width: 760px)');
  let stage, selected, projection, records = [], page = 0, confirmTimer = 0, disposed = false;

  function cancelConfirm() {
    clearTimeout(confirmTimer);
    confirmTimer = 0;
    remove.classList.remove('confirming');
    remove.textContent = CABINET.remove;
  }

  function inspect(item) {
    cancelConfirm();
    selected = item;
    projection = null;
    const { name, carrier, recipe, date, motif } = item.record;
    const body = CARRIERS.find(entry => entry.id === carrier);
    details.querySelector('h2').textContent = name;
    const time = details.querySelector('time');
    time.dateTime = time.textContent = date;
    details.querySelector('.cabinet-carrier').textContent = [body.name, body.body].join(' · ');
    details.querySelector('.cabinet-recipe').textContent = recipe.name;
    const swatches = [recipe.base, ...recipe.layers].map((id, index) => {
      const color = LACQUER_COLORS.find(entry => entry.id === id);
      const swatch = document.createElement('li');
      const chip = document.createElement('i');
      chip.style.backgroundColor = color.hex;
      swatch.append(chip, `${CABINET.layerNames[index]} · ${color.name}`);
      return swatch;
    });
    details.querySelector('.cabinet-colors').replaceChildren(...swatches);
    details.querySelector('.cabinet-shell').textContent = recipe.shell ? CABINET.shell : CABINET.noShell;
    const pattern = motifName(motif);
    details.querySelector('.cabinet-motif').hidden = !pattern;
    details.querySelector('.cabinet-motif dd').textContent = pattern || '';
    details.scrollTop = 0;
    details.inert = false;
    holdHint.classList.remove('used');
    room.dataset.mode = 'inspect';
    pager.hidden = true;
  }

  function putBack() {
    selected = null;
    cancelConfirm();
    details.inert = true;
    room.dataset.mode = 'returning';
  }

  function project(point) {
    projection = point;
    const { x, y, bottom } = point;
    // Both rects include the slide and route-enter transforms, so the line stays attached.
    const box = details.getBoundingClientRect();
    const area = room.getBoundingClientRect();
    leader.setAttribute('x1', x);
    leader.setAttribute('y1', y);
    leader.setAttribute('x2', box.left - area.left);
    leader.setAttribute('y2', box.top - area.top + (mobile.matches ? 0 : Math.min(92, box.height * .25)));
    holdHint.style.setProperty('--work-x', x + 'px');
    holdHint.style.setProperty('--work-bottom', bottom + 'px');
  }

  function realignLeader() {
    if (selected && projection) project(projection);
  }
  details.addEventListener('transitionend', realignLeader);
  const cardSize = new ResizeObserver(realignLeader);
  cardSize.observe(details);

  function report(error) {
    status.textContent = error.message;
  }

  try {
    stage = new CabinetStage(room.querySelector('.cabinet-stage'), labels, {
      onSelect: inspect, onReturn: putBack, onProject: project,
      onRest() {
        room.dataset.mode = 'shelves';
        pager.hidden = records.length <= 9;
      },
      onInteract() { holdHint.classList.add('used'); },
      onLoadError: report
    });
  } catch (error) { report(error); }

  async function refresh(focusWork = false) {
    try { records = readCabinet(); }
    catch (error) { report(error); return; }
    const pages = Math.ceil(records.length / 9);
    page = Math.max(0, Math.min(page, pages - 1));
    const firstIndex = page * 9;
    putBack();
    empty.hidden = records.length > 0;
    room.dataset.mode = records.length ? 'shelves' : 'empty';
    pager.hidden = pages <= 1;
    pager.querySelector('span').textContent = `${page + 1} / ${pages}`;
    for (const button of pager.querySelectorAll('button')) {
      const next = page + Number(button.dataset.page);
      button.disabled = next < 0 || next >= pages;
      button.setAttribute('aria-label', `${next + 1} / ${pages}`);
    }
    if (stage) {
      status.textContent = '';
      await stage.display(records.slice(firstIndex, firstIndex + 9));
    }
    if (focusWork && !signal.aborted && !selected) {
      (empty.hidden ? labels.querySelector('button') : empty.querySelector('a'))?.focus({ preventScroll: true });
    }
  }

  details.querySelector('.return-shelves').addEventListener('click', () => stage.select(null));
  details.querySelector('.cabinet-actions').addEventListener('click', async event => {
    const button = event.target.closest('[data-action]');
    if (!button || !selected) return;
    const { record } = selected;
    const { action } = button.dataset;
    try {
      if (action === 'remove') {
        if (!confirmTimer) {
          button.textContent = STEP_NAV.confirm;
          button.classList.add('confirming');
          confirmTimer = setTimeout(cancelConfirm, 3000);
          return;
        }
        cancelConfirm();
        removeFromCabinet(record.id);
        await refresh(true);
      } else {
        cancelConfirm();
        button.disabled = true;
        const work = { ...record, carrier: CARRIERS.find(c => c.id === record.carrier),
          image: stage.capture(action === 'image' ? 2048 : 1200) };
        if (action === 'image') await saveFinishedImage(work);
        else await printProcessSheet(work);
      }
    } catch (error) { report(error); }
    finally { button.disabled = false; }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && confirmTimer && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      event.stopPropagation();
      cancelConfirm();
    }
  }, { signal, capture: true });
  pager.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (button) { page += Number(button.dataset.page); void refresh(true); }
  });
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === 'shuzuo.cabinet.v1') void refresh();
  }, { signal });
  void refresh();

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(confirmTimer);
    cardSize.disconnect();
    stage?.dispose();
    document.body.classList.remove('cabinet-dark');
    cabinet.remove();
  }
  signal.addEventListener('abort', dispose, { once: true });
  return dispose;
}
