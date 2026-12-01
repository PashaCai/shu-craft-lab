import { LACQUER_COLORS } from '../data/content.js';

const colors = Object.fromEntries(LACQUER_COLORS.map(c => [c.id, c.hex]));
const bodies = { wood: '#C9A57A', gourd: '#D8C08A', porcelain: '#F2EEE6', jiazhu: '#B8976A' };
const width = 184;
const floor = 117;
const points = Array.from({ length: 93 }, (_, i) => i * 2);
const grooveCenters = [46, 92, 138];

function band(bottom, top, fill, attributes = '') {
  const edge = points.map(x => `${x},${top(x).toFixed(1)}`);
  const base = [...points].reverse().map(x => `${x},${bottom(x).toFixed(1)}`);
  return `<path fill="${fill}" d="M${edge.join(' L')} L${base.join(' L')} Z" ${attributes}/>`;
}

// The cut and the colour strata use the same relative height scale as the object.
export function createCrossSection(carrier, recipe) {
  const element = document.createElement('details');
  element.className = 'cross-section';
  element.open = !matchMedia('(max-width: 760px)').matches;
  element.innerHTML = `<summary>剖面示意</summary><svg viewBox="0 36 ${width} 96" role="img" aria-label="漆层剖面">
    <defs>
      <pattern id="wood-fibre" patternUnits="userSpaceOnUse" width="82" height="13">
        <path d="M-2 11Q14 6 37 8t49-1M-8 4Q16 5 29 3t61 1" fill="none" stroke="var(--ink)" stroke-opacity=".24" stroke-width=".65"/>
      </pattern>
      <pattern id="putty-grit" patternUnits="userSpaceOnUse" width="9" height="7">
        <path d="M1 5l1-.2m2-3 .8.2m1.5 3 .9-.5" stroke="var(--paper-2)" opacity=".6" stroke-width=".7"/>
      </pattern>
      <clipPath id="below-cut"><rect x="0" y="0" width="${width}" height="132"/></clipPath>
      <g id="lacquer-strata"></g>
    </defs>
    <use href="#lacquer-strata" opacity=".2"/>
    <use href="#lacquer-strata" clip-path="url(#below-cut)"/>
    <path class="cut-line" fill="none" stroke="var(--paper)" stroke-width=".9" stroke-dasharray="3 2"/>
    <g class="incisions"></g>
  </svg>`;
  const strata = element.querySelector('#lacquer-strata');
  const clip = element.querySelector('#below-cut rect');
  const cut = element.querySelector('.cut-line');
  const incisions = element.querySelector('.incisions');
  let grooveTops = [], previousGrooves = '';
  let last = '';
  let previousCut = '';
  let baseY = floor - 12;

  function update(step, metrics) {
    const means = metrics.means;
    const dotWeight = Math.min(1, metrics.count / 3);
    const values = ['seal', 'putty', 'sand2', 'base', 'c0', 'c1', 'c2'].map(k => Math.round((means[k] || 0) * 50) / 50);
    const key = [dotWeight, ...values].join('|');
    if (key !== last) {
      last = key;
      const [seal, putty, sand2, base, ...layers] = values;
      const bodyTop = floor - 12;
      const grayTop = x => bodyTop - 8 * putty - putty * (1 - sand2) * (.8 + .8 * Math.sin(x * 3.1));
      baseY = bodyTop - 8 * putty - 4 * base;
      const baseTop = x => grayTop(x) - 4 * base;
      let diagram = band(() => 131, () => bodyTop, bodies[carrier.bodyMat]);
      if (carrier.bodyMat !== 'porcelain') diagram += band(() => 131, () => bodyTop, 'url(#wood-fibre)');
      if (seal) diagram += band(x => bodyTop + 4 + 2 * Math.sin(x * .27), () => bodyTop, 'var(--ink-2)', `opacity="${.78 * seal}"`);
      if (putty) diagram += band(() => bodyTop, grayTop, '#6B625A') + band(() => bodyTop, grayTop, 'url(#putty-grit)');
      if (base) diagram += band(grayTop, baseTop, colors[recipe.base]);
      const bumps = [[22, .42, 11], [67, .79, 16], [108, .25, 9], [151, .92, 19]];
      const profile = x => baseTop(x) - 32 * dotWeight * bumps.reduce((sum, [cx, amplitude, radius]) => {
        return sum + amplitude * Math.exp(-((x - cx) ** 2) / (radius * radius * .7));
      }, 0);
      if (dotWeight) {
        diagram += band(baseTop, profile, colors[recipe.base]);
        if (recipe.shell) {
          for (const x of [20, 69, 148, 153]) {
            const y = profile(x);
            diagram += `<path d="M${x - 2.7} ${y + .9}l2.8 -1.6 3.2 .2-1.6 1.9z" fill="#E9E6DE"/>`;
          }
        }
      }
      let depth = 0;
      for (const [i, amount] of layers.entries()) {
        if (!amount) continue;
        const before = depth;
        depth += .22 * 32 * amount;
        diagram += band(x => profile(x) - before, x => profile(x) - depth, colors[recipe.layers[i]], 'stroke="var(--ink)" stroke-opacity=".38" stroke-width=".4"');
      }
      strata.innerHTML = diagram;
      grooveTops = grooveCenters.map(x => profile(x) - depth);
    }
    const y = step.n >= 10 ? baseY - 32 * (1.66 - metrics.meanR * 1.66 * .95) : 0;
    const cutKey = y.toFixed(1);
    if (cutKey !== previousCut) {
      previousCut = cutKey;
      clip.setAttribute('y', cutKey);
      cut.setAttribute('d', y ? `M0 ${cutKey}h${width}` : '');
    }
    if (step.goal.type === 'qiangjin') {
      const fill = .7 * metrics.fill;
      const grooveKey = [key, cutKey, fill.toFixed(3)].join('|');
      if (grooveKey !== previousGrooves) {
        previousGrooves = grooveKey;
        incisions.innerHTML = grooveCenters.map((x, i) => {
          const top = Math.max(grooveTops[i], y);
          const bottom = top + 5;
          return `<path d="M${x - 3} ${top}h6l-3 5Z" fill="var(--ink)"/>
            <path d="M${x} ${bottom}l${-3 * fill} ${-5 * fill}h${6 * fill}Z" fill="#D4AE5C"/>`;
        }).join('');
      }
    }
  }
  return { element, update };
}
