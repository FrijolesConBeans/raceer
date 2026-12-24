// The coded coupe (js/z-coupe.js): wheels in the physics' places, a sane size, no broken geometry.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
let T; try { T = await import('three'); } catch { console.log('kaze: three is not installed here, skipped'); process.exit(0); }
const { buildZCoupe } = await import('../js/z-coupe.js'), car = buildZCoupe(), box = new T.Box3(), hints = readFileSync(new URL('../js/cars.js', import.meta.url), 'utf8').match(/gt: \{ r: 0\.377, pos: (\[\[.*?\]\])/)[1];
const wheels = car.children.filter(o => /10[ _]spoke/.test(o.name)).map(o => o.position.toArray()); assert.deepEqual(wheels, JSON.parse(hints), 'wheels sit on the 350Z hubs');
let tris = 0; car.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; tris += p.count / 3; for (let i = 0; i < p.array.length; i++) assert(Number.isFinite(p.array[i]) && Number.isFinite(o.geometry.attributes.normal?.array[i] ?? 0), o.name + ' has bad numbers'); });
box.setFromObject(car); const s = box.getSize(new T.Vector3()); console.log(`kaze ${s.z.toFixed(2)} x ${s.x.toFixed(2)} x ${s.y.toFixed(2)} m, ${Math.round(tris)} triangles`);
assert(s.z > 4.2 && s.z < 4.6 && s.x < 2.1 && s.y < 1.35 && box.min.y > -.01 && tris < 90000);
