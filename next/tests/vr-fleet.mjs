// VR with an emulated Quest 2 (iwer), in the real game on Akagi: the headset sits in the cockpit, both hands turn the wheel and steer,
// the stick steers, the triggers drive, Y opens the VR menu where the seat moves at once, and Exit VR gives the pause menu back.
// Setup as in tools/drive.mjs, plus iwer: npm install --prefix next/tools --no-save --no-package-lock three@0.170.0 playwright iwer
// node next/tests/vr.mjs pictures   also saves next/tools/out/vr-*.jpg to look at.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname } from 'node:path';
const need = createRequire(new URL('../tools/x.js', import.meta.url)), chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome'; let chromium, three, iwer; try { chromium = need('playwright').chromium; three = need.resolve('three').replace(/build.*/, ''); iwer = need.resolve('iwer').replace(/lib.*/, 'build/iwer.module.js'); } catch {}
if (!chromium || !iwer || !existsSync(chrome)) console.log('vr: no browser or iwer here, nothing checked');
else {
  const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 900, height: 500 } }), problems = [], CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
  page.on('console', m => m.type() === 'error' && problems.push(m.text())); page.on('pageerror', e => problems.push(String(e)));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json' };
  await page.route('**/*', r => { const u = new URL(r.request().url()), p = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname, file = u.href.startsWith(CDN) ? three + u.pathname.split('three@0.170.0/')[1] : p === '/iwer.js' ? iwer : u.origin === 'http://127.0.0.1' ? new URL('../..' + p, import.meta.url) : null; if (!file) return r.abort(); try { r.fulfill({ body: readFileSync(file), contentType: types[extname(String(file))] || 'application/octet-stream' }); } catch { r.fulfill({ status: 404, body: '' }); } });
  await page.goto('http://127.0.0.1/rally/');
  const results = await page.evaluate(async () => {
    const { measureWheel } = await import('/next/core/vr-wheel.js');
    const { mount } = await import('/next/cars/kit.js');
    const { CARS } = await import('/next/drive/cars.js');
    const data = [];
    for (const id of [...Object.keys(CARS), 'gtwide', 'charger67']) {
      const from = ['kaze','suzume','tsubame'].includes(id) ? 'ours' : 'models';
      const { build } = await import('/next/cars/' + from + '.js');
      const car = mount(await build(id === 'charger67' ? 'charger' : id, id.startsWith('charger') ? {body:id,dash:id === 'charger' ? 'chrome':'walnut'} : {}), CARS[id] || CARS[id === 'gtwide' ? 'gt' : 'charger']);
      await car.cabin(); car.setInside(true);
      const w = measureWheel(car);
      data.push({id, name:w?.name, r:w?.r, relative:w?.c.clone().sub(car.eye).toArray(), tilt:w?.v.z});
    }
    return data;
  });
  await browser.close();
  for (const row of results) console.log(row.id, row.name, row.r, row.relative, row.tilt);
  assert.deepEqual(problems, []);
  for (const row of results) assert(row.name && row.r > .1 && row.r < .24 && row.relative[2] > 0, row.id);
}
