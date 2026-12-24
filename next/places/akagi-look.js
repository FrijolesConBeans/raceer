// Akagi After Rain: the Akagi Park layout, repainted. A storm has just broken: low gold sun under a slate cloud deck,
// wet asphalt with a drying racing line, a lake with a torii, cedars, golden birches, lanterns and a rainbow behind you.
// Everything is generated here. The light is one idea used everywhere: the sky is painted once into a cube, and that cube
// is the backdrop, the reflections in road and lake, and the shine on the cars. Tree shadows are baked once from the sun.
import * as T from 'three';

const SUN = new T.Vector3(.47, .31, .83).normalize(), GOLD = new T.Color(1, .6, .27);
const LAKE = [165, 95], WATER = -.75, DOWN = -.25;
const VERMILION = 0xd8381e, INK = 0x15181d, PAPER = 0xf3e7cf;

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
vec3 mist(vec3 c,vec3 p){ vec3 d=p-cameraPosition; float L=length(d); vec3 r=d/L; float k=.013,y=r.y*L*k; float a=.00115*exp(-k*max(cameraPosition.y,-2.))*L*(abs(y)<.001?1.:(1.-exp(-y))/y);
  float s=max(dot(r,uSun),0.); vec3 m=mix(vec3(.23,.29,.37),vec3(.74,.31,.105),pow(s,2.4)*.8)+vec3(.9,.38,.10)*pow(s,14.)*.5; return mix(c,m,1.-exp(-a)); }
`;
const SKY = `
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
float cl(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
vec3 sky(vec3 d,vec3 sun){
  float up=max(d.y,0.),s=max(dot(d,sun),0.),toward=pow(clamp(.5+.5*dot(d.xz/max(length(d.xz),1e-4),normalize(sun.xz)),0.,1.),1.6); // no direction straight up or down: never divide by it
  // the clear strip under the storm: molten near the sun, cold jade away from it
  vec3 low=mix(vec3(.30,.41,.50),vec3(1.02,.36,.085),toward),high=mix(vec3(.15,.27,.42),vec3(.42,.30,.25),toward);
  vec3 c=mix(low,high,smoothstep(.0,.27,up)); c+=vec3(1.4,.58,.15)*pow(s,40.)*.75+vec3(.9,.34,.08)*pow(s,6.)*.22;
  // cloud deck on a flat ceiling, lit from below on the side facing the sun
  vec2 p=d.xz/(up+.11)*.82; vec2 w=vec2(cl(p*.7+3.),cl(p*.7+9.)); float k=cl(p+w*1.5),k2=cl(p+w*1.5+normalize(sun.xz)*.28);
  float cover=mix(.34,.52,toward)-smoothstep(.10,.55,up)*.25+pow(s,60.)*.12, den=smoothstep(cover,cover+.24,k)*smoothstep(.015,.11,up);
  float lit=clamp((k-k2)*3.2+.36,0.,1.); vec3 body=mix(vec3(.052,.070,.105),vec3(.19,.23,.30),lit);
  body+=vec3(1.30,.40,.12)*pow(toward,2.6)*lit*lit*exp(-up*2.1)*1.5+vec3(.5,.13,.15)*toward*lit*exp(-up*4.)*.5;
  c=mix(c,body,den*.96);
  // rain curtain and rainbow opposite the sun
  float away=1.-toward; c=mix(c,vec3(.115,.15,.205)*(1.+.4*vn(vec2(atan(d.x,d.z)*26.,up*2.))),away*away*exp(-up*4.5)*.62);
  float a=degrees(acos(clamp(dot(d,-sun),-1.,1.))),r=(a-39.6)/2.9; vec3 bow=clamp(vec3(1.-abs(r-.86)*2.6,1.-abs(r-.5)*2.6,1.-abs(r-.16)*2.6),0.,1.);
  c+=(bow*vec3(.30,.27,.36)+(1.-smoothstep(36.,40.,a))*vec3(.018))*smoothstep(.02,.12,up)*(1.-.45*den);
  return c; }
`;

// say(text, share) reports loading progress and lets the browser breathe between chunks.
export async function buildAkagi(scene, renderer, track, say = async () => {}) {
  let seed = 7321; const rnd = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296), span = (a, b) => a + (b - a) * rnd();
  const pts = track.centerline, N = pts.length - 1, live = !!renderer.setRenderTarget, at = (p, o) => [p.x + p.dirZ * o, p.z - p.dirX * o];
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
  const dress = (key, m, o) => { m.fog = false; m.onBeforeCompile = sh => patch(sh, o); m.customProgramCacheKey = () => 'rain-' + key; return m; };
  const lambert = (p = {}) => new T.MeshLambertMaterial({ vertexColors: true, ...p });
  // Leaves glow when the sun is behind them.
  const glow = k => `{ vec3 r=normalize(vW-cameraPosition); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.26)*(pow(max(dot(r,uSun),0.),3.)*${k}+.05)*arSun; }`;
  const plain = dress('plain', lambert({ side: T.DoubleSide })), flat = dress('flat', lambert({ flatShading: true }));

  // ---- light
  scene.background = new T.Color(0x59636d);
  scene.add(new T.HemisphereLight(0xa9bedd, 0x4b4a3e, 1.5));
  const sun = new T.DirectionalLight(0xffae62, 4.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = .03; sun.shadow.bias = -.0006;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 1, far: 90 }); scene.add(sun, sun.target); // only the cars move, so only they need a live shadow
  const dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { sun: { value: SUN }, uSky: { value: null }, baked: { value: 0 } },
    vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww; gl_Position.z*=.999999; }',
    fragmentShader: `varying vec3 v; uniform vec3 sun; uniform float baked; uniform samplerCube uSky; ${SKY}
      void main(){ vec3 d=normalize(v); vec3 c=min(max(baked>.5?textureCube(uSky,d).rgb:sky(d,sun),0.),60.); if(baked>.5)c+=vec3(14.,8.,3.4)*smoothstep(.99968,.99984,dot(d,sun))+vec3(1.3,.62,.2)*pow(max(dot(d,sun),0.),700.); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = 4; scene.add(dome);

  await say('Shaping the valley', 0.15);
  // ---- land: distance to the road shapes everything, on a coarse grid
  const X0 = -430, Z0 = -640, STEP = 10, NX = 154, NZ = 158, far = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let d = 1e9; const x = X0 + i * STEP, z = Z0 + j * STEP; for (let k = 0; k < N; k += 5) d = Math.min(d, (pts[k].x - x) ** 2 + (pts[k].z - z) ** 2); far[j * NX + i] = Math.sqrt(d); }
  const grid = (A, x, z) => { const u = Math.min(NX - 1.01, Math.max(0, (x - X0) / STEP)), v = Math.min(NZ - 1.01, Math.max(0, (z - Z0) / STEP)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NX + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + NX] * (1 - a) + A[k + NX + 1] * a) * b; };
  const away = (x, z) => grid(far, x, z), ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const wave = (x, z) => .5 + .25 * Math.sin(x * .013 + 1.7 * Math.sin(z * .009)) + .25 * Math.sin(z * .017 + 1.3 * Math.sin(x * .011 + 2));
  const shore = (x, z) => { const dx = x - LAKE[0], dz = z - LAKE[1], a = Math.atan2(dz, dx); return Math.hypot(dx * .93, dz) - 88 - 9 * Math.sin(a * 3 + 1) - 5 * Math.sin(a * 5); }; // < 0 is water
  const high = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * STEP, z = Z0 + j * STEP, d = far[j * NX + i], s = shore(x, z), r = ease(34, 95, d);
    let y = DOWN + r * (wave(x * 2.3, z * 2.3) * 2.6 + .4) + ease(90, 460, d) * (34 + 74 * wave(x, z)); y += (Math.min(y, DOWN - .1) - y) * (1 - ease(4, 46, s)); if (s < 6) y = DOWN - .1 - ease(6, -26, s) * 15; high[j * NX + i] = y; }
  const ground = (x, z) => grid(high, x, z);
  { const g = new T.PlaneGeometry((NX - 1) * STEP, (NZ - 1) * STEP, NX - 1, NZ - 1); g.rotateX(-Math.PI / 2); g.translate(X0 + (NX - 1) * STEP / 2, 0, Z0 + (NZ - 1) * STEP / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i))); g.computeVertexNormals();
    const m = new T.Mesh(g, dress('land', new T.MeshLambertMaterial({ color: 0xffffff }), { c: `{ vec4 A=texture2D(uN,vW.xz*.011),B=texture2D(uN,vW.xz*.094+.3); float a=A.r*.6+A.g*.3+.05,b=B.r*.55+B.b*.45,q=texture2D(uN,vW.xz*.31).r; vec3 g=mix(vec3(.045,.068,.026),vec3(.135,.125,.040),smoothstep(.38,.66,a+b*.3-.12)); g*=.62+.6*q+.25*b;
        g=mix(g,vec3(.040,.034,.026),smoothstep(.1,-.55,vW.y+b*.5)); diffuseColor.rgb=g; }` })); m.name = 'terrain'; m.renderOrder = 2; scene.add(m); }

  await say('Drying the racing line', 0.3);
  // ---- the racing line: the tightest smooth path through the lap. It has dried first, so it shows as a paler groove.
  const line = new Float32Array(N); for (const hop of [24, 12, 6, 3, 1]) for (let n = 0; n < 500; n++) for (let i = 0; i < N; i++) {
    const p = pts[i], a = (i + N - hop) % N, b = (i + hop) % N, A = at(pts[a], line[a]), B = at(pts[b], line[b]), o = ((A[0] + B[0]) / 2 - p.x) * p.dirZ - ((A[1] + B[1]) / 2 - p.z) * p.dirX; line[i] += (Math.min(5.1, Math.max(-5.1, o)) - line[i]) * .6; }

  // Ribbons along the lap: a..b metres to the side at heights ya..yb. aRoad = (metres along, metres across, racing line).
  function ribbon(a, b, ya, yb, color, mat, name) {
    const pos = [], col = [], road = [], idx = [], c = new T.Color(), hard = typeof color === 'function';
    const row = (i, k) => { const p = pts[i % N], tint = c.set(hard ? color(k) : color); for (const [o, y] of [[a, ya], [b, yb]]) { const [x, z] = at(p, o); pos.push(x, y, z); col.push(tint.r, tint.g, tint.b); road.push(i * 2, o, line[i % N]); } };
    for (let i = 0; i < N; i++) if (hard) { const k = pos.length / 3; row(i, i); row(i + 1, i); idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } else { if (!i) row(0, 0); row(i + 1, 0); const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    if (b < a || (a === b && a < 0)) for (let k = 0; k < idx.length; k += 3) [idx[k], idx[k + 1]] = [idx[k + 1], idx[k]];
    const g = new T.BufferGeometry(); for (const [k, v] of [['position', pos], ['color', col], ['aRoad', road]]) g.setAttribute(k, new T.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); m.receiveShadow = true; if (name) m.name = name; scene.add(m); return m;
  }
  // Wet surfaces mirror the sky cube, more at shallow angles; lanterns smear into long warm streaks.
  const WET = `
    vec3 shine(vec3 P,vec2 tilt,float blur){ vec3 V=normalize(cameraPosition-P),n=normalize(vec3(tilt.x,1.,tilt.y)),R=reflect(-V,n); R.y=abs(R.y)+.012; R=normalize(R);
      vec3 c=min(max(textureCube(uSky,R,blur).rgb,0.),60.); float s=max(dot(R,uSun),0.); c+=vec3(1.,.55,.22)*(pow(s,900.)*16.+pow(s,90.)*1.5)*sunAt(P+vec3(0.,.05,0.));
      for(int i=0;i<6;i++){ vec3 L=uL[i].xyz-P; float d=length(L); L/=d; float side=dot(L.xz,normalize(vec2(-R.z,R.x))),tall=L.y-R.y; c+=vec3(1.,.47,.15)*uL[i].w*exp(-side*side*(900.+d*30.)-tall*tall*9.)*2.6*step(0.,dot(L.xz,R.xz)); }
      return c; }
    float fresnel(vec3 P){ float f=1.-max(normalize(cameraPosition-P).y,0.); return .025+.975*f*f*f*f*f; }
    vec3 lamps(vec3 P){ vec3 c=vec3(0.); for(int i=0;i<6;i++){ vec3 L=uL[i].xyz-P; float d=dot(L,L); c+=vec3(1.,.47,.15)*uL[i].w*max(L.y,0.)/(d*.35+4.)*.8; } return c; }`;
  const along = { vHead: 'attribute vec3 aRoad; varying vec3 vR;\n', v: 'vR=aRoad;' };
  const asphalt = dress('road', lambert(), { ...along, lift: '+vec3(0.,.05,0.)', fHead: 'varying vec3 vR;' + WET + 'float wet,pool;', c: `{ float s=vR.x,o=vR.y,w=fwidth(o),e=fwidth(s);
      vec4 A=texture2D(uN,vW.xz*.021),B=texture2D(uN,vW.xz*vec2(.11,.09)+.4); float grain=texture2D(uN,vW.xz*1.9).a,patchy=A.r*.6+A.g*.25+.075,m=B.r*.55+B.g*.3+B.b*.15;
      vec3 a=vec3(.060,.062,.066)*(.72+.5*grain)*(.82+.36*patchy);
      float d=abs(o-vR.z+(m-.5)*1.1),dry=(1.-smoothstep(.75,2.3,d))*smoothstep(.30,.52,patchy+.16);
      pool=smoothstep(.565,.66,m+.10*smoothstep(4.5,6.9,abs(o)))*(1.-dry); wet=mix(.80,.13,dry); wet=mix(wet,1.,pool);
      a*=mix(1.5,.72,wet); a*=1.-.42*(1.-smoothstep(.12,.42,abs(abs(o-vR.z)-.78)))*dry; // rubber, two wheel tracks
      float paint=(1.-smoothstep(.09,.09+w,abs(abs(o)-6.72))); float L=${(N * 2).toFixed(1)},sg=s>L-120.?s-L:s; // start line and grid
      float cheq=step(abs(sg),.85)*step(.5,fract((floor(sg/.425+.01)+floor(o/.425))*.5)); float slot=mod(-sg-4.,6.),row=floor((-sg-4.)/6.),ox=o-(mod(row,2.)<.5?3.:-3.);
      float box=step(sg,-4.)*step(row,15.)*step(abs(ox),1.5)*max(step(abs(slot-.6),.09),step(1.38,abs(ox))*step(.5,slot)*step(slot,1.9));
      a=mix(a,vec3(.60,.58,.53)*(.75+.35*grain),max(max(paint,cheq*step(abs(o),6.6)),box)*(.72+.28*m)); diffuseColor.rgb=a; }`,
    e: 'totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW);',
    f: `{ vec2 r=(texture2D(uN,vW.xz*.55+uT*.004).ba-.5)*.055*(1.-pool)+(texture2D(uN,vW.xz*.23+uT*.013).rg-.5)*.012; float k=clamp(fresnel(vW)*1.25,0.,.9)*wet; gl_FragColor.rgb=mix(gl_FragColor.rgb,shine(vW,r,mix(2.6,.3,pool)),k); }` });
  const damp = (key, c, k) => dress(key, lambert({ side: T.DoubleSide }), { ...along, lift: '+vec3(0.,.05,0.)', fHead: 'varying vec3 vR;' + WET, c, e: 'totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW);', f: k ? `gl_FragColor.rgb=mix(gl_FragColor.rgb,shine(vW,(texture2D(uN,vW.xz*.6).rg-.5)*.09,2.5),fresnel(vW)*${k});` : '' });
  ribbon(7, -7, 0, 0, 0xffffff, asphalt, 'road');
  const kerb = damp('kerb', 'diffuseColor.rgb*=.8+.3*texture2D(uN,vW.xz*.8).a;', '.7'), turf = damp('turf', '{ vec4 A=texture2D(uN,vW.xz*.12); float a=A.r*.6+A.g*.4,b=texture2D(uN,vW.xz*.9).a; diffuseColor.rgb=mix(vec3(.040,.072,.022),vec3(.105,.120,.034),a)*(.55+.8*b); }', ''),
    gravel = damp('gravel', '{ vec4 A=texture2D(uN,vW.xz*.07); float a=A.r*.6+A.g*.4,b=texture2D(uN,vW.xz*2.3).a,g=A.b; diffuseColor.rgb=mix(vec3(.105,.098,.090),vec3(.185,.168,.148),a)*(.45+.55*b+.35*g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.075,.024),smoothstep(14.,16.,abs(vR.y)+a*1.5-.7)); }', '.5*smoothstep(.52,.68,texture2D(uN,vW.xz*.06+.4).r)'),
    steel = dress('steel', lambert({ side: T.DoubleSide }), { ...along, fHead: 'varying vec3 vR;' + WET, c: 'diffuseColor.rgb*=.75+.4*fb(vW.xz*.2+vW.y);', e: 'totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW)*1.5;' });
  for (const s of [-1, 1]) {
    const lay = (a, b, ya, yb, c, m) => s > 0 ? ribbon(b, a, yb, ya, c, m) : ribbon(-a, -b, ya, yb, c, m);
    lay(7, 7.95, .004, .055, i => (i >> 1) % 2 ? VERMILION : PAPER, kerb); lay(7.95, 10, .055, 0, 0xffffff, turf); lay(10, 16.3, 0, -.02, 0xffffff, gravel); lay(16.3, 26, -.02, DOWN - .15, 0xffffff, turf);
    for (const [y, c] of [[.36, 0x9aa3ab], [.68, 0x9aa3ab]]) { ribbon(s * 16.05, s * 15.98, y - .13, y, c, steel); ribbon(s * 15.98, s * 16.05, y, y + .13, c, steel); }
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
  const dummy = new T.Object3D(), tone = new T.Color(), casters = [], tiles3 = []; let grassTo = 260; // grass tiles past this many metres are not drawn
  function scatter(geo, mat, rows, cast = true) { // rows: [x, y, z, sx, sy, sz, yaw, colour, lean]
    const tiles = new Map(); for (const r of rows) { const k = Math.floor(r[0] / 170) + ',' + Math.floor(r[2] / 170); (tiles.get(k) || tiles.set(k, []).get(k)).push(r); }
    for (const list of tiles.values()) { const m = new T.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, a, b, c, yaw = 0, color = 0xffffff, lean = 0], i) => { dummy.position.set(x, y, z); dummy.scale.set(a, b, c); dummy.rotation.set(0, yaw, lean); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tone.set(color)); }); m.computeBoundingSphere(); m.renderOrder = mat === M.cedar || mat === M.leaf || mat === M.grass || mat === M.plume ? 1 : 0; if (cast) casters.push(m); if (mat === M.grass || mat === M.plume) tiles3.push(m); scene.add(m); }
  }
  const cube = tint(new T.BoxGeometry(), () => [1, 1, 1]), boxes = [], box = (x, y, z, w, h, d, c, yaw = 0, lean = 0) => boxes.push([x, y, z, w, h, d, yaw, c, lean]), lights = [], lamp = (x, y, z, w, h, d, c, yaw = 0) => lights.push([x, y, z, w, h, d, yaw, c]);

  await say('Planting the forest', 0.45);
  // ---- forest. Trees whose shadow would cover the road are thinned, so the sun comes through in bars.
  const flatSun = Math.hypot(SUN.x, SUN.z), reach = flatSun / SUN.y, shades = (x, z, h) => { for (let k = 1; k <= 8; k++) { const l = h * reach * k / 8; if (away(x - SUN.x / flatSun * l, z - SUN.z / flatSun * l) < 9) return true; } return false; };
  const near = [], distant = [], birch = [], bark = [], grass = [], plume = [], greens = [0x2f4a33, 0x27412f, 0x3a5236, 0x24392f];
  for (let i = 0; i < 8000; i++) { const x = span(-420, 1090), z = span(-630, 930), d = away(x, z), h = span(11, 25);
    if (d < 23 || shore(x, z) < 9 || (x < -14 && x > -62 && z > -110 && z < 130) || (x > 10 && x < 90 && z > -90 && z < 250) || fbm(x, z) < (d > 150 ? .2 : .47) || (shades(x, z, h) && rnd() > .3)) continue;
    const y = ground(x, z) - .3, birchy = d < 120 && fbm(x + 400, z) > .56;
    if (birchy) { const H = h * .62, yaw = rnd() * 6; bark.push([x, y, z, H, H, H, yaw, 0xe9e4d8]); birch.push([x, y, z, H, H, H, yaw, [0xe2a02a, 0xd98a1e, 0xe9b740, 0xc9731c][i & 3]]); }
    else (d < 62 ? near : distant).push([x, y, z, h * span(.85, 1.2), h, h * span(.85, 1.2), rnd() * 6, greens[i & 3]]); }
  function fbm(x, z) { return .5 + .3 * Math.sin(x * .021 + Math.sin(z * .016) * 2) * Math.cos(z * .019) + .2 * Math.sin(x * .053 + z * .047); }
  scatter(cedar(6, 10), M.cedar, near); scatter(cedar(3, 5), M.cedar, distant);
  scatter(tint(new T.CylinderGeometry(.011, .021, .78, 6, 1, true).translate(0, .39, 0), () => [1, 1, 1]), M.trunk, bark); scatter(cards(17, .27, .68, .33), M.leaf, birch);
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const o = 16.7 + rnd() ** 2 * 17, [x, z] = at(pts[i], s * (o + rnd())); if (away(x, z) < 13 || track.nearest(x, z).dist < 16.6 || (x < -15 && z > -100 && z < 112)) continue; const tall = fbm(x * 3, z * 3) > .62 && o > 18, h = tall ? span(1.1, 1.8) : span(.45, .95);
    (tall ? plume : grass).push([x, Math.max(ground(x, z), -.02 + (o - 16.3) * -.04) - .06, z, h * (tall ? 1.15 : 2.1), h, h * (tall ? 1.15 : 2.1), rnd() * 6, tall ? 0xcfb482 : [0xd8cf86, 0xb4c06c, 0xead08a][k % 3]]); }
  for (let i = 0; i < 900; i++) { const a = rnd() * 6.3, x = LAKE[0] + Math.cos(a) * span(84, 118), z = LAKE[1] + Math.sin(a) * span(80, 112), s = shore(x, z); if (s < 0 || s > 13) continue; const h = span(1.4, 2.5); plume.push([x, ground(x, z) - .1, z, h, h, h, rnd() * 6, 0xcfb482]); }
  scatter(tuft, M.grass, grass, false); scatter(tuft, M.plume, plume, false);

  await say('Raising the mountains', 0.65);
  // ---- mountains: three ridges standing in the mist
  for (const [R, H, c, k] of [[1550, 330, 0x4a5a6e, 3], [1200, 215, 0x3a4a52, 5], [930, 120, 0x2c3d38, 7]]) { const g = new T.CylinderGeometry(R * .66, R, 1, 200, 9, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), t = p.getY(i) + .5; let r = .34, f = k, m = .3; for (let o = 0; o < 6; o++) { r += m * Math.sin(a * f + o * 2.3 + R + 1.2 * Math.sin(a * (f - 1) + o)); f = Math.round(f * 1.9); m *= .56; }
      const akagi = R > 1500 ? 1.15 * Math.exp(-(((a - 1.72) / .2) ** 2)) : 0, gully = 1 - .13 * Math.sin(t * Math.PI) * (1 + Math.sin(a * 47 + Math.sin(a * 13) * 3)); p.setXYZ(i, 320 + x * (1 + .03 * Math.sin(a * 31 + t * 4)), -25 + H * (Math.max(.12, r) + akagi) * t ** 1.5 * gully, 140 + z); }
    g.computeVertexNormals(); const m = new T.Mesh(g, dress('ridge', new T.MeshLambertMaterial({ side: T.DoubleSide }), { sun: 0, c: 'diffuseColor.rgb*=.6+.8*texture2D(uN,vW.xz*.003+vW.y*.005).g;' })); m.material.color.set(c); m.renderOrder = 3; scene.add(m); }

  // ---- lake, torii and its reflection
  const torii = (x, y, z, w, h, yaw, flip) => { const c = Math.cos(yaw), s = Math.sin(yaw), P = (u, Y, a, b, d, col, lean = 0) => box(x + c * u, y + flip * Y, z - s * u, a, b, d, col, yaw, lean * flip); const red = flip < 0 ? 0x8a2a1a : VERMILION, k = w * .045;
    for (const e of [-1, 1]) { P(e * w / 2, h * .46, k * 1.7, h * .98, k * 1.7, red, e * .035); P(e * w / 2, .25, k * 2.6, .9, k * 2.6, INK); P(e * w * .33, h * .975, w * .68, k * 1.25, k * 1.9, red, e * .055); P(e * w * .33, h * 1.03, w * .72, k * .75, k * 2.6, INK, e * .055); }
    P(0, h * .76, w * 1.2, k * 1.2, k * 1.1, red); P(0, h * .87, k * 1.4, h * .16, k * .7, INK); };
  torii(116, WATER - .6, 112, 8.4, 9.4, -Math.PI / 2 + .25, 1); torii(116, WATER + .6, 112, 8.4, 9.4, -Math.PI / 2 + .25, -1);
  { const g = new T.CircleGeometry(122, 72); g.rotateX(-Math.PI / 2); g.translate(LAKE[0], WATER, LAKE[1]);
    const m = new T.Mesh(g, dress('lake', new T.MeshLambertMaterial({ color: 0x0d1c20, transparent: true, depthWrite: false }), { fHead: WET, f: `{ vec2 a=texture2D(uN,vW.xz*.021+vec2(uT*.006,uT*.004)).rg,b=texture2D(uN,vW.xz*.083-vec2(uT*.011,-uT*.007)).gb; float L=length(vW-cameraPosition); vec2 r=((a-.5)*.05+(b-.5)*.055)/(1.+L*.006); float k=clamp(fresnel(vW)*1.15,0.,1.); gl_FragColor.rgb=mix(vec3(.010,.022,.026),shine(vW,r,.4),k); gl_FragColor.a=mix(.62,.93,k); }` })); m.renderOrder = 1; scene.add(m); }

  await say('Hanging the lanterns', 0.75);
  // ---- start straight: timber clubhouse and pits, spectators under umbrellas, banners
  for (let i = 0; i < 15; i++) { const z = -76 + i * 11, warm = [0xffb45e, 0xffc27a, 0xff9f45][i % 3];
    box(-27, 1.9, z, 11, 3.8, 10.96, 0x3b3a38); lamp(-21.45, 1.75, z, .12, 2.9, 8.6, warm); box(-21.36, 1.75, z, .18, 3, .16, INK); box(-21.36, 3.35, z, .3, .5, 10.9, 0x5a3622);
    box(-26, 5.7, z, 9, 3.4, 10.96, 0x4a2d1d); lamp(-21.44, 5.7, z, .1, 2.3, 9.4, warm); for (let k = 0; k < 11; k++) box(-21.28, 5.7, z - 4.9 + k * .98, .16, 2.9, .2, 0x7a4a2a); box(-20.4, 4.05, z, 2.8, .16, 10.96, 0x6b4227); box(-19.1, 4.75, z, .08, .08, 10.96, INK);
    box(-23.4, 7.95, z, 11.5, .24, 11, 0x20252c, 0, .13); box(-30.6, 8.05, z, 6, .24, 11, 0x20252c, 0, -.3); box(-19.05, 2.05, z + 5.4, .22, 4, .22, 0x6b4227); }
  for (let j = 0; j < 4; j++) { const s = 7.4 - j * .7; box(-27, 11.2 + j * 3.4, 98, s, 2.5, s, 0x4a2d1d); lamp(-27, 11.3 + j * 3.4, 98, s + .05, 1.25, s + .05, 0xffb866); box(-27, 12.75 + j * 3.4, 98, s + 3.4, .28, s + 3.4, 0x20252c); } box(-27, 5, 98, 8, 10, 8, 0x3b3a38); box(-27, 26, 98, .16, 5, .16, INK);
  const crowd = [], heads = [], brolly = [], shades2 = [0xc8402b, 0xf0e4cc, 0x2d5b78, 0xe2a53a, 0x31383f, 0x7c9a86, 0xd77f86];
  for (let r = 0; r < 3; r++) { box(19.6 + r * 2, .12 + r * .32, -8, 2, .5 + r * .64, 118, 0x59503c); for (let i = 0; i < 46; i++) { if (rnd() < .3) continue; const x = 19.6 + r * 2 + span(-.4, .4), z = -64 + i * 2.45 + span(-.6, .6), y = .4 + r * .64, h = span(1.5, 1.82); crowd.push([x, y + h * .42, z, .46, h * .82, .32, span(-.4, .4), [0x7d8fb0, 0xa5705c, 0xa9b0bb, 0x5f8f8a, 0xc79a54, 0x8a4a4a][Math.floor(rnd() * 6)]]); heads.push([x, y + h * .93, z, .25, .29, .25, 0, [0xc99a78, 0x9a6b4c, 0xe0b594][i % 3]]); if (rnd() < .72) brolly.push([x - .1, y + h + .28, z, 1.15, .42, 1.15, rnd() * 6, shades2[Math.floor(rnd() * 7)], span(-.16, .16)]); } }
  const people = dress('people', lambert(), { e: glow('.5') });
  scatter(tint(new T.CapsuleGeometry(.5, .55, 2, 6).scale(1, .64, 1), (x, y) => y < -.05 ? [.35, .37, .42] : [1, 1, 1]), people, crowd); scatter(tint(new T.SphereGeometry(.5, 8, 6), (x, y) => y > .12 ? [.22, .18, .16] : [1, 1, 1]), people, heads);
  scatter(tint(new T.ConeGeometry(.5, 1, 8, 1, true), (x, y) => y > 0 ? [1.1, 1.1, 1.1] : [.82, .82, .82]), dress('brolly', lambert({ side: T.DoubleSide, flatShading: true }), { e: glow('1.6') }), brolly);
  // Banners ripple in the wind; a white mountain on each.
  const flag = tint(new T.PlaneGeometry(.8, 3.3, 3, 9).translate(.42, 3.1, 0), () => [1, 1, 1]), emblem = canvas(64, 256, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 256); c.fillStyle = '#1c2026'; c.fillRect(0, 0, 64, 10); c.beginPath(); c.moveTo(8, 92); c.lineTo(32, 46); c.lineTo(56, 92); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(25, 60); c.lineTo(32, 46); c.lineTo(39, 60); c.lineTo(32, 66); c.fill(); c.fillStyle = '#1c2026'; for (const y of [120, 136, 152, 200]) c.fillRect(24, y, 16, 6); c.beginPath(); c.arc(32, 178, 9, 0, 7); c.fill(); });
  const cloth = dress('cloth', lambert({ side: T.DoubleSide, map: emblem }), { v: '{ float p=instanceMatrix[3].z*.7,k=position.x; transformed.z+=k*(.34*sin(uT*5.+position.y*1.6+p)+.16*sin(uT*8.3+k*4.+p)); }', e: glow('1.1') }), flags = [];
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const z = 46 + i * 25, x = s * 17.6; if (s < 0 && z < 125) continue; flags.push([x, 0, z, 1, 1, 1, s > 0 ? -.35 : 2.8, [VERMILION, 0x2c5a7a, 0xe7a83c, 0xf0e4cc][(i + (s > 0)) % 4]]); box(x, 2.45, z, .06, 4.9, .06, 0xd9d3c4); }
  scatter(flag, cloth, flags);

  // Start gantry with an amber board, vermilion gates at the sector lines, brake boards.
  const board = (w, h, x, y, z, yaw, draw, k = 1) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), dress('board', new T.MeshBasicMaterial({ map: canvas(1024, Math.round(1024 * h / w), draw) }), { sun: 0 })); m.material.color.setScalar(k); m.position.set(x, y, z); m.rotation.y = Math.PI + yaw; scene.add(m); };
  const led = (text, size) => (c, w, h) => { c.fillStyle = '#0a0c0f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb347'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${h * size}px "Barlow Condensed","Arial Narrow",Arial`; c.fillText(text, w / 2, h * .54, w * .92); c.fillStyle = 'rgba(10,12,15,.55)'; for (let i = 0; i < w; i += 8) c.fillRect(i, 0, 2, h); for (let j = 0; j < h; j += 8) c.fillRect(0, j, w, 2); };
  for (const x of [-11.4, 11.4]) { box(x, 3.6, 0, .5, 7.2, .5, INK); box(x, 3.6, 1.1, .3, 7.2, .3, INK); } box(0, 7, 0, 23.4, .3, .5, INK); box(0, 5.6, 0, 23.4, .2, .5, INK); box(0, 6.3, .55, 15, 1.5, .2, INK); board(14.4, 1.24, 0, 6.3, -.28, 0, led('AKAGI   AFTER  RAIN', .78), 1.5);
  for (let i = 0; i < 5; i++) lamp(-9.8 + (i > 1 ? 0 : 0) + i * .42, 6.3, -.3, .3, .3, .1, 0xff2a16);
  for (const k of [0, 1]) { const p = track.checkpoints[k], yaw = Math.atan2(p.dirX, p.dirZ); torii(p.x, 0, p.z, 23.5, 8.6, yaw, 1); board(2.6, 1.5, p.x - p.dirX * .75, 8.6 * .87, p.z - p.dirZ * .75, yaw, led('S' + (k + 2), .85), 1.4); }
  for (let j = 0; j < 3; j++) { box(-10.6, 1.5, 175 + 50 * j, 1.7, 1.15, .1, INK); board(1.6, 1.05, -10.6, 1.5, 174.9 + 50 * j, 0, (c, w, h) => { c.fillStyle = '#f3e7cf'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8381e'; c.fillRect(0, 0, w, h * .12); c.fillStyle = '#15181d'; c.font = `800 ${h * .8}px "Barlow Condensed","Arial Narrow",Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(150 - 50 * j, w / 2, h * .6); }, .8); box(-10.6, .5, 175 + 50 * j, .09, 1, .09, INK); }

  // Rail posts, and paper lanterns round the whole lap.
  for (let i = 0; i < N; i += 2) for (const s of [-1, 1]) { const [x, z] = at(pts[i], s * 16.14); box(x, .42, z, .1, .86, .1, 0x4a4f55, Math.atan2(pts[i].dirX, pts[i].dirZ)); }
  const lanterns = [], halo = [];
  for (let i = 8; i < N; i += 17) { const s = (i / 17 | 0) % 2 ? 1 : -1, p = pts[i], yaw = Math.atan2(p.dirX, p.dirZ), [x, z] = at(p, s * 17.1), [u, v] = at(p, s * 16.35); if (x < -14 && z > -90 && z < 105) continue; box(x, 1.75, z, .12, 3.7, .12, 0x2b1c14); box((x + u) / 2, 3.5, (z + v) / 2, 1.1, .08, .08, 0x2b1c14, yaw); halo.push(new T.Vector3(u, 3.02, v)); lanterns.push([u, 3.02, v, .46, .62, .46, 0, 0xffb060]); }
  scatter(tint(new T.SphereGeometry(.5, 10, 7), (x, y) => Math.abs(y) > .42 ? [.05, .04, .03] : [2.3 - Math.abs(y) * 1.6, 1.5 - Math.abs(y) * 1.5, .9 - Math.abs(y)]), M.lit, lanterns, false);
  scatter(cube, flat, boxes); scatter(cube, M.room, lights, false);
  // Soft light around each lantern, and sheets of mist over the lake and at the forest edge.
  const soft = canvas(128, 128, c => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.32)'); g.addColorStop(.5, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }, false);
  const haloG = new T.BufferGeometry().setFromPoints(halo), haloM = new T.PointsMaterial({ map: soft, color: 0xff9a45, size: 3.4, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .8, fog: false }); const halos = new T.Points(haloG, haloM); halos.frustumCulled = false; halos.renderOrder = 3; scene.add(halos);
  { const at3 = [], n = 20; for (let i = 0; i < n; i++) { const a = i * 2.4, onLake = i < 11; const x = onLake ? LAKE[0] + Math.cos(a) * span(5, 72) : 320 + Math.cos(a) * span(240, 420), z = onLake ? LAKE[1] + Math.sin(a) * span(5, 66) : 140 + Math.sin(a) * span(260, 440); if (!onLake && away(x, z) < 45) continue; at3.push([x, ground(x, z) < WATER ? .7 : ground(x, z) + 3, z, onLake ? span(46, 80) : span(90, 160), onLake ? span(3.5, 6) : span(12, 22), 1, rnd() * 9]); }
    const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1)); g.instanceCount = at3.length; g.setAttribute('p', new T.InstancedBufferAttribute(new Float32Array(at3.flatMap(r => [r[0], r[1], r[2], r[6]])), 4)); g.setAttribute('s', new T.InstancedBufferAttribute(new Float32Array(at3.flatMap(r => [r[3], r[4]])), 2));
    const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: 'attribute vec4 p; attribute vec2 s; varying vec2 q; varying vec4 w; void main(){ q=uv; vec3 r=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]); vec3 P=p.xyz+normalize(r)*position.x*s.x+vec3(0.,position.y*s.y,0.); w=vec4(P,p.w); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }',
      fragmentShader: `varying vec2 q; varying vec4 w; ${LIB} void main(){ vec2 e=q*2.-1.; float n=n1(vec2(q.x*.5+w.w+uT*.004,q.y*.16+w.w)),a=smoothstep(1.,.1,length(e*vec2(1.,1.05)))*smoothstep(.28,.75,n)*.42; vec3 d=w.xyz-cameraPosition; float L=length(d); a*=smoothstep(14.,70.,L); float s=max(dot(d/L,uSun),0.); gl_FragColor=vec4(mix(vec3(.34,.40,.47),vec3(.95,.46,.19),pow(s,2.5)),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); }

  await say('Painting the sky', 0.88);
  // ---- paint the sky, bake the sun, then photograph the valley for reflections. Once, at load.
  let env = null, light = 'reflections: ok'; const junk = [U.uN.value, white];
  if (live) {
    const keep = [renderer.getRenderTarget(), renderer.toneMapping, renderer.shadowMap.autoUpdate], shot = (size, hide) => { const rt = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cam = new T.CubeCamera(1, 4000, rt); cam.position.set(60, 7, 120); const off = hide ? scene.children.filter(o => o !== dome && !o.isLight && o.visible) : []; off.forEach(o => o.visible = false); cam.update(renderer, scene); off.forEach(o => o.visible = true); return rt; };
    renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.autoUpdate = false;
    const sky = shot(1024, true); U.uSky.value = sky.texture; dome.material.uniforms.uSky.value = sky.texture; dome.material.uniforms.baked.value = 1;
    const cam = new T.OrthographicCamera(-520, 520, 190, -190, 1, 1500), mid = new T.Vector3(320, 0, 140); cam.position.copy(mid).addScaledVector(SUN, 750); cam.lookAt(mid); cam.updateMatrixWorld(); cam.layers.set(1); casters.forEach(m => m.layers.enable(1));
    const rt = new T.WebGLRenderTarget(4096, 1536, { depthTexture: new T.DepthTexture(4096, 1536, T.UnsignedIntType), generateMipmaps: false }); rt.depthTexture.minFilter = rt.depthTexture.magFilter = T.NearestFilter;
    const bg = scene.background; scene.background = null; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); scene.background = bg;
    U.uBakeM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uBake.value = rt.depthTexture;
    renderer.setRenderTarget(null); const valley = shot(512, false); U.uSky.value = valley.texture;
    // Car reflections. A graphics card can turn one bad pixel into a black car, so the valley is copied through a filter that
    // drops anything that isn't a sane number, and the result is read back. If it is still bad, a plain sky is used instead.
    const pm = new T.PMREMGenerator(renderer), copy = new T.Scene(), ball = tex => { copy.clear(); copy.add(new T.Mesh(new T.SphereGeometry(10, 48, 24), new T.ShaderMaterial({ side: T.BackSide, uniforms: { tex: { value: tex }, on: { value: tex ? 1 : 0 } }, vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 v; uniform samplerCube tex; uniform float on; void main(){ vec3 d=normalize(v),plain=mix(vec3(.07,.07,.07),mix(vec3(.62,.42,.28),vec3(.16,.20,.27),smoothstep(0.,.5,d.y)),smoothstep(-.05,.05,d.y)),c=plain; if(on>.5){ c=textureCube(tex,d,1.).rgb; bool ok=c.r>=0.&&c.r<=60.&&c.g>=0.&&c.g<=60.&&c.b>=0.&&c.b<=60.; c=ok?c:plain; } gl_FragColor=vec4(min(max(c,0.),20.),1.); }' }))); return pm.fromScene(copy, 0, .1, 100); };
    const sane = target => { try { const h = target.height, px = new Uint16Array(target.width * h * 4); renderer.readRenderTargetPixels(target, 0, 0, target.width, h, px); let lit = 0; for (let i = 0; i < px.length; i += 4) { if ((px[i] & 0x7c00) === 0x7c00 || (px[i + 1] & 0x7c00) === 0x7c00 || (px[i + 2] & 0x7c00) === 0x7c00) return false; if (px[i] > 0x2800) lit++; } return lit > px.length / 4 * .2; } catch { return true; } };
    let good = ball(valley.texture); if (!sane(good)) { good.dispose(); good = ball(null); light = 'reflections: backup sky'; } env = good.texture; junk.push(good); pm.dispose();
    junk.push(sky, rt, valley);
    renderer.setRenderTarget(keep[0]); renderer.toneMapping = keep[1]; renderer.shadowMap.autoUpdate = keep[2];
  }

  const focus = new T.Vector3();
  return {
    // Cars take on this place's light: they reflect its sky and go dark in the shade of the trees.
    dressCar(group) { group.traverse(o => { const m = o.material; if (!o.isMesh || !m || m.isShaderMaterial || m.userData.rain) return; m.userData.rain = true; if (m.isMeshBasicMaterial) return; if (env && 'envMap' in m) { m.envMap = env; m.envMapIntensity = (m.envMapIntensity ?? 1) * 1.15; }
      const before = m.onBeforeCompile, own = before && before !== T.Material.prototype.onBeforeCompile; m.onBeforeCompile = (sh, r) => { if (own) before.call(m, sh, r); patch(sh, { clear: true, lift: '+vec3(0.,.35,0.)' }); }; m.customProgramCacheKey = () => 'rain-car' + (own ? before.toString() : ''); m.needsUpdate = true; }); },
    get light() { return light; },
    setQuality(q) { grassTo = q.grass; if (sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } },
    dispose() { scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose?.(); } }); for (const t of junk) t.dispose(); scene.clear(); },
    update(dt, p) {
      for (const m of tiles3) m.visible = m.boundingSphere.center.distanceTo(p) - m.boundingSphere.radius < grassTo;
      U.uT.value += dt; focus.copy(p); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(SUN, 45); sun.target.updateMatrixWorld();
      const close = halo.map(h => [h, h.distanceToSquared(focus)]).sort((a, b) => a[1] - b[1]); for (let i = 0; i < 6; i++) { const [h, d] = close[i]; U.uL.value[i].set(h.x, h.y, h.z, Math.max(0, 1 - d / 14400) * (.94 + .06 * Math.sin(U.uT.value * 7 + h.x))); } // the six nearest lanterns light the road
    },
  };
}
