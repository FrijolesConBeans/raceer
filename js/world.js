// Dusk desert world: sky dome, fog, sun, terrain chunks, road ribbon, grass, rocks, mesas, gantries.
// buildWorld(scene, renderer, track) -> { sun, sunDir, horizon, update(dt, focusPos) }   (no camera.far dependency: sky is drawn at far plane)
// createDust(scene) -> { emit(pos, vel, surface, amount), update(dt, camera?) }
import * as THREE from 'three';
import { addForest } from './forest.js';
import { duneY, ridgeY } from './track.js';

const C = (h) => new THREE.Color(h), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rng = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const DESERT = { zenith: '#2c1c58', violet: '#6a3a86', pink: '#e0608a', coral: '#ff8666', horizon: '#ffb98a', sun: '#ffd9a0' };

export function buildWorld(scene, renderer, track) {
  const forest = track.id === 'momiji';
  const PAL = forest ? {zenith:'#264872',violet:'#6d89ad',pink:'#ffb5a2',coral:'#ffcc9a',horizon:'#f6daca',sun:'#fff3cf'} : DESERT;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cl = track.centerline, hw = track.halfWidth, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const horizon = C(PAL.horizon); scene.fog = new THREE.Fog(horizon, forest?24:60, forest?330:650); scene.background = horizon;
  const U = { uTime: { value: 0 } };

  // ---- sun direction: stage average heading rotated 25deg, low elevation
  const a = cl[cl.length - 1], b = cl[0], avg = forest ? -.33 : Math.atan2(a.x - b.x, a.z - b.z) + 0.44, el = forest ? .52 : .17;
  const sunDir = new THREE.Vector3(Math.sin(avg) * Math.cos(el), Math.sin(el), Math.cos(avg) * Math.cos(el)).normalize();

  // ---- sky dome (depth pinned to far plane, not tone mapped so it matches fog exactly)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    defines:forest ? {MOUNTAIN:1} : {},
    uniforms: { top: { value: C(PAL.zenith) }, vio: { value: C(PAL.violet) }, pink: { value: C(PAL.pink) }, cor: { value: C(PAL.coral) }, hor: { value: horizon }, sunC: { value: C(PAL.sun) }, sd: { value: sunDir } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww; }',
    fragmentShader: `uniform vec3 top,vio,pink,cor,hor,sunC,sd; varying vec3 vD;
      void main(){ vec3 d=normalize(vD); float h=max(d.y,0.);
        vec3 c=mix(hor,cor,smoothstep(0.,.08,h)); c=mix(c,pink,smoothstep(.05,.3,h)); c=mix(c,vio,smoothstep(.2,.6,h)); c=mix(c,top,smoothstep(.5,1.,h));
        float s=max(dot(d,sd),0.);
        c+=sunC*(pow(s,5.)*.28*(1.-smoothstep(0.,.45,h))+pow(s,48.)*.45);
        c=mix(c,vec3(1.,.95,.8),smoothstep(.9991,.9996,s));
        #ifdef MOUNTAIN
        // Layer blue ridgelines and a snow-capped summit behind the forest.
        float a=atan(d.x,d.z);
        float rim=.19+.05*sin(5.*a)+.021*cos(13.*a)+.01*sin(33.*a);
        float peak=.38-.63*abs(a+.07)+.006*sin(43.*a);
        vec3 rock=mix(vec3(.26,.25,.36),vec3(.45,.41,.52),step(-.07,a));
        vec3 snow=vec3(1.,.85,.77);
        if(h<peak)c=mix(hor,mix(rock,snow,smoothstep(.31,.315,h+.011*cos(100.*a))),smoothstep(.1,.36,h));
        if(h<rim)c=mix(hor,vec3(.26,.29,.40),smoothstep(.04,.3,h));
        #endif
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // ---- lights
  const sun = new THREE.DirectionalLight(forest?'#ffdda6':'#ffb27a', 3.0), SH = 60;
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 480 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(forest?'#b6c9ff':'#b88ad8', 1.1); fill.position.set(-sunDir.x, 0.55, -sunDir.z); scene.add(fill);
  scene.add(new THREE.HemisphereLight(forest?'#d4e7ff':'#e29bb8', forest?'#bc8c71':'#f2b47e', 1.9));

  // ---- terrain
  const coarse = cl.filter((_, i) => i % 8 === 0);
  let found = true;
  const dist = (x, z) => { const n = track.nearest(x, z); found = n.dist < 1e5; if (found) return n.dist; let d = 1e12; for (const p of coarse) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(d); };
  const hAt = (x, z, d) => (forest ? (d<40 ? track.heightAt(x,z) : ridgeY(x,z)) : found && d <= 200 ? track.heightAt(x, z) : duneY(x, z) + Math.min(0.08 * (d - 120), 48)) - 0.35 * (1 - smooth(5.6, 9, d));
  const cHol = C('#d48a7c'), cMid = C('#eebb92'), cCrest = C('#fadcb4'), cRoad = C('#cf9f70'), tmpC = new THREE.Color();
  if(forest){cHol.set('#34432f');cMid.set('#75723d');cCrest.set('#90854c');cRoad.set('#9d744d')}
  function groundColor(x, z, d, out, o) {
    const t = Math.min(1, Math.max(0, (duneY(x, z) + 8) / 16));
    tmpC.copy(cHol).lerp(cMid, smooth(0, 0.5, t)).lerp(cCrest, smooth(0.5, 1, t));
    tmpC.lerp(cRoad, 0.55 * (1 - smooth(4, 16, d)));
    const n = 1 + 0.07 * Math.sin(x * 0.9 + z * 0.37) * Math.sin(z * 0.71 - x * 0.23);
    out[o] = tmpC.r * n; out[o + 1] = tmpC.g * n; out[o + 2] = tmpC.b * n;
  }
  function gridMesh(x0, z0, n, step, drop, skipCell) {
    const m = n + 3, hh = new Float32Array(m * m), vc = n + 1, pos = new Float32Array(vc * vc * 3), nor = new Float32Array(vc * vc * 3), col = new Float32Array(vc * vc * 3);
    const dd = new Float32Array(m * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = x0 + (i - 1) * step, z = z0 + (j - 1) * step, d = dist(x, z); dd[j * m + i] = d; hh[j * m + i] = hAt(x, z, d); }
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const k = (j * (n + 1) + i) * 3, q = (j + 1) * m + i + 1, x = x0 + i * step, z = z0 + j * step;
      const gx = (hh[q + 1] - hh[q - 1]) / (2 * step), gz = (hh[q + m] - hh[q - m]) / (2 * step), L = Math.hypot(gx, 1, gz);
      pos.set([x, hh[q] - (typeof drop === 'function' ? drop(x, z) : drop), z], k); nor.set([-gx / L, 1 / L, -gz / L], k); groundColor(x, z, dd[q], col, k);
    }
    const idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (skipCell?.(x0 + i * step, z0 + j * step)) continue;
      const p = j * (n + 1) + i, q = p + n + 1;
      idx.push(p, q, p + 1, p + 1, q, q + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx); return g;
  }
  const groundMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const CH = 256, N = 64;
  const built = new Set();
  for (let cx = forest?-3:-2; cx <= (forest?4:7); cx++) for (let cz = -2; cz <= (forest?5:3); cz++) {
    if (dist(cx * CH + CH / 2, cz * CH + CH / 2) > 220 + 182) continue;
    built.add(cx + ',' + cz);
    const m = new THREE.Mesh(gridMesh(cx * CH, cz * CH, N, CH / N, 0), groundMat);
    m.name = 'terrain'; m.receiveShadow = true; m.castShadow = true; scene.add(m);
  }
  // Remove interior coarse faces entirely. On steep slopes even a 40 m
  // drop can leave a long triangle above the pass. Retain a seam at the rim.
  const covered = (x, z) => [-1, 1].every(a => [-1, 1].every(b => built.has(Math.floor((x + a) / CH) + ',' + Math.floor((z + b) / CH))));
  const insideDetail = (x,z) => covered(x,z) && covered(x+64,z) && covered(x,z+64) && covered(x+64,z+64);
  const distant = new THREE.Mesh(gridMesh(-1536, -1536, 72, 64, (x, z) => (covered(x, z) ? 40 : 2.2), insideDetail), groundMat);
  distant.name = 'terrain'; scene.add(distant);

  // ---- mesas / buttes (unlit, gradient into the haze, drawn without fog)
  if(!forest){
  const mr = rng(5), parts = [], cxm = 770, czm = 360;
  for (let k = 0; k < 34; k++) {
    const ang = (k / 34) * Math.PI * 2 + mr() * 0.15, R = 1250 + mr() * 600, w = 90 + mr() * 190, h = 45 + mr() * 130;
    const x = cxm + Math.cos(ang) * R * 1.35, z = czm + Math.sin(ang) * R, far01 = (R - 1250) / 600;
    for (const [rb, rt, y0, y1] of [[w, w * 0.8, -25, h * 0.6], [w * 0.62, w * 0.5, h * 0.6, h]]) {
      const g = new THREE.CylinderGeometry(rt, rb, y1 - y0, 7, 1).toNonIndexed(); g.translate(x, (y0 + y1) / 2, z); g.rotateY(0);
      const p = g.attributes.position, col = new Float32Array(p.count * 3), body = C('#5c3470').lerp(C('#b0607f'), far01 * 0.8);
      for (let i = 0; i < p.count; i++) { const t = smooth(-5, h * 0.9, p.getY(i)); tmpC.copy(horizon).lerp(body, 0.25 + 0.75 * t).lerp(C('#ffb07a'), p.getY(i) > y1 - 1 ? 0.18 : 0); col.set([tmpC.r, tmpC.g, tmpC.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); parts.push(g);
    }
  }
  { const n = parts.reduce((s, g) => s + g.attributes.position.count, 0), P = new Float32Array(n * 3), K = new Float32Array(n * 3); let o = 0;
    for (const g of parts) { P.set(g.attributes.position.array, o * 3); K.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; scene.add(m); }

  }
  // ---- road textures
  const r0 = rng(3);
  function tex(draw) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); draw(g);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
  }
  const speckle = (g, n, cols, s0, s1) => { for (let i = 0; i < n; i++) { const x = r0() * 512, y = r0() * 512, s = s0 + r0() * (s1 - s0); g.fillStyle = cols[i % cols.length]; for (const dy of [0, 512, -512]) g.fillRect(x, y + dy, s, s); } };
  const band = (g, u, w, rgba) => { const gr = g.createLinearGradient((u - w) * 512, 0, (u + w) * 512, 0); gr.addColorStop(0, rgba + '0)'); gr.addColorStop(0.5, rgba + '.3)'); gr.addColorStop(1, rgba + '0)'); g.fillStyle = gr; g.fillRect((u - w) * 512, 0, 2 * w * 512, 512); };
  const gravelTex = tex(g => { g.fillStyle = forest?'#a5907c':'#d9b48a'; g.fillRect(0, 0, 512, 512); band(g, 0.3, 0.1, 'rgba(110,70,55,'); band(g, 0.7, 0.1, 'rgba(110,70,55,'); band(g, 0.5, 0.06, 'rgba(255,235,200,');
    speckle(g, forest?9000:6200, ['rgba(255,226,180,.5)', 'rgba(120,80,60,.45)', 'rgba(200,160,120,.5)'], 1, 3); });
  const tarTex = forest ? null : tex(g => { g.fillStyle = '#5a5e76'; g.fillRect(0, 0, 512, 512); band(g, 0.3, 0.1, 'rgba(20,20,30,'); band(g, 0.7, 0.1, 'rgba(20,20,30,');
    speckle(g, 7000, ['rgba(150,152,175,.35)', 'rgba(30,30,45,.35)'], 1, 2.5);
    g.fillStyle = 'rgba(240,230,220,.7)'; g.fillRect(14, 0, 8, 512); g.fillRect(490, 0, 8, 512); speckle(g, 900, ['rgba(90,94,118,.85)'], 1, 4); });

  // ---- road ribbon
  function ribbon(i0, i1, cols, mat, y, rgba) { // cols ascending lateral offsets (+ = left); y(c,o,x,z)
    const nc = cols.length, rows = i1 - i0 + 1, pos = [], uv = [], col = [], idx = [];
    for (let r = 0; r < rows; r++) { const c = cl[i0 + r]; for (let k = 0; k < nc; k++) {
      const x = c.x + c.dirZ * cols[k], z = c.z - c.dirX * cols[k]; pos.push(x, y(c, cols[k], x, z), z);
      uv.push((cols[k] - cols[0]) / (cols[nc - 1] - cols[0]), c.s / 9); if (rgba) col.push(...rgba(cols[k]));
    } }
    for (let r = 0; r < rows - 1; r++) for (let k = 0; k < nc - 1; k++) { if (mat.skip && mat.skip(k)) continue; const p = r * nc + k, q = p + nc; idx.push(p, q + 1, p + 1, p, q, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (rgba) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const roadY = (c) => c.y + 0.03, offs = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
  const gMat = new THREE.MeshLambertMaterial({ map: gravelTex, ...offs }), tMat = new THREE.MeshLambertMaterial({ map: tarTex, ...offs });
  const [ti0,ti1] = forest ? [] : [Math.floor(track.tarmac[0]/2), Math.ceil(track.tarmac[1]/2)];
  for (const [i0, i1, m] of forest ? [[0,cl.length-1,gMat]] : [[0, ti0, gMat], [ti0, ti1, tMat], [ti1, cl.length - 1, gMat]]) { const r = new THREE.Mesh(ribbon(i0, i1, [-hw, hw], m, roadY), m); r.name = 'road'; r.receiveShadow = true; scene.add(r); }
  const vMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, ...offs }); vMat.skip = (k) => k === 1;
  const vc = C(forest?'#986e4c':'#cf9d6e'), vg = ribbon(0, cl.length - 1, [-hw - 4.5, -hw, hw, hw + 4.5], vMat,
    (c, o, x, z) => (Math.abs(o) <= hw ? c.y + 0.03 : track.heightAt(x, z) + 0.04), (o) => [vc.r, vc.g, vc.b, Math.abs(o) <= hw ? 0.85 : 0]);
  const verge = new THREE.Mesh(vg, vMat); verge.receiveShadow = true; verge.renderOrder = 1; scene.add(verge);

  // ---- instanced scatter helper
  const dummy = new THREE.Object3D(), ra = rng(11);
  const side = (c, off, s) => [c.x + c.dirZ * off * s, c.z - c.dirX * off * s];
  let updateForest;
  if(forest) updateForest=addForest(scene,track);
  else {
  // tall grass tufts
  const gg = new THREE.BufferGeometry(), gp = [], gn = [], gc = [], dark = C('#8f7240'), pale = C('#f4e3a6');
  for (let i = 0; i < 4; i++) { const an = i * Math.PI / 4, cx = Math.cos(an), sz = Math.sin(an), lean = 0.14 * (i % 2 ? 1 : -1), w = 0.1;
    gp.push(-cx * w, 0, -sz * w, cx * w, 0, sz * w, lean * sz + 0.02, 1, -lean * cx);
    for (const t of [0, 0, 1]) { gn.push(sz * 0.4, 1, -cx * 0.4); const c = t ? pale : dark; gc.push(c.r, c.g, c.b); } }
  gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
  const gm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#3a2210' });
  gm.onBeforeCompile = (sh) => { sh.uniforms.uTime = U.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    `vec3 transformed=vec3(position); float ph=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17;
     float sw=sin(uTime*1.6+ph)*.55+sin(uTime*2.9+ph*1.9)*.25; float k=position.y*position.y;
     transformed.x+=sw*.2*k; transformed.z+=sw*.12*k;`); };
  const MAXG = 26000, grass = new THREE.InstancedMesh(gg, gm, MAXG); let ng = 0;
  const tint = C('#fff'), tints = ['#ffffff', '#fff0d8', '#ffd8d0', '#f4ffe0'];
  for (const c of cl) for (const s of [1, -1]) {
    const dens = Math.max(0.1, 0.7 + 0.5 * Math.sin(c.s * 0.045 + s * 2) + 0.35 * Math.sin(c.s * 0.13 + s)), n = Math.round(dens * 14);
    for (let k = 0; k < n && ng < MAXG; k++) {
      const off = Math.min(24, hw + 0.9 + -Math.log(1 - ra() * 0.98) * 3.6), [x, z] = side(c, off, s), sc = 0.9 + ra() * 0.9;
      dummy.position.set(x + (ra() - 0.5) * 1.5, track.heightAt(x, z) - 0.05, z + (ra() - 0.5) * 1.5); dummy.rotation.set(0, ra() * 6.28, 0); dummy.scale.set(sc * 1.3, sc, sc * 1.3); dummy.updateMatrix();
      grass.setMatrixAt(ng, dummy.matrix); grass.setColorAt(ng++, tint.set(tints[Math.floor(ra() * 4)]).multiplyScalar(0.85 + ra() * 0.4));
    }
  }
  grass.count = ng; grass.frustumCulled = false; scene.add(grass);
  // bushes + rocks
  const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 420), bc = ['#a08a52', '#b79d66', '#8c7048', '#c2a56e'];
  for (let i = 0; i < 420; i++) { const c = cl[Math.floor(ra() * cl.length)], s = ra() < 0.5 ? 1 : -1, [x, z] = side(c, hw + 6 + ra() * 70, s), r = 0.5 + ra() * 0.9;
    dummy.position.set(x, track.heightAt(x, z) + r * 0.25, z); dummy.rotation.set(0, ra() * 6, 0); dummy.scale.set(r * 1.4, r * 0.8, r * 1.4); dummy.updateMatrix(); bush.setMatrixAt(i, dummy.matrix); bush.setColorAt(i, tint.set(bc[i % 4])); }
  bush.castShadow = true; scene.add(bush);
  const obs = track.obstacles, rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), Math.max(1, obs.length)), rc = ['#a4705c', '#8e5f55', '#b98264'];
  obs.forEach((o, i) => { dummy.position.set(o.x, track.heightAt(o.x, o.z) + o.r * 0.1, o.z); dummy.rotation.set(ra() * 3, ra() * 6, ra() * 3); dummy.scale.set(o.r * 1.05, o.r * 0.85, o.r * 1.05); dummy.updateMatrix(); rock.setMatrixAt(i, dummy.matrix); rock.setColorAt(i, tint.set(rc[i % 3])); });
  rock.castShadow = rock.receiveShadow = true; scene.add(rock);

  }
  // ---- gantries + checkpoint posts
  function banner(txt, bg, checker) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 160);
    if (checker) for (let i = 0; i < 32; i++) for (let j = 0; j < 5; j++) { g.fillStyle = (i + j) % 2 ? '#f6ecdd' : '#1b1424'; g.fillRect(i * 32, j * 32, 32, 32); }
    g.font = 'italic 800 104px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = checker ? '#ff6a4d' : '#fff3e4';
    g.lineWidth = 12; g.strokeStyle = checker ? '#1b1424' : bg; g.strokeText(txt, 512, 84); g.fillText(txt, 512, 84); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
  }
  function gantry(c, txt, bg, checker) {
    const gr = new THREE.Group(), half = hw + 1.6, mat = new THREE.MeshLambertMaterial({ color: '#d9553c' }), dk = new THREE.MeshLambertMaterial({ color: '#2a2030' });
    for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.4, 0.5), mat); p.position.set(s * half, 3.7, 0); p.castShadow = true; gr.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2 * half + 0.4, 1.7, 0.4), dk); beam.position.y = 6.5; beam.castShadow = true; gr.add(beam);
    const bm = new THREE.MeshBasicMaterial({ map: banner(txt, bg, checker), toneMapped: false });
    for (const f of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(2 * half, 1.5), bm); pl.position.set(0, 6.5, f * 0.21); pl.rotation.y = f > 0 ? 0 : Math.PI; gr.add(pl); }
    gr.position.set(c.x, c.y, c.z); gr.rotation.y = Math.atan2(c.dirX, c.dirZ); scene.add(gr);
  }
  if(!forest)gantry(cl[6], 'START', '#d6453a', false);
  const cps = track.checkpoints, fin = cps.find(c => c.finish); if (fin) gantry(fin, 'FINISH', '#f6ecdd', true);
  const mid = cps.filter(c => !c.finish), post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 3.4, 0.2), new THREE.MeshLambertMaterial({ color: '#f1e6d4' }), mid.length * 2 + 1),
    flag = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.55, 0.05), new THREE.MeshLambertMaterial({ color: '#ff7a3d', emissive: '#7a2a10' }), mid.length * 2 + 1);
  mid.forEach((c, i) => [1, -1].forEach((s, j) => { const [x, z] = side(c, hw + 2, s); dummy.rotation.set(0, Math.atan2(c.dirX, c.dirZ), 0); dummy.scale.set(1, 1, 1);
    dummy.position.set(x, track.heightAt(x, z) + 1.7, z); dummy.updateMatrix(); post.setMatrixAt(i * 2 + j, dummy.matrix);
    dummy.position.set(x, track.heightAt(x, z) + 3.1, z); dummy.updateMatrix(); flag.setMatrixAt(i * 2 + j, dummy.matrix); }));
  post.castShadow = true; scene.add(post, flag);

  // ---- per-frame: wind clock + shadow camera follows focus (snapped to shadow texels)
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize(), up = new THREE.Vector3().crossVectors(sunDir, right).normalize(), texel = (2 * SH) / 2048, f = new THREE.Vector3();
  let t = 0;
  function update(dt, focus) {
    t += dt; U.uTime.value = t; if (!focus) return; f.set(focus.x, focus.y, focus.z); updateForest?.(f);
    const p = Math.round(f.dot(right) / texel) * texel, q = Math.round(f.dot(up) / texel) * texel, r = f.dot(sunDir);
    sun.target.position.copy(right).multiplyScalar(p).addScaledVector(up, q).addScaledVector(sunDir, r);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 220); sun.target.updateMatrixWorld();
  }
  sun.position.copy(sunDir).multiplyScalar(220);
  return { sun, sunDir, horizon, update };
}

// ---- pooled dust / smoke (one Points draw call)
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
