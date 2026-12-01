import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';

// Reuse the existing preview and a local Playwright/Chrome installation.
// Pass carrier ids to limit the run, e.g. node scripts/bench-qiangjin.mjs yuanbao.
const require = createRequire(import.meta.url);
const bundled = path.join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || (existsSync(bundled) ? bundled : 'playwright'));
const installedChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXE || (existsSync(installedChrome) ? installedChrome : undefined),
  headless: true
});
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/shu-craft-lab/';

async function measure(id) {
  const { createCarrier } = await import('./assets/js/core/carriers.js');
  const { LacquerSurface } = await import('./assets/js/core/surface.js');
  const { CARRIERS, STEPS, RECIPES, QIANGJIN } = await import('./assets/js/data/content.js');
  const { Vector3 } = await import('three');
  const check = (value, message) => { if (!value) throw new Error(id + ': ' + message); };
  const model = await createCarrier(id, { bare: false });
  check(id !== 'yuanbao' || model.isGLB, 'Expected the production ingot GLB');
  const surface = new LacquerSurface(model.paint, CARRIERS.find(c => c.id === id), RECIPES[1]);
  const { state, map } = surface;
  // Set a fully coated, sanded and polished substrate. Composition reads the
  // same channels as an interactive stroke; carrier setup is outside timings.
  for (const key of ['sand1','seal','putty','sand2','base','c0','c1','c2','P']) state[key].fill(1);
  state.R.fill(.78);
  const start = performance.now();
  surface.setStep(STEPS.at(-1));
  const projectionMs = Number((performance.now() - start).toFixed(2));
  surface.setTool('needle');
  const report = { id, size: [map.width, map.height], valid: map.valid.length, projectionMs, guideMs: {}, motifs: {} };
  const round = number => Number(number.toFixed(2));

  function chooseGuide(motif) {
    const start = performance.now();
    surface.setGuide(motif);
    (report.guideMs[motif] ??= []).push(round(performance.now() - start));
    surface.flush(Infinity);
  }

  const flat = id === 'tile';
  const bins = 240, cx = (map.lo[0] + map.hi[0]) / 2, cz = (map.lo[2] + map.hi[2]) / 2;
  function bin(i) {
    const dx = map.P[3*i] - cx, dz = map.P[3*i+2] - cz;
    const fraction = flat ? .5 + dx / (map.hi[0] - map.lo[0]) : .5 + Math.atan2(dz, dx) / (2 * Math.PI);
    return Math.min(bins - 1, Math.floor(fraction * bins));
  }
  const axis = i => map.P[3*i + (flat ? 2 : 1)];
  function inspectChalk() {
    let min = Infinity, max = -Infinity;
    const occupied = new Set();
    for (const i of map.valid) {
      if (state.guide[i] <= .1) continue;
      const j = 3*i, dx = map.P[j] - cx, dz = map.P[j+2] - cz;
      if (flat) {
        check(map.N[j+1] > .5 && Math.abs(dx) <= .43 * (map.hi[0] - map.lo[0]), 'Chalk outside panel strip');
      } else {
        check((map.N[j]*dx + map.N[j+2]*dz) / Math.hypot(dx,dz) > .35, 'Chalk on inward face');
      }
      occupied.add(bin(i));
      min = Math.min(min, axis(i));
      max = Math.max(max, axis(i));
    }
    check(flat ? occupied.size > bins*.85 : occupied.size === bins, 'Interrupted band');
    return { occupiedBins: occupied.size, centre: (min + max) / 2 };
  }
  function strokeHits(centre) {
    const nearest = new Float32Array(bins).fill(Infinity), hits = new Int32Array(bins).fill(-1);
    for (const i of map.valid) {
      if (!Number.isFinite(surface.guideDist[i])) continue;
      const slot = bin(i), distance = Math.abs(axis(i) - centre);
      if (distance < nearest[slot]) {
        nearest[slot] = distance;
        hits[slot] = i;
      }
    }
    return hits.filter(i => i >= 0);
  }
  function dab(i, radius) {
    surface.dab(new Vector3().fromArray(map.P, 3*i), new Vector3().fromArray(map.N, 3*i), radius);
  }
  function stroke(hits, samplesPerFrame, width) {
    const times = [];
    surface.beginStroke();
    for (let k = 0; k < hits.length; k++) {
      dab(hits[k], surface.maxRadius * width);
      if ((k+1) % samplesPerFrame && k+1 !== hits.length) continue;
      const start = performance.now();
      surface.flush();
      times.push(performance.now() - start);
    }
    surface.endStroke();
    check(surface.metrics().incised > 0 && surface.metrics().fill === 0, 'Dry needle incision');
    check(hits.every(i => state.Qm[i] === 1), 'Missing needle sample along the stroke');
    check(surface.undo() && !state.Qm[hits[0]], 'Could not undo incision');
    surface.flush(Infinity);
    times.sort((a,b) => a-b);
    return { samples: times.length, p95: round(times[Math.floor(times.length*.95)]), max: round(times.at(-1)) };
  }
  function checkFastCapsule() {
    const normal = new Vector3(0, 1, 0), point = new Vector3(cx, map.hi[1], cz);
    const width = surface.maxRadius * .02;
    for (const travel of [.48, .52]) {
      const half = travel * surface.maxRadius / 2;
      surface.beginStroke();
      surface.dab(point.clone().setX(cx - half), normal, width);
      surface.dab(point.clone().setX(cx + half), normal, width);
      surface.endStroke();
      let checked = 0;
      for (const i of map.valid) {
        const j = 3*i;
        if (Math.abs(map.P[j]-cx) >= half-width || Math.abs(map.P[j+2]-cz) >= width*.8) continue;
        check(Boolean(state.Qm[i]) === (travel < .5), 'Capsule gap or bridged discontinuity');
        checked++;
      }
      check(checked > 0 && surface.undo(), 'Capsule sample/undo');
      surface.flush(Infinity);
    }
  }

  for (const { id: motif } of QIANGJIN.motifs.filter(m => m.id !== 'free')) {
    chooseGuide(motif);
    const { occupiedBins, centre } = inspectChalk();
    if (!report.flushMs) {
      const hits = strokeHits(centre);
      report.flushMs = stroke(hits, 1, .042);
      report.fastFlushMs = stroke(hits, 8, .07);
      if (flat) checkFastCapsule();
      const index = hits[Math.floor(hits.length / 2)];
      surface.beginStroke();
      dab(index, surface.maxRadius * .042);
      surface.endStroke();
      surface.setTool('gild');
      surface.beginStroke();
      for (let k = 0; k < 5; k++) dab(index, surface.maxRadius * .5);
      surface.endStroke();
      check(state.G[index] > 0 && map.valid.every(i => state.Qm[i] || !state.G[i]), 'Manual gild outside incision');
      check(surface.undo() && !state.G[index] && state.Qm[index], 'Gild undo changed incision');
      const depth = state.Q[index];
      chooseGuide('hui');
      check(state.Q[index] === depth && !surface.canUndo, 'Guide changed incision or retained undo');
      chooseGuide(motif);
      surface.setTool('needle');
    }
    surface.demo(0);
    check(surface.demo(.615)?.tool === 'needle', 'Demo needle phase');
    check(surface.demo(1)?.tool === 'gild', 'Demo gild phase');
    const { done, incised, fill } = surface.metrics();
    check(done && map.valid.every(i => state.Qm[i] || !state.G[i]), 'Demo unfinished or loose gold');
    report.motifs[motif] = { occupiedBins, incised, fill };
    check(surface.undo(), 'Demo undo');
    surface.flush(Infinity);
  }
  surface.setGuide(null);
  surface.flush(Infinity);
  check(state.guide.every(v => v === 0), 'Chalk after finish');
  if (id === 'yuanbao') check(Object.values(report.guideMs).flat().every(ms => ms <= 120), 'setGuide exceeded 120 ms');
  check(Math.max(report.flushMs.max, report.fastFlushMs.max) < 6, 'Needle composition exceeded the 6 ms budget');
  surface.dispose();
  model.dispose();
  return report;
}

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const ids = process.argv.slice(2);
  for (const id of ids.length ? ids : ['yuanbao','gourd','bead','cup','bowl','hairpin','tile','vase']) {
    await page.goto(url + '#visit');
    await page.locator('.board-point').first().waitFor();
    console.log(JSON.stringify(await page.evaluate(measure, id)));
    await page.goto('about:blank');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
