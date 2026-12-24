// What every car shares: model files, the soft shadow under the body, and turning a car's state into moving parts.
import * as T from 'three';
import { wheelLocal } from '../drive/index.js';

const files = {};
export const model = name => files[name] ||= Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')])
  .then(([g, m]) => new g.GLTFLoader().setMeshoptDecoder(m.MeshoptDecoder).loadAsync(new URL('../../models/' + name, import.meta.url).href)).then(g => g.scene).catch(e => { delete files[name]; throw e; });

export function underShadow(length) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(32, 64, 4, 32, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.55, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 128);
  const m = new T.Mesh(new T.PlaneGeometry(2.5, length + .8), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, color: 0x0c1016, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = .03; m.renderOrder = 1; return m;
}

// Put a look { group, wheels, steeringWheel, eye, gauges, setInside } on a car spec. The look's origin is the ground under
// the wheels, the physics' origin is the middle of the body.
export function mount(look, spec) {
  const holder = new T.Group(), rest = [0, 1, 2, 3].map(i => wheelLocal(spec, i)), at = look.wheels.map(w => w.position.clone());
  look.group.position.set(0, rest[0].y - at[0].y, (rest[0].z + rest[2].z - at[0].z - at[2].z) / 2); holder.add(look.group);
  return { ...look, holder, eye: look.eye.clone().add(look.group.position),
    pose(pos, quat, car, dt) {
      holder.position.copy(pos); holder.quaternion.copy(quat);
      car.wheels.forEach((w, i) => { const v = look.wheels[i]; v.rotation.x = w.spin; if (i < 2) v.rotation.y = w.steer; v.position.y = at[i].y + w.y - rest[0].y; });
      look.steeringWheel.rotation.z = -car.steerAngle * 4; look.gauges(dt, car);
    } };
}
