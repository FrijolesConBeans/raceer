// Our own cars: the Kaze, the Suzume and the Tsubame. Bodies made in code (loft.js), with Gus's 350Z cockpit inside, moved to fit.
import * as T from 'three';
import { model, underShadow } from './kit.js';

const CARS = { // shift = where the borrowed cockpit sits in this body, compared with the 350Z
  kaze: { body: () => import('./kaze-body.js').then(m => m.buildZCoupe()), length: 4.3, tail: [.62, .745, -2.17], head: [.56, .565, 2.06], shift: [0, 0, 0] },
  suzume: { body: () => import('./suzume-body.js').then(m => m.buildSuzume()), length: 3.9, tail: [.71, .75, -1.97], head: [.53, .583, 1.86], shift: [0, .07, .02] },
  tsubame: { body: () => import('./tsubame-body.js').then(m => m.buildTsubame()), length: 4.3, tail: [.62, .70, -2.10], head: [.62, .47, 2.08], shift: [0, -.215, .30] },
};

export async function build(id) {
  const C = CARS[id], shift = new T.Vector3(...C.shift);
  const group = new T.Group(), body = await C.body(), size = new T.Box3(), v = new T.Vector3(), mats = new Set(), steeringWheel = new T.Group();
  body.updateMatrixWorld(true);
  body.traverse(o => { if (!o.isMesh) return; mats.add(o.material); o.receiveShadow = true; o.castShadow = Math.max(...size.setFromObject(o).getSize(v).toArray()) >= .3; });
  group.add(body, underShadow(C.length));
  const wheels = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => { const w = body.children.find(o => /spoke/.test(o.name) && Math.sign(o.position.x) === x && Math.sign(o.position.z) === z); w.rotation.order = 'YXZ'; return w; });
  const pick = k => { const out = []; body.traverse(o => { if (o.isMesh && k.test(o.name.split('|')[1] || '') && !out.includes(o.material)) out.push(o.material); }); return out; };
  const sides = new Map([...mats].map(m => [m, m.side])); let cabin = null, inside = false;
  const show = () => { if (cabin) cabin.group.visible = inside; for (const m of mats) { const side = inside ? T.FrontSide : sides.get(m); if (m.side !== side) { m.side = side; m.needsUpdate = true; } } }; // one-sided shell: see-through from the seat
  return { id, group, wheels, steeringWheel, eye: new T.Vector3(.382, 1.17, -.26).add(shift), lamps: { tail: pick(/red/), head: pick(/white/), reverse: [], tailAt: new T.Vector3(...C.tail), headAt: new T.Vector3(...C.head) },
    // Resolves with the cabin group once it is in the car, so the place can light it.
    cabin: () => Promise.all([model('cabin.glb'), import('./cabin-350z.js')]).then(([scene, c]) => { cabin = c.buildCabin(scene, null); cabin.group.position.copy(shift); group.add(cabin.group); show(); return cabin.group; }),
    setInside(on) { inside = on; show(); },
    gauges(dt, car, info) { if (inside) cabin?.update(dt, car, { ...info, wheel: steeringWheel.rotation.z }); } };
}
