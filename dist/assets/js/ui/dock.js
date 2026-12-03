import { FINISH, QIANGJIN, STEPS, STEP_NAV } from '../data/content.js';

const toolNames = {
  'sandpaper-coarse': '粗砂纸', 'sandpaper-wet': '水砂纸', brush: '漆刷',
  spatula: '刮刀', tweezers: '镊子', polish: '抛光布'
};
const metricLabels = { coverage: '覆盖率', count: '漆点', reveal: '显纹度', polish: '光泽度' };

export function createDock(step, brush, actions) {
  const dock = document.createElement('section');
  dock.className = 'tool-dock';
  dock.setAttribute('aria-label', '工具条');
  const tools = step.tools
    ? `<div class="tool-switch" role="group" aria-label="${step.verb}">${step.tools.map(id =>
      `<button type="button" data-tool="${id}" aria-pressed="${id === step.tool}"><img alt="" src="./assets/img/cursors/${id}.svg">${QIANGJIN.tools[id]}</button>`).join('')}</div>`
    : `<span class="tool-name" title="${step.verb}"><img alt="" src="./assets/img/cursors/${step.tool}.svg">${toolNames[step.tool]}</span>`;
  dock.innerHTML = `
    ${tools}
    <label class="brush-range"><span>笔触大小</span><input type="range" min="0" max="100" value="${Math.round(brush * 100)}"></label>
    <button type="button" class="turn" aria-pressed="false" title="转台 (T)">转台 ⟳</button>
    <button type="button" class="undo" title="撤销 (Z)">撤销</button>
    <button type="button" class="reset-step" title="${STEP_NAV.resetTitle}" aria-label="${STEP_NAV.reset}"><span class="label-full">${STEP_NAV.reset}</span><span class="label-short" aria-hidden="true">${STEP_NAV.resetShort}</span></button>
    <button type="button" class="demo">示范一下</button>
    ${step.tools ? '<div class="tool-metric"><span class="tool-metric-label"></span>' : ''}
    <div class="goal" role="progressbar" aria-valuemin="0" aria-valuemax="100">
      <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle class="goal-ink" cx="20" cy="20" r="17" pathLength="100"/></svg>
      <span class="goal-value"></span>
    </div>${step.tools ? '</div>' : ''}
    <button type="button" class="prev-step" title="${STEP_NAV.prevTitle}" aria-label="${step.n === 1 ? STEP_NAV.prevFirst : STEP_NAV.prev}"><span class="label-full">${step.n === 1 ? STEP_NAV.prevFirst : STEP_NAV.prev}</span><span class="label-short" aria-hidden="true">${STEP_NAV.prevShort}</span></button>
    <button type="button" class="studio-primary next-step" disabled>${step.n === STEPS.length ? FINISH.title + ' →' : '下一道 →'}</button>
    <span class="goal-remaining"></span>`;
  const turn = dock.querySelector('.turn');
  const undo = dock.querySelector('.undo');
  const demo = dock.querySelector('.demo');
  const next = dock.querySelector('.next-step');
  const slider = dock.querySelector('input');
  const goal = dock.querySelector('.goal');
  const number = dock.querySelector('.goal-value');
  const toolMetric = dock.querySelector('.tool-metric-label');
  const remaining = dock.querySelector('.goal-remaining');
  const ring = dock.querySelector('.goal-ink');
  const brushLabel = dock.querySelector('.brush-range span');
  const brushSize = brushLabel.textContent;
  const toolButtons = dock.querySelectorAll('[data-tool]');
  for (const button of toolButtons) button.onclick = () => actions.selectTool(button.dataset.tool);
  turn.onclick = actions.toggle;
  undo.onclick = actions.undo;
  demo.onclick = actions.demo;
  next.onclick = actions.next;
  slider.oninput = () => actions.brush(Number(slider.value) / 100);
  const prev = dock.querySelector('.prev-step');
  const reset = dock.querySelector('.reset-step');
  // Throwing away a step's work takes a second click within three seconds.
  let changed = false, confirming = null, timer = 0;
  function cancelConfirm() {
    clearTimeout(timer);
    if (!confirming) return;
    confirming.button.innerHTML = confirming.html;
    confirming.button.classList.remove('confirming');
    confirming = null;
  }
  function guarded(button, run) {
    button.onclick = () => {
      if (!changed) { cancelConfirm(); return run(); }
      if (confirming?.button === button) { cancelConfirm(); return run(); }
      cancelConfirm();
      confirming = { button, html: button.innerHTML };
      button.textContent = STEP_NAV.confirm;
      button.classList.add('confirming');
      timer = setTimeout(cancelConfirm, 3000);
    };
  }
  guarded(prev, actions.prev);
  guarded(reset, actions.reset);
  let previous = '';
  return {
    element: dock,
    cancelConfirm,
    update(metrics, { tool, turning, locked, demonstrating, canUndo, changed: dirty = false }) {
      changed = dirty;
      if (locked || (!changed && confirming)) cancelConfirm();
      prev.disabled = locked;
      reset.disabled = locked || !changed;
      const { value, progress, done, burn } = metrics;
      const percent = Math.min(100, Math.floor(progress * 100));
      const count = step.goal.type === 'count';
      const gap = Math.max(0, step.goal.min - value);
      const warning = step.goal.maxBurn != null && burn > step.goal.maxBurn;
      const qiangjin = step.goal.type === 'qiangjin';
      const label = qiangjin ? QIANGJIN.metrics[tool] : metricLabels[step.goal.type];
      let remainder = warning ? '磨穿了——可以撤销上一笔' : count ? `还差 ${Math.ceil(gap)} 个漆点` : `还差 ${Math.ceil(gap * 100)}%`;
      if (qiangjin) {
        // Both gaps are shares of the goal, the same scale as the ring.
        if (metrics.incised < step.goal.min) {
          remainder = QIANGJIN.remaining.needle(Math.ceil((1 - metrics.incised / step.goal.min) * 100));
        } else if (tool === 'needle' && metrics.fill === 0) remainder = QIANGJIN.remaining.switch;
        else remainder = QIANGJIN.remaining.gild(Math.max(0, Math.ceil((1 - metrics.fill / step.goal.fill) * 100)));
      }
      const reading = qiangjin ? Math.round(value * 1000) / 10 : Math.round(value * 100);
      const key = [percent, count ? value : reading, tool, done, remainder, turning, locked, demonstrating, canUndo].join('|');
      if (key === previous) return;
      previous = key;
      turn.setAttribute('aria-pressed', String(turning));
      demo.textContent = demonstrating ? '示范中' : '示范一下';
      turn.disabled = slider.disabled = demo.disabled = locked;
      for (const button of toolButtons) {
        button.disabled = locked;
        button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
      }
      brushLabel.textContent = tool === 'needle' ? (QIANGJIN.lineWidth ?? brushSize) : brushSize;
      undo.disabled = locked || !canUndo;
      next.disabled = locked || !done;
      goal.setAttribute('aria-valuenow', percent);
      goal.setAttribute('aria-label', label);
      goal.title = label;
      if (toolMetric) toolMetric.textContent = label;
      goal.setAttribute('aria-valuetext', count ? `${value} / ${step.goal.min} 个漆点` : `${label} ${reading}%`);
      number.textContent = count ? value : `${percent}%`;
      ring.style.strokeDashoffset = 100 - percent;
      goal.classList.toggle('goal-met', done);
      remaining.textContent = done ? '' : remainder;
    }
  };
}
