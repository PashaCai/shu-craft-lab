import { SITE, STEPS, LACQUER_COLORS, VISIT, QIANGJIN } from '../data/content.js';
import { motifName } from './cabinetStore.js';

const sealUrl = new URL('../../img/seal.svg', import.meta.url);
const colors = new Map(LACQUER_COLORS.map(color => [color.id, color]));
const serif = '"Noto Serif SC","Songti SC","SimSun",serif';
const sans = '"PingFang SC","Microsoft YaHei",sans-serif';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function fittedText(ctx, value, x, y, maxWidth) {
  const chars = Array.from(value);
  while (chars.length && ctx.measureText(chars.join('')).width > maxWidth) chars.pop();
  ctx.fillText(chars.join(''), x, y);
}

export async function saveFinishedImage({ name, recipe, date, motif, image }) {
  const seal = new Image();
  seal.src = sealUrl.href;
  await seal.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = Math.round(canvas.width * image.height / image.width);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17130F';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const margin = 64;
  const baseline = canvas.height - margin;
  ctx.drawImage(seal, margin, baseline - 75, 64, 64);
  ctx.fillStyle = '#F1ECE3';
  ctx.font = '900 46px ' + serif;
  fittedText(ctx, name, margin + 86, baseline - 40, canvas.width * .65);
  ctx.font = '26px ' + sans;
  ctx.fillText([recipe.name, motifName(motif), date].filter(Boolean).join('　·　'), margin + 86, baseline, canvas.width * .78);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('成品图生成失败');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name.replace(/[<>:"/\\|?*]/g, ' ').trim().slice(0, 80) + '.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function printProcessSheet({ name, date, carrier, recipe, motif, image }) {
  const sheet = element('article', null, 'process-sheet');
  const head = element('header');
  const seal = new Image(28, 28);
  seal.src = sealUrl.href;
  seal.alt = '';
  head.append(seal, element('h1', SITE.name + ' · 犀皮漆工艺单'));
  const summary = element('section', null, 'sheet-summary');
  const details = element('div');
  details.append(element('p', '学生姓名　________________'), element('h2', name),
    element('p', date), element('p', carrier.name + ' · ' + carrier.body),
    element('p', recipe.name + ' · ' + (recipe.shell ? '贴螺钿' : '无螺钿')));
  const pattern = motifName(motif);
  if (pattern) {
    const step = STEPS.find(entry => entry.goal.type === 'qiangjin');
    const label = QIANGJIN.sheetLabel ?? step.name + QIANGJIN.guideTitle.replace(/稿$/u, '');
    details.append(element('p', label + '：' + pattern));
  }
  const chips = element('ol', null, 'sheet-colors');
  [recipe.base, ...recipe.layers].forEach((id, i) => {
    const color = colors.get(id);
    const li = element('li');
    const chip = element('span');
    chip.style.backgroundColor = color.hex;
    li.append(chip, document.createTextNode(['底漆','第一道','第二道','第三道'][i] + ' · ' + color.name));
    chips.append(li);
  });
  details.append(chips);
  const photo = new Image();
  photo.alt = name;
  photo.src = image.toDataURL('image/png');
  summary.append(details, photo);
  const table = element('table');
  const row = table.createTHead().insertRow();
  for (const label of ['序号','工序','要点','工作室所需时间','完成']) row.append(element('th', label));
  const steps = table.createTBody();
  for (const step of STEPS) {
    if (step.extra && !motif) continue; // Works saved before gilding have eleven steps.
    const tr = steps.insertRow();
    for (const value of [String(step.n).padStart(2, '0'), step.name, step.text, step.real]) tr.insertCell().textContent = value;
    tr.insertCell().append(element('span', null, 'sheet-box'));
  }
  const safety = element('section', null, 'sheet-safety');
  const list = element('ul');
  for (const text of VISIT.safety) list.append(element('li', text));
  safety.append(element('h2','安全须知'), list);
  sheet.append(head, summary, table, safety);
  document.querySelector('.process-sheet')?.remove();
  document.body.append(sheet);
  try {
    await Promise.all([seal.decode(), photo.decode(), document.fonts.ready]);
    window.addEventListener('afterprint', () => sheet.remove(), { once: true });
    window.print();
  } catch (error) {
    sheet.remove();
    throw error;
  }
}
