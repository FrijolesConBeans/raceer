// The light kit. One idea lights everything: a place paints its sky once into a cube, and that cube is the backdrop, the
// reflections in the road and the shine on the cars. Shadows of things that never move are baked once from the sun.
// A place gives a recipe (sun, colours, mist, its own sky shader), adds its scenery, then calls finish().
import * as T from 'three';

const f = x => Number(x).toFixed(5), v3 = a => `vec3(${a.map(f)})`;
const NOISE = `
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
float cl(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
`;
const RECIPE = {
  id: 'place', seed: 7321, sun: [.47, .31, .83], sunColor: 0xffae62, sunPower: 4.4, hemi: [0xa9bedd, 0x4b4a3e, 1.5], back: 0x59636d,
  disc: [14, 8, 3.4], discSize: 1, aura: [1.3, .62, .2],          // the sun itself, drawn over the painted sky
  glint: [1, .55, .22], lamp: [1, .47, .15], leafGlow: [1, .62, .26], lampReach: 14400,
  eye: [60, 7, 120],                                              // where the reflections are photographed from
  bake: { at: [320, 0, 140], half: [520, 190], depth: 1500, size: [4096, 1536] }, // the box of world that casts baked shadows
};

export function createLight(scene, renderer, recipe) {
  const R = { ...RECIPE, ...recipe }, B = { ...RECIPE.bake, ...recipe.bake }, SUN = new T.Vector3(...R.sun).normalize(), live = !!renderer.setRenderTarget;
  const m = { fall: .013, density: .00115, base: 0, cold: [.23, .29, .37], warm: [.74, .31, .105], burst: [.9, .38, .10], ...recipe.mist };
  const LIB = `
uniform float uT; uniform vec3 uSun; uniform sampler2D uN, uBake; uniform mat4 uBakeM; uniform samplerCube uSky; uniform vec4 uL[6];
float n1(vec2 p){ return texture2D(uN,p).r; }
float fb(vec2 p){ return texture2D(uN,p).r*.5+texture2D(uN,p*2.7+.31).g*.3+texture2D(uN,p*7.3+.77).b*.2; }
// Sunlight left after the trees and buildings (baked once; soft-edged by hand-blending four texels).
float sunAt(vec3 p){ vec4 q=uBakeM*vec4(p,1.); vec3 c=q.xyz*.5+.5; if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.))))return 1.;
  if(dot(p-cameraPosition,p-cameraPosition)>19600.)return step(c.z-.0011,texture2D(uBake,c.xy).r);
  vec2 S=vec2(textureSize(uBake,0)),t=c.xy*S-.5,f=fract(t); vec2 b=(floor(t)+.5)/S,e=1./S; float z=c.z-.0011;
  vec4 v=vec4(step(z,texture2D(uBake,b).r),step(z,texture2D(uBake,b+vec2(e.x,0.)).r),step(z,texture2D(uBake,b+vec2(0.,e.y)).r),step(z,texture2D(uBake,b+e).r));
  return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y); }
float sunQuick(vec3 p){ vec3 c=(uBakeM*vec4(p,1.)).xyz*.5+.5; return any(greaterThan(abs(c-.5),vec3(.5)))?1.:step(c.z-.0011,texture2D(uBake,c.xy).r); }
// Mist that pools low and catches the sun when you look toward it.
vec3 mist(vec3 c,vec3 p){ vec3 d=p-cameraPosition; float L=length(d); vec3 r=d/max(L,1e-3); float k=${f(m.fall)},y=r.y*L*k; float a=${f(m.density)}*exp(-k*max(cameraPosition.y-${f(m.base)},-2.))*L*(abs(y)<.001?1.:(1.-exp(-y))/y);
  float s=max(dot(r,uSun),0.); vec3 m=mix(${v3(m.cold)},${v3(m.warm)},pow(s,2.4)*.8)+${v3(m.burst)}*pow(s,14.)*.5; return mix(c,m,1.-exp(-a)); }
`;
  let seed = R.seed; const rnd = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296), span = (a, b) => a + (b - a) * rnd();
  const white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const U = { uT: { value: 0 }, uSun: { value: SUN }, uN: { value: noiseTexture() }, uBake: { value: white }, uBakeM: { value: new T.Matrix4() }, uSky: { value: null }, uL: { value: Array.from({ length: 6 }, () => new T.Vector4(0, -99, 0, 0)) } };
  function noiseTexture() { // tiling value noise, a different grain per channel; mipmaps keep it calm in the distance
    const n = 256, data = new Uint8Array(n * n * 4);
    for (let ch = 0; ch < 4; ch++) { const g = [16, 32, 64, 256][ch], v = Array.from({ length: g * g }, rnd), q = n / g;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = x / q | 0, j = y / q | 0, sm = t => t * t * (3 - 2 * t), a = sm(x / q - i), b = sm(y / q - j), k = (X, Y) => v[Y % g * g + X % g];
        data[(y * n + x) * 4 + ch] = 255 * ((k(i, j) * (1 - a) + k(i + 1, j) * a) * (1 - b) + (k(i, j + 1) * (1 - a) + k(i + 1, j + 1) * a) * b); } }
    const t = new T.DataTexture(data, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }

  // ---- one way to dress every material: baked sun, low mist, and per-surface colour code
  const sunlit = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=arSun;')
    .replaceAll('directLight.visible && receiveShadow', 'directLight.visible && receiveShadow && dot(vW-cameraPosition,vW-cameraPosition)<900.'); // the live car shadow is only ever near the camera
  function patch(sh, o = {}) {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vW; uniform float uT;\n' + (o.vHead || '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.v || ''))
      .replace('#include <fog_vertex>', '{ vec4 w4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw4=instanceMatrix*w4;\n#endif\nvW=(modelMatrix*w4).xyz; }');
    sh.fragmentShader = 'varying vec3 vW;\n' + LIB + (o.fHead || '') + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat arSun=' + (o.sun === 0 ? '1.' : `${o.sun || 'sunAt'}(vW${o.lift || ''})`) + ';\n' + (o.c || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.e || '')).replace('#include <lights_fragment_begin>', sunlit)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (o.f || '') + (o.clear ? '' : 'gl_FragColor.rgb=mist(gl_FragColor.rgb,vW);'));
  }
  const dress = (key, m, o) => { m.fog = false; m.onBeforeCompile = sh => patch(sh, o); m.customProgramCacheKey = () => R.id + '-' + key; return m; };
  const lambert = (p = {}) => new T.MeshLambertMaterial({ vertexColors: true, ...p });
  // Leaves glow when the sun is behind them.
  const glow = k => `{ vec3 r=normalize(vW-cameraPosition); totalEmissiveRadiance+=diffuseColor.rgb*${v3(R.leafGlow)}*(pow(max(dot(r,uSun),0.),3.)*${k}+.05)*arSun; }`;


  // ---- sky, sun and the soft light from above
  scene.background = new T.Color(R.back); scene.add(new T.HemisphereLight(...R.hemi));
  const sun = new T.DirectionalLight(R.sunColor, R.sunPower); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = .03; sun.shadow.bias = -.0006;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 1, far: 90 }); scene.add(sun, sun.target); // only the cars move, so only they need a live shadow
  const dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { sun: { value: SUN }, uSky: { value: null }, baked: { value: 0 } },
    vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww; gl_Position.z*=.999999; }',
    fragmentShader: `varying vec3 v; uniform vec3 sun; uniform float baked; uniform samplerCube uSky; ${NOISE} ${R.sky}
      void main(){ vec3 d=normalize(v); vec3 c=min(max(baked>.5?textureCube(uSky,d).rgb:sky(d,sun),0.),60.); if(baked>.5)c+=${v3(R.disc)}*smoothstep(1.-.00032*${f(R.discSize)},1.-.00016*${f(R.discSize)},dot(d,sun))+${v3(R.aura)}*pow(max(dot(d,sun),0.),700.); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = 4; scene.add(dome);

  // ---- wet surfaces mirror the sky cube, more at shallow angles; lamps smear into long streaks
  const WET = `
    vec3 shine(vec3 P,vec2 tilt,float blur){ vec3 V=normalize(cameraPosition-P),n=normalize(vec3(tilt.x,1.,tilt.y)),R=reflect(-V,n); R.y=abs(R.y)+.012; R=normalize(R);
      vec3 c=min(max(textureCube(uSky,R,blur).rgb,0.),60.); float s=max(dot(R,uSun),0.); c+=${v3(R.glint)}*(pow(s,900.)*16.+pow(s,90.)*1.5)*sunAt(P+vec3(0.,.05,0.));
      for(int i=0;i<6;i++){ vec3 L=uL[i].xyz-P; float d=length(L); L/=max(d,1e-3); float side=dot(L.xz,vec2(-R.z,R.x)/max(length(R.xz),1e-3)),tall=L.y-R.y; c+=${v3(R.lamp)}*uL[i].w*exp(-side*side*(900.+d*30.)-tall*tall*9.)*2.6*step(0.,dot(L.xz,R.xz)); }
      return c; }
    float fresnel(vec3 P){ float f=1.-max(normalize(cameraPosition-P).y,0.); return .025+.975*f*f*f*f*f; }
    vec3 lamps(vec3 P){ vec3 c=vec3(0.); for(int i=0;i<6;i++){ vec3 L=uL[i].xyz-P; float d=dot(L,L); c+=${v3(R.lamp)}*uL[i].w*max(L.y,0.)/(d*.35+4.)*.8; } return c; }`;
  const along = { vHead: 'attribute vec3 aRoad; varying vec3 vR;\n', v: 'vR=aRoad;' };

  // Ribbons along a road: a..b metres to the side (+ = left) at heights ya..yb above it, or at a height from a function (x, z, p).
  // aRoad = (metres along, metres across, extra(i), such as where the racing line runs).
  function ribbon(pts, { loop = false, extra = () => 0, from = 0, to = pts.length - 1 }, a, b, ya, yb, color, mat, name) {
    const pos = [], col = [], road = [], idx = [], c = new T.Color(), hard = typeof color === 'function';
    const row = (i, k) => { const n = loop ? i % (pts.length - 1) : i, p = pts[n], tone = c.set(hard ? color(k) : color); for (const [o, y] of [[a, ya], [b, yb]]) { const x = p.x + p.dirZ * o, z = p.z - p.dirX * o; pos.push(x, typeof y === 'function' ? y(x, z, p) : p.y + y, z); col.push(tone.r, tone.g, tone.b); road.push(loop ? i * 2 : p.s, o, extra(n)); } };
    for (let i = from; i < to; i++) if (hard) { const k = pos.length / 3; row(i, i); row(i + 1, i); idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } else { if (i === from) row(from, from); row(i + 1, i); const k = (i - from) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    if (b < a || (a === b && a < 0)) for (let k = 0; k < idx.length; k += 3) [idx[k], idx[k + 1]] = [idx[k + 1], idx[k]];
    const g = new T.BufferGeometry(); for (const [k, v] of [['position', pos], ['color', col], ['aRoad', road]]) g.setAttribute(k, new T.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); m.receiveShadow = true; if (name) m.name = name; scene.add(m); return m;
  }

  // ---- shapes. All unit-sized, coloured per vertex, then instanced in 170 m tiles so off-screen parts cost nothing.
  const tint = (g, f) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
  const join = (...gs) => { const g = new T.BufferGeometry(); gs = gs.map(x => x.index ? x.toNonIndexed() : x); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) if (gs.every(x => x.attributes[k])) { const a = new Float32Array(gs.reduce((s, x) => s + x.attributes[k].array.length, 0)); let o = 0; for (const x of gs) { a.set(x.attributes[k].array, o); o += x.attributes[k].array.length; } g.setAttribute(k, new T.BufferAttribute(a, n)); } return g; };
  function cedar(tiers, sides) { // drooping skirts of branches, dark inside and bright at the tips
    const pos = [], col = [], tri = (...v) => v.forEach(([x, y, z, c]) => { pos.push(x, y, z); col.push(c, c, c); });
    for (let t = 0; t < tiers; t++) { const u = t / tiers, y = .13 + .74 * u, r = .235 * (1 - u) ** .8 + .028, top = y + .36 - .17 * u, spin = t * 1.9, rim = Array.from({ length: sides }, (_, j) => { const a = spin + j / sides * Math.PI * 2, k = r * (j % 2 ? 1 : .6) * span(.86, 1.12); return [Math.cos(a) * k, y - (j % 2 ? .05 : -.01), Math.sin(a) * k, j % 2 ? 1.25 : .5]; });
      rim.forEach((p, j) => tri([0, top, 0, .85], rim[(j + 1) % sides], p)); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    return join(g, tint(new T.CylinderGeometry(.012, .02, .3, 5, 1, true).translate(0, .15, 0), () => [.75, .42, .3]));
  }
  function cards(n, r, y, size) { // leaf clusters: each card is lit as if it were part of a round crown
    const gs = []; for (let i = 0; i < n; i++) { const a = i * 2.4, h = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - h * h), s = size * span(.8, 1.25), g = new T.PlaneGeometry(s, s); g.rotateX(span(-.7, .7)); g.rotateY(span(0, 6.3)); g.translate(Math.cos(a) * q * r * .72, y + h * r * 1.25, Math.sin(a) * q * r * .72);
      const p = g.attributes.position, m = g.attributes.normal; for (let k = 0; k < 4; k++) { const v = new T.Vector3(p.getX(k), (p.getY(k) - y) * .8 + .1, p.getZ(k)).normalize(); m.setXYZ(k, v.x, v.y, v.z); } gs.push(tint(g, (x, Y) => { const k = .62 + .5 * (Y - y + r) / (2 * r); return [k, k, k]; })); }
    return join(...gs);
  }
  const canvas = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  const leaf = canvas(128, 128, c => { for (let i = 0; i < 150; i++) { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 52, k = 170 + rnd() * 85; c.fillStyle = `rgb(${k},${k},${k * .9})`; c.beginPath(); c.ellipse(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 3.5 + rnd() * 4, 2.4 + rnd() * 2, a, 0, 7); c.fill(); } });
  const blade = (plume) => canvas(128, 128, c => { for (let i = 0; i < (plume ? 15 : 46); i++) { const x = 10 + rnd() * 108, top = plume ? 8 + rnd() * 34 : 14 + rnd() * 66, lean = (rnd() - .5) * 46, g = c.createLinearGradient(0, 128, 0, top); g.addColorStop(0, '#4b4a22'); g.addColorStop(1, plume ? '#c9b37c' : '#b7a657'); c.strokeStyle = g; c.lineWidth = plume ? 1.5 : 2.6; c.beginPath(); c.moveTo(x, 130); c.quadraticCurveTo(x, 80, x + lean, top); c.stroke();
      if (plume) for (let k = 0; k < 26; k++) { const t = k / 26; c.strokeStyle = `rgba(255,240,214,${.9 - t * .4})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + lean * (1 - t * .35), top + t * 38); c.lineTo(x + lean * (1 - t * .35) + (rnd() - .35) * 15, top + t * 38 + 7); c.stroke(); } } });
  const tuft = join(...[0, 1.05, 2.1].map(a => { const g = new T.PlaneGeometry(1, 1); g.translate(0, .5, 0); g.rotateY(a); const n = g.attributes.normal; for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 1, 0); return tint(g, (x, y) => { const k = .8 + 1.1 * y; return [k, k, k]; }); }));
  const sway = k => ({ v: `{ vec3 o=vec3(0.);\n#ifdef USE_INSTANCING\no=instanceMatrix[3].xyz;\n#endif\nfloat g=sin(uT*1.3+o.x*.05+o.z*.04)*.6+sin(uT*3.1+o.x*.4)*.25; transformed.xz+=vec2(.8,.6)*g*${k}*position.y*position.y; }` });
  const M = {
    cedar: dress('cedar', lambert({ side: T.DoubleSide }), { ...sway('.012'), e: glow('1.3'), sun: 'sunQuick' }), leaf: dress('leaf', lambert({ side: T.DoubleSide, map: leaf, alphaTest: .42 }), { ...sway('.02'), e: glow('2.6'), sun: 'sunQuick', lift: '+uSun*1.2' }),
    grass: dress('grass', lambert({ side: T.DoubleSide, map: blade(false), alphaTest: .4 }), { ...sway('.2'), e: glow('1.5'), sun: 'sunQuick', lift: '+uSun*.4' }), plume: dress('plume', lambert({ side: T.DoubleSide, map: blade(true), alphaTest: .42 }), { ...sway('.16'), e: glow('.7'), sun: 'sunQuick', lift: '+uSun*.4' }),
    trunk: dress('trunk', lambert(), { c: 'diffuseColor.rgb*=mix(1.,.16,step(.72,texture2D(uN,vec2(vW.x+vW.z,vW.y*2.2)*.21).b));' }),
    room: dress('room', new T.MeshBasicMaterial({ vertexColors: true }), { sun: 0, c: `{ float u=vW.z+vW.x*.37,v=vW.y,k=n1(vec2(floor(u/2.15)*.137,floor(v/4.)*.31)); vec2 g=abs(fract(vec2(u/.72,v/.78))-.5); diffuseColor.rgb*=mix(vec3(.30,.20,.13),vec3(1.05,.80,.52),smoothstep(.22,.62,k))*(1.1-.35*fract(v/4.))*(1.-.75*smoothstep(.455,.475,max(g.x,g.y))); }` }),
    lit: dress('lit', new T.MeshBasicMaterial({ vertexColors: true }), { sun: 0 }),
  };
  const dummy = new T.Object3D(), tone = new T.Color(), casters = [], turfs = []; let grassTo = 260; // grass tiles past this many metres are not drawn
  const scattered = [];
  function scatter(geo, mat, rows, cast = true, into = scene, size = 170) { // rows: [x, y, z, sx, sy, sz, yaw, colour, lean]
    const tiles = new Map(); for (const r of rows) { const k = Math.floor(r[0] / size) + ',' + Math.floor(r[2] / size); (tiles.get(k) || tiles.set(k, []).get(k)).push(r); }
    for (const list of tiles.values()) { const m = new T.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, a, b, c, yaw = 0, color = 0xffffff, lean = 0], i) => { dummy.position.set(x, y, z); dummy.scale.set(a, b, c); dummy.rotation.set(0, yaw, lean); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tone.set(color)); }); m.computeBoundingSphere(); if (into === scene) scattered.push(m); m.renderOrder = mat === M.cedar || mat === M.leaf || mat === M.grass || mat === M.plume ? 1 : 0; if (cast) casters.push(m); if (mat === M.grass || mat === M.plume) turfs.push(m); into.add(m); }
  }
  const flat = dress('flat', lambert({ flatShading: true })), cube = tint(new T.BoxGeometry(), () => [1, 1, 1]), soft = canvas(128, 128, c => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.32)'); g.addColorStop(.5, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }, false);
  const add = (geo, mat, order = 0, casts = false) => { const o = new T.Mesh(geo, mat); o.renderOrder = order; if (casts) casters.push(o); scene.add(o); return o; };
  let halo = [], env = null, light = 'reflections: ok'; const junk = [U.uN.value, white], focus = new T.Vector3();
  const setLamps = points => { halo = points; };
  // Lamps: a soft halo at each point, and the six nearest light the road and streak in the wet.
  function lampsAt(points, color, size = 3.4) { halo = points; const haloG = new T.BufferGeometry().setFromPoints(halo), haloM = new T.PointsMaterial({ map: soft, color, size, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .8, fog: false }); const halos = new T.Points(haloG, haloM); halos.frustumCulled = false; halos.renderOrder = 3; scene.add(halos); }

  // ---- paint the sky, bake the sun, then photograph the valley for reflections. Once, at load.
  function finish() { if (!live) return;
    const keep = [renderer.getRenderTarget(), renderer.toneMapping, renderer.shadowMap.autoUpdate], shot = (size, hide) => { const rt = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cam = new T.CubeCamera(1, 4000, rt); cam.position.set(...R.eye); const off = hide ? scene.children.filter(o => o !== dome && !o.isLight && o.visible) : []; off.forEach(o => o.visible = false); cam.update(renderer, scene); off.forEach(o => o.visible = true); return rt; };
    renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.autoUpdate = false;
    const sky = shot(1024, true); U.uSky.value = sky.texture; dome.material.uniforms.uSky.value = sky.texture; dome.material.uniforms.baked.value = 1;
    const cam = new T.OrthographicCamera(-B.half[0], B.half[0], B.half[1], -B.half[1], 1, B.depth), mid = new T.Vector3(...B.at); cam.position.copy(mid).addScaledVector(SUN, B.depth / 2); cam.lookAt(mid); cam.updateMatrixWorld(); cam.layers.set(1); casters.forEach(m => m.layers.enable(1));
    const rt = new T.WebGLRenderTarget(...B.size, { depthTexture: new T.DepthTexture(...B.size, T.UnsignedIntType), generateMipmaps: false }); rt.depthTexture.minFilter = rt.depthTexture.magFilter = T.NearestFilter;
    const bg = scene.background; scene.background = null; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); scene.background = bg;
    U.uBakeM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uBake.value = rt.depthTexture;
    // The bake is the only thing that cared which copies cast shadows. Same shape, same material, same tile: one draw from here on.
    { const same = new Map(); for (const m of scattered) { const e = m.instanceMatrix.array, k = [m.geometry.id, m.material.id, Math.floor(e[12] / 170), Math.floor(e[14] / 170)].join(); (same.get(k) || same.set(k, []).get(k)).push(m); }
      for (const l of same.values()) if (l.length > 1) { const n = l.reduce((s, m) => s + m.count, 0), all = new T.InstancedMesh(l[0].geometry, l[0].material, n); let i = 0; all.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); for (const m of l) { all.instanceMatrix.array.set(m.instanceMatrix.array, i * 16); all.instanceColor.array.set(m.instanceColor.array, i * 3); i += m.count; scene.remove(m); m.dispose(); } all.renderOrder = l[0].renderOrder; all.computeBoundingSphere(); scene.add(all); if (turfs.includes(l[0])) turfs.push(all); } }
    renderer.setRenderTarget(null); const valley = shot(512, false); U.uSky.value = valley.texture;
    // Car reflections. A graphics card can turn one bad pixel into a black car, so the valley is copied through a filter that
    // drops anything that isn't a sane number, and the result is read back. If it is still bad, a plain sky is used instead.
    const pm = new T.PMREMGenerator(renderer), copy = new T.Scene(), ball = tex => { copy.clear(); copy.add(new T.Mesh(new T.SphereGeometry(10, 48, 24), new T.ShaderMaterial({ side: T.BackSide, uniforms: { tex: { value: tex }, on: { value: tex ? 1 : 0 } }, vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 v; uniform samplerCube tex; uniform float on; void main(){ vec3 d=normalize(v),plain=mix(vec3(.07,.07,.07),mix(vec3(.62,.42,.28),vec3(.16,.20,.27),smoothstep(0.,.5,d.y)),smoothstep(-.05,.05,d.y)),c=plain; if(on>.5){ c=textureCube(tex,d,1.).rgb; bool ok=c.r>=0.&&c.r<=60.&&c.g>=0.&&c.g<=60.&&c.b>=0.&&c.b<=60.; c=ok?c:plain; } gl_FragColor=vec4(min(max(c,0.),20.),1.); }' }))); return pm.fromScene(copy, 0, .1, 100); };
    const sane = target => { try { const h = target.height, px = new Uint16Array(target.width * h * 4); renderer.readRenderTargetPixels(target, 0, 0, target.width, h, px); let lit = 0; for (let i = 0; i < px.length; i += 4) { if ((px[i] & 0x7c00) === 0x7c00 || (px[i + 1] & 0x7c00) === 0x7c00 || (px[i + 2] & 0x7c00) === 0x7c00) return false; if (px[i] > 0x1c00) lit++; } return lit > px.length / 4 * (R.minLight ?? .2); } catch { return true; } };
    let good = ball(valley.texture); if (!sane(good)) { good.dispose(); good = ball(null); light = 'reflections: backup sky'; } env = good.texture; junk.push(good); pm.dispose();
    junk.push(sky, rt, valley);
    renderer.setRenderTarget(keep[0]); renderer.toneMapping = keep[1]; renderer.shadowMap.autoUpdate = keep[2];
  }


  // What far things cost. far(what, { hide, swap, at }): past `at` metres every scattered copy of this shape (or everything in this
  // material) is drawn with the simpler shape `swap`; past `hide` metres it isn't drawn. Low quality pulls the distances in, High pushes them out.
  const rules = new Map(), farOf = new T.Vector3(1e9, 0, 0); let ruled = null, reachBy = 1; const far = (what, rule) => { rules.set(what, rule); }; // all of them before the first frame
  function thin(p) {
    if (!ruled) { ruled = []; farOf.set(1e9, 0, 0); for (const o of scene.children) { const rule = rules.get(o) || rules.get(o.geometry) || rules.get(o.material); if (!rule) continue; if (!o.boundingSphere && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); ruled.push([o, o.boundingSphere || o.geometry.boundingSphere, rule, o.geometry]); } }
    if (farOf.distanceToSquared(p) < 25) return; farOf.copy(p);
    for (const [o, s, r, near] of ruled) { const d = Math.hypot(s.center.x - p.x, s.center.z - p.z) - s.radius; o.visible = d < (r.hide || 1e9) * Math.min(reachBy, 1.15); if (r.swap) o.geometry = d > r.at * reachBy ? r.swap : near; }
  }

  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const view = {
    // Cars take on this place's light: they reflect its sky and go dark in the shade of the trees.
    dressCar(group) { group.traverse(o => { const m = o.material; if (!o.isMesh || !m || m.isShaderMaterial || m.userData.lit) return; m.userData.lit = true; if (m.isMeshBasicMaterial) return; if (env && 'envMap' in m) { m.envMap = env; m.envMapIntensity = (m.envMapIntensity ?? 1) * (R.carShine ?? 1.15); }
      const before = m.onBeforeCompile, own = before && before !== T.Material.prototype.onBeforeCompile; m.onBeforeCompile = (sh, r) => { if (own) before.call(m, sh, r); patch(sh, { clear: true, lift: '+vec3(0.,.35,0.)' }); }; m.customProgramCacheKey = () => R.id + '-car' + (own ? before.toString() : ''); m.needsUpdate = true; }); },
    get light() { return light; },
    setQuality(q) { grassTo = q.grass; reachBy = { low: .65, high: 1.4 }[q.level] || 1; farOf.set(1e9, 0, 0); if (sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } },
    dispose() { for (const r of rules.values()) r.swap?.dispose(); for (const r of ruled || []) r[3].dispose(); scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose?.(); } }); for (const t of junk) t.dispose(); scene.clear(); },
    update(dt, p) {
      thin(p); for (const m of turfs) m.visible = m.boundingSphere.center.distanceTo(p) - m.boundingSphere.radius < grassTo;
      U.uT.value += dt; focus.copy(p); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(SUN, 45); sun.target.updateMatrixWorld();
      const close = []; for (const h of halo) { const d = h.distanceToSquared(focus); if (close.length < 6 || d < close.at(-1)[1]) { close.push([h, d]); close.sort((a, b) => a[1] - b[1]); if (close.length > 6) close.pop(); } } for (let i = 0; i < Math.min(6, close.length); i++) { const [h, d] = close[i]; U.uL.value[i].set(h.x, h.y, h.z, Math.max(0, 1 - d / R.lampReach) * (.94 + .06 * Math.sin(U.uT.value * 7 + h.x))); } // the six nearest lanterns light the road
    },
  };
  return { T, R, U, smooth, SUN, scene, live, rnd, span, dress, patch, lambert, glow, LIB, WET, along, ribbon, tint, join, cedar, cards, canvas, tuft, sway, M, scatter, far, flat, cube, soft, add, lampsAt, setLamps, finish, view, casters, get low() { return reachBy < 1; } };
}
