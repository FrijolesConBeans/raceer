// Usage: node tools/inspect/modes.mjs [boot]
// Checks that Rally and Houston free roam stay separate in the real game: boots to the launcher,
// plays Rally (Desert) and Houston for a few seconds each in fresh pages, records every file requested,
// (Rally is picked with a fake controller's A button), and fails if Rally fetches Houston code or the M4/SVJ models, or if any run logs an error.
// `boot` only measures what loads before the launcher (works on older builds too; ROOT=<dir> picks the build).
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.env.ROOT ? resolve(process.env.ROOT) : fileURLToPath(new URL('../../', import.meta.url));
const threeDir = dirname(createRequire(import.meta.url).resolve('three'));
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
const HOUSTON_ONLY = /\/js\/(houston[\w-]*|night|race|commerce[\w-]*|skyline)\.js$|\/models\/(m4|svj)\.glb$/;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };
const MBIT = 25; // estimate time to launcher on a 25 Mbit connection

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function run(label, play) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
  const files = new Map(), errors = [];
  // Fake standard gamepad: Rally is chosen with the A button, so the launcher is checked on controller too.
  await page.addInitScript(() => {
    const pad = { mapping: 'standard', connected: true, index: 0, id: 'fake', axes: [0, 0, 0, 0], timestamp: 0,
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad];
    window.__pad = i => new Promise(ok => { pad.buttons[i] = { pressed: true, value: 1 };
      setTimeout(() => { pad.buttons[i] = { pressed: false, value: 0 }; setTimeout(ok, 400); }, 400); });
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', e => { if (e.type() === 'error' && !/net::|Failed to load resource/.test(e.text())) errors.push(e.text()); });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    let file;
    if (url.href.startsWith(CDN + 'build/')) file = resolve(threeDir, url.pathname.split('/build/')[1]);
    else if (url.href.startsWith(CDN + 'examples/')) file = resolve(threeDir, '..', url.pathname.split('three@0.170.0/')[1]);
    else if (url.origin === 'http://127.0.0.1') file = resolve(root, (url.pathname === '/' ? '/index.html' : url.pathname).slice(1));
    if (!file) return route.abort();
    try {
      const body = await readFile(file);
      files.set(url.origin === 'http://127.0.0.1' ? url.pathname : 'three/' + url.pathname.split('three@0.170.0/')[1], body.length);
      await route.fulfill({ body, contentType: types[extname(file)] || 'application/octet-stream' });
    } catch { route.fulfill({ status: 404, body: '' }); }
  });
  const t0 = Date.now();
  await page.goto('http://127.0.0.1/');
  await page.waitForSelector('[data-act=rally],[data-act=venue]', { timeout: 120000 });
  const boot = { ms: Date.now() - t0, bytes: [...files.values()].reduce((a, b) => a + b, 0) };
  if (play) {
    if (play === 'rally') await page.evaluate(() => window.__pad(0)); // A on the focused first choice
    else await page.click(`[data-act=${play}]`);
    await page.waitForFunction(() => window.__game?.G.mode === 'menu', null, { timeout: 180000 });
    await page.evaluate(() => window.__game.start());
    await page.waitForFunction(() => ['count', 'race'].includes(window.__game.G.mode), null, { timeout: 180000 });
    await page.waitForTimeout(3000);
  }
  const record = { run: label, mode: play ? await page.evaluate(() => window.__game.G.gameMode) : null,
    bootMs: boot.ms, bootMB: +(boot.bytes / 1e6).toFixed(2), bootAt25MbitS: +(boot.bytes * 8 / (MBIT * 1e6)).toFixed(1),
    totalMB: +([...files.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(2),
    houstonFiles: [...files.keys()].filter(f => HOUSTON_ONLY.test(f)), errors };
  await page.close();
  return record;
}

const issues = [];
try {
  if (process.argv[2] === 'boot') console.log(JSON.stringify(await run('boot')));
  else for (const [label, play] of [['boot'], ['rally', 'rally'], ['houston', 'houston']]) {
    const r = await run(label, play);
    console.log(JSON.stringify(r));
    if (r.errors.length) issues.push(label + ': console errors');
    if (label !== 'houston' && r.houstonFiles.length) issues.push(label + ': loaded ' + r.houstonFiles.join(', '));
    if (label === 'houston' && !r.houstonFiles.includes('/js/houston.js')) issues.push('houston: houston.js never loaded');
    if (play && r.mode !== play) issues.push(label + ': ended in mode ' + r.mode);
  }
} finally { await browser.close(); }
if (issues.length) { console.log(JSON.stringify({ issues })); process.exitCode = 1; }
