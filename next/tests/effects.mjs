// Tyre smoke, spray, dust and skid marks, drawn in headless Chrome: draw calls, no broken pixels, marks that stop at a jump.
// node next/tests/effects.mjs pictures   also saves next/tools/out/effects-*.jpg to look at.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const need = createRequire(new URL('../tools/x.js', import.meta.url)), chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome'; let chromium, three; try { chromium = need('playwright').chromium; three = need.resolve('three').replace(/build.*/, 'build/'); } catch {}
if (!chromium || !existsSync(chrome)) console.log('effects: no browser here, nothing checked');
else {
  const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 900, height: 500 } }), problems = []; page.on('console', m => m.type() === 'error' && problems.push(m.text())); page.on('pageerror', e => problems.push(String(e)));
  await page.route('**/*', r => { const p = new URL(r.request().url()).pathname; if (p === '/') return r.fulfill({ contentType: 'text/html', body: '<style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/three/three.module.js"}}</script>' }); try { r.fulfill({ contentType: 'text/javascript', body: readFileSync(p.startsWith('/three/') ? three + p.slice(7) : new URL('../..' + p, import.meta.url)) }); } catch { r.fulfill({ status: 404, body: '' }); } }); await page.goto('http://127.0.0.1/');
  const run = (surface, wet, pose) => page.evaluate(async ([surface, wet, pose]) => {
    const T = await import('three'), { createEffects, contactPoints } = await import('/next/light/effects.js'), { createCar, step } = await import('/next/drive/index.js'), { CARS } = await import('/next/drive/cars.js'); document.querySelector('canvas')?.remove();
    const renderer = window.__r ||= new T.WebGLRenderer({ preserveDrawingBuffer: true }), scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 900 / 500, .1, 900); renderer.setSize(900, 500); document.body.append(renderer.domElement); scene.background = new T.Color('#6f86a4');
    const ground = new T.Mesh(new T.PlaneGeometry(900, 900), new T.MeshBasicMaterial({ color: { tarmac: '#56565c', dirt: '#7a624c', sand: '#c49a6c' }[surface] })); ground.rotation.x = -Math.PI / 2; scene.add(ground); const box = new T.Mesh(new T.BoxGeometry(1.8, 1.1, 4.3), new T.MeshBasicMaterial({ color: '#a02020' })); scene.add(box);
    const empty = () => { renderer.render(scene, camera); return renderer.info.render.calls; }, fx = createEffects(scene, { wet }), base = empty(), place = { surfaceAt: () => surface, heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, z: 0, dirX: 0, dirZ: 1 }] };
    const car = createCar(CARS.gt, { pos: { x: 0, y: .63, z: 0 }, heading: 0 }), at = [0, 1, 2, 3].map(() => new T.Vector3()); let ms = 0;
    const slip = () => { const f = new T.Vector3(0, 0, 1).applyQuaternion(car.quat); return Math.abs(Math.atan2(car.vel.x * f.z - car.vel.z * f.x, car.vel.x * f.x + car.vel.z * f.z)) * 57.3; };
    for (let i = 0; i < 420; i++) { step(car, { feel: 'drift', throttle: i > 250 ? .75 : .9, steer: i < 250 ? 0 : i < 280 ? 1 : Math.max(-1, Math.min(1, .12 + (28 - slip()) * .03)), handbrake: i > 262 && i < 278 }, place, 1 / 60); const t = performance.now(); fx.update(1 / 60, car, contactPoints(car, at), camera, 1); ms += performance.now() - t; }
    box.position.copy(car.pos); box.quaternion.copy(car.quat); if (pose === 'behind') { const b = new T.Vector3(car.vel.x, 0, car.vel.z).normalize(); camera.position.copy(car.pos).addScaledVector(b, -9).add(new T.Vector3(0, 3, 0)); } else camera.position.set(car.pos.x + 13, 6, car.pos.z - 14); camera.lookAt(car.pos.x, .5, car.pos.z);
    fx.update(0, car, at, camera, 1); const calls = empty() - base, target = new T.WebGLRenderTarget(300, 170, { type: T.FloatType }), px = new Float32Array(300 * 170 * 4); renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.readRenderTargetPixels(target, 0, 0, 300, 170, px); renderer.setRenderTarget(null); const bad = px.some(v => !Number.isFinite(v) || v < 0);
    const marks = scene.children.at(-1).material.uniforms.uN.value; car.pos.x += 300; fx.update(1 / 60, car, contactPoints(car, at), camera, 1); fx.update(1 / 60, car, contactPoints(car, at), camera, 1); const gap = scene.children.at(-1).material.uniforms.uN.value - marks; car.pos.x -= 300; empty(); const url = renderer.domElement.toDataURL('image/jpeg', .9);
    fx.clear(); const after = empty() - base; fx.setQuality('low'); fx.dispose(); return { calls, bad, marks, gap, after, ms: ms / 420, kmh: Math.round(car.speedKmh), url };
  }, [surface, wet, pose]);
  for (const [name, ...a] of [['dry', 'tarmac', false], ['wet', 'tarmac', true, 'behind'], ['dirt', 'dirt', false], ['sand', 'sand', false, 'behind']]) {
    const { url, ...r } = await run(...a); console.log(name, JSON.stringify({ ...r, ms: +r.ms.toFixed(3) })); assert(r.calls === 2 && !r.bad && r.after === 0, name + ' draw calls or pixels'); assert(r.marks > 40, name + ' leaves marks'); assert(r.gap === 0, name + ' no mark across a jump');
    if (process.argv[2]) { mkdirSync(new URL('../tools/out/', import.meta.url), { recursive: true }); writeFileSync(new URL(`../tools/out/effects-${name}.jpg`, import.meta.url), Buffer.from(url.split(',')[1], 'base64')); }
  }
  await browser.close(); assert.deepEqual(problems, []);
}
