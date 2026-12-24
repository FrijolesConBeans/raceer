// Spray and dust puffs behind the wheels. Stage 2 replaces this with proper smoke, spray and skid marks.
import * as THREE from 'three';
const C = (h) => new THREE.Color(h);
export function createDust(scene, N = 1800) {
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
  const age = new Float32Array(N), life = new Float32Array(N), s0 = new Float32Array(N), a0 = new Float32Array(N), grav = new Float32Array(N);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 }, uCap: { value: 160 } },
    vertexShader: `attribute float aSize,aAlpha; attribute vec3 aColor; uniform float uScale,uCap; varying float vA; varying vec3 vC;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(aSize*uScale/max(-mv.z,.2),uCap); vA=aAlpha*smoothstep(2.,6.,-mv.z); vC=aColor;
        if(vA<.004){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; } }`, // dead or too close to see: skip the fill, every pixel would be discarded
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,d)*vA; if(a<.004) discard; gl_FragColor=vec4(vC,a);
      #include <colorspace_fragment>
    }` });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const warm = C('#e9b58a'), grey = C('#9b98a4'); let head = 0;
  return {
    emit(p, v, surface, amount = 1) {
      const tar = surface === 'tarmac', n = Math.floor(amount) + (Math.random() < amount % 1 ? 1 : 0), c = tar ? grey : warm;
      for (let k = 0; k < n; k++) { const i = head, j = i * 3; head = (head + 1) % N;
        pos[j] = p.x + (Math.random() - 0.5) * 0.5; pos[j + 1] = p.y + Math.random() * 0.2; pos[j + 2] = p.z + (Math.random() - 0.5) * 0.5;
        vel[j] = v.x * 0.35 + (Math.random() - 0.5) * 1.6; vel[j + 1] = v.y * 0.2 + 0.4 + Math.random() * 1.2; vel[j + 2] = v.z * 0.35 + (Math.random() - 0.5) * 1.6;
        col.set([c.r, c.g, c.b], j); age[i] = 0; life[i] = tar ? 0.6 + Math.random() * 0.5 : 1.1 + Math.random() * 1.2; s0[i] = (tar ? 0.7 : 0.9) + Math.random() * 0.9; a0[i] = tar ? 0.22 : 0.5; }
      g.attributes.aColor.needsUpdate = true;
    },
    update(dt, camera, res = 1) { // res: current pixel ratio / full pixel ratio (adaptive resolution)
      if (camera) mat.uniforms.uScale.value = (renderer_h() * res / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
      mat.uniforms.uCap.value = 160 * res;
      const damp = Math.exp(-dt * 1.8);
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) { alpha[i] = 0; continue; }
        age[i] += dt; const t = age[i] / life[i]; if (t >= 1) { life[i] = 0; alpha[i] = 0; continue; }
        const j = i * 3; for (let k = 0; k < 3; k++) { vel[j + k] *= damp; pos[j + k] += vel[j + k] * dt; } vel[j + 1] += 0.5 * dt;
        size[i] = s0[i] * (1 + 2.4 * t); alpha[i] = a0[i] * Math.pow(1 - t, 1.4) * Math.min(1, age[i] * 8);
      }
      g.attributes.position.needsUpdate = g.attributes.aSize.needsUpdate = g.attributes.aAlpha.needsUpdate = true;
    },
  };
}
const renderer_h = () => (typeof window === 'undefined' ? 800 : window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.5));
