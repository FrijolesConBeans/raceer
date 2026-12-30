// The small lamps inside a cockpit. As three.js lights they would be worked out for every road, wall and tree in the world, and turning them on would compile every
// shader in the game a second time. Here only the cockpit's own materials know about them. Same light, same falloff.
import * as T from 'three';

export const Z_LAMPS = [{ color: '#ffd9b0', power: 1.4, reach: 2.2, decay: 1.5, at: [0, 1.15, -.3] }, { color: '#ff9a70', power: .7, reach: 2.5, decay: 1.5, at: [.3, 1.05, .5] }]; // the 350Z's
// lamps: in the space of `root`, a group that moves with the car. when: a condition in the shader, for a body that is only lit from inside while you sit in it. only: which materials
export function lampsInside(root, lamps, { when = '', only = () => true, move = [0, 0, 0] } = {}) {
  const n = lamps.length, where = lamps.map(() => new T.Vector3()), here = lamps.map(l => new T.Vector3(...l.at.map((x, i) => x + move[i]))), f = x => x.toFixed(4);
  const at = { get value() { return where.map((v, i) => v.copy(here[i]).applyMatrix4(root.matrixWorld)); } }, done = new Set(); // asked for once a frame, when it is sent to the graphics card
  const lit = lamps.map((l, i) => { const c = new T.Color(l.color).multiplyScalar(l.power); return `{ vec3 toLamp=(viewMatrix*vec4(uLamps[${i}],1.)).xyz-geometryPosition; float away=length(toLamp); IncidentLight lamp; lamp.direction=toLamp/max(away,1e-4); float cut=clamp(1.-pow(away/${f(l.reach)},4.),0.,1.); lamp.color=vec3(${c.toArray().map(f)})*cut*cut/max(pow(max(away,1e-4),${f(l.decay)}),.01); lamp.visible=true; RE_Direct(lamp,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }`; }).join('\n');
  root.traverse(o => {
    for (const m of [o.material].flat()) {
      if (!m?.isMeshStandardMaterial || done.has(m) || !only(m)) continue; done.add(m); const before = m.onBeforeCompile, own = before !== T.Material.prototype.onBeforeCompile;
      const add = (sh, r) => { if (own) before.call(m, sh, r); sh.uniforms.uLamps = at; sh.fragmentShader = `uniform vec3 uLamps[${n}];\n` + sh.fragmentShader.replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n' + (when ? `if(${when}){ ${lit} }` : lit)); }; add.toString = () => 'lamps' + n + (own ? before.toString() : ''); m.onBeforeCompile = add;
    }
  });
}
