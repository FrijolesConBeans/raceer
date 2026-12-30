// node next/tools/leaks.mjs [rounds] [part of a trip's name]   Does the game give back what it takes? Goes round and round: city, race, another car, another build, drift, the garage, back to the menu; and in Rally
// from place to place. After every round everything unused is collected and what is left is counted. The numbers may wobble; they must not climb. Setup as in drive.mjs.
import { visit } from './bench.mjs';
const rounds = +process.argv[2] || 4, five = ['c5', 'm4', 'a80', 'mustang', 'charger'], H = o => ({ place: 'houston', route: null, race: null, car: 'gt', ...o });
const TRIPS = {
  'inside one city': { url: '/roam/', stay: true, steps: [H(), H({ route: 'market', race: { cars: five, level: 'medium', laps: null } }), H({ car: 'c5' }), H({ car: 'svj' }), H({ route: 'market' }), H()] },
  'city, menu, garage': { url: '/roam/', steps: [H(), 'leave', 'garage gt', 'garage c5', 'leave'] },
  'place to place': { url: '/rally/', steps: ['akagi', 'momiji', 'desert'].map(place => ({ place, route: null, race: null, car: 'gt' })).concat('leave') },
};
let bad = 0;
const only = process.argv[3]; for (const [name, trip] of Object.entries(TRIPS)) { if (only && !name.includes(only)) continue;
  const { browser, page, errors } = await visit(trip), rows = [];
  for (let n = 0; n <= rounds; n++) {
    for (const s of trip.steps) {
      if (s === 'leave') await page.evaluate(() => { __dusk.app.showcase(null); __dusk.app.leave(); });
      else if (typeof s === 'string') { await page.evaluate(id => __dusk.app.showcase(id), s.split(' ')[1]); await page.waitForTimeout(2500); }
      else { await page.evaluate(o => { __dusk.stay = true; return __dusk.start(o); }, s); await page.waitForFunction(() => window.__dusk.game && !window.__dusk.menu.open); await page.waitForTimeout(700); }
    }
    await page.waitForTimeout(500);
    rows.push(await page.evaluate(() => { for (let i = 0; i < 4; i++) gc(); const B = __gl, g = __dusk.game; let objects = 0; g?.scene.traverse(() => objects++); return { heap: performance.memory.usedJSHeapSize / 1e6, textures: B.tex / 1e6, geometry: B.buf / 1e6, programs: g?.renderer.info.programs.length ?? 0, objects, dom: document.getElementsByTagName('*').length, canvases: document.querySelectorAll('canvas').length, listeners: B.listeners }; }));
    console.log(name.padEnd(20), 'round', n, JSON.stringify(Object.fromEntries(Object.entries(rows.at(-1)).map(([k, v]) => [k, Math.round(v * 10) / 10]))));
  }
  // The first round fills what is kept on purpose (models, code). From the second on nothing may grow by more than a little.
  const a = rows[1], z = rows.at(-1), keys = trip.stay ? ['heap', 'textures', 'geometry', 'programs', 'objects', 'dom', 'listeners'] : ['heap', 'textures', 'geometry', 'dom', 'canvases', 'listeners'];
  for (const k of keys) if (z[k] > a[k] * 1.04 + 3) { bad++; console.log(`  ${k} climbs: ${a[k].toFixed(1)} to ${z[k].toFixed(1)}`); }
  for (const e of new Set(errors)) console.log('  error:', e); bad += errors.length; await browser.close();
}
console.log(bad ? 'something is not given back' : 'nothing piles up'); process.exitCode = bad ? 1 : 0;
