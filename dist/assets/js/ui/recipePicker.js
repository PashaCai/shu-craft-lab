import { LACQUER_COLORS, RECIPES } from '../data/content.js';
import { makeFinishedTexture } from '../core/surface.js';

const slotNames = ['底漆', '第一道', '第二道', '第三道'];
const colors = new Map(LACQUER_COLORS.map(c => [c.id, c]));
const thumbnails = new Map();
const copyRecipe = recipe => ({ ...recipe, layers: [...recipe.layers] });

function drawMap(canvas, map) {
  const { width, height, color } = map;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(width, height);
  const stride = width * 4;
  for (let y = 0; y < height; y++) {
    const offset = (height - y - 1) * stride;
    pixels.data.set(color.subarray(offset, offset + stride), y * stride);
  }
  canvas.width = width;
  canvas.height = height;
  context.putImageData(pixels, 0, 0);
}

export function recipePicker(host, onConfirm) {
  let recipe = copyRecipe(RECIPES[0]);
  let activeSlot = 0;
  let revision = 0;
  let rendering = false;
  const panel = document.createElement('section');
  panel.className = 'recipe-panel';
  panel.innerHTML = `<div class="recipe-inner">
    <div class="recipe-presets"><h1>配色</h1><div class="preset-list">
      ${RECIPES.map(r => `<button type="button" data-recipe="${r.id}" class="preset-card" aria-pressed="false">
        <canvas aria-hidden="true" width="76" height="76"></canvas><span><strong>${r.name}</strong><small>来自：${r.from}</small></span>
      </button>`).join('')}</div></div>
    <div class="custom-recipe"><h2>自己配</h2>
      <canvas class="recipe-preview" width="320" height="320" role="img" aria-label="犀皮漆配色预览"></canvas>
      <div class="color-controls"><div class="recipe-slots">${slotNames.map((name, i) => `<button type="button" data-slot="${i}">
        <span class="slot-chip"></span><span class="slot-label">${name}</span></button>`).join('')}</div>
      <div class="pigments" role="group" aria-label="漆色">${LACQUER_COLORS.map(c =>
        `<button type="button" data-pigment="${c.id}" style="--pigment:${c.hex}" aria-label="${c.name}" title="${c.name}"></button>`).join('')}</div>
      <label class="shell-switch"><input type="checkbox">贴螺钿</label></div>
      <button type="button" class="studio-primary accept-recipe">就用这套 →</button>
    </div></div>`;
  host.append(panel);
  const readyThumbnails = new Map();
  const cards = [...panel.querySelectorAll('[data-recipe]')];
  const slots = [...panel.querySelectorAll('[data-slot]')];
  const pigmentButtons = [...panel.querySelectorAll('[data-pigment]')];
  const shell = panel.querySelector('.shell-switch input');
  const live = panel.querySelector('.recipe-preview');
  const accept = panel.querySelector('.accept-recipe');

  async function renderPreview() {
    revision++;
    if (rendering) return;
    rendering = true;
    try {
      while (panel.isConnected) {
        const requested = revision;
        const map = await makeFinishedTexture({ carrier: 'tile', recipe: copyRecipe(recipe), seed: 42, size: 320 });
        if (!panel.isConnected) break;
        if (requested === revision) {
          drawMap(live, map);
          break;
        }
      }
    } finally {
      rendering = false;
    }
  }
  function update() {
    const ids = [recipe.base, ...recipe.layers];
    cards.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.recipe === recipe.id)));
    slots.forEach((button, i) => {
      const color = colors.get(ids[i]);
      button.style.setProperty('--pigment', color.hex);
      button.setAttribute('aria-label', slotNames[i] + ' · ' + color.name);
      button.title = slotNames[i] + ' · ' + color.name;
      button.setAttribute('aria-pressed', String(i === activeSlot));
    });
    pigmentButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pigment === ids[activeSlot])));
    shell.checked = recipe.shell;
  }
  function markCustom() {
    const match = RECIPES.find(r => r.base === recipe.base && r.shell === recipe.shell && r.layers.every((id, i) => id === recipe.layers[i]));
    recipe = match ? copyRecipe(match) : { ...recipe, id: 'custom', name: '自己配', from: '' };
    update();
    void renderPreview();
  }
  cards.forEach((card, i) => {
    const r = RECIPES[i];
    if (!thumbnails.has(r.id)) thumbnails.set(r.id, makeFinishedTexture({ carrier: 'tile', recipe: r, seed: 42, size: 84 }));
    thumbnails.get(r.id).then(map => {
      if (!panel.isConnected) return;
      readyThumbnails.set(r.id, map);
      drawMap(card.querySelector('canvas'), map);
    });
    card.onclick = () => {
      recipe = copyRecipe(r);
      const thumbnail = readyThumbnails.get(r.id);
      if (thumbnail) drawMap(live, thumbnail);
      update();
      void renderPreview();
    };
  });
  slots.forEach((b, i) => { b.onclick = () => { activeSlot = i; update(); }; });
  pigmentButtons.forEach(b => {
    b.onclick = () => {
      if (activeSlot === 0) recipe.base = b.dataset.pigment;
      else recipe.layers[activeSlot - 1] = b.dataset.pigment;
      markCustom();
    };
  });
  shell.onchange = () => { recipe.shell = shell.checked; markCustom(); };
  accept.onclick = () => { panel.inert = true; accept.disabled = true; onConfirm(copyRecipe(recipe)); };
  update();
  void renderPreview();
}
