// Kaze: our own coupe, body made in code. The cabin is Gus's 350Z cockpit model, fetched behind the first drive.
import * as T from 'three';
import { buildZCoupe } from './kaze-body.js';
import { model, underShadow } from './kit.js';

export async function build() {
  const group = new T.Group(), body = buildZCoupe(), size = new T.Box3(), v = new T.Vector3(), mats = new Set(), steeringWheel = new T.Group();
  body.updateMatrixWorld(true);
  body.traverse(o => { if (!o.isMesh) return; mats.add(o.material); o.receiveShadow = true; o.castShadow = Math.max(...size.setFromObject(o).getSize(v).toArray()) >= .3; });
  group.add(body, underShadow(4.3));
  const wheels = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => { const w = body.children.find(o => /spoke/.test(o.name) && Math.sign(o.position.x) === x && Math.sign(o.position.z) === z); w.rotation.order = 'YXZ'; return w; });
  const pick = k => { const out = []; body.traverse(o => { if (o.isMesh && k.test(o.name.split('|')[1] || '') && !out.includes(o.material)) out.push(o.material); }); return out; };
  const sides = new Map([...mats].map(m => [m, m.side])); let cabin = null, inside = false;
  const show = () => { if (cabin) cabin.group.visible = inside; for (const m of mats) { const side = inside ? T.FrontSide : sides.get(m); if (m.side !== side) { m.side = side; m.needsUpdate = true; } } }; // one-sided shell: see-through from the seat
  return { id: 'kaze', group, wheels, steeringWheel, eye: new T.Vector3(.382, 1.17, -.26), lamps: { tail: pick(/red/), head: pick(/white/), reverse: [], tailAt: new T.Vector3(.62, .745, -2.17), headAt: new T.Vector3(.56, .565, 2.06) },
    // Resolves with the cabin group once it is in the car, so the place can light it.
    cabin: () => Promise.all([model('cabin.glb'), import('./cabin-350z.js')]).then(([scene, c]) => { cabin = c.buildCabin(scene, null); group.add(cabin.group); show(); return cabin.group; }),
    setInside(on) { inside = on; show(); },
    gauges(dt, car, info) { if (inside) cabin?.update(dt, car, { ...info, wheel: steeringWheel.rotation.z }); } };
}
