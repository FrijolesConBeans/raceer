// Akagi After Rain: the Akagi Park layout, repainted. A storm has just broken: low gold sun under a slate cloud deck,
// wet asphalt with a drying racing line, a lake with a torii, cedars, golden birches, lanterns and a rainbow behind you.
// Everything is generated here; the light comes from light/kit.js.
import * as T from 'three';
import { createLight } from '../light/kit.js';
import { roadside } from './roadside.js';

const LAKE = [165, 95], WATER = -.75, DOWN = -.25;
const VERMILION = 0xd8381e, INK = 0x15181d, PAPER = 0xf3e7cf;

const SKY = `
vec3 sky(vec3 d,vec3 sun){
  float up=max(d.y,0.),s=max(dot(d,sun),0.),toward=pow(clamp(.5+.5*dot(d.xz/max(length(d.xz),1e-4),normalize(sun.xz)),0.,1.),1.6); // no direction straight up or down: never divide by it
  // the clear strip under the storm: molten near the sun, cold jade away from it
  vec3 low=mix(vec3(.30,.41,.50),vec3(1.02,.36,.085),toward),high=mix(vec3(.15,.27,.42),vec3(.42,.30,.25),toward);
  vec3 c=mix(low,high,smoothstep(.0,.27,up)); c+=vec3(1.4,.58,.15)*pow(s,40.)*.75+vec3(.9,.34,.08)*pow(s,6.)*.22;
  // rain curtain and rainbow opposite the sun
  float away=1.-toward; c=mix(c,vec3(.115,.15,.205)*(1.+.4*vn(vec2(atan(d.x,d.z)*26.,up*2.))),away*away*exp(-up*4.5)*.62);
  return c; }
`;
const BOW = `vec3 over(vec3 d,vec3 sun){ float a=degrees(acos(clamp(dot(d,-sun),-1.,1.))),r=(a-39.6)/2.9; vec3 bow=clamp(vec3(1.-abs(r-.86)*2.6,1.-abs(r-.5)*2.6,1.-abs(r-.16)*2.6),0.,1.); return (bow*vec3(.21,.19,.26)+(1.-smoothstep(36.,40.,a))*vec3(.018))*smoothstep(.02,.12,d.y)*smoothstep(.75,.25,d.y); }`;

// say(text, share) reports loading progress and lets the browser breathe between chunks.
export async function buildAkagi(scene, renderer, track, say = async () => {}) {
  const K = createLight(scene, renderer, { id: 'akagi', sky: SKY, over: BOW,
    // The storm that has just gone through: a heavy broken deck, open under the sun
    clouds: { base: 900, thick: 1500, size: 7200, cover: .68, dense: 1.35, sun: [7.4, 3.5, 1.5], top: [.36, .42, .54], under: [.075, .095, .14], wind: [58, 24], shade: .35, haze: 17000, mask: '1.-.75*smoothstep(.55,1.,dot(d,uSun))*smoothstep(.62,.2,d.y)' },
    mist: { density: .00135, patchy: .75 }, post: { bloom: .42, threshold: .70, shafts: .30, vignette: .18, key: .43 } }), { U, SUN, rnd, span, dress, lambert, glow, LIB, WET, along, tint, join, cedar, cards, canvas, tuft, sway, M, scatter, flat, cube, soft, lampsAt, finish, view } = K;
  const pts = track.centerline, N = pts.length - 1, at = (p, o) => [p.x + p.dirZ * o, p.z - p.dirX * o], ribbon = (...a) => K.ribbon(pts, { loop: true, extra: i => line[i] }, ...a);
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
        g=mix(g,grassAt(vW.xz)*(.55+.9*b),.55); g=mix(g,vec3(.040,.034,.026),smoothstep(.1,-.55,vW.y+b*.5)); diffuseColor.rgb=g; }` })), at = g.index.array, W = NX - 1, C = 26; g.computeBoundingSphere(); // in blocks, so the half behind you is not drawn
    for (let bj = 0; bj < NZ - 1; bj += C) for (let bi = 0; bi < W; bi += C) { const idx = []; for (let j = bj; j < Math.min(NZ - 1, bj + C); j++) for (let i = bi; i < Math.min(W, bi + C); i++) for (let k = 0; k < 6; k++) idx.push(at[(j * W + i) * 6 + k]); const o = new T.BufferGeometry(), pos = g.attributes.position, box = new T.Box3(), v = new T.Vector3(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(idx); for (const k of idx) box.expandByPoint(v.fromBufferAttribute(pos, k)); o.boundingSphere = box.getBoundingSphere(new T.Sphere()); const q = new T.Mesh(o, m.material); q.name = 'terrain'; q.renderOrder = 2; scene.add(q); } }

  await say('Drying the racing line', 0.3);
  // ---- the racing line: the tightest smooth path through the lap. It has dried first, so it shows as a paler groove.
  const line = new Float32Array(N); for (const hop of [24, 12, 6, 3, 1]) for (let n = 0; n < 500; n++) for (let i = 0; i < N; i++) {
    const p = pts[i], a = (i + N - hop) % N, b = (i + hop) % N, A = at(pts[a], line[a]), B = at(pts[b], line[b]), o = ((A[0] + B[0]) / 2 - p.x) * p.dirZ - ((A[1] + B[1]) / 2 - p.z) * p.dirX; line[i] += (Math.min(5.1, Math.max(-5.1, o)) - line[i]) * .6; }

  const asphalt = dress('road', lambert(), { ...along, lift: '+vec3(0.,.05,0.)', fHead: 'varying vec3 vR;' + WET + 'float wet,pool;', c: `{ float s=vR.x,o=vR.y,w=fwidth(o),e=fwidth(s);
      vec4 A=texture2D(uN,vW.xz*.021),B=texture2D(uN,vW.xz*vec2(.11,.09)+.4); float grain=texture2D(uN,vW.xz*1.9).a,patchy=A.r*.6+A.g*.25+.075,m=B.r*.55+B.g*.3+B.b*.15;
      vec4 t=tarmac(vW.xz,.80); vec3 a=t.rgb*vec3(1.06,1.10,1.14)*(.84+.36*patchy);
      float d=abs(o-vR.z+(m-.5)*1.1),dry=(1.-smoothstep(.75,2.3,d))*smoothstep(.30,.52,patchy+.16);
      pool=smoothstep(.565,.66,m+.10*smoothstep(4.5,6.9,abs(o)))*(1.-dry); wet=mix(.80,.13,dry); wet=mix(wet,1.,pool);
      a*=mix(1.5,.72,wet); a*=1.-.42*(1.-smoothstep(.12,.42,abs(abs(o-vR.z)-.78)))*dry; // rubber, two wheel tracks
      float paint=(1.-smoothstep(.09,.09+w,abs(abs(o)-6.72))); float L=${(N * 2).toFixed(1)},sg=s>L-120.?s-L:s; // start line and grid
      float cheq=step(abs(sg),.85)*step(.5,fract((floor(sg/.425+.01)+floor(o/.425))*.5)); float slot=mod(-sg-4.,6.),row=floor((-sg-4.)/6.),ox=o-(mod(row,2.)<.5?3.:-3.);
      float box=step(sg,-4.)*step(row,15.)*step(abs(ox),1.5)*max(step(abs(slot-.6),.09),step(1.38,abs(ox))*step(.5,slot)*step(slot,1.9));
      a=mix(a,vec3(.60,.58,.53)*(.72+.38*grain),max(max(paint,cheq*step(abs(o),6.6)),box)*(.35+.65*paintLeft(vW.xz,.28))); diffuseColor.rgb=a; }`,
    e: 'totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW);',
    f: `{ vec2 r=(texture2D(uN,vW.xz*.55+uT*.004).ba-.5)*.055*(1.-pool)+(texture2D(uN,vW.xz*.23+uT*.013).rg-.5)*.012+tarmacLean.xz*.09*(1.-pool); float k=clamp(fresnel(vW)*1.25,0.,.9)*wet; gl_FragColor.rgb=mix(gl_FragColor.rgb,shine(vW,r,mix(2.6,.3,pool)),k); }` });
  const damp = (key, c, k) => dress(key, lambert({ side: T.DoubleSide }), { ...along, lift: '+vec3(0.,.05,0.)', fHead: 'varying vec3 vR;' + WET, c, e: 'totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW);', f: k ? `gl_FragColor.rgb=mix(gl_FragColor.rgb,shine(vW,(texture2D(uN,vW.xz*.6).rg-.5)*.09,2.5),fresnel(vW)*${k});` : '' });
  ribbon(7, -7, 0, 0, 0xffffff, asphalt, 'road');
  const kerb = damp('kerb', '{ vec4 w=texture2D(uWall,vW.xz*.4); float left=paintLeft(vW.xz*.8,.18); diffuseColor.rgb=mix(vec3(.17,.165,.155),diffuseColor.rgb,.5+.5*left)*(.62+.60*w.r); diffuseColor.rgb*=1.-.45*smoothstep(.5,.75,texture2D(uN,vec2(vR.x*.02,vR.y*.3)).r)*(1.-smoothstep(7.,7.7,abs(vR.y))); }', '.7'), turf = damp('turf', '{ float worn=smoothstep(.55,.72,texture2D(uN,vW.xz*.12).r*.6+texture2D(uN,vW.xz*.33).g*.4)*(1.-smoothstep(8.6,9.6,abs(vR.y))); diffuseColor.rgb=mix(grassAt(vW.xz)*1.12,earthAt(vW.xz)*vec3(.105,.080,.055),worn*.8); }', ''),
    gravel = damp('gravel', '{ vec4 A=texture2D(uN,vW.xz*.07); float a=A.r*.6+A.g*.4,b=texture2D(uN,vW.xz*2.3).a,g=A.b; vec4 st=texture2D(uStone,vW.xz*.17),s3=texture2D(uStone,vW.xz.yx*.071+.3); diffuseColor.rgb=mix(vec3(.105,.098,.090),vec3(.185,.168,.148),a)*(.22+1.15*st.r+.35*s3.r)*(.55+.5*st.a)*(.85+.3*g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.075,.024),smoothstep(14.,16.,abs(vR.y)+a*1.5-.7)); }', '.5*smoothstep(.52,.68,texture2D(uN,vW.xz*.06+.4).r)'),
    steel = dress('steel', lambert({ side: T.DoubleSide }), { ...along, fHead: 'varying vec3 vR;' + WET, c: '{ vec4 w=texture2D(uWall,vec2(vR.x*.11,vW.y*.9)); diffuseColor.rgb*=(.62+.55*w.r)*(1.-.3*w.g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.075,.035)*(.6+.8*w.r),smoothstep(.70,.95,w.a)*.55); }', e: 'totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW)*1.5;', f: 'gl_FragColor.rgb+=sheen(vW,.42);' });
  for (const s of [-1, 1]) {
    const lay = (a, b, ya, yb, c, m) => s > 0 ? ribbon(b, a, yb, ya, c, m) : ribbon(-a, -b, ya, yb, c, m);
    lay(7, 7.95, .004, .055, i => (i >> 1) % 2 ? VERMILION : PAPER, kerb); lay(7.95, 10, .055, 0, 0xffffff, turf); lay(10, 16.3, 0, -.02, 0xffffff, gravel); lay(16.3, 26, -.02, DOWN - .15, 0xffffff, turf);
    for (const [y, c] of [[.36, 0x9aa3ab], [.68, 0x9aa3ab]]) { ribbon(s * 16.05, s * 15.98, y - .13, y, c, steel); ribbon(s * 15.98, s * 16.05, y, y + .13, c, steel); }
  }

  const boxes = [], box = (x, y, z, w, h, d, c, yaw = 0, lean = 0) => boxes.push([x, y, z, w, h, d, yaw, c, lean]), lights = [], lamp = (x, y, z, w, h, d, c, yaw = 0) => lights.push([x, y, z, w, h, d, yaw, c]);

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
  const tall = cedar(6, 10); scatter(tall, M.cedar, near); const small = cedar(3, 5); scatter(small, M.cedar, distant, true, K.scene, 340); K.far(small, { swap: cedar(3, 3), at: 170 });
  scatter(tint(new T.CylinderGeometry(.011, .021, .78, 6, 1, true).translate(0, .39, 0), () => [1, 1, 1]), M.trunk, bark); const crown = cards(17, .27, .68, .33); scatter(crown, M.leaf, birch); K.far(tall, { swap: cedar(4, 6), at: 45 }); K.far(crown, { swap: cards(9, .27, .68, .45), at: 80 }); K.far(M.trunk, { hide: 300 });
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const o = 16.7 + rnd() ** 2 * 17, [x, z] = at(pts[i], s * (o + rnd())); if (away(x, z) < 13 || track.nearest(x, z).dist < 16.6 || (x < -15 && z > -100 && z < 112)) continue; const tall = fbm(x * 3, z * 3) > .62 && o > 18, h = tall ? span(1.1, 1.8) : span(.45, .95);
    (tall ? plume : grass).push([x, Math.max(ground(x, z), -.02 + (o - 16.3) * -.04) - .06, z, h * (tall ? 1.15 : 2.1), h, h * (tall ? 1.15 : 2.1), rnd() * 6, tall ? 0xcfb482 : [0xd8cf86, 0xb4c06c, 0xead08a][k % 3]]); }
  for (let i = 0; i < 900; i++) { const a = rnd() * 6.3, x = LAKE[0] + Math.cos(a) * span(84, 118), z = LAKE[1] + Math.sin(a) * span(80, 112), s = shore(x, z); if (s < 0 || s > 13) continue; const h = span(1.4, 2.5); plume.push([x, ground(x, z) - .1, z, h, h, h, rnd() * 6, 0xcfb482]); }
  scatter(tuft, M.grass, grass, false); scatter(tuft, M.plume, plume, false);

  await say('Raising the mountains', 0.65);
  // ---- mountains: three ridges standing in the mist
  for (const [R, H, c, k] of [[1550, 330, 0x4a5a6e, 3], [1200, 215, 0x3a4a52, 5], [930, 120, 0x2c3d38, 7]]) { const g = new T.CylinderGeometry(R * .66, R, 1, 200, 9, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), t = p.getY(i) + .5; let r = .34, f = k, m = .3; for (let o = 0; o < 6; o++) { r += m * Math.sin(a * f + o * 2.3 + R + 1.2 * Math.sin(a * (f - 1) + o)); f = Math.round(f * 1.9); m *= .56; }
      const akagi = R > 1500 ? 1.15 * Math.exp(-(((a - 1.72) / .2) ** 2)) : 0, gully = 1 - .13 * Math.sin(t * Math.PI) * (1 + Math.sin(a * 47 + Math.sin(a * 13) * 3)); p.setXYZ(i, 320 + x * (1 + .03 * Math.sin(a * 31 + t * 4)), -25 + H * (Math.max(.12, r) + akagi) * t ** 1.5 * gully, 140 + z); }
    g.computeVertexNormals(); const m = new T.Mesh(g, dress('ridge', new T.MeshLambertMaterial({ side: T.DoubleSide }), { sun: 0, c: '{ float b=texture2D(uN,vec2((vW.x+vW.z)*.0045,vW.y*.0016)).r,c=texture2D(uN,vec2((vW.x-vW.z)*.013,vW.y*.006)).g; diffuseColor.rgb*=.45+.75*b+.45*c; }' })); m.material.color.set(c); m.renderOrder = 3; scene.add(m); }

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
  const people = dress('people', lambert(), { e: glow('.5') }); K.far(people, { hide: 260 });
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
  const paper = (a, b) => tint(new T.SphereGeometry(.5, a, b), (x, y) => Math.abs(y) > .42 ? [.05, .04, .03] : [2.3 - Math.abs(y) * 1.6, 1.5 - Math.abs(y) * 1.5, .9 - Math.abs(y)]), round = paper(10, 7); scatter(round, M.lit, lanterns, false); K.far(round, { swap: paper(6, 4), at: 40 });
  scatter(cube, flat, boxes); scatter(cube, M.room, lights, false);
  // Soft light around each lantern, and sheets of mist over the lake and at the forest edge.
  lampsAt(halo, 0xff9a45);
  { const at3 = [], n = 34; for (let i = 0; i < n; i++) { const a = i * 2.4, onLake = i < 14; const x = onLake ? LAKE[0] + Math.cos(a) * span(5, 72) : 320 + Math.cos(a) * span(240, 420), z = onLake ? LAKE[1] + Math.sin(a) * span(5, 66) : 140 + Math.sin(a) * span(260, 440); if (!onLake && away(x, z) < 45) continue; at3.push([x, ground(x, z) < WATER ? .7 : ground(x, z) + 3, z, onLake ? span(46, 80) : span(90, 160), onLake ? span(3.5, 6) : span(12, 22), 1, rnd() * 9]); }
    K.sheets(at3).renderOrder = 2; }

  await say('Painting the sky', .88);
  roadside(K, track, 'akagi', ground);
  await finish(); return view;
}
