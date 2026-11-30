const toolNames = {
  'sandpaper-coarse': '粗砂纸', 'sandpaper-wet': '水砂纸', brush: '漆刷',
  spatula: '刮刀', tweezers: '镊子', polish: '抛光布'
};
const metricLabels = { coverage: '覆盖率', count: '漆点', reveal: '显纹度', polish: '光泽度' };

export function createDock(step, brush, actions) {
  const dock = document.createElement('section');
  dock.className = 'tool-dock';
  dock.setAttribute('aria-label', '工具条');
  dock.innerHTML = `
    <span class="tool-name" title="${step.verb}"><img alt="" src="./assets/img/cursors/${step.tool}.svg">${toolNames[step.tool]}</span>
    <label class="brush-range">笔触大小 <input type="range" min="0" max="100" value="${Math.round(brush * 100)}"></label>
    <button type="button" class="turn" aria-pressed="false" title="转台 (T)">转台 ⟳</button>
    <button type="button" class="undo" title="撤销 (Z)">撤销</button>
    <button type="button" class="demo">示范一下</button>
    <div class="goal" role="progressbar" aria-label="${metricLabels[step.goal.type]}" aria-valuemin="0" aria-valuemax="100">
      <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle class="goal-ink" cx="20" cy="20" r="17" pathLength="100"/></svg>
      <span class="goal-value"></span>
    </div>
    <button type="button" class="studio-primary next-step" disabled>下一道 →</button>
    <span class="goal-remaining"></span>`;
  const turn = dock.querySelector('.turn');
  const undo = dock.querySelector('.undo');
  const demo = dock.querySelector('.demo');
  const next = dock.querySelector('.next-step');
  const slider = dock.querySelector('input');
  const goal = dock.querySelector('.goal');
  const number = dock.querySelector('.goal-value');
  const remaining = dock.querySelector('.goal-remaining');
  const ring = dock.querySelector('.goal-ink');
  turn.onclick = actions.toggle;
  undo.onclick = actions.undo;
  demo.onclick = actions.demo;
  next.onclick = actions.next;
  slider.oninput = () => actions.brush(Number(slider.value) / 100);
  let previous = '';
  return {
    element: dock,
    update(metrics, { turning, locked, demonstrating, canUndo }) {
      const { value, progress, done, burn } = metrics;
      const percent = Math.min(100, Math.floor(progress * 100));
      const count = step.goal.type === 'count';
      const gap = Math.max(0, step.goal.min - value);
      const warning = step.goal.maxBurn != null && burn > step.goal.maxBurn;
      const remainder = warning ? '磨穿了——可以撤销上一笔' : count ? `还差 ${Math.ceil(gap)} 个漆点` : `还差 ${Math.ceil(gap * 100)}%`;
      const key = [percent, count ? value : '', done, remainder, turning, locked, demonstrating, canUndo].join('|');
      if (key === previous) return;
      previous = key;
      turn.setAttribute('aria-pressed', String(turning));
      demo.textContent = demonstrating ? '示范中' : '示范一下';
      turn.disabled = slider.disabled = demo.disabled = locked;
      undo.disabled = locked || !canUndo;
      next.disabled = locked || !done;
      goal.setAttribute('aria-valuenow', percent);
      goal.setAttribute('aria-valuetext', count ? `${value} / ${step.goal.min} 个漆点` : `${metricLabels[step.goal.type]} ${Math.round(value * 100)}%`);
      number.textContent = count ? value : `${percent}%`;
      ring.style.strokeDashoffset = 100 - percent;
      goal.classList.toggle('goal-met', done);
      remaining.textContent = done ? '' : remainder;
    }
  };
}
