// The light kit. One idea lights everything: a place paints its sky once into a cube, and that cube is the backdrop, the
// reflections in the road and the shine on the cars. Shadows of things that never move are baked once from the sun.
// A place gives a recipe (sun, colours, mist, its own sky shader), adds its scenery, then calls finish().
import * as T from 'three';
import { isPhone } from '../core/phone.js';
import { createPost } from './post.js';
import { createSurfaces } from './surfaces.js';
import { createClouds, CLOUD_LOOKUP } from './clouds.js';

const f = x => Number(x).toFixed(5), v3 = a => `vec3(${a.map(f)})`;
const NOISE = `
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
float cl(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
`;
const RECIPE = {
  clouds: null, // { cover, base, thick, sun, top, under, wind, mask, shade }: see clouds.js. shade = how much sun a cloud takes from the ground
  over: '', // GLSL `vec3 over(vec3 d, vec3 sun)`: what hangs in front of the clouds, such as a rainbow
  mirror: 4, // metres up where a wet road looks for what it reflects
  post: {}, // bloom, sun shafts and the rest: see post.js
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
uniform float uT; uniform vec3 uSun; uniform sampler2D uN,uStone,uWear,uSoil,uWall, uBake; uniform mat4 uBakeM; uniform samplerCube uSky; uniform vec4 uL[6]; uniform sampler2D uPrev; uniform mat4 uPrevVP; uniform float uPrevOn,uDim,uFine; // uFine: 0 low, 1 medium, 2 high. The extra layers are skipped where they cost more than they show
float n1(vec2 p){ return texture2D(uN,p).r; }
float fb(vec2 p){ return texture2D(uN,p).r*.5+texture2D(uN,p*2.7+.31).g*.3+texture2D(uN,p*7.3+.77).b*.2; }
// Tarmac at a spot: rgb = its colour, w = how smooth it is. o: metres from the middle of the lane; fresh: 0 = old and cracked, 1 = new.
// Two sizes of the same stones, turned against each other, so the pattern never shows.
vec3 tarmacLean; float tarmacGap;
vec4 tarmac(vec2 p,float fresh){ vec4 s=texture2D(uStone,p*.526),s2=s,w=texture2D(uWear,p*.0625),w2=w; if(uFine>.5) w2=texture2D(uWear,mat2(.28,.96,-.96,.28)*p*.041+.6); if(uFine>1.5) s2=texture2D(uStone,mat2(.80,.60,-.60,.80)*p*.231+.37); float old=1.-fresh;
  float crack=w.r*step(w.b,.3)*old,oil=max(w.g,w2.g*.7),fill=step(.35,w.b)*old,seal=smoothstep(.75,.95,w.b)*old,thin=w.a*.5+w2.a*.5; tarmacLean=vec3(s.g-.5,0.,s.b-.5)*(1.-.6*fill); tarmacGap=s.a;
  float tone=mix(s.r,s2.r,.35)*(.70+.62*thin); vec3 c=vec3(.0545,.0535,.0555)*(.42+1.18*tone); c=mix(c,vec3(.034,.034,.037)*(.55+.9*s.r),fill*.85); c=mix(c,vec3(.012,.012,.013),seal*.85); c*=1.-.66*crack; c=mix(c,c*vec3(.42,.40,.43),oil*.75); return vec4(c,clamp(.30+.35*fill+.5*seal+.45*oil-.4*crack,0.,1.)); }
// Paint on it: worn off first where the stones stand proud and the road is cracked.
float paintLeft(vec2 p,float worn){ vec4 w=texture2D(uWear,p*.0625+.21),s=w.aaaa; if(uFine>.5) s=texture2D(uStone,p*.526); return clamp(1.-smoothstep(.40-worn*.25,.80-worn*.30,w.a*.62+s.a*.42)*.92-w.r*.9,0.,1.); }
vec3 grassAt(vec2 p){ float a=texture2D(uSoil,p*.31).r,b=a; if(uFine>.5) b=texture2D(uSoil,mat2(.6,.8,-.8,.6)*p*.117+.3).r; vec4 N=texture2D(uN,p*.016); float n=N.r*.6+N.g*.4; return mix(vec3(.030,.046,.015),vec3(.088,.100,.034),clamp(a*.75+b*.45-.25,0.,1.))*mix(vec3(.80,.95,.75),vec3(1.30,1.12,.95),smoothstep(.35,.68,n)); }
vec3 earthAt(vec2 p){ float a=texture2D(uSoil,p*.31).g,b=a; if(uFine>.5) b=texture2D(uSoil,mat2(.6,.8,-.8,.6)*p*.13+.3).g; return vec3(a*.62+b*.55); }
// Sunlight left after the trees and buildings (baked once; soft-edged by hand-blending four texels).
float sunAt(vec3 p){ vec4 q=uBakeM*vec4(p,1.); vec3 c=q.xyz*.5+.5; if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.))))return 1.;
  if(dot(p-cameraPosition,p-cameraPosition)>19600.)return step(c.z-.0011,texture2D(uBake,c.xy).r);
  vec2 S=vec2(textureSize(uBake,0)),t=c.xy*S-.5,f=fract(t); vec2 b=(floor(t)+.5)/S,e=1./S; float z=c.z-.0011;
  vec4 v=vec4(step(z,texture2D(uBake,b).r),step(z,texture2D(uBake,b+vec2(e.x,0.)).r),step(z,texture2D(uBake,b+vec2(0.,e.y)).r),step(z,texture2D(uBake,b+e).r));
  return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y); }
${R.clouds?.shade ? `float cloudShade(vec3 p){ if(uFine<.5) return 1.; vec2 q=p.xz*.00125+vec2(uT*.0035,uT*.0018); vec4 N=texture2D(uN,q); float k=N.r*.65+N.g*.35; return 1.-${f(R.clouds.shade)}*smoothstep(.42,.62,k); }` : 'float cloudShade(vec3 p){ return 1.; }'}
float sunQuick(vec3 p){ vec3 c=(uBakeM*vec4(p,1.)).xyz*.5+.5; return any(greaterThan(abs(c-.5),vec3(.5)))?1.:step(c.z-.0011,texture2D(uBake,c.xy).r); }
// Galvanised steel: dull at arm's length, a mirror of the sky when you look along it.
vec3 sheen(vec3 P,float k){ vec3 n=cross(dFdx(P),dFdy(P)); float l=length(n); if(l<1e-9) return vec3(0.); n/=l; vec3 V=P-cameraPosition; V/=max(length(V),1e-3); if(dot(n,V)>0.)n=-n; float e=1.+dot(n,V); e=clamp(e,0.,1.); return min(max(textureCube(uSky,reflect(V,n),3.2).rgb,0.),8.)*k*(.16+.84*e*e*e); }
// Mist that pools low and catches the sun when you look toward it.
vec3 mist(vec3 c,vec3 p){ vec3 d=p-cameraPosition; float L=length(d); vec3 r=d/max(L,1e-3); float k=${f(m.fall)},y=r.y*L*k; float a=${f(m.density)}*exp(-k*max(cameraPosition.y-${f(m.base)},-2.))*L*(abs(y)<.001?1.:(1.-exp(-y))/y); if(uFine>.5) a*=1.+${f(m.patchy ?? .35)}*(texture2D(uN,p.xz*.0031+vec2(uT*.0021,uT*.0013)).r-.5)*exp(-L*.0035);
  float s=max(dot(r,uSun),0.); vec3 m=mix(${v3(m.cold)},${v3(m.warm)},pow(s,2.4)*.8)+${v3(m.burst)}*pow(s,14.)*.5; return mix(c,m,1.-exp(-a*vec3(.86,1.,1.22))); } // blue light is lost first: far things go pale and cool
`;
  let seed = R.seed; const rnd = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296), span = (a, b) => a + (b - a) * rnd();
  // Pictures and shapes draw from their own dice, and throw the old number of dice on the shared ones: what they look like never moves a tree.
  let dice = R.seed * 3 + 11; const art = () => ((dice = Math.imul(1664525, dice) + 1013904223 >>> 0) / 4294967296), between = (a, b) => a + (b - a) * art(), burn = n => { while (n-- > 0) rnd(); };
  const white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const skins = live && renderer.domElement ? createSurfaces(renderer) : null; // stone, wear, soil and wall: see surfaces.js
  const U = { uStone: { value: skins?.stone || white }, uWear: { value: skins?.wear || white }, uSoil: { value: skins?.soil || white }, uWall: { value: skins?.wall || white }, uT: { value: 0 }, uSun: { value: SUN }, uN: { value: noiseTexture() }, uBake: { value: white }, uBakeM: { value: new T.Matrix4() }, uSky: { value: null }, uPrev: { value: white }, uPrevVP: { value: new T.Matrix4() }, uPrevOn: { value: 0 }, uDim: { value: 1 }, uFine: { value: 1 }, uL: { value: Array.from({ length: 6 }, () => new T.Vector4(0, -99, 0, 0)) } };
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
      .replace('#include <fog_vertex>', '{ vec4 w4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw4=instanceMatrix*w4;\n#endif\n#ifdef USE_BATCHING\nw4=batchingMatrix*w4;\n#endif\nvW=(modelMatrix*w4).xyz; }');
    sh.fragmentShader = 'varying vec3 vW;\n' + LIB + (o.fHead || '') + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat arSun=' + (o.sun === 0 ? '1.' : `${o.sun || 'sunAt'}(vW${o.lift || ''})*cloudShade(vW)`) + ';\n' + (o.c || ''))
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
  const clouds = live && R.clouds && renderer.domElement ? createClouds(renderer, SUN, R.clouds) : null;
  const dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { sun: { value: SUN }, uSky: { value: null }, baked: { value: 0 }, ...(clouds?.uniforms || {}) },
    vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww; gl_Position.z*=.999999; }',
    fragmentShader: `varying vec3 v; uniform vec3 sun; uniform float baked; uniform samplerCube uSky; ${NOISE} ${R.sky} ${clouds ? CLOUD_LOOKUP : ''} ${R.over}
      void main(){ vec3 d=normalize(v); vec3 c=min(max(baked>.5?textureCube(uSky,d).rgb:sky(d,sun),0.),60.); if(baked>.5)c+=${v3(R.disc)}*smoothstep(1.-.00032*${f(R.discSize)},1.-.00016*${f(R.discSize)},dot(d,sun))+${v3(R.aura)}*pow(max(dot(d,sun),0.),700.); ${clouds ? '{ vec4 k=cloudAt(d); c=c*k.a+k.rgb; }' : ''} ${R.over ? 'c+=over(d,sun);' : ''} c=min(max(c,0.),60.); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = 4; scene.add(dome);

  // ---- wet surfaces mirror the sky cube, more at shallow angles; lamps smear into long streaks
  const WET = `
    vec3 shine(vec3 P,vec2 tilt,float blur){ vec3 V=normalize(cameraPosition-P),n=normalize(vec3(tilt.x,1.,tilt.y)),R=reflect(-V,n); R.y=abs(R.y)+.012; R=normalize(R);
      vec3 c=min(max(textureCube(uSky,R,blur).rgb,0.),60.);
      // What stands around the road: look it up in the picture of a moment ago, where this ray comes out about four metres up.
      if(uPrevOn>.5){ vec4 h=uPrevVP*vec4(P+R*clamp(${f(R.mirror)}/R.y,5.,110.),1.); if(h.w>.5){ vec2 q=h.xy/h.w*.5+.5; vec2 e=smoothstep(vec2(0.),vec2(.09),q)*smoothstep(vec2(0.),vec2(.05),1.-q); vec3 y=min(texture2D(uPrev,q).rgb,.985); y*=y; c=mix(c,y/(1.-.75*y*y),e.x*e.y*.9); } }
      float s=max(dot(R,uSun),0.); c+=${v3(R.glint)}*(pow(s,900.)*16.+pow(s,90.)*1.5)*sunAt(P+vec3(0.,.05,0.));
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
  function cedar(tiers, sides) { // skirts of drooping boughs, each one a picture of a branch with its needles; dark inside, bright at the tips
    burn(tiers * sides); const pos = [], col = [], uv = [], tri = (...v) => v.forEach(([x, y, z, c, a, b]) => { pos.push(x, y, z); col.push(c, c, c); uv.push(a, b); }), n = Math.max(3, sides >> 1) + (sides > 7 ? 1 : 0);
    for (let t = 0; t < tiers; t++) { const u = t / tiers, y = .11 + .76 * u, r = (.262 * (1 - u) ** .85 + .034) * between(.92, 1.06), top = y + .34 - .15 * u, spin = t * 1.9, half = Math.PI / n * 1.28;
      for (let j = 0; j < n; j++) { const a = spin + j / n * Math.PI * 2 + between(-.12, .12), k = r * between(.84, 1.14), dip = y - .035 * between(.2, 1.6), P = (w, R, h, c, U, V) => [Math.cos(a + w) * R, h, Math.sin(a + w) * R, c, U, V], tip = P(0, k * 1.05, dip, 1.32, .5, 0), L = P(-half, k * .98, dip + .012, 1.0, 0, .1), Q = P(half, k * .98, dip + .012, 1.0, 1, .1), T = [0, top, 0, .46, .5, 1];
        if (sides < 4) tri(T, [Q[0], Q[1], Q[2], 1.15, 1, .02], [L[0], L[1], L[2], 1.15, 0, .02]); else { tri(T, tip, L); tri(T, Q, tip); } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { const v = new T.Vector3(pos[i * 3] * 3.4 + N.getX(i) * .25, .42, pos[i * 3 + 2] * 3.4 + N.getZ(i) * .25).normalize(); N.setXYZ(i, v.x, v.y, v.z); } } // lit as one round tree, not as flat shingles
    if (sides < 4) return g; // far off nobody sees the trunk
    const stem = tint(new T.CylinderGeometry(.006, .021, .92, sides < 7 ? 3 : 6, 1, true).translate(0, .46, 0), () => [1.9, 1.05, .72]), q = stem.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, .5, .6); return join(g, stem); // the trunk reads the solid middle of the picture
  }
  function cards(n, r, y, size) { // leaf clusters: each card is lit as if it were part of a round crown
    const gs = []; for (let i = 0; i < n; i++) { const a = i * 2.4, h = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - h * h), s = size * span(.8, 1.25), g = new T.PlaneGeometry(s, s); g.rotateX(span(-.7, .7)); g.rotateY(span(0, 6.3)); g.translate(Math.cos(a) * q * r * .72, y + h * r * 1.25, Math.sin(a) * q * r * .72);
      const p = g.attributes.position, m = g.attributes.normal; for (let k = 0; k < 4; k++) { const v = new T.Vector3(p.getX(k), (p.getY(k) - y) * .8 + .1, p.getZ(k)).normalize(); m.setXYZ(k, v.x, v.y, v.z); } gs.push(tint(g, (x, Y) => { const k = .62 + .5 * (Y - y + r) / (2 * r); return [k, k, k]; })); }
    return join(...gs);
  }
  const canvas = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  // Leaves: twigs first, then a few hundred small leaves, dark ones underneath and light ones on top, each with a lit and a shaded half.
  burn(750); const leaf = canvas(256, 256, c => { c.strokeStyle = 'rgb(96,84,66)'; for (let i = 0; i < 11; i++) { const a = i * .571 + art() * .3; c.lineWidth = 2.4; c.beginPath(); c.moveTo(128, 128); c.quadraticCurveTo(128 + Math.cos(a) * 50, 128 + Math.sin(a) * 50, 128 + Math.cos(a + .3) * 96, 128 + Math.sin(a + .3) * 96); c.stroke(); }
    const slim = R.leaf === 'maple', N = slim ? 300 : 420; for (let i = 0; i < N; i++) { const a = art() * 6.283, r = Math.sqrt(art()) * 108, up = i / N, k = 138 + up * 82 + art() * 35, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, l = (slim ? 7 : 6.2) + art() * 4.4; c.save(); c.translate(x, y); c.rotate(a + (art() - .5) * 2.2);
      for (const h of [0, 1]) { const q = k * (h ? 1 : .80); c.fillStyle = `rgb(${q},${q},${q * .9})`; c.beginPath(); if (slim) { for (const [px, py] of [[-l, 0], [-l * .35, .42 * l], [-l * .2, .95 * l], [l * .25, .5 * l], [l * .75, .72 * l], [l * .62, .28 * l], [l * 1.25, 0]]) c.lineTo(px, h ? py : -py); } else { c.moveTo(-l, 0); c.quadraticCurveTo(0, (h ? 1 : -1) * l * .95, l * 1.1, 0); } c.closePath(); c.fill(); } c.restore(); } });
  // One bough of a conifer, seen from outside: a stem down the middle and needles hanging off it in ragged rows.
  const bough = canvas(256, 256, c => { const row = (x0, y0, x1, y1, w, k) => { c.strokeStyle = `rgb(${k},${k},${k})`; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
    c.fillStyle = 'rgb(150,150,150)'; c.beginPath(); c.moveTo(128, -4); c.lineTo(206, 178); c.lineTo(162, 196); c.lineTo(128, 214); c.lineTo(92, 196); c.lineTo(50, 178); c.fill();
    for (let i = 0; i < 60; i++) { const t = .06 + i / 60 * .92, y = t * 236, W = t * 128 * (.82 + art() * .34); for (const s of [-1, 1]) { const x1 = 128 + s * W, y1 = Math.min(254, y + 26 + art() * 30); for (let k = 0; k < 19; k++) { const u = k / 19 + art() * .06, x = 128 + (x1 - 128) * u, yy = y + (y1 - y) * u * u, sh = 128 + art() * 62 + u * 64; row(x, yy, x + s * (3 + art() * 9), Math.min(255, yy + 9 + art() * 17), 1.2 + art() * .9, sh); } } } });
  const blade = (plume) => canvas(128, 128, c => { for (let i = 0; i < (plume ? 15 : 46); i++) { const x = 10 + rnd() * 108, top = plume ? 8 + rnd() * 34 : 14 + rnd() * 66, lean = (rnd() - .5) * 46, g = c.createLinearGradient(0, 128, 0, top); g.addColorStop(0, '#4b4a22'); g.addColorStop(1, plume ? '#c9b37c' : '#b7a657'); c.strokeStyle = g; c.lineWidth = plume ? 1.5 : 2.6; c.beginPath(); c.moveTo(x, 130); c.quadraticCurveTo(x, 80, x + lean, top); c.stroke();
      if (plume) for (let k = 0; k < 26; k++) { const t = k / 26; c.strokeStyle = `rgba(255,240,214,${.9 - t * .4})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + lean * (1 - t * .35), top + t * 38); c.lineTo(x + lean * (1 - t * .35) + (rnd() - .35) * 15, top + t * 38 + 7); c.stroke(); } } });
  const tuft = join(...[0, 1.05, 2.1].map(a => { const g = new T.PlaneGeometry(1, 1); g.translate(0, .5, 0); g.rotateY(a); const n = g.attributes.normal; for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 1, 0); return tint(g, (x, y) => { const k = .8 + 1.1 * y; return [k, k, k]; }); }));
  // A square metre of grass as single blades, no picture: they carry the ground's own colour, so together with it they read as turf (turf.js).
  const carpet = (() => { const pos = [], col = [], nor = []; for (let i = 0; i < 12; i++) { const x = between(-.62, .62), z = between(-.62, .62), a = art() * 6.283, w = between(.012, .024), h = between(.45, 1), l = between(.10, .42), b = art() * 6.283, c = Math.cos(a) * w, d = Math.sin(a) * w, k = between(.8, 1.25); pos.push(x - c, 0, z - d, x + c, 0, z + d, x + Math.cos(b) * l * .3, h, z + Math.sin(b) * l * .3); for (const q of [.55, .55, 1.35]) col.push(k * q, k * q, k * q); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
    const g = new T.BufferGeometry(); for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new T.Float32BufferAttribute(v, 3)); return g; })();
  const sway = k => ({ v: `{ vec3 o=vec3(0.);\n#ifdef USE_INSTANCING\no=instanceMatrix[3].xyz;\n#endif\nfloat g=sin(uT*1.3+o.x*.05+o.z*.04)*.6+sin(uT*3.1+o.x*.4)*.25; transformed.xz+=vec2(.8,.6)*g*${k}*position.y*position.y; }` });
  const M = {
    cedar: dress('cedar', lambert({ side: T.DoubleSide, map: bough, alphaTest: .38 }), { ...sway('.012'), e: glow('1.3'), sun: 'sunQuick' }), leaf: dress('leaf', lambert({ side: T.DoubleSide, map: leaf, alphaTest: .42 }), { ...sway('.02'), e: glow('2.6'), sun: 'sunQuick', lift: '+uSun*1.2' }),
    grass: dress('grass', lambert({ side: T.DoubleSide, map: blade(false), alphaTest: .4 }), { ...sway('.2'), e: glow('1.5'), sun: 'sunQuick', lift: '+uSun*.4' }), plume: dress('plume', lambert({ side: T.DoubleSide, map: blade(true), alphaTest: .42 }), { ...sway('.16'), e: glow('.7'), sun: 'sunQuick', lift: '+uSun*.4' }),
    turf: dress('turf', lambert({ side: T.DoubleSide }), { ...sway('.25'), e: glow('.8'), sun: 'sunQuick', lift: '+uSun*.4' }),
    trunk: dress('trunk', lambert(), { c: '{ float pale=smoothstep(.45,.7,diffuseColor.g); vec2 q=vec2(vW.x+vW.z,vW.y); float bark=texture2D(uWall,q*vec2(.55,.30)).b; diffuseColor.rgb*=mix(.45+.85*bark,mix(1.,.16,step(.72,texture2D(uN,q*vec2(.21,.46)).b))*(.86+.2*bark),pale); }' }),
    room: dress('room', new T.MeshBasicMaterial({ vertexColors: true }), { sun: 0, c: `{ float u=vW.z+vW.x*.37,v=vW.y,k=n1(vec2(floor(u/2.15)*.137,floor(v/4.)*.31)); vec2 g=abs(fract(vec2(u/.72,v/.78))-.5); diffuseColor.rgb*=mix(vec3(.30,.20,.13),vec3(1.05,.80,.52),smoothstep(.22,.62,k))*(1.1-.35*fract(v/4.))*(1.-.75*smoothstep(.455,.475,max(g.x,g.y))); }` }),
    lit: dress('lit', new T.MeshBasicMaterial({ vertexColors: true }), { sun: 0 }),
  };
  const dummy = new T.Object3D(), tone = new T.Color(), casters = [], turfs = []; let grassTo = 260; // grass tiles past this many metres are not drawn
  const scattered = [];
  function scatter(geo, mat, rows, cast = true, into = scene, size = 170) { // rows: [x, y, z, sx, sy, sz, yaw, colour, lean]
    const tiles = new Map(); for (const r of rows) { const k = Math.floor(r[0] / size) + ',' + Math.floor(r[2] / size); (tiles.get(k) || tiles.set(k, []).get(k)).push(r); }
    for (const list of tiles.values()) { const m = new T.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, a, b, c, yaw = 0, color = 0xffffff, lean = 0], i) => { dummy.position.set(x, y, z); dummy.scale.set(a, b, c); dummy.rotation.set(0, yaw, lean); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tone.set(color)); }); m.computeBoundingSphere(); if (into === scene) scattered.push(m); m.renderOrder = mat === M.cedar || mat === M.leaf || mat === M.grass || mat === M.plume ? 1 : 0; if (cast) casters.push(m); if (mat === M.grass || mat === M.plume) turfs.push(m); into.add(m); }
  }
  const flat = dress('flat', lambert({ flatShading: true }), { c: '{ vec3 n=cross(dFdx(vW),dFdy(vW)); n=abs(n); vec2 q=n.y>n.x&&n.y>n.z?vW.xz:vec2(vW.x+vW.z,vW.y); vec4 w=texture2D(uWall,q*.31); diffuseColor.rgb*=(.66+.62*w.r)*(1.-.25*w.g)*(1.-.12*w.a); }' }), cube = tint(new T.BoxGeometry(), () => [1, 1, 1]), soft = canvas(128, 128, c => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.32)'); g.addColorStop(.5, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }, false);
  const add = (geo, mat, order = 0, casts = false) => { const o = new T.Mesh(geo, mat); o.renderOrder = order; if (casts) casters.push(o); scene.add(o); return o; };
  let halo = [], env = null, light = 'reflections: ok'; const junk = [U.uN.value, white, ...(skins ? [skins] : [])], focus = new T.Vector3();
  const setLamps = points => { halo = points; };
  // Lamps: a soft halo at each point, and the six nearest light the road and streak in the wet.
  function lampsAt(points, color, size = 3.4) { halo = points; const haloG = new T.BufferGeometry().setFromPoints(halo), haloM = new T.PointsMaterial({ map: soft, color, size, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .8, fog: false }); const halos = new T.Points(haloG, haloM); halos.frustumCulled = false; halos.renderOrder = 3; scene.add(halos); }

  // Sheets of mist, or steam when `rise` is set: soft flat pictures that always face you. rows: [x, y, z, width, height]
  function sheets(rows, { cold = [.34, .40, .47], warm = [.95, .46, .19], alpha = .42, rise = 0, from = 14, to = 70, far = 1e9 } = {}) {
    const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1)); g.instanceCount = rows.length; g.setAttribute('p', new T.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => [r[0], r[1], r[2], art() * 9])), 4)); g.setAttribute('s', new T.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => [r[3], r[4]])), 2));
    const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: 'attribute vec4 p; attribute vec2 s; varying vec2 q; varying vec4 w; void main(){ q=uv; vec3 r=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]); r/=max(length(r),1e-3); vec3 P=p.xyz+r*position.x*s.x+vec3(0.,position.y*s.y,0.); w=vec4(P,p.w); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }',
      fragmentShader: `varying vec2 q; varying vec4 w; ${LIB} void main(){ vec2 e=q*2.-1.; vec3 d=w.xyz-cameraPosition; float L=max(length(d),.01),n=n1(vec2(q.x*.5+w.w+uT*.004,q.y*${rise ? '.34-uT*' + f(rise) : '.16'}+w.w)); ${rise ? 'e.x*=1.9-.9*q.y; float a=smoothstep(1.,.0,abs(e.x))*smoothstep(0.,.08,q.y)*(1.-smoothstep(.35,1.,q.y))*smoothstep(.30,.72,n);' : 'float a=smoothstep(1.,.1,length(e*vec2(1.,1.05)))*smoothstep(.28,.75,n);'} a*=${f(alpha)}*smoothstep(${f(from)},${f(to)},L)*(1.-smoothstep(${f(far * .6)},${f(far)},L)); float s=max(dot(d/L,uSun),0.); gl_FragColor=vec4(mix(${v3(cold)},${v3(warm)},pow(s,2.5)),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = 3; m.name = 'mist'; scene.add(m); return m;
  }

  // ---- paint the sky, bake the sun, then photograph the valley for reflections. Once, at load.
  // Everything in the photo needs a shader of its own, used only that once. R.leave: what is too far off to be in it. The rest is made ready together, while the loading bar keeps moving.
  async function finish() { if (!live) return;
    const gone = scene.children.filter(o => !o.isLight && (!o.visible || R.leave?.(o))); { const like = new T.WebGLCubeRenderTarget(1, { type: T.HalfFloatType }), was = renderer.getRenderTarget(); gone.forEach(o => scene.remove(o)); renderer.setRenderTarget(like); const ready = renderer.compileAsync(scene, new T.PerspectiveCamera()); renderer.setRenderTarget(was); await ready.catch(() => {}); like.dispose(); }
    const keep = [renderer.getRenderTarget(), renderer.toneMapping, renderer.shadowMap.autoUpdate], shot = (size, hide) => { const rt = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cam = new T.CubeCamera(1, 4000, rt); cam.position.set(...R.eye); const off = hide ? scene.children.filter(o => o !== dome && !o.isLight && o.visible) : []; off.forEach(o => o.visible = false); cam.update(renderer, scene); off.forEach(o => o.visible = true); return rt; };
    renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.autoUpdate = false;
    const sky = shot(isPhone() ? 768 : 1024, true); // on a phone's screen that is still a dot of sky for every dot of screen
    U.uSky.value = sky.texture; dome.material.uniforms.uSky.value = sky.texture; dome.material.uniforms.baked.value = 1; clouds?.first();
    const cam = new T.OrthographicCamera(-B.half[0], B.half[0], B.half[1], -B.half[1], 1, B.depth), mid = new T.Vector3(...B.at); cam.position.copy(mid).addScaledVector(SUN, B.depth / 2); cam.lookAt(mid); cam.updateMatrixWorld(); cam.layers.set(1); casters.forEach(m => m.layers.enable(1));
    const rt = new T.WebGLRenderTarget(...B.size, { depthTexture: new T.DepthTexture(...B.size, T.UnsignedIntType), generateMipmaps: false, format: T.RedFormat }); /* only the depth is used: the colour takes one byte instead of four */ rt.depthTexture.minFilter = rt.depthTexture.magFilter = T.NearestFilter;
    const bg = scene.background; scene.background = null; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); scene.background = bg;
    U.uBakeM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uBake.value = rt.depthTexture;
    // The bake is the only thing that cared which copies cast shadows. Same shape, same material, same tile: one draw from here on.
    { const same = new Map(); for (const m of scattered) { const e = m.instanceMatrix.array, k = [m.geometry.id, m.material.id, Math.floor(e[12] / 170), Math.floor(e[14] / 170)].join(); (same.get(k) || same.set(k, []).get(k)).push(m); }
      for (const l of same.values()) if (l.length > 1) { const n = l.reduce((s, m) => s + m.count, 0), all = new T.InstancedMesh(l[0].geometry, l[0].material, n); let i = 0; all.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); for (const m of l) { all.instanceMatrix.array.set(m.instanceMatrix.array, i * 16); all.instanceColor.array.set(m.instanceColor.array, i * 3); i += m.count; scene.remove(m); m.dispose(); } all.renderOrder = l[0].renderOrder; all.computeBoundingSphere(); scene.add(all); if (turfs.includes(l[0])) turfs.push(all); } }
    renderer.setRenderTarget(null); const valley = shot(512, false); gone.forEach(o => scene.add(o)); U.uSky.value = valley.texture;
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

  // The nearest lamps run over the paint as you drive under them: a sharp streak in the clear coat, a soft one on rubber and cloth.
  const PAINTWORK = `
#ifdef STANDARD
  { vec3 Nw=(vec4(normal,0.)*viewMatrix).xyz,Vw=cameraPosition-vW; Vw/=max(length(Vw),1e-3); vec3 Rw=reflect(-Vw,Nw); float gloss=1.-clamp(roughnessFactor,0.,1.),edge=1.-clamp(dot(Nw,Vw),0.,1.); edge*=edge; vec3 tone=mix(vec3(.05+.95*edge*edge*(1.-clamp(dot(Nw,Vw),0.,1.))),diffuseColor.rgb,metalnessFactor*.8);
  #ifdef USE_CLEARCOAT
  gloss=mix(gloss,.95,clamp(material.clearcoat,0.,1.)); tone=max(tone,vec3(.07)*clamp(material.clearcoat,0.,1.));
  #endif
  float g2=gloss*gloss,tight=12.+900.*g2*g2; vec3 add=vec3(0.); for(int i=0;i<6;i++){ vec3 L=uL[i].xyz-vW; float d=max(length(L),.5); float s=clamp(dot(Rw,L/d),0.,1.); add+=uL[i].w*pow(s,tight)*step(.5,s)*vec3(${R.lamp.map(f)})*min(1.,26./d); }
  gl_FragColor.rgb+=min(add*tone*(.4+15.*g2*g2),vec3(6.)); gl_FragColor.rgb*=uDim; }
#endif`;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const post = live && renderer.domElement ? createPost(renderer, U, SUN, R.post) : null;
  let lean = false; // on Low the paint is one layer: without the clear coat it costs half
  const extras = []; // props and other things that live with the place: { update(dt, p, quat), setQuality(q), dispose() }
  const view = {
    extras, present(camera) { post?.present(camera); }, get eye() { return post?.seen; }, knocks: () => extras.flatMap(x => x.knocks || []), // call it right after drawing a frame
    // Cars take on this place's light: they reflect its sky and go dark in the shade of the trees.
    dressCar(group) { group.traverse(o => { const m = o.material; if (!o.isMesh || !m || m.isShaderMaterial || m.userData.lit) return; m.userData.lit = true; if (m.isMeshBasicMaterial) return; if (env && 'envMap' in m) { m.envMap = env; m.envMapIntensity = (m.envMapIntensity ?? 1) * (R.carShine ?? 1.15); }
      const before = m.onBeforeCompile, own = before && before !== T.Material.prototype.onBeforeCompile; m.onBeforeCompile = (sh, r) => { if (own) before.call(m, sh, r); patch(sh, { clear: true, lift: '+vec3(0.,.35,0.)', f: PAINTWORK }); if (lean && m.isMeshPhysicalMaterial) sh.fragmentShader = '#undef USE_CLEARCOAT\n' + sh.fragmentShader; }; m.customProgramCacheKey = () => R.id + '-car' + (lean ? '-lean' : '') + (own ? before.toString() : ''); m.needsUpdate = true; }); },
    get light() { return light; },
    setQuality(q) { U.uFine.value = { low: 0, high: 2 }[q.level] ?? 1; skins?.setQuality(q.level); const thinner = !U.uFine.value; if (thinner !== lean) { lean = thinner; scene.traverse(o => { if (o.material?.isMeshPhysicalMaterial) o.material.needsUpdate = true; }); } post?.setQuality(q); clouds?.setQuality(q); for (const x of extras) x.setQuality?.(q); grassTo = q.grass; reachBy = { low: .65, high: 1.12 }[q.level] || 1; farOf.set(1e9, 0, 0); if (sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } },
    dispose() { post?.dispose(); clouds?.dispose(); for (const x of extras) x.dispose?.(); for (const r of rules.values()) r.swap?.dispose(); for (const r of ruled || []) r[3].dispose(); scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose?.(); } }); for (const t of junk) t.dispose(); scene.clear(); },
    update(dt, p, quat) {
      for (const x of extras) x.update?.(dt, p, quat);
      clouds?.update(dt); thin(p); for (const m of turfs) m.visible = m.boundingSphere.center.distanceTo(p) - m.boundingSphere.radius < grassTo;
      U.uT.value += dt; focus.copy(p); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(SUN, 45); sun.target.updateMatrixWorld();
      const close = []; for (const h of halo) { const d = h.distanceToSquared(focus); if (close.length < 6 || d < close.at(-1)[1]) { close.push([h, d]); close.sort((a, b) => a[1] - b[1]); if (close.length > 6) close.pop(); } } for (let i = 0; i < Math.min(6, close.length); i++) { const [h, d] = close[i]; U.uL.value[i].set(h.x, h.y, h.z, Math.max(0, 1 - d / R.lampReach) * (.94 + .06 * Math.sin(U.uT.value * 7 + h.x))); } // the six nearest lanterns light the road
    },
  };
  return { T, R, U, up: new T.Vector3(0, 1, 0), smooth, SUN, scene, live, rnd, span, dress, patch, lambert, glow, LIB, WET, along, ribbon, tint, join, cedar, cards, canvas, tuft, carpet, sway, M, scatter, far, flat, cube, soft, add, lampsAt, setLamps, sheets, finish, view, casters, get low() { return reachBy < 1; } };
}
