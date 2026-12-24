import assert from 'node:assert/strict';
import { createHouston } from '../js/houston.js';
import { createCityRace, createAI, RACES } from '../js/race.js';

// Every Houston race: five physics-driven AI cars sit still on the grid, then all finish at a plausible pace,
// mostly on the road, without driving through each other.
const base = createHouston();
for (const kind of Object.keys(RACES)) {
  const t = createCityRace(base, kind), ai = createAI(t, ['m4', 'c5', 'gt', 'm4', 'c5'], () => ({})), dt = 1 / 60;
  const grid = ai.ais.map(a => ({ ...a.car.pos }));
  for (let i = 0; i < 200; i++) ai.step(dt, 'count', { lat: 0, v: 0 }, -60, 0);
  const creep = Math.max(...ai.ais.map((a, k) => Math.hypot(a.car.pos.x - grid[k].x, a.car.pos.z - grid[k].z)));
  let T = 0, steps = 0, edge = 0, overlap = 0;
  while (ai.ais.some(a => a.fin == null) && T < 900) {
    T += dt; steps++; const mid = ai.ais.reduce((s, a) => s + a.s, 0) / 5; ai.step(dt, 'race', { lat: 9, v: 0 }, mid, T);
    for (const a of ai.ais) { assert(Number.isFinite(a.car.pos.x + a.car.vel.x), kind + ': no NaN'); const n = t.nearest(a.car.pos.x, a.car.pos.z); if (n.dist > t.limit(n) - .3) edge++; }
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const A = ai.ais[i].car.pos, B = ai.ais[j].car.pos; if (Math.hypot(A.x - B.x, A.z - B.z) < 1.6) overlap++; }
  }
  const times = ai.ais.map(a => a.fin).sort((a, b) => a - b);
  console.log(kind, (t.finishS / 1000).toFixed(2) + ' km', 'grid creep', creep.toFixed(2), 'm  AI finish times', times.map(x => x?.toFixed(0)).join(' '), 's  at the kerb', (100 * edge / steps / 5).toFixed(1) + '%  overlap steps', overlap);
  assert(creep < .2, kind + ': AI holds still on the grid');
  assert(times.every(x => x != null), kind + ': every AI finishes');
  assert(times[0] > t.finishS / 60 && times[4] < t.finishS / 12, kind + ': plausible race pace');
  assert(edge / steps / 5 < .05, kind + ': AI keeps off the kerb');
  assert(overlap < 30, kind + ': AI cars do not drive through each other');
}
