// The racing line on the road: arrows along the way a fast driver would take. Green: stay on the gas. Yellow: ease off. Red: brake now.
// The colour compares your speed at this moment with the speed this car can still carry there, braking included (race/line.js).
import * as T from 'three';
import { locate, speedPlan, tracing } from '../race/line.js';
import { coursePlace } from '../core/course.js';

const HALF = .72, LIFT = .06, AHEAD = 230, EARLY = 450, NERVE = .97; // m, and the share of the tyres' grip the line asks for

export function createLine(scene) {
  const U = { uS: { value: 0 }, uV: { value: 0 }, uLap: { value: 0 }, uAll: { value: 1 } };
  const mesh = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: U,
    vertexShader: 'attribute vec3 aLine; varying vec3 vL; void main(){ vL=aLine; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', // aLine: metres along, side, speed there (m/s)
    fragmentShader: `varying vec3 vL; uniform float uS,uV,uLap,uAll; void main(){
      float d=vL.x-uS; if(uLap>0.) d=mod(d+uLap*.5,uLap)-uLap*.5; float side=abs(vL.y); if(d<3.5||d>${AHEAD.toFixed(1)}) discard;
      float w=fract((vL.x+side*1.3)/3.6),soft=clamp(fwidth(vL.x)/3.6,.02,.5),arrow=smoothstep(0.,soft,w)*(1.-smoothstep(.62,.62+soft,w)); arrow=mix(arrow,.62,smoothstep(.2,.5,soft)); // far off the arrows melt into a band
      float over=uV/max(vL.z,1.),slow=smoothstep(.93,1.,over),stop=smoothstep(1.02,1.12,over); vec3 c=mix(mix(vec3(.10,1.,.45),vec3(1.,.70,.06),slow),vec3(1.,.10,.06),stop);
      float a=arrow*(1.-smoothstep(.8,1.,side))*smoothstep(3.5,9.,d)*(1.-smoothstep(${(AHEAD * .6).toFixed(1)},${AHEAD.toFixed(1)},d))*mix(.8,.95,stop)*mix(slow,1.,uAll); if(a<.01) discard; gl_FragColor=vec4(c,a);
      #include <colorspace_fragment>
    }` })); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.visible = false; mesh.name = 'racing line'; scene.add(mesh); let L = null, memo = null, mode = 'full', work = null, version = -1, whole = true;
  function set(line, speeds) {
    L = line; memo = null; const n = L.n + !!L.loop, pos = new Float32Array(n * 6), at = new Float32Array(n * 6), idx = [], high = L.place.roadHeight || L.place.flat ? (x, z) => L.place.nearest(x, z).y || 0 : L.place.heightAt;
    for (let k = 0; k < n; k++) { const i = k % L.n, s = k < L.n ? L.s[i] : L.length; for (const [j, e] of [[0, 1], [1, -1]]) { const x = L.x[i] + L.dz[i] * HALF * e, z = L.z[i] - L.dx[i] * HALF * e; pos.set([x, high(x, z) + LIFT, z], (k * 2 + j) * 3); at.set([s, e, speeds[i]], (k * 2 + j) * 3); } if (k) idx.push(k * 2 - 2, k * 2, k * 2 - 1, k * 2 - 1, k * 2, k * 2 + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aLine', new T.BufferAttribute(at, 3)); g.setIndex(idx); mesh.geometry.dispose(); mesh.geometry = g; U.uLap.value = L.loop ? L.length : 0;
  }
  const self = {
    mesh, get line() { return L; }, mode(m) { mode = m; U.uAll.value = m === 'full' ? 1 : 0; }, set,
    clear() { L = work = null; version = -1; mesh.visible = false; },
    // A plotted course: work the line out in slices of a few milliseconds while you drive, the next 1400 m at a time.
    follow(course, city, spec, feel) {
      if (!course.stops.length || course.line.length < 2) { if (L || work) self.clear(); return; } if (mode === 'off') return;
      const running = work && version === course.version; if (!running && (version !== course.version || !whole && L && memo && L.length - memo.s < EARLY)) { if (version !== course.version) { L = null; mesh.visible = false; } version = course.version; const { place, all } = coursePlace(course.line, city); whole = all; work = place && tracing(place, false); }
      if (!work) return; const from = performance.now(); do { const r = work.next(); if (r.done) { work = null; set(r.value, speedPlan(r.value, spec, feel, NERVE)); } } while (work && performance.now() - from < 2);
    },
    update(p, kmh) { mesh.visible = !!L && mode !== 'off'; if (!mesh.visible) return; memo = locate(L, p, memo); if ((L.x[memo.i] - p.x) ** 2 + (L.z[memo.i] - p.z) ** 2 > 3600) { mesh.visible = false; return; } U.uS.value = memo.s; U.uV.value = Math.max(0, kmh) / 3.6; },
  };
  return self;
}
export const plan = (L, spec, feel) => speedPlan(L, spec, feel, NERVE);

