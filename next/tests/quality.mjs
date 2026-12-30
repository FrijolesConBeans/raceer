// Automatic quality on made-up computers: it must find the right step quickly and then leave the picture alone.
import assert from 'node:assert/strict';
import { createQuality, LEVELS } from '../core/quality.js';
const COST = { low: .62, medium: .85, high: 1.15 }; // drawing cost per pixel at each level, roughly as measured
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
// power = ms this computer needs for Medium at full size; hz = its screen; load(t) = how heavy the view is; a hitch now and then.
function play(power, { hz = 60, minutes = 12, load = () => 1, screen = 1.5 } = {}) {
  let now, t = 0, slow = 0, late = 0; const changes = [], Q = createQuality(q => { now = q; changes.push([t, q.level, +q.res.toFixed(2)]); }, screen); Q.choose('auto'); Q.settle(); const full = LEVELS.medium.res ** 2 * COST.medium, tick = 1000 / hz;
  while (t < minutes * 60) { const gpu = power * load(t) * now.res ** 2 * COST[now.level] / full + 1.5, need = gpu * (1 + (rnd() - .5) * .12), ms = Math.ceil(need / tick - .02) * tick + (rnd() < .004 ? 60 : 0); Q.frame(ms); t += ms / 1000; if (t > 60) { late += ms; if (ms > 25) slow += ms; } }
  const settled = changes.filter(c => c[0] > 45), last = changes.at(-1); return { changes: changes.length - 1, settledAt: +(changes.filter(c => c[0] < 60).at(-1)[0]).toFixed(0), after: settled.length, end: `${last[1]} ${last[2]}`, slow: slow / late, list: changes };
}
const show = (name, r) => console.log(name.padEnd(34), `${r.changes} changes, ${r.after} after 45 s, ends on ${r.end}, ${(r.slow * 100).toFixed(1)}% of the time under 40 fps`);
for (const [name, power, want] of [['very fast', 3, 'high 1.5'], ['fast', 8, 'high'], ['a good laptop', 12, null], ['just enough for Medium', 14.5, 'medium'], ['a weak laptop', 22, null], ['very weak', 36, 'low'], ['hopeless', 90, 'low 0.6']]) {
  const r = play(power); show(name + ` (${power} ms)`, r); assert(r.after <= 4, `${name} keeps changing: ${JSON.stringify(r.list)}`); assert(r.list.filter(c => c[0] > 300).length === 0, name + ' still moving after 5 minutes'); if (want) assert(r.end.startsWith(want), name + ' ends on ' + r.end); if (power < 40) assert(r.slow < .035, name + ' stays slow') /* the hitches alone are 1.5% */;
}
{ const r = play(16, { hz: 144 }); show('144 Hz screen', r); assert(r.after <= 4); }
{ const r = play(13, { load: t => t % 40 < 20 ? 1.35 : .8 }); show('heavy and light every 20 s', r); assert(r.changes <= 12, 'bounces with the view ' + r.changes); }
{ const r = play(9, { load: t => t > 200 && t < 230 ? 3 : 1 }); show('one bad half minute', r); assert(r.end.startsWith('high'), 'comes back up afterwards'); }
{ let q; const Q = createQuality(x => q = x, 1.5); Q.choose('high'); for (let i = 0; i < 2000; i++) Q.frame(50); assert.equal(q.level, 'high', 'a choice by hand stays'); }
{ // Automatic starts next time where it ended, and a broken memory does no harm
  let kept, q; const make = v => { kept = v; const Q = createQuality(x => q = x, 1.5, { get: () => kept, set: r => { kept = r; } }); Q.choose('auto'); return Q; }; let Q = make(undefined); assert.equal(q.level, 'medium'); for (let i = 0; i < 600; i++) Q.frame(40); assert.equal(q.level, 'low'); const end = q.res; make(kept); assert.equal(q.res, end, 'starts where it was'); for (const bad of [null, 'x', -1, 99, 1.5]) { make(bad); assert.equal(q.level, 'medium'); } }
{ let q; const Q = createQuality(x => q = x, 1); Q.choose('ultra'); assert.deepEqual([q.level, q.name, q.res, q.shadow], ['high', 'Ultra', 1.25, 4096]); Q.choose('low'); assert.equal(q.name, 'Performance'); Q.choose('nonsense'); assert.equal(q.level, 'medium', 'an unknown choice is Automatic'); }
console.log('quality passed');
