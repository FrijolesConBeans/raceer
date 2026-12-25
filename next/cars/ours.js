// Our own cars: the Kaze, the Suzume, the Tsubame and the Bayou. Bodies made in code (loft.js), with Gus's 350Z cockpit inside, moved to fit.
import * as T from 'three';
import { gather, model, underShadow } from './kit.js';

const CARS = { // shift = where the borrowed cockpit sits in this body, compared with the 350Z
  kaze: { body: lite => import('./kaze-body.js').then(m => m.buildZCoupe(lite)), length: 4.3, tail: [.62, .745, -2.17], head: [.56, .565, 2.06], shift: [0, 0, 0] },
  suzume: { body: lite => import('./suzume-body.js').then(m => m.buildSuzume(lite)), length: 3.9, tail: [.71, .75, -1.97], head: [.53, .583, 1.86], shift: [0, .07, .02] },
  tsubame: { body: lite => import('./tsubame-body.js').then(m => m.buildTsubame(lite)), length: 4.3, tail: [.62, .70, -2.10], head: [.62, .47, 2.08], shift: [0, -.215, .30] },
  bayou: { body: lite => import('./bayou-body.js').then(m => m.buildBayou(lite)), blower: lite => import('./bayou-blower.js').then(m => m.buildBlower(lite)), length: 4.75, tail: [.62, .745, -2.36], head: [.67, .59, 2.44], shift: [0, .035, -.21] },
};

export async function build(id, { lite = false, police = false } = {}) {
  const C = CARS[id], blower = await C.blower?.(lite), pulley = blower?.children.find(o => o.isGroup), shift = new T.Vector3(...C.shift);
  const group = new T.Group(), body = await C.body(lite), size = new T.Box3(), v = new T.Vector3(), mats = new Set(), steeringWheel = new T.Group();
  if (blower) body.add(blower);
  body.updateMatrixWorld(true);
  body.traverse(o => { if (!o.isMesh) return; if (police && /\| (paint|copper)$/.test(o.name)) o.material.color.setHex(0x10213a);
    o.receiveShadow = !lite; o.castShadow = !lite && Math.max(...size.setFromObject(o).getSize(v).toArray()) >= .3; });
  { const skins = new Map(); for (const into of [body, ...body.children.filter(o => o.isGroup), ...(pulley ? [pulley] : [])]) gather(into, skins); } body.traverse(o => { if (o.isMesh) mats.add(o.material); });
  group.add(body, underShadow(C.length));
  const wheels = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => { const w = body.children.find(o => /spoke/.test(o.name) && Math.sign(o.position.x) === x && Math.sign(o.position.z) === z); w.rotation.order = 'YXZ'; return w; });
  const pick = k => { const out = []; body.traverse(o => { if (o.isMesh && k.test(o.name.split('|')[1] || '') && !out.includes(o.material)) out.push(o.material); }); return out; };
  const sides = new Map([...mats].map(m => [m, m.side])); let cabin = null, inside = false;
  const show = () => { if (cabin) cabin.group.visible = inside; for (const [m, out] of sides) { const side = inside ? T.FrontSide : out; if (m.side !== side) { m.side = side; m.needsUpdate = true; } } }; // one-sided shell: see-through from the seat
  return { id, group, wheels, steeringWheel, sides, eye: new T.Vector3(.382, 1.17, -.26).add(shift), lamps: { tail: pick(/red/), head: pick(/white/), reverse: [], tailAt: new T.Vector3(...C.tail), headAt: new T.Vector3(...C.head) },
    // Resolves with the cabin group once it is in the car, so the place can light it.
    cabin: () => Promise.all([model('cabin.glb'), import('./cabin-350z.js')]).then(([scene, c]) => { cabin = c.buildCabin(scene, null); cabin.group.position.copy(shift); group.add(cabin.group); show(); return cabin.group; }),
    ...(blower && { blower(on) { blower.visible = on; } }), // on or off, see custom.js
    setInside(on) { inside = on; show(); },
    gauges(dt, car, info) { if (blower?.visible) { const revs = car.rpm / 7000; pulley.rotation.z -= dt * (8 + revs * 70); blower.position.x = Math.sin(performance.now() * .09) * .0016 * (1.6 - revs); } if (inside) cabin?.update(dt, car, { ...info, wheel: steeringWheel.rotation.z }); } };
}
