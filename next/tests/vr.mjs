// VR with an emulated Quest 2 (iwer), in the real game on Akagi: the headset sits in the cockpit, both hands turn the wheel and steer,
// the stick steers, the triggers drive, Y opens the VR menu where the seat moves at once, and Exit VR gives the pause menu back.
// Setup as in tools/drive.mjs, plus iwer: npm install --prefix next/tools --no-save --no-package-lock three@0.170.0 playwright iwer
// node next/tests/vr.mjs pictures   also saves next/tools/out/vr-*.jpg to look at.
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
  await page.goto('http://127.0.0.1/rally/'); await page.waitForSelector('.rows button');
  await page.evaluate(async () => { const { XRDevice, metaQuest2 } = await import('/iwer.js'); const d = window.__xr = new XRDevice(metaQuest2); d.installRuntime({ forceInstall: true }); window.__dusk.stay = true; window.__dusk.start({ place: 'akagi', route: null, car: 'kaze' }); });
  await page.waitForFunction(() => window.__dusk.game?.cabin && !window.__dusk.menu.open && window.__dusk.app.vrOK, null, { timeout: 300000 });
  const shot = async name => { if (process.argv[2]) { mkdirSync(new URL('../tools/out/', import.meta.url), { recursive: true }); writeFileSync(new URL(`../tools/out/vr-${name}.jpg`, import.meta.url), await capture(page)); } };
  const frames = (n = 3) => page.evaluate(n => new Promise(ok => { let left = n; const go = () => --left <= 0 ? ok() : requestAnimationFrame(go); requestAnimationFrame(go); }), n);
  const wait = (f, a) => page.waitForFunction(f, a, { timeout: 60000 });
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('vr-go')).display !== 'none'), true, 'the Enter VR button shows while driving');
  if (!process.argv[2]) await page.evaluate(() => { const x = window.__dusk.game.renderer.xr, f = x.setFramebufferScaleFactor; x.setFramebufferScaleFactor = () => f.call(x, .25); }); // no graphics card here: a small picture is enough to check
  if (process.argv[2]) await captureOnDemand(page);
  await page.evaluate(() => window.__dusk.app.enterVR()); await wait(() => window.__dusk.app.vr && window.__dusk.game.renderer.xr.isPresenting); await frames(8);
  const state = () => page.evaluate(() => { const g = window.__dusk.game, c = g.camera, p = c.getWorldPosition(new g.T.Vector3()); return { inside: g.rig.view, parent: !!c.parent, level: g.quality.now.level, y: p.y, steer: g.input?.steer ?? 0, throttle: g.input?.throttle ?? 0, brake: g.input?.brake ?? 0, angle: g.car.steerAngle, paused: g.paused, open: window.__dusk.app.vr?.open, eye: g.car3d.eye.clone().applyQuaternion(g.pose.quat).add(g.pose.pos).y }; });
  let s = await state(); assert.equal(s.inside, 'cockpit'); assert.equal(s.level, 'low'); assert(Math.abs(s.y - s.eye) < .03, `the headset sits at the driver's eye: ${s.y} vs ${s.eye}`); await shot('1-seat');
  // Where the wheel is, in the headset's own space. The emulator places controllers by their pointing pose; the grip is offset from it, so measure that first.
  const hand = (side, x, y, z, k = {}) => page.evaluate(([side, x, y, z, k]) => { const c = window.__xr.controllers[side]; c.position.set(x, y, z); for (const [b, v] of Object.entries(k)) c.updateButtonValue(b, v); }, [side, x, y, z, k]);
  await hand('left', 0, 1, -.3); await hand('right', 0, 1, -.3); await frames(4);
  const off = await page.evaluate(() => window.__dusk.game.renderer.xr.getControllerGrip(0).position.clone().sub(new window.__dusk.game.T.Vector3(0, 1, -.3)));
  const rim = deg => page.evaluate(([deg, off]) => { const { W, toRef } = window.__dusk.app.vr, a = deg * Math.PI / 180, p = W.c.clone().addScaledVector(W.u, Math.cos(a) * W.r).addScaledVector(W.v, Math.sin(a) * W.r), r = toRef(p); return [r.x - off.x, r.y - off.y, r.z - off.z]; }, [deg, off]);
  const hold = async (turn, squeeze = 1) => { const [L, R] = [await rim(180 + turn), await rim(turn)]; await hand('left', ...L, { squeeze }); await hand('right', ...R, { squeeze }); await frames(2); };
  const drawn = () => page.evaluate(() => { let q; __dusk.game.car3d.group.traverse(o => { if (!q && /^16[ _]\|/.test(o.name)) q = o.quaternion.toArray(); }); return q; });
  await hold(0); const straight = await drawn(); for (let t = 0; t >= -60; t -= 10) await hold(t); await frames(20); s = await state(); // hands turn the wheel clockwise by 60 degrees
  assert(Math.abs(s.steer - 60 / 166) < .05, 'both hands steer right: ' + s.steer); assert(s.angle < -.05, 'the front wheels turn right: ' + s.angle);
  assert(Math.abs(await page.evaluate(() => window.__dusk.app.vr.wheel) - Math.PI / 3) < .05, 'the wheel follows the hands'); const now = await drawn(), swung = 2 * Math.acos(Math.min(1, Math.abs(now.reduce((n, x, i) => n + x * straight[i], 0)))); assert(Math.abs(swung - Math.PI / 3) < .06, 'the drawn wheel turns as far as the hands: ' + swung); await shot('2-turned');
  assert(await page.evaluate(() => [0,1].every(i => __dusk.game.renderer.xr.getControllerGrip(i).userData.glove.morphTargetInfluences[0] > .9)), 'both gloves close');
  await hand('left', ...await rim(120), { squeeze: 0 }); await frames(4);
  await hand('right', ...await rim(-30), { squeeze: 1 }); await frames(5);
  assert(Math.abs((await state()).steer - 30 / 166) < .05, 'right hand alone unwinds the turn');
  // Gloves that stay put: the right hand closed at -30 degrees. Its own hand drifts off the rim by 25 cm outward: the glove keeps its place on the wheel. With 'slide' it follows the hand round.
  const glove = () => page.evaluate(() => { const vr = __dusk.app.vr, g = __dusk.game, h = [0, 1].map(i => g.renderer.xr.getControllerGrip(i)).find(h => h.userData.src?.handedness === 'right').userData.glove; return { p: h.position.toArray(), wheel: vr.wheel, held: h.morphTargetInfluences[0] > .9 }; });
  assert.deepEqual(await page.evaluate(() => [__dusk.app.vr.help?.tcs, __dusk.app.vr.help?.stability]), [true, true], 'traction and stability control are on in Realistic');
  await hand('left', ...await rim(200), { squeeze: 1 }); await frames(3); const g0 = await glove(), low0 = await rim(-55); await hand('right', ...low0, { squeeze: 1 }); await hand('left', ...await rim(125), { squeeze: 1 }); await frames(4); const g1 = await glove(), dist = Math.hypot(...g0.p.map((x, i) => x - g1.p[i]));
  assert(g1.held && Math.abs(dist - 2 * .165 * Math.sin(Math.abs(g1.wheel - g0.wheel) / 2)) < .03, `the glove moves exactly as far as the wheel: ${dist}, wheel ${g1.wheel - g0.wheel}`);
  await shot('one-hand');
  await hold(-60, 0); await frames(60); s = await state(); assert(Math.abs(s.steer) < .05, 'let go and the wheel comes back: ' + s.steer);
  await page.evaluate(() => { window.__dusk.save.set('vrSteer', 'stick'); const c = window.__xr.controllers; c.left.updateAxes('thumbstick', 1, 0); c.right.updateButtonValue('trigger', 1); }); await frames(6); s = await state();
  assert(s.steer > .95 && s.throttle > .95, 'stick steers and the right trigger is gas: ' + JSON.stringify(s));
  await page.evaluate(() => { const c = window.__xr.controllers; c.left.updateAxes('thumbstick', 0, 0); c.right.updateButtonValue('trigger', 0); c.left.updateButtonValue('trigger', 1); }); await frames(4); s = await state(); assert(s.brake > .95, 'left trigger brakes');
  await page.evaluate(() => window.__xr.controllers.left.updateButtonValue('trigger', 0));
  // The VR menu: Y opens it and stops the car. Down four times to Seat height, right three times: 6 cm up, and the view rises with it at once
  const press = async (side, b) => { await page.evaluate(([side, b]) => window.__xr.controllers[side].updateButtonValue(b, 1), [side, b]); await frames(2); await page.evaluate(([side, b]) => window.__xr.controllers[side].updateButtonValue(b, 0), [side, b]); await frames(2); };
  const flick = async (x, y) => { await page.evaluate(([x, y]) => window.__xr.controllers.left.updateAxes('thumbstick', x, y), [x, y]); await frames(2); await page.evaluate(() => window.__xr.controllers.left.updateAxes('thumbstick', 0, 0)); await frames(2); };
  await press('left', 'y-button'); s = await state(); assert(s.open && s.paused, 'Y opens the VR menu and pauses'); const low = s.y;
  for (let i = 0; i < 4; i++) await flick(0, 1); for (let i = 0; i < 3; i++) await flick(1, 0); await frames(3); s = await state();
  assert.equal(await page.evaluate(() => window.__dusk.save.settings.vrUp), 6); assert(Math.abs(s.y - low - .06) < .01, `the seat rose 6 cm: ${s.y - low}`); await shot('3-menu');
  await press('right', 'b-button'); s = await state(); assert(!s.open && !s.paused, 'B closes it and the drive goes on');
  await press('left','y-button'); await flick(0,-1); await flick(0,-1); await press('right','a-button');
  assert(await page.evaluate(() => __dusk.menu.open && __dusk.game.renderer.xr.isPresenting), 'pause stays in VR');
  await shot('paused'); await press('right','b-button');
  assert(await page.evaluate(() => !__dusk.menu.open && !!__dusk.app.vr), 'resume in VR');
  // Exit VR from the menu: the flat game comes back with its pause menu, its camera and its own graphics level
  await press('left', 'y-button'); for (let i = 0; i < 10; i++) await flick(0, 1); await press('right', 'a-button'); await wait(() => !window.__dusk.app.vr);
  s = await page.evaluate(() => ({ presenting: window.__dusk.game.renderer.xr.isPresenting, parent: !!window.__dusk.game.camera.parent, menu: window.__dusk.menu.open, level: window.__dusk.game.quality.now.level, view: window.__dusk.game.rig.view }));
  assert.deepEqual(s, { presenting: false, parent: false, menu: true, level: 'medium', view: 'chase' }); await frames(3); await shot('4-after');
  await browser.close(); assert.deepEqual(problems, []); console.log('vr passed');
}
