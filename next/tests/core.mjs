// The parts of next/core that run without a browser, and the rule that the remake stands on its own.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createEvents } from '../core/events.js';
import { createSave } from '../core/save.js';
import { createQuality } from '../core/quality.js';
import { createPlace } from '../places/akagi.js';

{ const e = createEvents(); let n = 0; const off = e.on('lap', d => n += d); e.emit('lap', 2); off(); e.emit('lap', 2); e.emit('nobody'); assert.equal(n, 2); }
{ const box = {}, disk = { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }, a = createSave(disk); a.set('units', 'km/h'); a.setBest('x', { t: 60, sectors: [20, 40] });
  const b = createSave(disk); assert.equal(b.settings.units, 'km/h'); assert.equal(b.settings.quality, 'auto'); assert.equal(b.best('x').t, 60);
  assert.equal(createSave({ getItem: () => '{broken' }).settings.units, 'mph'); const blocked = createSave({ getItem() { throw 1; }, setItem() { throw 1; } }); blocked.set('fps', true); assert.equal(blocked.settings.fps, true); }
{ const S = createSave({ getItem: () => JSON.stringify({ v: 1, settings: { feel: 'drift2' }, best: { 'a/b/m4/drift2': { t: 50 }, 'a/b/m4/drift': { t: 55 }, 'c/d/gt/drift2': { t: 70 }, 'c/d/gt/drift': { t: 60 } } }), setItem() {} });
  assert.equal(S.settings.feel, 'drift'); assert.equal(S.best('a/b/m4/drift').t, 50); assert.equal(S.best('c/d/gt/drift').t, 60); assert.equal(S.best('a/b/m4/drift2'), null); }
{ let q; const Q = createQuality(x => q = x, 1.5), feed = (ms, n) => { for (let i = 0; i < n; i++) Q.frame(ms); }; Q.choose('auto'); const start = q.res; assert.equal(q.level, 'medium');
  feed(30, 45 * 8); assert.equal(q.level, 'low'); assert(q.res < start, 'a slow laptop draws less'); feed(16.7, 45 * 400); assert.equal(q.level, 'high', 'a fast one climbs'); Q.choose('low'); feed(16.7, 9999); assert.equal(q.level, 'low', 'a manual choice stays'); }
{ const p = createPlace(); for (const k of ['id', 'name', 'feel', 'surfaceAt', 'heightAt', 'normalAt', 'nearest', 'contain', 'routes', 'build']) assert(p[k] !== undefined, 'place is missing ' + k);
  assert.equal(p.surfaceAt(0, 0), 'tarmac'); const car = { pos: { x: 60, y: .6, z: 200 }, vel: { x: 5, y: 0, z: 0 }, angVel: { x: 0, y: 0, z: 0 } }; p.contain(car); assert(p.nearest(car.pos.x, car.pos.z).dist < 15.1, 'cars stay inside the barriers'); }
const next = new URL('../', import.meta.url); for (const d of ['core', 'light', 'places', 'cars', 'ui', 'drive']) for (const f of readdirSync(new URL(d, next))) if (f.endsWith('.js')) { const s = readFileSync(new URL(d + '/' + f, next), 'utf8'); assert(!/(from|import\()\s*['"][^'"]*\/js\//.test(s), f + ' imports the old game'); if (d === 'drive') assert(!/['"]three/.test(s), f + ' must run without three.js'); }
{ const main = readFileSync(new URL('core/main.js', next), 'utf8'), drive = readFileSync(new URL('drive/index.js', next), 'utf8'), sent = [...main.match(/assists: \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map(m => m[1]); assert.equal(sent.length, 3); for (const k of sent) assert(drive.includes('help.' + k), 'the driving code does not know the assist ' + k); }
console.log('core passed');

// three.js draws a see-through two-sided material twice and rebuilds it every frame unless told not to: that was a hitch at every fence.
{ const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'); assert.match(read('places/commerce-art.js'), /add\('links'.*forceSinglePass/); assert.match(read('light/effects.js'), /const ribbon = .*forceSinglePass/); }
// Houston's times of day: every one has every setting, so a new one can't leave a hole in the city's shaders.
{ const { TIMES } = await import('../places/houston-times.js'), keys = o => Object.keys(o).sort().join(), { default: assert } = await import('node:assert/strict'); for (const k in TIMES) { assert.equal(keys(TIMES[k]), keys(TIMES.night), k); assert(/vec3 sky\(vec3 d,vec3 sun\)/.test(TIMES[k].sky) && /vec3 night\(vec3 p\)/.test(TIMES[k].lit), k); } }

// A partial race is a retry even after closing the game. Only a win changes that, until a solo reset.
{
  let data = JSON.stringify({ v: 1, settings: { car: 'c5' }, best: { 'houston/sprint/c5/street': { t: 82 } } });
  const disk = { getItem: () => data, setItem: (_, s) => { data = s; } }, saved = () => createSave(disk);
  assert.equal(saved().streetStatus('sprint'), undefined);
  saved().markStreet('sprint');
  assert.equal(saved().streetStatus('sprint'), 'retry');
  saved().markStreet('sprint', true);
  saved().markStreet('sprint');
  saved().markStreet('milby');
  assert.equal(saved().streetStatus('sprint'), 'done');
  saved().resetStreets();
  assert.equal(saved().streetStatus('sprint'), undefined);
  assert.equal(saved().streetStatus('milby'), undefined);
  assert.equal(saved().settings.car, 'c5');
  assert.equal(saved().best('houston/sprint/c5/street').t, 82);
}
{ // Every place, route, car and feel keeps its own best time: once the line that names it ended up inside a comment.
  const { readFileSync } = await import('node:fs'), main = readFileSync(new URL('../core/main.js', import.meta.url), 'utf8');
  if (!/^\s*g\.key = g\.route && /m.test(main)) throw new Error('best times have no name');
}
