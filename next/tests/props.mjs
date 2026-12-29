// What stands beside the roads: nothing on the road, always one draw, and a car that hits something feels nothing of it.
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { test } from 'node:test';

let three; try { three = new URL('./', nodeModule.createRequire(new URL('../tools/x.js', import.meta.url)).resolve('three').replace(/^/, 'file://')).href; } catch {}
const skip = !three || !nodeModule.registerHooks ? 'needs three.js in next/tools and Node 22.15' : false; let T, K;
if (!skip) {
  nodeModule.registerHooks({ resolve(name, from, next) { if (name === 'three') return { url: three + 'three.module.js', shortCircuit: true, format: 'module' }; const r = next(name, from); return /\/(next|data)\//.test(r.url) && !/node_modules|\.mjs$/.test(r.url) ? { ...r, format: 'module' } : r; } });
  T = await import('three'); K = () => ({ scene: new T.Scene(), up: new T.Vector3(0, 1, 0), dress: (k, m) => m, lambert: () => new T.MeshLambertMaterial({ vertexColors: true }), tint: g => g, M: { turf: new T.MeshLambertMaterial() }, carpet: new T.PlaneGeometry(), view: { extras: [] } });
}

test('Houston: thousands of things, none of them on a road, in a wall or in a pole', { skip }, async () => {
  const { createPlace } = await import('../places/houston.js'), { streetLife } = await import('../places/street-life.js'), city = createPlace(), k = K(), life = streetLife(k, city, new T.MeshBasicMaterial());
  const east = new Set(city.roads.slice(-city.eastRoads)); for (const r of city.roads) { (east.has(r) ? life.east : life.downtown)(r); life.signs(r); }
  const loose = life.P.all.filter(o => o.kind.loose); assert(loose.length > 3000, `${loose.length} things`);
  for (const o of loose) { assert(city.nearest(o.x, o.z).edge > .25, `on the road at ${o.x.toFixed()}, ${o.z.toFixed()}`); assert(!city.wallAt(o.x, o.z), 'inside a building'); }
  for (const s of [...city.spots, ...city.shops]) assert(!loose.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 8.5), `${s.name || s.id} is clear`);
  for (const level of ['low', 'medium', 'high']) { life.P.setQuality({ level }); life.P.update(1 / 60, new T.Vector3(-300, .6, 40), new T.Quaternion()); assert(life.P.shown > 20 && life.P.shown <= { low: 130, medium: 300, high: 520 }[level], `${level}: ${life.P.shown}`); }
  assert.equal(k.scene.children.length, 1, 'one draw for all of it'); console.log(loose.length, 'things in Houston');
});

test('the rally roads are clear from edge to edge', { skip }, async () => {
  const { roadside } = await import('../places/roadside.js');
  for (const [id, load] of [['akagi', () => import('../places/akagi-layout.js').then(m => m.createAkagiLayout())], ['momiji', () => import('../places/momiji.js').then(m => m.createPlace())], ['desert', () => import('../places/desert.js').then(m => m.createPlace())]]) {
    const layout = await load(), P = roadside(K(), layout, id); assert(P.all.length > 150, `${id}: ${P.all.length}`); for (const o of P.all) assert(layout.nearest(o.x, o.z).dist > (layout.halfWidth || 7) + .4, `${id}: something on the road`);
  }
});

test('a hit sends it flying, the car feels nothing, and later it stands again', { skip }, async () => {
  const { createProps, shape } = await import('../light/props.js'), k = K(), P = createProps(k, { cone: { loose: 4, r: .2, at: 20, hide: 80, near: shape([['box', .3, .7, .3, 0, .35, 0, 0xff0000]]) }, wall: { loose: 0, at: 20, hide: 80, near: shape([['box', 1, 1, 1, 0, .5, 0, 0xffffff]]) } }, new T.MeshBasicMaterial());
  const cone = P.put('cone', 0, 0, 30), fixed = P.put('wall', 0, 0, 40), pos = new T.Vector3(0, .6, 0), quat = new T.Quaternion(); let hits = 0;
  for (let i = 0; i < 240; i++) { pos.z = i * 25 / 60; const before = pos.clone(); P.update(1 / 60, pos, quat); hits += P.knocks.length; assert(pos.equals(before) && quat.w === 1, 'the car is where it was'); }
  assert.equal(hits, 1); assert(cone.m && Number.isFinite(cone.fly.pos.x + cone.fly.pos.y + cone.fly.pos.z) && cone.fly.pos.z > 32 && cone.fly.pos.y > -.5, 'it flew'); assert(!fixed.m, 'fixed things stay');
  for (let i = 0; i < 900; i++) P.update(1 / 60, pos.set(0, .6, 400 + i), quat); P.update(1 / 60, pos.set(0, .6, 400), quat); P.update(1 / 60, pos.set(0, .6, 90), quat); assert(!cone.m, 'put back while nobody looked');
  P.dispose();
});

test('the grass is the same grass every time you come back', { skip }, async () => {
  const { createTurf } = await import('../light/turf.js'), k = K(), turf = createTurf(k, k.carpet, k.M.turf, (x, z, dice) => dice() < .5 ? [0, .1, 0x00ff00, 1] : null, { cell: 4, per: 6, reach: 16 }), at = p => { for (let i = 0; i < 60; i++) turf.update(1 / 60, p); return [...turf.mesh.instanceMatrix.array].reduce((s, x, i) => s + x * (i % 97), 0); };
  const here = at(new T.Vector3(10, 0, 10)); for (let x = 10; x < 200; x += 3) turf.update(1 / 60, new T.Vector3(x, 0, 10)); assert.notEqual(at(new T.Vector3(200, 0, 10)), here); assert.equal(at(new T.Vector3(10, 0, 10)), here); turf.dispose(); assert.equal(k.scene.children.length, 0);
});
