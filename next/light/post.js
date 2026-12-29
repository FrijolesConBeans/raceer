// What happens to the picture after it is drawn. The finished frame is copied, made small, and used three ways: the next frame's wet roads mirror
// it, bright lights bleed a little, and each place gets its own air (sun shafts, heat shimmer). Everything works on the picture as the
// screen shows it, so no material needs to know about it and Low can leave all of it out without compiling anything again.
import * as T from 'three';

const quad = new T.BufferGeometry(); quad.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const VERT = 'varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'varying vec2 v;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

export function createPost(renderer, U, SUN, { bloom = .35, threshold = .72, shafts = 0, shimmer = 0, vignette = .16, grade = [1, 1, 1], key = .30, eye: range = [.90, 1.14] } = {}) {
  const scene = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh = new T.Mesh(quad, null), size = new T.Vector2(), was = new T.Vector2(), sun = new T.Vector3(), ahead = new T.Vector3(); mesh.frustumCulled = false; scene.add(mesh);
  let level = 'medium', full = null, small = null, down = [], up = [], ready = false, camera = null; const px = { value: new T.Vector2() }, tex = { value: null };
  const shrink = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,v+px*vec2(-1.,-1.)).rgb+texture2D(t,v+px*vec2(1.,-1.)).rgb+texture2D(t,v+px*vec2(-1.,1.)).rgb+texture2D(t,v+px).rgb; gl_FragColor=vec4(c*.25,1.); }', { t: tex, px }),
    bright = pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,v+px*vec2(-1.,-1.)).rgb+texture2D(t,v+px*vec2(1.,-1.)).rgb+texture2D(t,v+px*vec2(-1.,1.)).rgb+texture2D(t,v+px).rgb; c*=.25; float m=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(${threshold.toFixed(3)},1.,m),1.); }`, { t: tex, px }),
    grow = pass('uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){ float w=(i==0?2.:1.)*(j==0?2.:1.); c+=texture2D(t,v+px*vec2(float(i),float(j))).rgb*w; } gl_FragColor=vec4(c/16.*.62+texture2D(b,v).rgb*.55,1.); }', { t: tex, b: { value: null }, px });
  const last = pass(`uniform sampler2D full,glow,small; uniform vec3 sun; uniform float uT,amount,uLine; uniform vec2 aspect;
    float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
    void main(){ vec2 p=v;
    ${shimmer ? `{ float k=v.y-uLine,low=smoothstep(-.035,-.004,k)*(1.-smoothstep(.012,.05,k)); p.x+=sin(v.y*210.+uT*7.)*sin(v.x*37.+uT*2.3)*low*${(shimmer * .0008).toFixed(5)}; p.y+=sin(v.x*160.+uT*5.)*sin(v.y*90.-uT*6.)*low*${(shimmer * .0010).toFixed(5)}; }` : ''}
    vec3 c=texture2D(full,p).rgb; vec3 g=texture2D(glow,p).rgb; c+=(1.-c)*g*${bloom.toFixed(3)}*amount;
    ${shafts ? `if(sun.z>0.){ vec2 d=(sun.xy-v)/14.; vec2 q=v+d*h(gl_FragCoord.xy); float s=0.,w=1.; for(int i=0;i<13;i++){ vec3 k=texture2D(small,clamp(q,.001,.999)).rgb; s+=smoothstep(.62,1.,(k.r+k.g+k.b)*.333)*w; w*=.90; q+=d; } float fade=sun.z*exp(-dot((sun.xy-v)*aspect,(sun.xy-v)*aspect)*1.6); c+=(1.-c)*vec3(1.,.82,.58)*s/7.4*fade*${shafts.toFixed(3)}*amount; }` : ''}
    vec2 e=(v-.5)*vec2(1.,.86); c*=1.-${vignette.toFixed(3)}*smoothstep(.10,.55,dot(e,e)*1.7)*amount; c*=vec3(${grade.map(x => x.toFixed(3))}); c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*.0075; gl_FragColor=vec4(c,1.); }`,
    { full: { value: null }, glow: { value: null }, small: { value: null }, sun: { value: sun }, uT: U.uT, uLine: { value: .5 }, amount: { value: 1 }, aspect: { value: new T.Vector2(1, 1) } });
  // The eye gets used to the dark: the brightness of the picture is read back now and then, without waiting for it, and the exposure follows slowly.
  const probe = new T.WebGLRenderTarget(16, 8, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }), px8 = new Uint8Array(16 * 8 * 4); let count = 0, asking = false, dead = false, goal = 1, now = 1, seen = 0;
  function look() {
    if (asking || count++ % 20) return; asking = true; tex.value = small.texture; px.value.set(1 / 16, 1 / 16); draw(shrink, probe);
    const reading = renderer.readRenderTargetPixelsAsync(probe, 0, 0, 16, 8, px8), gl = renderer.getContext(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); // three leaves its buffer bound while it waits, and then every ordinary read fails, the one that keeps cars from going black too
    reading.then(() => { asking = false; if (dead) return; let sum = 0, w = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { const o = (j * 16 + i) * 4, k = j < 2 ? .4 : 1; sum += k * (px8[o] * .3 + px8[o + 1] * .59 + px8[o + 2] * .11) / 255; w += k; } seen = sum / w; goal = Math.min(range[1], Math.max(range[0], now * Math.sqrt(key / Math.max(.02, seen)))); }).catch(() => { asking = false; });
  }
  const target = (w, h) => { const t = new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { depthBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); return t; };
  function resize() { drop(); was.copy(size); full = new T.FramebufferTexture(size.x, size.y); full.minFilter = full.magFilter = T.LinearFilter; full.generateMipmaps = false; small = target(size.x / 4, size.y / 4); const steps = [8, 16, 32, 64].slice(0, level === 'high' ? 4 : 3), make = () => steps.map(k => target(size.x / k, size.y / k)); down = make(); up = make(); }
  function drop() { full?.dispose(); small?.dispose(); for (const g of [...down, ...up]) g.dispose(); full = small = null; down = []; up = []; ready = false; U.uPrevOn.value = 0; }
  const draw = (m, to) => { mesh.material = m; renderer.setRenderTarget(to); renderer.render(scene, eye); };
  const off = () => level === 'low';
  return {
    setQuality(q) { if (level !== q.level) { level = q.level; drop(); was.set(0, 0); } },
    get on() { return !off(); }, get seen() { return [+seen.toFixed(3), +now.toFixed(3)]; }, get small() { return small; },
    present(cam) {
      if (off()) { renderer.toneMappingExposure = 1; return; } camera = cam || camera; if (!camera) return; renderer.getDrawingBufferSize(size); if (!size.equals(was)) resize();
      const auto = renderer.autoClear, info = renderer.info, keep = info.autoReset; info.autoReset = false; renderer.autoClear = false; const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.copyFramebufferToTexture(full); tex.value = full; px.value.set(1 / size.x, 1 / size.y); draw(shrink, small); look(); now += (goal - now) * .03; renderer.toneMappingExposure = now;
      tex.value = small.texture; px.value.set(1 / small.width, 1 / small.height); draw(bright, down[0]); const from = g => { tex.value = g.texture; px.value.set(1 / g.width, 1 / g.height); };
      for (let i = 1; i < down.length; i++) { from(down[i - 1]); draw(shrink, down[i]); } // smaller and smaller, then back up, adding each size: one wide soft glow
      for (let i = down.length - 1; i > 0; i--) { from(i === down.length - 1 ? down[i] : up[i]); grow.uniforms.b.value = down[i - 1].texture; draw(grow, up[i - 1]); }
      sun.copy(camera.position).addScaledVector(SUN, 900).project(camera); const seen = sun.z < 1 ? Math.max(0, 1 - Math.max(0, Math.hypot(sun.x, sun.y) - .9) / .8) : 0; sun.set(sun.x * .5 + .5, sun.y * .5 + .5, seen);
      const L = last.uniforms; if (shimmer) { camera.getWorldDirection(ahead); ahead.y = 0; if (ahead.lengthSq() > 1e-4) L.uLine.value = ahead.normalize().multiplyScalar(500).add(camera.position).project(camera).y * .5 + .5; } // the air boils along the horizon, not in front of your nose
      L.full.value = full; L.glow.value = up[0].texture; L.small.value = small.texture; L.aspect.value.set(size.x / size.y, 1); draw(last, null);
      U.uPrev.value = small.texture; U.uPrevVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); U.uPrevOn.value = ready ? 1 : 0; ready = true;
      renderer.autoClear = auto; info.autoReset = keep; renderer.shadowMap.autoUpdate = shadows;
    },
    dispose() { dead = true; probe.dispose(); drop(); for (const m of [shrink, bright, grow, last]) m.dispose(); },
  };
}
