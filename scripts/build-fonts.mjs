import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, inflateSync } from 'node:zlib';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
const fonts = path.join(dist, 'assets/fonts');
const stylesheet = path.join(dist, 'assets/css/fonts.css');
const weights = [600, 900];
const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

async function jsFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map(entry => {
    const location = path.join(dir, entry.name);
    if (entry.isDirectory()) return jsFiles(location);
    return entry.isFile() && entry.name.endsWith('.js') ? [location] : [];
  }));
  return files.flat();
}

async function alphabet() {
  const js = path.join(dist, 'assets/js');
  const sources = [path.join(dist, 'index.html'), path.join(js, 'main.js'), path.join(js, 'data/content.js'),
    ...await jsFiles(path.join(js, 'views')), ...await jsFiles(path.join(js, 'ui'))];
  const characters = new Set(Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)));
  const punctuation = '　，。！？、：；（）［］【】《》〈〉「」『』〔〕“”‘’·…—～－｜／％＋';
  for (const char of punctuation) characters.add(char);
  for (const source of sources) {
    for (const char of await readFile(source, 'utf8')) {
      if (char.codePointAt(0) >= 128 && char !== '\uFEFF') characters.add(char);
    }
  }
  return [...characters].sort((a, b) => a.codePointAt(0) - b.codePointAt(0)).join('');
}

// Keep CSS2 text= URLs short enough for HTTP proxies. A face per unicode-range
// lets the browser select the matching shard without requesting every file.
function chunks(text) {
  const result = [];
  let part = '', length = 0;
  for (const char of text) {
    const encodedLength = encodeURIComponent(char).length;
    if (length + encodedLength > 5000) {
      result.push(part);
      part = ''; length = 0;
    }
    part += char;
    length += encodedLength;
  }
  return [...result, part];
}

function unicodeRange(text) {
  const ranges = [];
  for (const char of text) {
    const cp = char.codePointAt(0), last = ranges.at(-1);
    if (last && cp === last[1] + 1) last[1] = cp;
    else ranges.push([cp, cp]);
  }
  const hex = value => value.toString(16).toUpperCase();
  return ranges.map(([a, b]) => a === b ? `U+${hex(a)}` : `U+${hex(a)}-${hex(b)}`).join(', ');
}

// WOFF2 permits a null transform for every table. Compression uses the Brotli
// encoder supplied with Node. Keep GSUB, vhea and vmtx in the unmodified stream.
const knownTags = ('cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT ' +
  'EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT ' +
  'CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just ' +
  'lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill').split(' ').map(tag => tag.replace('_', ' '));

function uintBase128(value) {
  const bytes = [value & 127];
  while ((value = Math.floor(value / 128)) > 0) bytes.unshift(128 | (value & 127));
  return Buffer.from(bytes);
}

function toWoff2(buffer) {
  const signature = buffer.toString('ascii', 0, 4);
  if (signature === 'wOF2') return buffer;
  const isWoff = signature === 'wOFF';
  const flavor = buffer.readUInt32BE(isWoff ? 4 : 0);
  if (![0x10000, 0x4f54544f].includes(flavor)) throw new Error('Unrecognized sfnt flavor');
  const count = buffer.readUInt16BE(isWoff ? 12 : 4);
  const directory = [], payload = [];
  let sfntSize = 12 + count * 16;
  for (let i = 0; i < count; i++) {
    const entry = isWoff ? 44 + i * 20 : 12 + i * 16;
    const tag = buffer.toString('ascii', entry, entry + 4);
    const index = knownTags.indexOf(tag);
    const transform = tag === 'glyf' || tag === 'loca' ? 0xc0 : 0;
    directory.push(Buffer.from([transform | (index < 0 ? 63 : index)]));
    if (index < 0) directory.push(Buffer.from(tag, 'ascii'));
    const length = buffer.readUInt32BE(entry + 12);
    const offset = buffer.readUInt32BE(entry + (isWoff ? 4 : 8));
    const packed = isWoff ? buffer.readUInt32BE(entry + 8) : length;
    const bytes = buffer.subarray(offset, offset + packed);
    const data = packed < length ? inflateSync(bytes) : bytes;
    if (data.length !== length) throw new Error(`Truncated font table ${tag}`);
    directory.push(uintBase128(length));
    payload.push(data);
    sfntSize += Math.ceil(length / 4) * 4;
  }
  const compressed = brotliCompressSync(Buffer.concat(payload), { params: {
    [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
    [constants.BROTLI_PARAM_QUALITY]: 9
  } });
  const tables = Buffer.concat(directory), header = Buffer.alloc(48);
  const length = header.length + tables.length + compressed.length;
  // The Brotli block ends on a four-byte file boundary, even without metadata.
  const padding = Buffer.alloc((4 - length % 4) % 4);
  header.write('wOF2');
  header.writeUInt32BE(flavor, 4);
  header.writeUInt32BE(length + padding.length, 8);
  header.writeUInt16BE(count, 12);
  header.writeUInt32BE(sfntSize, 16);
  header.writeUInt32BE(compressed.length, 20);
  header.writeUInt16BE(1, 24);
  return Buffer.concat([header, tables, compressed, padding]);
}

async function response(url) {
  const result = await fetch(url, { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(20000) });
  if (!result.ok) throw new Error(`HTTP ${result.status} from ${new URL(url).hostname}`);
  return result;
}

async function google(text) {
  const faces = [];
  for (const [i, part] of chunks(text).entries()) {
    const query = new URL('https://fonts.googleapis.com/css2');
    query.searchParams.set('family', 'Noto Serif SC:wght@600;900');
    query.searchParams.set('text', part);
    const css = await (await response(query)).text();
    const rules = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map(match => match[1]);
    const downloaded = new Map();
    for (const weight of weights) {
      const rule = rules.find(block => {
        const span = block.match(/font-weight:\s*([\d ]+)/)?.[1].trim().split(/\s+/).map(Number);
        return span && weight >= span[0] && weight <= span.at(-1);
      });
      const url = rule?.match(/url\(\s*['"]?([^)'"]+)/)?.[1];
      if (!url) throw new Error(`No Google Fonts source for weight ${weight}`);
      if (!downloaded.has(url)) downloaded.set(url, toWoff2(Buffer.from(await (await response(url)).arrayBuffer())));
      faces.push({ name: `noto-serif-sc-${weight}-${i + 1}.woff2`, weight, data: downloaded.get(url), range: unicodeRange(part) });
    }
  }
  return faces;
}

async function local(text) {
  const font = process.env.NOTO_SERIF_SC || 'C:/Windows/Fonts/NotoSerifSC-VF.ttf';
  const library = process.env.HARFBUZZ_SUBSET_LIB || 'C:/Program Files/Git/ucrt64/bin/libHarfBuzzSharp.dll';
  const python = process.env.FONT_PYTHON || path.join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe');
  if (!existsSync(font) || !existsSync(library) || !existsSync(python)) {
    throw new Error('Offline font tools are unavailable. Set NOTO_SERIF_SC, HARFBUZZ_SUBSET_LIB and FONT_PYTHON, or rebuild with access to Google Fonts.');
  }
  const temp = await mkdtemp(path.join(tmpdir(), 'shu-font-'));
  try {
    const input = path.join(temp, 'characters.txt');
    await writeFile(input, text);
    const run = spawnSync(python, [path.join(root, 'scripts/subset-font.py'), library, font, input, temp], { encoding: 'utf8' });
    if (run.error || run.status !== 0) throw run.error || new Error(run.stderr || 'Font subsetting failed');
    return await Promise.all(weights.map(async weight => ({
      name: `noto-serif-sc-${weight}.woff2`, weight, data: toWoff2(await readFile(path.join(temp, `${weight}.ttf`)))
    })));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

const text = await alphabet();
let faces;
if (process.argv.includes('--offline')) {
  faces = await local(text);
  console.log('Offline Noto Serif SC subsets');
} else {
  try {
    faces = await google(text);
    console.log('Google Fonts CSS2 subsets');
  } catch (error) {
    console.warn(`Google Fonts: ${error.cause?.code || error.message}. Using local Noto Serif SC.`);
    faces = await local(text);
  }
}
await mkdir(fonts, { recursive: true });
for (const face of faces) {
  await writeFile(path.join(fonts, face.name + '.tmp'), face.data);
  await rename(path.join(fonts, face.name + '.tmp'), path.join(fonts, face.name));
}
const css = faces.map(face => `@font-face {
  font-family: "Noto Serif SC";
  font-style: normal;
  font-weight: ${face.weight};
  font-display: swap;
  src: url("../fonts/${face.name}") format("woff2");${face.range ? '\n  unicode-range: ' + face.range + ';' : ''}
}\n`).join('\n');
await writeFile(stylesheet + '.tmp', css);
await rename(stylesheet + '.tmp', stylesheet);
for (const old of await readdir(fonts)) {
  if (/^noto-serif-sc-(600|900)(-\d+)?\.woff2$/.test(old) && !faces.some(face => face.name === old)) await rm(path.join(fonts, old));
}
console.log(`${[...text].length} characters, ${faces.length} local WOFF2 files, ${faces.reduce((n, f) => n + f.data.length, 0)} bytes.`);
