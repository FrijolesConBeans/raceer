// node next/tools/drive.mjs [laps=1]   Boots the real /next/ page without a server or a screen, drives it with a fake
// controller, saves pictures to next/tools/out/ and prints frame cost, loading size and errors.
// Setup, once: npm install --prefix next/tools --no-save --no-package-lock three@0.170.0 playwright
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CAR = process.env.CAR || 'kaze';
const only = process.env.LOOK; // LOOK=1: pictures only, no lap
const root = fileURLToPath(new URL('../../', import.meta.url)), need = createRequire(import.meta.url), { chromium } = need('playwright'), three = dirname(need.resolve('three'));
const out = root + 'next/tools/out/', CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/', issues = [], PLACE = process.env.PLACE || 'akagi', SPOTS = (process.env.SPOTS || '40,420,900,1500,2100').split(',').map(Number);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json' };
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(url) {
  const page = await browser.newPage({ viewport: { width: 1363, height: 617 } }), files = new Map(), errors = [];
  await page.addInitScript(() => { // a fake controller, and a clock the tool turns by hand
    const pad = window.__pad = { mapping: 'standard', connected: true, index: 0, id: 'fake', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad];
    const real = requestAnimationFrame.bind(window); let queue = []; window.__auto = true; window.__now = performance.now();
    window.requestAnimationFrame = f => { queue.push(f); return 1; }; window.__tick = (ms = 1000 / 60) => { window.__now += ms; const q = queue; queue = []; for (const f of q) f(window.__now); };
    (function run() { real(run); if (window.__auto) window.__tick(); })();
    window.__press = i => { pad.buttons[i] = { pressed: true, value: 1 }; window.__tick(); window.__tick(); pad.buttons[i] = { pressed: false, value: 0 }; window.__tick(); };
  });
  page.on('pageerror', e => errors.push(e.stack || String(e))); page.on('console', e => { if (e.type() === 'error') errors.push(e.text().slice(0, 1500)); });
  await page.route('**/*', async route => {
    const u = new URL(route.request().url()), path = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
    const file = u.href.startsWith(CDN) ? resolve(three, '..', u.pathname.split('three@0.170.0/')[1]) : u.origin === 'http://127.0.0.1' ? resolve(root, path.slice(1)) : null;
    if (!file) return route.abort();
    try { const body = await readFile(file); files.set(u.pathname, body.length); await route.fulfill({ body, contentType: types[extname(file)] || 'application/octet-stream' }); } catch { errors.push('missing ' + path); await route.fulfill({ status: 404, body: '' }); }
  });
  await page.goto('http://127.0.0.1' + url); return { page, errors, size: () => +([...files.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(2) };
}
const shot = async (page, name) => writeFile(out + name + '.jpg', await page.screenshot({ type: 'jpeg', quality: 88, timeout: 150000 }));
// Milliseconds to draw one frame, waiting for the pixels. Software drawing here, so only compare numbers from the same run.
const cost = page => page.evaluate(() => { const gl = document.querySelector('canvas').getContext('webgl2'), px = new Uint8Array(4), a = []; for (let i = 0; i < 7; i++) { const t = performance.now(); window.__tick(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } return Math.round(a.sort((x, y) => x - y)[3]); });
// Put a car on the centre line at s metres, rolling at v m/s.
const putter = `(car, place, s, v, R) => { const p = place.centerline[Math.round(s / 2)], h = Math.atan2(p.dirX, p.dirZ); Object.assign(car.pos, { x: p.x, y: p.y + .6, z: p.z }); car.s = s; const run = __dusk.game.run; if (run) Object.assign(run, { s, sector: place.checkpoints.findIndex(c => c.s > s) }); car.quat = { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; car.vel = { x: p.dirX * v, y: 0, z: p.dirZ * v }; car.angVel = { x: 0, y: 0, z: 0 }; for (const w of car.wheels) w.omega = v / R; }`;

const report = {};
{
  const { page, errors, size } = await open('/rally/'); await page.waitForSelector('.rows button'); await page.waitForTimeout(400); await shot(page, '0-title'); report.firstScreenMB = size();
  const t0 = Date.now(); await page.evaluate(o => { window.__press(13); window.__press(0); window.__dusk.start(o); }, { place: PLACE, route: process.env.ROUTE || null, car: CAR, race: process.env.RIVALS ? { cars: process.env.RIVALS.split(','), level: 'medium', laps: null } : null }); await page.waitForFunction(() => window.__dusk.game && !window.__dusk.menu.open || /Could not/.test(document.body.textContent), null, { timeout: 90000 }).catch(() => {}); if (!await page.evaluate(() => !!window.__dusk.game && !window.__dusk.menu.open)) { console.log('did not load:', await page.evaluate(() => document.querySelector('#menu').textContent), errors); process.exit(1); } report.loadSeconds = (Date.now() - t0) / 1000;
  await page.waitForFunction(() => window.__dusk.game.cabin, null, { timeout: 60000 }); report.totalMB = size();
  await page.evaluate(() => { window.__auto = false; window.__dusk.stay = true; window.__dusk.game.quality.choose('medium'); });
  // Drive with the stick and triggers: aim a little ahead, brake for what is coming.
  if (!only) report.laps = await page.evaluate(async laps => {
    const D = window.__dusk, g = D.game, pad = window.__pad, P = g.place.centerline, N = P.length - 1, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), seen = [], log = { sectors: 0, shifts: 0 };
    D.events.on('lap', e => seen.push(+e.t.toFixed(2))); D.events.on('finish', e => seen.push(+e.t.toFixed(2))); const loop = g.place.routes[0].laps, ix = i => loop ? (i + N) % N : Math.max(0, Math.min(N, i)), hold = loop ? .78 : .42; D.events.on('sector', () => log.sectors++); D.events.on('shift', () => log.shifts++);
    const bend = i => { const p = P[ix(i - 6)], q = P[ix(i + 6)]; return Math.abs(wrap(Math.atan2(q.dirX, q.dirZ) - Math.atan2(p.dirX, p.dirZ))) / 24; }, plan = Array.from({ length: N }, (_, i) => Math.min(52, Math.sqrt(hold * 9.81 / Math.max(bend(i), 1e-4))));
    for (let k = 0; k < 2; k++) for (let i = N - 1; i >= 0; i--) plan[i] = Math.min(plan[i], Math.sqrt(plan[ix(Math.min(N - 1, i + 1))] ** 2 + (loop ? 24 : 13))); let wide = 0, top = 0, n = 0;
    if (g.base.roam) { const ai = await import('/next/race/ai.js'), L = await import('/next/race/line.js'), line = g.race?.line || L.racingLine(g.place, !!g.route.laps), drv = ai.createDriver(g.car, ai.followLine(line, L.speedPlan(line, g.spec, 'street', .8)), { feel: 'street', level: 'hard' }); D.input.drive = dt => drv.drive(g.place, dt, []); } // city corners: borrow a rival's hands
    D.draw = false; const set = (i, v) => pad.buttons[i] = { pressed: v > .5, value: v };
    while (seen.length < laps && n++ < 60 * 300 * laps) { const c = g.car, q = c.quat, v = Math.hypot(c.vel.x, c.vel.z), at = g.place.nearest(c.pos.x, c.pos.z), look = 6 + v * .45, p = P[ix(at.i + Math.round(look / 2))], h = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x ** 2 + q.y ** 2)), d = wrap(Math.atan2(p.x - c.pos.x, p.z - c.pos.z) - h), st = clamp(-2 * Math.sin(d) / look * Math.max(v * v, 60) / 9.5, -1, 1), e = plan[ix(Math.min(N - 1, at.i + 3))] - v;
      pad.axes[0] = Math.sign(st) * (.07 + .93 * Math.abs(st) ** (1 / 1.475)) * (Math.abs(st) > .001); set(7, clamp(e * .5, 0, 1 - .75 * Math.abs(st))); set(6, clamp(-e * .25, 0, 1)); window.__tick(); wide = Math.max(wide, at.dist); top = Math.max(top, c.speedKmh); }
    pad.axes[0] = 0; set(6, 0); set(7, 0); D.draw = true; const out = { times: seen, widest: +wide.toFixed(1), topKmh: Math.round(top), ...log, saved: D.save.best(g.key)?.t, medal: g.outcome?.medal || g.run.medal }; for (let i = 0; i < 200 && g.done; i++) __tick(); if (D.menu.open) __press(0); return out;
  }, +(process.argv[2] || 1));
  if (!only && !report.laps.times.length) issues.push('no lap finished');
  // The drawn road must be on top all the way: look straight down on it every 10 m.
  report.buried = await page.evaluate(() => { const g = __dusk.game, T = g.T, ray = new T.Raycaster(), land = [], bad = []; if (g.base.roam || g.placeId === 'akagi') return []; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh && /^(terrain|road)$/.test(o.name)) land.push(o); }); for (const p of g.place.centerline) { if (p.s % 10 || p.s > g.place.finishS) continue; ray.set(new T.Vector3(p.x, p.y + 40, p.z), new T.Vector3(0, -1, 0)); if (ray.intersectObjects(land, false)[0]?.object.name !== 'road') bad.push(p.s); } return bad; }); if (report.buried.length) issues.push('ground covers the road at ' + report.buried.slice(0, 9));
  report.ms = {}; report.draws = {}; const go = s => page.evaluate(`(${putter})(__dusk.game.car, __dusk.game.place, ${s}, 22, __dusk.game.spec.wheelRadius); __dusk.game.count = 0; __dusk.game.rig.snap(); for (let i = 0; i < 6; i++) __tick();`);
  for (const s of SPOTS) { await go(s); await shot(page, `1-chase-${s}`); if (await page.evaluate(() => { const c = document.querySelector('#view canvas'), gl = c.getContext('webgl2'), w = c.width * .04 | 0, h = c.height * .08 | 0, px = new Uint8Array(w * h * 4); __tick(); gl.readPixels((c.width - w) / 2 | 0, c.height * .14 | 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.reduce((a, v, i) => i % 4 < 3 ? Math.max(a, v) : a, 0) < 12; })) issues.push('the car is black at ' + s); report.ms[s] = await cost(page); report.draws[s] = await page.evaluate(() => { const r = __dusk.game.renderer.info.render; return [r.calls, Math.round(r.triangles / 1000) + 'k']; }); }
  await page.evaluate(() => __press(3)); for (const s of [40, 900]) { await go(s); await shot(page, `2-cockpit-${s}`); } report.cockpitMs = await cost(page);
  await page.evaluate(() => { __press(3); for (const _ of '12345') __tick(); }); report.levels = {};
  for (const q of ['low', 'medium', 'high']) { await page.evaluate(q => { __dusk.game.quality.choose(q); }, q); await go(900); await shot(page, `3-${q}`); report.levels[q] = await cost(page); }
  await page.evaluate(() => { __press(9); }); await shot(page, '4-pause'); if (!await page.evaluate(() => __dusk.menu.open && __dusk.game.paused)) issues.push('pause did not open');
  await page.evaluate(() => { for (let i = 0; i < 3; i++) __press(13); __press(0); }); await shot(page, '5-settings'); await page.evaluate(() => __press(1));
  await page.evaluate(() => { __press(1); }); if (await page.evaluate(() => __dusk.game.paused)) issues.push('B did not resume');
  report.light = await page.evaluate(() => __dusk.game.world.light); if (!/ok$/.test(report.light)) issues.push(report.light);
  await page.evaluate(() => { __press(9); __press(12); __press(0); }); await page.waitForTimeout(300); await shot(page, '6-after'); if (await page.evaluate(() => !!__dusk.game || !document.querySelector('#menu.cover'))) issues.push('did not get back to the menus');
  if (errors.length) issues.push(...errors); await page.close();
}
await browser.close(); console.log(JSON.stringify({ ...report, issues }, null, 1)); if (issues.length) process.exitCode = 1;
