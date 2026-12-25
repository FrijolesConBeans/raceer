// Opens a page of the game without a server or a screen, with a fake controller and a clock the caller turns by hand.
// Setup, once: npm install --prefix next/tools --no-save --no-package-lock three@0.170.0 playwright
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), need = createRequire(import.meta.url), { chromium } = need('playwright');
const three = dirname(need.resolve('three')), CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/', out = root + 'next/tools/out/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json' };

export async function openGame(url, { width = 1363, height = 617, storage = {}, phone = false } = {}) {
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width, height }, ...(phone ? { hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' } : {}) });
  const page = await context.newPage(), errors = [];
  await page.addInitScript(storage => {
    for (const k in storage) if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(storage[k]));
    const pad = window.__pad = { mapping: 'standard', connected: true, index: 0, id: 'fake', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad];
    const real = requestAnimationFrame.bind(window); let queue = []; window.__auto = true; window.__now = performance.now();
    window.requestAnimationFrame = f => { queue.push(f); return queue.length; };
    window.__tick = (ms = 1000 / 60) => { window.__now += ms; const q = queue; queue = []; for (const f of q) try { f(window.__now); } catch (e) { reportError(e); } };
    (function run() { real(run); if (window.__auto) window.__tick(); })();
    window.__press = i => { pad.buttons[i] = { pressed: true, value: 1 }; window.__tick(); window.__tick(); pad.buttons[i] = { pressed: false, value: 0 }; window.__tick(); };
  }, storage);
  page.on('pageerror', e => errors.push(e.stack || String(e)));
  page.on('console', e => { if (['error', 'warning'].includes(e.type()) && !/GPU stall|swiftshader|GL Driver|KHR_parallel/i.test(e.text())) errors.push(e.type() + ': ' + e.text().slice(0, 1200)); });
  await page.routeWebSocket(/.*/, () => {}); // the online rooms' relays: nobody answers here
  await page.route('**/*', async route => {
    const u = new URL(route.request().url()), path = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
    const file = u.href.startsWith(CDN) ? resolve(three, '..', u.pathname.split('three@0.170.0/')[1]) : u.origin === 'http://127.0.0.1' ? resolve(root, path.slice(1)) : null;
    if (!file) return route.abort();
    try { await route.fulfill({ body: await readFile(file), contentType: types[extname(file)] || 'application/octet-stream' }); } catch { errors.push('missing ' + path); await route.fulfill({ status: 404, body: '' }); }
  });
  await page.goto('http://127.0.0.1' + url); await page.waitForSelector('.rows button').catch(e => { console.error('the page did not start', errors); throw e; });
  const game = {
    page, errors, out,
    async shot(name) { await writeFile(out + name + '.jpg', await page.screenshot({ type: 'jpeg', quality: 86, timeout: 180000 })); },
    // Wait until the road is on screen, then stop the clock.
    async loaded() { await page.waitForFunction(() => window.__dusk.game && !window.__dusk.menu.open || /Could not/.test(document.body.textContent), null, { timeout: 180000 }); if (!await page.evaluate(() => !!__dusk.game)) throw new Error('did not load: ' + errors.join('\n').slice(0, 3000)); await page.evaluate(() => { window.__auto = false; __dusk.stay = true; __dusk.game.quality.choose('medium'); }); },
    async start(session) { await page.evaluate(o => { window.__auto = true; __dusk.start(o); }, session); await game.loaded(); },
    // Put the car somewhere, heading along (dx, dz), and let it settle.
    put: (x, z, dx, dz, v = 0) => page.evaluate(([x, z, dx, dz, v]) => { const g = __dusk.game, c = g.car, h = Math.atan2(dx, dz); Object.assign(c.pos, { x, y: g.base.heightAt(x, z) + .6, z }); c.quat = { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; c.vel = { x: dx * v, y: 0, z: dz * v }; c.angVel = { x: 0, y: 0, z: 0 }; g.count = 0; g.rig.snap(); for (let i = 0; i < 8; i++) __tick(); }, [x, z, dx, dz, v]),
    press: async (...keys) => { for (const k of keys) await page.evaluate(k => __press(k), k); }, // 0 A, 1 B, 2 X, 9 menu, 12-15 up down left right
    menu: () => page.evaluate(() => document.querySelector('#menu').innerText),
    close: () => browser.close(),
  };
  return game;
}
