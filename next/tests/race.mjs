// The city without its look, the street races and the computer drivers: everyone finishes, corners are taken properly, nobody drives through anybody.
import assert from 'node:assert/strict';
import { createEastEnd } from '../places/east-end-city.js';
import { createRace, createDriver, chase, LEVELS } from '../race/ai.js';
import { createCar, step } from '../drive/index.js';
import { corners, hitCars, headingOf } from '../drive/contact.js';
import { CARS } from '../drive/cars.js';
const DT = 1 / 60, city = createEastEnd(), kmh = v => v * 3.6;
const run = (car, n, inp, place, each) => { for (let i = 0; i < n; i++) { step(car, inp, place, DT); each?.(place.contain(car) || 0); } };
const put = (id, x, z, h, v = 0) => { const c = createCar(CARS[id], { pos: { x, y: .63, z }, heading: h }); c.vel.x = v * Math.sin(h); c.vel.z = v * Math.cos(h); return c; };

{ // Buildings are solid from the street, at speed, and a respawn is always on a road.
  let tried = 0, through = 0; const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  for (const r of city.roads.filter((r, i) => i % 9 === 0 && r.len > 30)) for (const side of [-1, 1]) { const x = (r.a[0] + r.b[0]) / 2, z = (r.a[1] + r.b[1]) / 2, h = Math.atan2(r.dz * side, -r.dx * side), c = put('gt', x, z, h, 25); let hit = 0; tried++; run(c, 150, { throttle: .5 }, city, k => hit = Math.max(hit, k)); assert(Number.isFinite(c.pos.x + c.vel.x)); if (city.data.buildings.some(b => inside(b[0], c.pos.x, c.pos.z))) through++; const back = city.recovery(c); assert(city.nearest(back.x, back.z).edge < 0, 'respawn on a road'); }
  assert.equal(through, 0, 'cars inside buildings'); console.log('city: ran at', tried, 'walls, none gave way'); assert(!city.data.buildings.some(b => inside(b[0], city.start.pos.x, city.start.pos.z)));
}
{ // Two cars meeting: momentum is shared, they part, and a hit off centre turns them.
  const a = put('gt', 0, 0, 0, 20), b = put('svj', .7, 4.4, 0, 5), before = a.vel.z * a.spec.mass + b.vel.z * b.spec.mass, hit = hitCars(a, b); assert(hit > 10 && Math.abs(a.vel.z * a.spec.mass + b.vel.z * b.spec.mass - before) < 1 && b.vel.z > a.vel.z - 1 && a.angVel.y > .05 && a.angVel.y < 3, 'contact'); }
{ // The room left for police: the same driver chasing a moving point.
  const flat = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, z: 0, dirX: 0, dirZ: 1 }] }, cop = put('c5', 0, 0, 2), prey = { x: 60, z: 60 }, d = createDriver(cop, chase(() => prey), {}); let near = 1e9;
  for (let i = 0; i < 1800; i++) { const t = i * DT; prey.x = 90 * Math.sin(t / 6); prey.z = 90 * Math.cos(t / 6); step(cop, d.drive(flat, DT), flat, DT); near = Math.min(near, Math.hypot(cop.pos.x - prey.x, cop.pos.z - prey.z)); } assert(near < 5, 'the chaser catches up ' + near); }

function race(id, level, cars, seed = 1) {
  const place = city.route(id), R = createRace(place, { cars, level, seed, laps: 1 }), stuck = new Map(), out = { worst: 0, resets: 0, off: 0, slow: [], mistakes: 0 }; let n = 0;
  const grid = R.rivals.map(r => ({ ...r.car.pos })); for (let i = 0; i < 120; i++) R.step(DT, false); R.rivals.forEach((r, i) => assert(Math.hypot(r.car.pos.x - grid[i].x, r.car.pos.z - grid[i].z) < .4, id + ' waits for green'));
  const P = place.centerline, bends = P.map((p, i) => i).filter(i => { const a = P[i - 5], b = P[i + 5]; return a && b && a.dirX * b.dirX + a.dirZ * b.dirZ < .4; }), speed = new Map();
  while (R.rivals.some(r => !r.run.finished) && R.time < 420) {
    const was = R.rivals.map(r => ({ ...r.car.pos })); R.step(DT);
    R.rivals.forEach((r, i) => { const c = r.car; assert(Number.isFinite(c.pos.x + c.vel.x + c.angVel.y), id + ' numbers'); if (Math.hypot(c.pos.x - was[i].x, c.pos.z - was[i].z) > 3) out.resets++; if (r.run.finished) return; n++; if (city.nearest(c.pos.x, c.pos.z).edge > 0) out.off++;
      const m = place.nearest(c.pos.x, c.pos.z), k = bends.findIndex(b => Math.abs(b - m.i) < 4); if (k >= 0) { const key = i + ' ' + Math.round(bends[k] / 12); speed.set(key, Math.min(speed.get(key) ?? 99, c.speedKmh)); } });
    for (let a = 0; a < cars.length; a++) for (let b = 0; b < cars.length; b++) if (a !== b) { const A = R.rivals[a].car, B = R.rivals[b].car; if (Math.hypot(A.pos.x - B.pos.x, A.pos.z - B.pos.z) > 5 || (!place.routes[0].laps && (R.rivals[a].finish || R.rivals[b].finish))) { stuck.delete(a * 9 + b); continue; } const h = headingOf(B.quat), deep = corners(A).some(([x, z]) => { const dx = x - B.pos.x, dz = z - B.pos.z; return Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) < B.spec.dims[1] / 2 - .25 && Math.abs(dx * Math.sin(h) + dz * Math.cos(h)) < B.spec.dims[0] / 2 - .25; }), t = deep ? (stuck.get(a * 9 + b) || 0) + DT : 0; stuck.set(a * 9 + b, t); out.worst = Math.max(out.worst, t); }
  }
  out.slow = [...speed.values()].sort((a, b) => a - b); out.off /= n; out.mistakes = R.rivals.reduce((s, r) => s + r.driver.mistakes, 0); return { ...out, R, times: R.standings().map(r => r.time) };
}
for (const { id, name } of city.routes) {
  const r = race(id, 'medium', ['gt', 'c5', 'm4', 'kaze', 'svj']), alone = race(id, 'medium', ['c5']), mid = alone.slow[alone.slow.length >> 1];
  console.log(name.padEnd(22), r.R.standings().map(q => `${q.id} ${q.time?.toFixed(1)}`).join('  '), `| corners ${mid.toFixed(0)} km/h typical alone, off the road ${(r.off * 100).toFixed(1)}%, resets ${r.resets}, longest overlap ${r.worst.toFixed(2)} s, mistakes ${r.mistakes}`);
  assert(r.times.every(Boolean), id + ' everyone finishes'); assert(r.times[4] / r.times[0] < 1.45, id + ' a close enough field'); assert(mid > 32, id + ' corners at ' + mid); assert(r.off < .08, id + ' stays on the road'); assert(r.resets < 3, id + ' resets'); assert(r.worst < .5, id + ' overlap'); assert(r.R.standings().every((q, i) => q.place === i + 1));
}
{ // Alone on the road, each level is quicker than the one below, on the same car.
  const t = Object.keys(LEVELS).map(l => race('circuit', l, ['c5']).times[0]); console.log('levels, C5 alone on the Downtown Circuit:', t.map(x => x.toFixed(1)).join(' ')); assert(t[0] > t[1] * 1.03 && t[1] > t[2] * 1.03); }
{ // A player parked across the line is driven around or waited for, and being rammed is reported.
  const place = city.route('circuit'), car = put('gt', place.centerline[60].x, place.centerline[60].z, Math.atan2(place.centerline[60].dirX, place.centerline[60].dirZ)), R = createRace(place, { cars: ['m4', 'c5'], laps: 1, player: { car, run: { progress: 0, finished: false } } }); let hurt = 0; for (let i = 0; i < 60 * 40; i++) { step(car, { handbrake: true }, place, DT); hurt = Math.max(hurt, R.step(DT)); }
  assert(R.rivals.every(r => r.run.progress > 400), 'rivals get past a parked car ' + R.rivals.map(r => r.run.progress.toFixed(0))); console.log('parked player: passed, hardest touch', hurt.toFixed(1), 'm/s'); assert(R.standings().at(-1).me); }
{ // No barriers in the street races (Gus, Dec 24, 2026): a side street is as open as in free roam, and driving down it isn't progress.
  const { createPlace } = await import('../places/houston.js'), city = createPlace(); let open = 0; for (const { id } of city.routes) { const p = city.route(id); for (const r of city.roads) { const x = (r.a[0] + r.b[0]) / 2, z = (r.a[1] + r.b[1]) / 2, n = p.nearest(x, z); if (r.w < 8 || n.dist < 25 || n.dist > 60) continue; const c = createCar(CARS.m4, { pos: { x, y: .63, z }, heading: Math.atan2(r.dx, r.dz) }), hit = p.contain(c); if (hit === 0 && Math.hypot(c.pos.x - x, c.pos.z - z) < .5) open++; else assert(city.contain(createCar(CARS.m4, { pos: { x, y: .63, z }, heading: 0 })) >= 0); } }
  assert(open > 40, 'side streets are open: ' + open); const p = city.route('sprint'); assert.equal(p.advance(100, { s: 400 }), 100, 'a short cut does not count'); console.log('open side streets beside the routes:', open); }
