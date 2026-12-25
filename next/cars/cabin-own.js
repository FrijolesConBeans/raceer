// Cockpits from Gus's own Blender files. next/tools/own-cars.mjs put every needle on its own pivot, pointing straight up. The scales were measured on the dials:
// [degrees at zero, degrees for 1 rpm or 1 mph, top of the scale]; fuel and temp are [degrees when empty, degrees when full].
import * as T from 'three';

const CABINS = {
  a80: { slope: .2351, tach: [-126, .03226, 8200], speed: [-128, 1.42243, 184], fuel: [-61, 60], temp: [-62, 62] },
  chrome: { slope: Math.tan(8 * Math.PI / 180), tach: [-130, .0325, 8000], speed: [-130, 1.7333, 150] }, // the Charger's two dashes. No needles of their own for fuel and temperature
  walnut: { slope: Math.tan(8 * Math.PI / 180), tach: [-130, .0325, 8000], speed: [-130, 1.7333, 150], boost: [-40, 8, 20] },
  m4: { slope: .25, tach: [-128, .031375, 8150], speed: [-128, 1.255, 204], fuel: [-75, 75], temp: [-75, 75], lights: 7, gear: [.3752, .8113, .3331] },
}, DEG = Math.PI / 180, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const BOOST = new T.Vector3(0, -Math.sin(10 * DEG), Math.cos(10 * DEG)); // its dial leans a bit more
function gearDisplay([x, y, z], lean) { // one number, drawn again only when it changes
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; const mesh = new T.Mesh(new T.PlaneGeometry(.018, .018), new T.MeshBasicMaterial({ map, transparent: true })); mesh.position.set(x, y, z); mesh.rotation.set(-lean, Math.PI, 0, 'YXZ'); let shown;
  return { mesh, set(t) { if (t === shown) return; shown = t; g.clearRect(0, 0, 64, 64); g.fillStyle = '#eef2ff'; g.font = '600 58px "Barlow Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 32, 35); map.needsUpdate = true; } };
}
export function buildOwnCabin(source, id, blown) { // blown: there is a supercharger for the boost gauge to read
  const C = CABINS[id], lean = Math.atan(C.slope), AXIS = new T.Vector3(0, -Math.sin(lean), Math.cos(lean)), group = new T.Group(), shell = source.clone(true), part = n => shell.getObjectByName(n.replace(' ', '_')) || shell.getObjectByName(n), wheel = part('Steering'), tilt = wheel.rotation.x, dials = Object.fromEntries(['tach', 'speed', 'fuel', 'temp', 'boost'].filter(n => C[n]).map(n => [n, part('Needle ' + n)])), mats = new Map(), now = { tach: 0, speed: 0 }; let warm = 0;
  group.visible = false; group.add(shell);
  shell.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; if (!mats.has(o.material)) { const m = o.material.clone(); m.side = T.FrontSide; if (m.emissive.r + m.emissive.g + m.emissive.b < .02) m.emissive.copy(m.color).multiplyScalar(/mirror/i.test(m.name) ? .1 : .30); m.envMapIntensity = .55; mats.set(o.material, m); } o.material = mats.get(o.material); }); // a little light of its own instead of lamps in the car, which would light the whole city
  const lights = Array.from({ length: C.lights || 0 }, (_, i) => { const o = part('Light ' + i), m = o.material = o.material.clone(); return { m, color: m.color.clone(), glow: m.emissive.clone().lerp(m.color, .5) }; }), gear = C.gear && gearDisplay(C.gear, lean); if (gear) group.add(gear.mesh);
  const point = (n, deg) => dials[n].quaternion.setFromAxisAngle(AXIS, deg * DEG), scale = ([zero, step, top], v) => zero + step * clamp(v, 0, top), part01 = ([a, b], f) => a + (b - a) * f;
  return { group, update(dt, car, info) {
    if (!group.visible) return; wheel.rotation.set(tilt, 0, info.wheel); const k = 1 - Math.exp(-(dt || 0) * 18), mph = Math.abs(car.speedKmh) * .621371; now.tach += (car.rpm - now.tach) * k; now.speed += (mph - now.speed) * k; warm = Math.min(1, warm + (dt || 0) / 40);
    point('tach', scale(C.tach, now.tach)); point('speed', scale(C.speed, now.speed)); if (C.fuel) { point('fuel', part01(C.fuel, .82)); point('temp', part01(C.temp, .18 + .30 * warm)); } // the engine warms up over the first 40 seconds
    if (C.boost) { const gas = info.throttle || 0, psi = blown ? 13 * gas * clamp(car.rpm / car.spec.redline, .15, 1) - 6 * (1 - gas) : 0; now.boost = (now.boost || 0) + (psi - (now.boost || 0)) * k * .5; dials.boost.quaternion.setFromAxisAngle(BOOST, (C.boost[0] + C.boost[1] * clamp(now.boost, -10, C.boost[2])) * DEG); } // psi. No blower: it rests at zero
    if (lights.length) { const red = car.spec.redline, on = clamp((now.tach / red - .7) / .27, 0, 1) * lights.length; lights.forEach((l, i) => { const lit = on > i ? 1 : 0; l.m.color.copy(l.color).multiplyScalar(lit ? 1 : .08); l.m.emissive.copy(l.glow).multiplyScalar(lit ? 1.4 : .02); }); }
    gear?.set(car.gear < 0 ? 'R' : car.gear === 0 ? 'N' : String(car.gear));
  } };
}
