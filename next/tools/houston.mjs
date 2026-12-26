// node next/tools/houston.mjs (same setup as drive.mjs). Plays the real pages: the tutorial, the race colors, where traffic may be, and the
// unlock code. Pictures go to next/tools/out/. For the cost of traffic: node next/tools/houston.mjs cost
import assert from 'node:assert/strict';
import { openGame } from './page.mjs';

const only = process.argv[2], started = (rep = 0, events = {}) => ({ v: 1, money: 5000, rep, car: 'kaze', cars: { kaze: { paid: 0 } }, events });
const save = (settings = {}) => ({ v: 1, settings: { houstonTour: true, traffic: 'high', ...settings }, best: {}, streets: {}, drifts: {} });
const run = async (name, fn) => { if (only && only !== name) return; const t = Date.now(); await fn(); console.log('ok', name, ((Date.now() - t) / 1000).toFixed(0) + ' s'); };
const click = (page, text) => page.evaluate(text => { const b = [...document.querySelectorAll('#menu .rows button')].find(b => b.textContent.includes(text)); if (!b) throw new Error('no ' + text + ' in ' + document.querySelector('#menu').innerText); b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); }, text);
const out = page => page.evaluate(() => __dusk.game.traffic?.cars.length || 0), seen = page => page.evaluate(() => !!__dusk.game.civilians?.group.children.some(m => m.visible));
const tick = (page, n) => page.evaluate(n => { __dusk.draw = false; for (let i = 0; i < n; i++) { if (i > n - 3) __dusk.draw = true; __tick(); } }, n); // only the last pictures are drawn
const settle = page => page.evaluate(() => new Promise(r => setTimeout(r, 600)));

await run('tutorial', async () => {
  for (const [name, o] of [['laptop', { width: 1363, height: 617 }], ['phone', { width: 750, height: 343, phone: true }], ['upright', { width: 390, height: 844, phone: true }]]) {
    const g = await openGame('/roam/', { ...o, storage: { 'dusk.save': save({ houstonTour: false }), 'dusk.street': started() } }), { page } = g;
    await click(page, 'Career'); await page.waitForTimeout(1500);
    const pages = [];
    for (let i = 0; i < 6; i++) {
      const text = await page.evaluate(() => ({ title: document.querySelector('#menu h1').textContent, note: document.querySelector('#menu .panel>p').textContent, lit: [...document.querySelectorAll('.lit')].map(b => b.innerText.replace(/\n+/g, ' ')), wide: document.documentElement.scrollWidth <= innerWidth }));
      assert.ok(text.wide); pages.push(text); await g.shot(`tour-${name}-${i}`); await click(page, i < 5 ? 'Next' : 'Finish');
    }
    if (name === 'laptop') console.log(pages.map(p => `${p.title}: ${p.note} [${p.lit.join(', ')}]`).join('\n'));
    assert.match(pages[0].note, name === 'laptop' ? /W for gas|RT for gas/ : /pedal/);
    assert.equal(await page.evaluate(() => document.querySelector('#menu h1').textContent), 'Career');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dusk.save')).settings.houstonTour), true);
    if (name === 'laptop') { await page.keyboard.press('ArrowRight'); await page.evaluate(() => __press(1)); }
    assert.deepEqual(g.errors, []); await g.close();
  }
});

await run('markers', async () => {
  const drive = { place: 'houston', route: null, car: 'kaze', career: 'street' }, light = p => p.evaluate(() => { const g = __dusk.game; const s = g.base.spots.find(s => s.id === 'congress'); return s.status || 'fresh'; });
  for (const [name, rep, events, want, first] of [
    ['level 1', 0, {}, 'fresh', 'Congress Warm Up'], ['lost it', 0, { 'congress-1': { best: 3, done: false } }, 'retry', 'Congress Warm Up'], ['won it', 0, { 'congress-1': { best: 1, done: true } }, 'done', ''],
    ['won it, level 7', 1800, { 'congress-1': { best: 1, done: true } }, 'next', 'Congress Payback'], ['lost the new one', 1800, { 'congress-1': { best: 1, done: true }, 'congress-2': { best: 4, done: false } }, 'next', 'Congress Payback'],
    ['won both', 1800, { 'congress-1': { best: 1, done: true }, 'congress-2': { best: 1, done: true } }, 'done', ''] ]) {
    const g = await openGame('/roam/', { storage: { 'dusk.save': save({ traffic: 'off' }), 'dusk.street': started(rep, events) } }), { page } = g;
    await click(page, 'Career'); await page.evaluate(() => { __auto = true; }); await click(page, 'Drive'); await g.loaded();
    assert.equal(await light(page), want, name);
    const at = await page.evaluate(() => { const s = __dusk.game.base.spots.find(s => s.id === 'congress'); return [s.x, s.z]; });
    await g.put(at[0] - 22, at[1], 1, 0); await tick(page, 6); await g.shot('mark-' + name.replace(/\W+/g, '-'));
    await g.put(at[0], at[1], 1, 0); await tick(page, 4); await page.keyboard.press('Enter'); await tick(page, 3); await page.waitForTimeout(300);
    const menu = await page.evaluate(() => ({ title: document.querySelector('#menu h1')?.textContent, on: document.querySelector('#menu .rows .on')?.innerText.replace(/\n+/g, ' ') }));
    assert.match(menu.title, /Congress/, name); if (first) assert.match(menu.on, new RegExp(first, 'i'), name); console.log(' ', name + ':', want, '|', menu.on);
    if (name === 'won it') { // the level that opens the second race, reached in the middle of a drive
      await page.keyboard.press('Escape'); await tick(page, 3);
      const blue = await page.evaluate(() => { __dusk.app.street.state.rep = 1800; __dusk.app.events.emit('unlock', { kind: 'level', level: 7, list: [] }); let n = 0; __dusk.game.scene.traverse(o => { if (o.material?.color?.getHexString?.() === '428aff' && o.visible) n++; }); return n; });
      assert.ok(blue >= 1, 'turns blue without a reload');
    }
    if (name === 'won it, level 7') { await page.reload(); await page.waitForSelector('.rows button'); await click(page, 'Career'); await click(page, 'Drive'); await g.loaded(); assert.equal(await light(page), 'next', 'after a reload'); }
    assert.deepEqual(g.errors, []); await g.close();
  }
});

await run('traffic', async () => {
  const g = await openGame('/roam/', { storage: { 'dusk.save': save(), 'dusk.street': started(1800) } }), { page } = g, roam = { place: 'houston', route: null, race: null, car: 'gt', feel: 'street' };
  const where = []; // fewer than asked for is fine: without a graphics card the game thins it out
  const look = async (name, want) => { await settle(page); await tick(page, 4); const n = await out(page); where.push(`${name}: ${n}`); console.log('  ', name, n); assert.ok(want ? n > 0 && n <= want : !n, name); assert.equal(await seen(page), want > 0, name + ', drawn'); };
  await page.waitForTimeout(1500);
  await g.start(roam); await look('free roam', 12);
  for (const [k, n] of [['low', 4], ['off', 0], ['medium', 8], ['high', 12]]) { await page.evaluate(k => { __dusk.app.save.set('traffic', k); __dusk.app.setTraffic(); }, k); await settle(page); await tick(page, 700); const now = await out(page); where.push(`setting ${k}: ${now}`); assert.ok(n ? now > 0 && now <= n : now === 0, `${k} ${now}`); }
  // Hitting them: no heat, no reward.
  const hits = await page.evaluate(() => { const G = __dusk.game, c = G.car; let n = 0, most = 0, loose = 0; __dusk.draw = false; for (let k = 0; k < 6; k++) { const u = G.traffic.cars.filter(u => !u.loose)[0], s = Math.sin(u.h), z = Math.cos(u.h); c.pos = { x: u.car.pos.x - s * 9, y: .63, z: u.car.pos.z - z * 9 }; c.quat = { ...u.car.quat }; c.vel = { x: s * 22, y: 0, z: z * 22 }; c.angVel = { x: 0, y: 0, z: 0 }; G.police.heat.reset?.(); for (let i = 0; i < 50; i++) { __tick(); if (u.loose) loose++; most = Math.max(most, G.police.heat.level); } n++; } __dusk.draw = true; return { n, most, loose }; });
  assert.ok(hits.loose > 0, 'the cars were hit'); console.log('  hits', JSON.stringify(hits));
  await page.evaluate(async () => { (await __dusk.app.together()).join('TEST77'); }); await look('an open room, nobody in it', 0);
  await page.evaluate(() => __dusk.app.pals.leave()); await settle(page); await tick(page, 300); assert.ok(await out(page) > 0, 'back when the room closes');
  await g.start({ ...roam, route: 'congress', race: { cars: ['kaze'], level: 'easy', laps: null } }); await look('a race', 0);
  await g.start({ place: 'houston', route: 'slide', car: 'gt', drift: true }); await look('a drift trial', 0);
  await g.start({ place: 'houston', route: null, car: 'kaze', career: 'street' }); await look('career drive', 12);
  const job = await page.evaluate(() => __dusk.app.street.events().find(e => e.kind === 'pursuit').id);
  await page.evaluate(() => { __auto = true; }); await page.evaluate(id => __dusk.app.enter(__dusk.app.street.events().find(e => e.id === id)), job); await page.waitForTimeout(4000); await g.loaded(); await look('a pursuit job', 0);
  console.log('  ' + where.join(', ')); assert.deepEqual(g.errors.filter(e => !/WebSocket|relay|Trystero/i.test(e)), []); await g.close();
  const r = await openGame('/rally/', { storage: { 'dusk.save': save() } }); await r.start({ place: 'akagi', route: null, race: null, car: 'gt', feel: 'street' }); await tick(r.page, 5); assert.equal(await out(r.page), 0, 'Rally'); assert.deepEqual(r.errors, []); await r.close();
});

await run('secret', async () => {
  const kept = p => p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), banner = p => p.evaluate(() => !!document.querySelector('#unlocked'));
  const ways = {
    async keyboard(page) { for (const k of ['Up', 'Up', 'Down', 'Down', 'Left']) await page.keyboard.press('Arrow' + k); },
    async controller(page) { await page.evaluate(() => { for (const i of [12, 12, 13, 13, 14]) __press(i); }); },
    async mouse(page) { await page.mouse.move(700, 150); for (const d of [-120, -120, 120, 120]) { await page.mouse.wheel(0, d); await page.waitForTimeout(60); } await page.mouse.click(700, 150); },
  };
  for (const site of ['/roam/', '/rally/']) for (const how in ways) {
    const g = await openGame(site, { storage: { 'dusk.save': save(), 'dusk.street': started() } }), { page } = g; await page.waitForTimeout(800);
    await page.evaluate(() => __dusk.app.save.set('fps', false)); const before = await kept(page);
    await ways[how](page); await page.waitForTimeout(300); assert.ok(await banner(page), site + ' ' + how);
    const all = await page.evaluate(() => { const S = __dusk.app.street, a = { money: S.money, level: S.level, cars: S.cars.length, locked: S.events().filter(e => e.level > S.level).length }; S.buyCar('c5'); S.finish('congress-1', { place: 1 }); __dusk.app.save.set('volume', 3); __dusk.app.save.set('fps', true); return a; });
    if (site === '/roam/') { await g.shot('secret-' + how); if (how === 'keyboard') { await click(page, 'Career'); await page.waitForTimeout(1200); await g.shot('secret-career'); await click(page, 'Parts shop'); await page.waitForTimeout(900); await g.shot('secret-parts'); console.log('  ', JSON.stringify(all)); } }
    assert.equal(await kept(page), before, 'nothing was written');
    await page.reload(); await page.waitForSelector('.rows button'); assert.equal(await kept(page), before); assert.equal(await banner(page), false);
    assert.deepEqual(await page.evaluate(() => [__dusk.app.street.money, __dusk.app.street.level, __dusk.app.street.cars.length]), [5000, 1, 1]);
    assert.deepEqual(g.errors, []); await g.close();
  }
});

if (only === 'cost') { // the same drive, traffic off and on
  for (const phone of [false, true]) for (const traffic of phone ? ['off', 'low'] : ['off', 'medium', 'high']) {
    const g = await openGame('/roam/', { ...(phone ? { width: 750, height: 343, phone } : {}), storage: { 'dusk.save': save({ traffic }) } }), { page } = g;
    await page.waitForTimeout(1500); await g.start({ place: 'houston', route: null, race: null, car: 'gt', feel: 'street' });
    const r = await page.evaluate(() => { const G = __dusk.game, R = G.renderer, c = R.getContext(), px = new Uint8Array(4), draws = [], tris = [], whole = []; __pad.buttons[7] = { pressed: true, value: .5 };
      for (let i = 0; i < 240; i++) {
        __dusk.draw = i > 200; const t = performance.now(); __tick(); if (i <= 200) continue;
        c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px); // waits until the picture is really finished
        if (i > 205) { whole.push(performance.now() - t); draws.push(R.info.render.calls); tris.push(R.info.render.triangles); }
      }
      const mid = a => a.sort((x, y) => x - y)[a.length >> 1];
      return { cars: G.traffic?.cars.length || 0, frame: +mid(whole).toFixed(0), draws: mid(draws), triangles: mid(tris) }; });
    console.log(phone ? 'phone' : 'laptop', traffic.padEnd(6), JSON.stringify(r)); await g.close();
  }
}
