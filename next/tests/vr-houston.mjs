// Quest emulation in Houston. Inject a finish table to test the results page independently of race timing.
import { captureOnDemand, capture } from '../tools/xr-capture.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname } from 'node:path';
const need = createRequire(new URL('../tools/x.js', import.meta.url)), chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome'; let chromium, three, iwer; try { chromium = need('playwright').chromium; three = need.resolve('three').replace(/build.*/, ''); iwer = need.resolve('iwer').replace(/lib.*/, 'build/iwer.module.js'); } catch {}
if (!chromium || !iwer || !existsSync(chrome)) console.log('vr: no browser or iwer here, nothing checked');
else {
  const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 900, height: 500 } }), problems = [], CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
  page.on('pageerror', e => console.error(e));
  page.on('console', m => m.type() === 'error' && problems.push(m.text())); page.on('pageerror', e => problems.push(String(e)));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json' };
  await page.route('**/*', r => { const u = new URL(r.request().url()), p = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname, file = u.href.startsWith(CDN) ? three + u.pathname.split('three@0.170.0/')[1] : p === '/iwer.js' ? iwer : u.origin === 'http://127.0.0.1' ? new URL('../..' + p, import.meta.url) : null; if (!file) return r.abort(); try { r.fulfill({ body: readFileSync(file), contentType: types[extname(String(file))] || 'application/octet-stream' }); } catch { r.fulfill({ status: 404, body: '' }); } });
  await page.routeWebSocket(/.*/, () => {}); // Offline solo run, as in tools/page.mjs.
  await page.addInitScript(() => {
    localStorage.setItem('dusk.street', JSON.stringify({v:1,money:5000,rep:1800,car:'kaze',cars:{kaze:{paid:0}},events:{}}));
    localStorage.setItem('dusk.save', JSON.stringify({v:1,settings:{houstonTour:true,quality:'low'},best:{},streets:{},drifts:{}}));
  });
  await page.goto('http://127.0.0.1/roam/'); await page.waitForSelector('.rows button');
  await page.evaluate(async () => { const { XRDevice, metaQuest2 } = await import('/iwer.js'); const d = window.__xr = new XRDevice(metaQuest2); d.installRuntime({ forceInstall: true }); window.__dusk.stay = true; window.__dusk.start({ place: 'houston', career: true, route: null, car: 'kaze' }); });
  await page.waitForFunction(() => window.__dusk.game?.cabin && !window.__dusk.menu.open && window.__dusk.app.vrOK, null, { timeout: 300000 });
  const shot = async name => { if (process.argv[2]) { mkdirSync(new URL('../tools/out/', import.meta.url), { recursive: true }); writeFileSync(new URL(`../tools/out/vr-${name}.jpg`, import.meta.url), await capture(page)); } };
  const frames = (n = 3) => page.evaluate(n => new Promise(ok => { let left = n; const go = () => --left <= 0 ? ok() : requestAnimationFrame(go); requestAnimationFrame(go); }), n);
  const wait = (f, a) => page.waitForFunction(f, a, { timeout: 60000 });
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('vr-go')).display !== 'none'), true, 'the Enter VR button shows while driving');
  await page.evaluate(() => { const x = window.__dusk.game.renderer.xr, f = x.setFramebufferScaleFactor; x.setFramebufferScaleFactor = () => f.call(x, .3); }); // no graphics card here: a small picture is enough to check
  if (process.argv[2]) await captureOnDemand(page);
  await page.evaluate(() => window.__dusk.app.enterVR()); await wait(() => window.__dusk.app.vr && window.__dusk.game.renderer.xr.isPresenting); await frames(8);
  const press = async (side, b) => { await page.evaluate(([side, b]) => window.__xr.controllers[side].updateButtonValue(b, 1), [side, b]); await frames(2); await page.evaluate(([side, b]) => window.__xr.controllers[side].updateButtonValue(b, 0), [side, b]); await frames(2); };
  const flick = async (x, y) => { await page.evaluate(([x, y]) => window.__xr.controllers.left.updateAxes('thumbstick', x, y), [x, y]); await frames(2); await page.evaluate(() => window.__xr.controllers.left.updateAxes('thumbstick', 0, 0)); await frames(2); };

  const check = async name => {
    assert(await page.evaluate(() => __dusk.game.renderer.xr.isPresenting && __dusk.game.rig.view === 'cockpit'), name);
    console.log('VR',name); await shot(name);
  };
  const choose = async label => {
    await page.evaluate(label => { const m = __dusk.menu, i = m.snapshot().findIndex(r => r[0] === label); if (i < 0) throw Error(label + ' missing: ' + JSON.stringify(m.snapshot())); m.pick(i); },label);
    await press('right','a-button');
  };
  const pause = async () => { await page.evaluate(() => __dusk.app.pause()); await frames(2); };
  await check('houston');
  // What stands out of view or behind a building is left out. That has to follow the head at once, tilted too, or the city has holes when you look round.
  const looks = await page.evaluate(async () => {
    const g = __dusk.game, world = g.world, hide = world.hide, render = g.renderer.render, out = []; let used = null;
    world.hide = c => { used = c.matrixWorld.clone(); return hide.call(world, c); };
    g.renderer.render = (s, c) => { const r = render.call(g.renderer, s, c); if (c === g.camera) out.push([Math.max(...used.elements.map((v, i) => Math.abs(v - c.matrixWorld.elements[i])))]); return r; };
    for (const [yaw, roll] of [[0, 0], [1.6, 0], [-1.4, .6], [3, -.5], [.4, 0]]) { const h = yaw / 2, r = roll / 2; __xr.quaternion.set(Math.sin(h) * Math.sin(r), Math.sin(h) * Math.cos(r), Math.cos(h) * Math.sin(r), Math.cos(h) * Math.cos(r)); const n = out.length; while (out.length < n + 2) await new Promise(requestAnimationFrame); }
    world.hide = hide; g.renderer.render = render; return out;
  });
  assert(looks.length >= 10 && looks.every(([d]) => d < 1e-3), 'what is left out follows the head: ' + JSON.stringify(looks));
  await frames(3); await check('houston-turned');
  await page.evaluate(() => __xr.quaternion.set(0, 0, 0, 1)); await frames(3);
  await pause(); await choose('Map');
  assert(await page.evaluate(() => __dusk.game.chart.open));
  await flick(1,0); await press('right','a-button');
  assert.equal(await page.evaluate(() => __dusk.game.course.stops.length),1);
  await check('map'); await press('left','x-button');
  assert.equal(await page.evaluate(() => __dusk.game.course.stops.length),0);
  await press('right','b-button');
  for (const [item,title] of [['Dealership','Dusk Motors'],['Parts shop','Dusk Performance']]) {
    await pause(); await choose(item); await flick(0,1);
    assert.equal(await page.evaluate(() => document.querySelector('#menu h1')?.textContent), title);
    await check(title.replace(' ','-')); await press('right','b-button');
    assert(await page.evaluate(() => !__dusk.menu.open));
  }
  await page.evaluate(() => __dusk.start({place:'houston',route:'congress',car:'kaze',race:{cars:['gt'],level:'easy',laps:null}}));
  await frames(7);
  assert(await page.evaluate(() => !!__dusk.game.race && document.querySelector('[data-k=place]').textContent.includes('/')));
  await check('race');
  await wait(() => __dusk.game.count <= 0);
  await page.evaluate(() => {
    const g = __dusk.game; g.paused = true;
    g.outcome = {session:g.session, place:1, t:75, table:[{me:true,id:'kaze',time:75},{name:'Rival',id:'gt',time:77}]};
    __dusk.screens.results(g.outcome);
  });
  await frames(3); await check('results');
  await choose('Go again'); await check('restart');
  assert(await page.evaluate(() => !__dusk.menu.open && __dusk.game.count > 0));
  await browser.close(); assert.deepEqual(problems, []); console.log('Houston VR passed');
}
