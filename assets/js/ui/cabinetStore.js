import { QIANGJIN } from '../data/content.js';

const key = 'shuzuo.cabinet.v1';
const byteLimit = 150 * 1024;

export function motifName(id) {
  return QIANGJIN.motifs.find(motif => motif.id === id)?.name;
}

function canvas(width, height) {
  const result = document.createElement('canvas');
  result.width = width;
  result.height = height;
  return result;
}

function mapCanvas(texture) {
  const { data, width, height } = texture.image;
  const source = canvas(width, height);
  const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
  source.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
  return source;
}

function encode(source, width, scale, type) {
  const height = Math.round(width * source.height / source.width);
  const sample = canvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  const context = sample.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.translate(0, sample.height);
  context.scale(1, -1);
  context.drawImage(source, 0, 0, sample.width, sample.height);
  if (scale === 1) return sample.toDataURL(type, .85);
  const target = canvas(width, height);
  const out = target.getContext('2d');
  // Preserve discrete PBR values in the compact maps; interpolate colour only.
  out.imageSmoothingEnabled = type === 'image/jpeg';
  out.drawImage(sample, 0, 0, width, height);
  return target.toDataURL(type, .85);
}

export function readCabinet() {
  const records = JSON.parse(localStorage.getItem(key) || '[]');
  if (!Array.isArray(records)) throw new Error('无法读取展柜');
  return records;
}

export function removeFromCabinet(id) {
  localStorage.setItem(key, JSON.stringify(readCabinet().filter(record => record.id !== id)));
}

export function saveToCabinet({ id, name, date, motif, carrier, recipe }, surface) {
  const records = readCabinet();

  const color = mapCanvas(surface.colorTex);
  const orm = mapCanvas(surface.ormTex);
  const extra = mapCanvas(surface.extraTex);
  for (const scale of [1, .75, .5, .375, .25, .125]) {
    const item = {
      id, name, date, motif, carrier: carrier.id, recipe: { ...recipe, layers: [...recipe.layers] },
      colorJpeg: encode(color, 512, scale, 'image/jpeg'),
      ormPng: encode(orm, 256, scale, 'image/png'),
      extraPng: encode(extra, 256, scale, 'image/png')
    };
    if (new Blob([JSON.stringify(item)]).size > byteLimit) continue;
    const index = records.findIndex(entry => entry.id === id);
    if (index === -1) records.push(item);
    else records[index] = item;
    localStorage.setItem(key, JSON.stringify(records));
    return;
  }
  throw new DOMException('展柜满了', 'QuotaExceededError');
}
