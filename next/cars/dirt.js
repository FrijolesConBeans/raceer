// Dirt on a car: it builds up while you drive, thickest low down and behind the wheels. A dirt road covers the car in a couple of
// minutes, a wet street only leaves a grey film. Call before the place dresses the car: createDirt(holder, spec) -> { amount, update(), clean() }
import * as T from 'three';

const GLSL = `uniform float dirtOn; uniform vec3 dirtTint; uniform vec4 dirtWheel; varying vec3 vCar;
float dHash(vec3 p){ p=fract(p*vec3(.1031,.1130,.1377)); p+=dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z); }
float dNoise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(dHash(i),dHash(i+vec3(1,0,0)),f.x),mix(dHash(i+vec3(0,1,0)),dHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(dHash(i+vec3(0,0,1)),dHash(i+vec3(1,0,1)),f.x),mix(dHash(i+vec3(0,1,1)),dHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float dirtHere(){ if(dirtOn<.004) return 0.; // y: metres above the road
  float y=vCar.y,low=smoothstep(1.15,.15,y),n=dNoise(vCar*vec3(5.,7.,2.6))*.6+dNoise(vCar*vec3(23.,27.,11.))*.4,specks=smoothstep(.66,.80,dNoise(vCar*vec3(58.,58.,40.)));
  float front=vCar.z-dirtWheel.x,rear=vCar.z-dirtWheel.y,spray=max(smoothstep(-1.15,-.30,front)*smoothstep(.05,-.30,front),smoothstep(-.95,-.25,rear)*smoothstep(.05,-.25,rear))*smoothstep(1.0,.3,y),tail=smoothstep(.55,1.2,-(vCar.z-dirtWheel.y))*.45;
  float reach=clamp(low*.95+spray*.75+tail+.12,0.,1.5)*dirtOn; return clamp(smoothstep(.62-reach*.75,1.02-reach*.55,n)*min(1.,reach*1.5)+specks*reach*.55,0.,.84); }
`;
const COLOURS = { dirt: 0x5f3e28, verge: 0x4a3b2a, gravel: 0x6e665a, grass: 0x3b3322, wet: 0x3a3834 }, RATE = { dirt: .0105, verge: .012, gravel: .016, grass: .014 };

export function createDirt(holder, spec) {
  const U = { dirtOn: { value: 0 }, dirtTint: { value: new T.Color(COLOURS.dirt) }, dirtWheel: { value: new T.Vector4(spec.wheelbase * (1 - spec.wf), -spec.wheelbase * spec.wf, 0, 0) }, toCar: { value: new T.Matrix4() } }, seen = new Set(), tint = new T.Color(), lift = new T.Matrix4();
  holder.traverse(o => { for (const m of [o.material].flat()) { if (!o.isMesh || !m?.isMeshStandardMaterial || m.transparent || seen.has(m)) continue; seen.add(m);
    const before = m.onBeforeCompile, own = before !== T.Material.prototype.onBeforeCompile, f = (sh, r) => { if (own) before.call(m, sh, r); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'uniform mat4 toCar; varying vec3 vCar;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCar=(toCar*modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat dirtA=dirtHere(); diffuseColor.rgb=mix(diffuseColor.rgb,dirtTint,dirtA);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.96,dirtA); metalnessFactor*=1.-dirtA;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-dirtA;\n#endif'); };
    f.toString = () => 'dirt' + (own ? before.toString() : ''); m.onBeforeCompile = f; m.customProgramCacheKey = () => f.toString(); } });
  return {
    get amount() { return U.dirtOn.value; }, set amount(v) { U.dirtOn.value = v; }, clean() { U.dirtOn.value = 0; },
    // Every frame: where the car is, and what its wheels are throwing up.
    update(dt, car, wet, ground = 0) {
      holder.updateMatrixWorld(); U.toCar.value.copy(holder.matrixWorld).invert().premultiply(lift.makeTranslation(0, ground, 0)); if (!dt || !car) return;
      const speed = Math.min(1.6, Math.abs(car.speedKmh) / 90), on = car.wheels.find(w => RATE[w.surface])?.surface, max = on ? .78 : wet ? .34 : 0; if (speed < .05 || car.airborne || U.dirtOn.value >= max) return;
      const add = (on ? RATE[on] : .0035) * speed * dt; tint.set(COLOURS[on || 'wet']); U.dirtTint.value.lerp(tint, U.dirtOn.value < .02 ? 1 : Math.min(1, add * 2 / (U.dirtOn.value + add))); U.dirtOn.value = Math.min(max, U.dirtOn.value + add);
    } };
}
