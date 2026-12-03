import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { checkSurface, checkCheckpoints } from './check-surface.mjs';
import { mountVisit } from '../dist/assets/js/views/visit.js';
import { modelFiles } from '../dist/assets/js/core/modelInventory.js';
import { SITE, HISTORY, MATERIAL, TECHNIQUES, CHENGDU, VISIT, CARRIERS, RECIPES, STEPS, LACQUER_COLORS, PHOTOS, RESTORE } from '../dist/assets/js/data/content.js';
import { bodyRoughness, sampleBody } from '../dist/assets/js/core/bodyTextures.js';

// Parse browser ES modules without evaluating browser globals or requiring a build.
if (!vm.SourceTextModule) {
  const result = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning',
    '--experimental-vm-modules', fileURLToPath(import.meta.url)], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

const project = fileURLToPath(new URL('../', import.meta.url));
const root = path.resolve(project, 'dist');
function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const relative = file => path.relative(root, file).split(path.sep).join('/');
const files = new Set(walk(root).map(relative));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const imports = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
const modules = new Map();
const visited = new Set();
let references = 0;

function resource(from, ref, { module = false, dir = false } = {}) {
  if (!ref || ref.startsWith('#') || ref.startsWith('data:')) return;
  assert.ok(!/^(?:[a-z]+:|\/)/i.test(ref), `Non-local resource in ${from}: ${ref}`);
  const refPath = decodeURIComponent(ref.split(/[?#]/)[0]);
  if (!refPath) return;
  let target;
  if (module && !refPath.startsWith('.')) {
    const prefix = Object.keys(imports).find(key => key.endsWith('/') && refPath.startsWith(key));
    const mapped = imports[refPath] || (prefix && imports[prefix] + refPath.slice(prefix.length));
    assert.ok(mapped, `Unknown module in ${from}: ${ref}`);
    target = path.posix.normalize(mapped);
  } else {
    target = path.posix.join(path.posix.dirname(from), refPath);
  }
  const found = dir ? [...files].some(file => file.startsWith(target)) : files.has(target);
  assert.ok(found, `Missing resource or wrong filename case in ${from}: ${ref} (${target})`);
  references++;
  return target;
}

for (const ref of Object.values(imports)) resource('index.html', ref, { dir: ref.endsWith('/') });
for (const file of files) {
  if (!/\.(?:js|mjs|css|html)$/.test(file)) continue;
  const source = read(file);
  if (/\.m?js$/.test(file)) {
    modules.set(file, new vm.SourceTextModule(source, { identifier: file }));
  } else if (file.endsWith('.css')) {
    for (const match of source.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/gi)) {
      resource(file, match[1] ?? match[2] ?? match[3]);
    }
    for (const [,ref] of source.matchAll(/@import\s+["']([^"']+)["']/g)) resource(file, ref);
  } else {
    for (const [,ref] of source.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) resource(file, ref);
  }
}

// The vendored distribution includes optional addons for other Three builds.
// Check every parsed first-party module and the entire vendor graph it uses.
function verifyModule(file) {
  if (visited.has(file)) return;
  visited.add(file);
  const parsed = modules.get(file);
  assert.ok(parsed, `Expected JavaScript module: ${file}`);
  const requests = parsed.moduleRequests?.map(request => request.specifier) ?? parsed.dependencySpecifiers;
  for (const request of requests) verifyModule(resource(file, request, { module: true }));
  if (file.startsWith('assets/vendor/')) return;
  const source = read(file);
  for (const [,ref] of source.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    // Markup produced by a view is resolved relative to index.html.
    if (ref.includes('${step.tool}')) {
      for (const tool of new Set(STEPS.map(step => step.tool))) {
        resource('index.html', ref.replace('${step.tool}', tool));
      }
    } else if (!ref.includes('${')) resource('index.html', ref);
  }
  for (const [,ref] of source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    verifyModule(resource(file, ref, { module: true }));
  }
  for (const [,ref] of source.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g)) {
    const target = resource(file, ref);
    if (modules.has(target)) verifyModule(target);
  }
}
for (const file of modules.keys()) if (!file.startsWith('assets/vendor/')) verifyModule(file);

for (const script of walk(path.join(project,'scripts')).filter(file => file.endsWith('.mjs'))) {
  new vm.SourceTextModule(fs.readFileSync(script, 'utf8'), { identifier: pathToFileURL(script).href });
}
for (const name of ['renderer','carriers','bodyTextures','surface','guide','xipi','finishWorker']) {
  assert.ok(modules.has('assets/js/core/' + name + '.js'), 'Missing core module ' + name);
}
for (const src of ['main.js','data/motifs.js','views/studio.js','ui/printSheet.js','ui/crossSection.js','ui/curing.js','ui/dock.js']) {
  assert.ok(modules.has('assets/js/' + src), 'Missing module ' + src);
}
for (const [items, expected] of [[SITE.nav,8],[CARRIERS,8],[RECIPES,6],[STEPS,12],
  [HISTORY,10],[MATERIAL.bodies,8],[TECHNIQUES,8],[PHOTOS,30]]) {
  assert.equal(items.length, expected);
  assert.equal(new Set(items.map(item => item.id)).size, expected);
}
// Link the actual browser graph. A misspelled named export is valid syntax,
// but otherwise prevents the whole view from mounting at runtime.
const routeImports = SITE.nav.map(({ id }) => {
  const file = './views/' + id + '.js';
  assert.ok(read('assets/js/main.js').includes("import('" + file + "')"), 'Unregistered route ' + id);
  return 'import { mount' + id[0].toUpperCase() + id.slice(1) + " } from '" + file + "'";
});
const routeEntry = new vm.SourceTextModule(routeImports.join('\n'), { identifier: 'assets/js/route-check.js' });
await routeEntry.link((request, parent) => modules.get(resource(parent.identifier, request, { module: true })));

const colorIds = new Set(LACQUER_COLORS.map(color => color.id));
const namedMaterials = { bow: ['lacquer'], earcup: ['inner','outer'], fragment: ['core','paint'], yuanbao: ['lacquer'] };
for (const filename of modelFiles) {
  const file = resource('index.html', 'assets/models/' + filename);
  const glb = fs.readFileSync(path.join(root, file));
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(8), glb.length, file);
  const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  assert.deepEqual(json.materials.map(m => m.name).sort(), namedMaterials[path.parse(filename).name], file);
}
for (const recipe of RECIPES) {
  assert.equal(recipe.layers.length, 3);
  assert.ok([recipe.base, ...recipe.layers].every(id => colorIds.has(id)));
}
STEPS.forEach((step, index) => {
  assert.equal(step.n, index + 1);
  for (const tool of step.tools ?? [step.tool]) resource('index.html', 'assets/img/cursors/' + tool + '.svg');
});
assert.deepEqual(STEPS.at(-1).tools, ['needle', 'gild']);
for (const photo of PHOTOS) {
  resource('index.html', 'assets/photos/' + photo.id + '.jpg');
  resource('index.html', 'assets/photos/thumb/' + photo.id + '.jpg');
}
const photoIds = new Set(PHOTOS.map(photo => photo.id));
const restorePhotos = new Set([RESTORE.heroPhoto, RESTORE.workshop.photo,
  ...RESTORE.sites.flatMap(site => site.photos.map(item => item.photo)),
  ...RESTORE.honors.filter(item => !item.film).map(item => item.photo),
  ...RESTORE.workshop.works.map(item => item.photo), ...RESTORE.workshop.campus.map(item => item.photo)]);
for (const id of restorePhotos) {
  resource('index.html', 'assets/restore/' + id + '.jpg');
  resource('index.html', 'assets/restore/thumb/' + id + '.jpg');
}
for (const ref of [RESTORE.film.src, RESTORE.film.poster, RESTORE.film.scrub.src]) resource('index.html', ref);
for (const technique of TECHNIQUES) {
  for (const id of technique.photos) assert.ok(photoIds.has(id), 'Unknown gallery photo ' + id);
}
assert.equal(CHENGDU.items.length, 5);
assert.equal(VISIT.compare.length, 4);
// Count the buttons actually emitted by the view, using its normal mount path.
const figure = { querySelectorAll: () => [], addEventListener() {} };
const article = { querySelector: () => figure };
globalThis.document = { createElement: () => article, addEventListener() {} };
try {
  mountVisit({ append() {} }, new AbortController().signal);
  const points = [...article.innerHTML.matchAll(/<button\b[^>]*class="board-point"[^>]*>\s*(\d+)<\/button>/g)];
  assert.equal(points.length, 11);
  assert.deepEqual(points.map(match => Number(match[1])), STEPS.filter(step => !step.extra).map(step => step.n));
  assert.ok(article.innerHTML.includes(VISIT.boardNote));
} finally {
  delete globalThis.document;
}
for (const body of MATERIAL.bodies) {
  assert.ok(bodyRoughness[body.id] > 0, 'Missing body ' + body.id);
  assert.ok(sampleBody(body.id, .2, .3, .4, []).every(v => Number.isInteger(v) && v >= 0 && v <= 255));
}
const faces = read('assets/css/fonts.css').match(/@font-face\s*\{[^}]+\}/g) || [];
for (const weight of [600, 900]) {
  const matching = faces.filter(face => new RegExp('font-weight:\\s*' + weight + '\\s*[;}]').test(face));
  assert.ok(matching.length, 'Missing local Noto Serif SC weight ' + weight);
  for (const face of matching) {
    assert.match(face, /font-display:\s*swap/);
    const font = face.match(/url\(['"]?([^)'"]+\.woff2)['"]?\)/)[1];
    const binary = fs.readFileSync(path.join(root, resource('assets/css/fonts.css', font)));
    assert.equal(binary.toString('ascii', 0, 4), 'wOF2', font);
    assert.equal(binary.readUInt32BE(8), binary.length, font);
  }
}
checkSurface();
const surfaceModule = modules.get('assets/js/core/surface.js');
await surfaceModule.evaluate();
checkCheckpoints(surfaceModule.namespace.LacquerSurface, modules.get(path.posix.normalize(imports.three)).namespace);
console.log(`Passed: ${modules.size} browser modules parsed, ${routeImports.length} routes linked, ${references} case-sensitive local references, 10 history entries, 8 body materials, 30 studio photo pairs, ${restorePhotos.size} restoration photo pairs, film, poster, preview sprite, local fonts, 8 carriers, 6 recipes, 12 steps, 11 board hotspots, surface and checkpoint regression checks.`);
