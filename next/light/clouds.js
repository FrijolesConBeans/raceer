// Clouds with a real inside. A layer of 3D noise hangs over the place; for every direction the light is followed through it and towards the sun.
// That is far too much work to do on every frame, so the sky is painted onto a round map, a small square of it each frame. When the map is
// full it fades in over the last one, and the next is begun with the wind a little further on. Low keeps the first map and never repaints it.
import * as T from 'three';

const f = x => Number(x).toFixed(5), v3 = a => `vec3(${a.map(f)})`, TILES = 8, quad = new T.BufferGeometry(); quad.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const SHAPE = { base: 1100, thick: 900, cover: .45, size: 5200, dense: 1, sun: [4, 2.6, 1.5], top: [.55, .62, .75], under: [.20, .24, .32], glow: .6, wind: [14, 6], mask: '1.', haze: 26000 };
// How a direction finds its place on the round map: straight up is the middle, the horizon is the rim.
export const CLOUD_LOOKUP = `uniform sampler2D uCloudA,uCloudB; uniform float uCloudMix,uCloudOn; vec4 cloudAt(vec3 d){ if(uCloudOn<.5||d.y<.004) return vec4(0.,0.,0.,1.); vec2 q=d.xz/(1.+d.y)*.5+.5; vec4 c=mix(texture2D(uCloudA,q),texture2D(uCloudB,q),uCloudMix); return mix(vec4(0.,0.,0.,1.),c,smoothstep(.004,.05,d.y)); }`;

function noise3() { // 32^3: r = billows, g = finer crumbs. Both repeat, so the sky never shows an edge
  const n = 32, d = new Uint8Array(n * n * n * 2); let s = 991; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const cells = c => { const p = Float32Array.from({ length: c * c * c * 3 }, r); return (x, y, z) => { x *= c; y *= c; z *= c; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let best = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const q = (((i + a + c) % c) * c * c + ((j + b + c) % c) * c + (k + e + c) % c) * 3, u = i + a + p[q] - x, v = j + b + p[q + 1] - y, w = k + e + p[q + 2] - z, l = u * u + v * v + w * w; if (l < best) best = l; } return 1 - Math.min(1, Math.sqrt(best)); }; };
  const A = cells(3), B = cells(6), C = cells(11); for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / n, Y = y / n, Z = z / n, o = (z * n * n + y * n + x) * 2, b = B(X, Y, Z); d[o] = 255 * (A(X, Y, Z) * .62 + b * .38); d[o + 1] = 255 * (b * .45 + C(X, Y, Z) * .55); }
  const t = new T.Data3DTexture(d, n, n, n); t.format = T.RGFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export function createClouds(renderer, SUN, recipe) {
  const C = { ...SHAPE, ...recipe }, noise = noise3(), scene = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), U = { uCloudA: { value: null }, uCloudB: { value: null }, uCloudMix: { value: 1 }, uCloudOn: { value: 0 } };
  const paint = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uV: { value: noise }, uSun: { value: SUN }, uShift: { value: new T.Vector3() }, uSteps: { value: 20 }, uDice: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `precision highp sampler3D; varying vec2 v; uniform sampler3D uV; uniform vec3 uSun,uShift; uniform float uSteps,uDice;
    float mask(vec3 d){ return ${C.mask}; }
    float dense(vec3 p,bool fine){ float h=(p.y-${f(C.base)})/${f(C.thick)}; if(h<0.||h>1.) return 0.; vec3 q=(p+uShift)/${f(C.size)}; float w=texture(uV,vec3(q.xz*.31,.37)).r,cover=${f(C.cover)}+(w-.52)*.9; vec2 a=texture(uV,vec3(q.x,q.y*1.4,q.z)).rg;
      float round=smoothstep(0.,.16,h)*smoothstep(1.,.38,h),k=a.r*round-(1.-cover); if(k<=0.) return 0.; if(fine){ vec2 e=texture(uV,q*4.3+.21).rg,e2=texture(uV,q*11.7).rg; k-=(1.-(e.g*.65+e2.g*.35))*.22*(1.3-h); } return clamp(k*3.4,0.,1.); }
    void main(){ float r2=dot(v,v); if(r2>1.08){ gl_FragColor=vec4(0.,0.,0.,1.); return; } vec3 d=vec3(v.x*2.,1.-r2,v.y*2.)/(1.+r2); d.y=max(d.y,.006); d/=length(d); float m=mask(d); if(m<.01){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
      const float R=70000.; float b=R*d.y,t0=-b+sqrt(b*b+2.*R*${f(C.base)}),t1=-b+sqrt(b*b+2.*R*${f(C.base + C.thick)}); t1=min(t1,t0+${f(C.thick * 6)}); float n=uSteps,dt=(t1-t0)/n,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+uDice)),t=t0+dt*j,through=1.; vec3 light=vec3(0.);
      float mu=dot(d,uSun),g=.62,hg=(1.-g*g)/pow(max(1.+g*g-2.*g*mu,.02),1.5)*.30+.22; // brightest with the sun behind the cloud: the silver lining
      for(int i=0;i<44;i++){ if(float(i)>=n||through<.03) break; vec3 p=d*t; p.y=(length(vec3(p.x,p.y+R,p.z))-R); float k=dense(p,true); if(k>.004){ float s=0.; for(int q=1;q<4;q++) s+=dense(p+uSun*float(q*q)*${f(C.thick * .055)},q<2)*float(q); float h=clamp((p.y-${f(C.base)})/${f(C.thick)},0.,1.),beer=exp(-s*1.15*${f(C.dense)})*.86+exp(-s*.28)*.14,powder=1.-.55*exp(-k*5.);
            vec3 lit=${v3(C.sun)}*beer*powder*hg+mix(${v3(C.under)},${v3(C.top)},h*h*.8+.2*h); float a=1.-exp(-k*dt*.0052*${f(C.dense)}); light+=lit*a*through; through*=1.-a; }
        t+=dt; }
      float far=1.-exp(-t0/${f(C.haze)}); through=mix(through,1.,far*.9); light*=1.-far*.9; // the furthest ones melt into the air
      gl_FragColor=vec4(min(max(light,0.),30.)*m,mix(1.,through,m)); }` });
  const mesh = new T.Mesh(quad, paint); mesh.frustumCulled = false; scene.add(mesh); let maps = [], tile = 0, size = 0, live = false, clock = 0, was = null;
  const map = n => new T.WebGLRenderTarget(n, n, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  function draw(to, i) { // one square of the map
    const keep = renderer.getRenderTarget(), auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, reset = renderer.info.autoReset, n = to.width / TILES; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false; to.scissorTest = i >= 0; if (i >= 0) to.scissor.set(i % TILES * n, Math.floor(i / TILES) * n, n, n);
    renderer.setRenderTarget(to); renderer.render(scene, eye); renderer.setRenderTarget(keep); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows; renderer.info.autoReset = reset;
  }
  const shift = () => { paint.uniforms.uShift.value.set(-C.wind[0] * clock, 0, -C.wind[1] * clock); paint.uniforms.uDice.value = Math.random(); };
  return { uniforms: U,
    first() { was = map(384); shift(); paint.uniforms.uSteps.value = 20; draw(was, -1); U.uCloudA.value = U.uCloudB.value = was.texture; U.uCloudMix.value = 1; U.uCloudOn.value = 1; },
    setQuality(q) { const n = { low: 0, medium: 640, high: 896 }[q.level] ?? 640; paint.uniforms.uSteps.value = q.level === 'high' ? 36 : 24; if (n === size) return; size = n; live = n > 0; maps.forEach(m => m.dispose()); maps = live ? [map(n), map(n), map(n)] : []; tile = 0; if (was) { U.uCloudA.value = U.uCloudB.value = was.texture; U.uCloudMix.value = 1; } shift(); },
    update(dt) {
      if (!live || !dt) return; clock += dt; draw(maps[2], tile); U.uCloudMix.value = U.uCloudA.value === U.uCloudB.value ? 1 : Math.min(1, (tile + 1) / (TILES * TILES)); if (++tile < TILES * TILES) return;
      tile = 0; const [a, b, c] = maps; maps = [b, c, a]; U.uCloudA.value = U.uCloudB.value; U.uCloudB.value = c.texture; U.uCloudMix.value = 0; shift();
    },
    dispose() { maps.forEach(m => m.dispose()); was?.dispose(); noise.dispose(); paint.dispose(); } };
}
