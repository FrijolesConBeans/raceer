// The Desert at golden hour. A dust storm stands on the horizon like a mountain range that moves. Red mesas, boulders, cactus,
// dry grass that glows against the sun, a line of old power poles beside the one stretch of tarmac.
import * as T from 'three';
import { createLight } from '../light/kit.js';
import { roadside } from './roadside.js';
import { buildGates, buildLand, fitBake } from './stage-look.js';

const SUN = [.80, .235, .55];
const SKY = `
vec3 sky(vec3 d,vec3 sun){
  float up=max(d.y,0.),s=max(dot(d,sun),0.),l=max(length(d.xz),1e-4),toward=pow(clamp(.5+.5*dot(d.xz/l,normalize(sun.xz)),0.,1.),1.7),a=atan(d.x,d.z);
  vec3 c=mix(mix(vec3(.62,.40,.34),vec3(1.10,.55,.19),toward),mix(vec3(.30,.30,.42),vec3(.72,.46,.32),toward),smoothstep(0.,.22,up)); c=mix(c,mix(vec3(.10,.16,.31),vec3(.23,.27,.40),toward),smoothstep(.16,.62,up)); c=mix(c,vec3(.055,.10,.23),smoothstep(.55,1.,up));
  c+=vec3(1.3,.60,.18)*pow(s,28.)*.6+vec3(1.,.42,.10)*pow(s,5.)*.22;
  // high thin cloud, combed by the wind and lit from below
  vec2 p=d.xz/(up+.16); float k=cl(vec2(p.x*.55+p.y*.25,p.y*2.1-p.x*.5)+3.),v=smoothstep(.46,.80,k)*smoothstep(.05,.30,up)*(1.-smoothstep(.75,1.,up)); c=mix(c,mix(vec3(.62,.42,.46),vec3(1.35,.66,.30),toward),v*.62);
  // the storm: a wall of dust, billows on its face, its top catching the sun
  float side=.5+.5*cos(a+1.15),wall=smoothstep(.30,.86,side),n=cl(vec2(a*5.,2.)),n2=cl(vec2(a*13.,up*22.)+n),top=wall*(.13+.13*n+.05*n2);
  if(up<top+.05){ float inside=smoothstep(top+.012,top-.022,up),q=cl(vec2(a*17.+n*2.,up*30.)),q2=cl(vec2(a*17.+n*2.+.35,up*30.+.45)),lit=clamp((q-q2)*2.6+.42,0.,1.),h=clamp(up/max(top,.02),0.,1.);
    vec3 dust=mix(vec3(.16,.085,.060),vec3(.62,.31,.155),lit*(.35+.65*h)); dust+=vec3(.95,.46,.17)*smoothstep(.62,1.,h)*lit*.55; dust=mix(dust,vec3(.60,.34,.21),(1.-h)*.45); c=mix(c,dust,inside*wall); }
  return mix(c,mix(vec3(.66,.42,.31),vec3(1.05,.55,.22),toward),smoothstep(.028,.0,up)*.75); }
`;
const LAND = `
vec3 land(vec3 p,float steep){ vec4 A=texture2D(uN,p.xz*.0085),B=texture2D(uN,p.xz*.071+.3); float a=A.r*.6+A.g*.4,b=B.r*.55+B.b*.45,f=texture2D(uN,p.xz*.47).a;
  float rip=sin((p.x*.55+p.z*1.25)*2.6+B.r*9.+A.g*14.)*.5+.5; vec3 c=mix(vec3(.340,.165,.085),vec3(.520,.310,.165),smoothstep(.25,.75,a+b*.35-.15)); vec4 so=texture2D(uSoil,p.xz*.16),s4=texture2D(uSoil,mat2(.8,.6,-.6,.8)*p.xz*.043+.3); float flatn=1.-smoothstep(.0,.10,steep),drift=smoothstep(.35,.62,A.b); c*=(.80+.24*b+.12*f)*(.58+.72*earthAt(p.xz).r); c*=1.-.10*rip*flatn; c*=mix(1.,(.80+.36*so.b)*(.86+.24*s4.b),flatn*drift);
  vec4 rk=texture2D(uWall,vec2(p.x+p.z,p.y*2.)*.11); c=mix(c,vec3(.255,.115,.070)*(.35+.6*b+.55*rk.r)*(1.-.3*rk.g),smoothstep(.035,.16,steep)); return c; }`;
const ROAD = `
vec4 track(float s,float o,vec3 g){ float n=texture2D(uN,vec2(o*.05,s*.012)).r,m=texture2D(uN,vec2(o*.31,s*.043)+.2).g,f=texture2D(uN,vW.xz*1.3).a,w=abs(o)+(m-.5)*1.5;
  vec3 c=mix(vec3(.400,.235,.135),vec3(.470,.300,.180),n)*(.80+.30*f)*(.52+.42*earthAt(vW.xz).r+.40*texture2D(uStone,vW.xz*.21).r); float rut=exp(-pow((abs(o+(n-.5)*.8)-.86)/.36,2.)); c=mix(c,vec3(.300,.165,.095)*(.8+.35*f),rut*.62);
  c+=vec3(.07,.05,.03)*exp(-pow((abs(o)-3.1-m)/.6,2.)); c=mix(c,vec3(.19,.12,.085),step(.86,texture2D(uN,vW.xz*2.1).a)*.55*(1.-rut)); return vec4(mix(c,g,smoothstep(3.7,5.6,w)),0.); }`;
const PAVED = `
vec4 paved(float s,float o,vec3 g){ float f=texture2D(uN,vW.xz*1.7).a,n=texture2D(uN,vec2(o*.12,s*.02)).r,w=fwidth(o)+.01,e=abs(o)+(texture2D(uN,vec2(s*.05,.5)).g-.5)*.5; vec4 t=tarmac(vW.xz,.10); vec3 c=t.rgb*vec3(2.75,2.50,2.35)*(.74+.3*n); { float tr=abs(abs(o)-2.0)-.80; c*=1.-.16*exp(-tr*tr*7.); } float line=(1.-smoothstep(.07,.07+w,abs(abs(o)-4.05)))+(1.-smoothstep(.07,.07+w,abs(o)))*step(mod(s,9.),4.); c=mix(c,vec3(.62,.50,.33),clamp(line,0.,1.)*paintLeft(vW.xz,.55)*.85);
  float sand=smoothstep(.52,.75,n+smoothstep(2.6,4.6,abs(o))*.4); c=mix(c,g*1.02,sand*.75); return vec4(mix(c,g,smoothstep(4.3,4.9,e)),0.); }`;

export async function buildDesert(scene, renderer, layout, say = async () => {}) {
  const pts = layout.centerline, K = createLight(scene, renderer, { id: 'desert', seed: 4410, sky: SKY,
    // A few high heaps of cloud, never in front of the dust storm
    clouds: { base: 2100, thick: 900, size: 6400, cover: .36, dense: .85, sun: [7.6, 4.2, 1.9], top: [.72, .62, .66], under: [.42, .30, .28], wind: [70, 20], shade: .38, haze: 30000, mask: '1.-smoothstep(.30,.80,.5+.5*cos(atan(d.x,d.z)+1.15))*smoothstep(.42,.24,d.y)' },
    post: { bloom: .34, threshold: .78, shafts: .22, shimmer: 1, vignette: .16, key: .38, grade: [1.01, 1, .985] }, sun: SUN, sunColor: 0xffb070, sunPower: 5.2, hemi: [0xb9b4d8, 0x8a5636, 1.35], back: 0xc08a60, disc: [15, 10, 5], discSize: 1.6, aura: [1.6, .8, .3], leafGlow: [1, .66, .30], glint: [1, .6, .28],
    mist: { density: .00072, patchy: .9, fall: .010, base: 0, cold: [.52, .36, .32], warm: [1.0, .52, .22], burst: [1, .45, .14] }, eye: [420, 14, 330], bake: fitBake(pts, SUN, 95, 22, [4096, 2048]) });
  const { rnd, span, scatter, tint, join, M, flat, cube, dress, lambert } = K, H = layout.heightAt;
  await say('Raking the dunes', .15);
  const { away } = buildLand(K, layout, { land: LAND, road: ROAD, tarmac: PAVED, reach: 380, far: mat => { const g = new T.RingGeometry(300, 2900, 96, 14).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 700, z = p.getZ(i) + 350, d = Math.hypot(p.getX(i), p.getZ(i)); p.setXYZ(i, x, -14 + 26 * K.smooth(900, 2700, d) + 5 * Math.sin(x * .006) * Math.cos(z * .005), z); } g.computeVertexNormals(); K.add(g, mat, 2).name = 'terrain'; } });

  await say('Stacking the mesas', .45);
  // Mesas: straight walls in bands of red rock on a skirt of fallen stone.
  const rock = dress('rock', new T.MeshLambertMaterial({ side: T.DoubleSide }), { sun: 0, c: '{ float b=texture2D(uN,vec2(vW.y*.021,.3)).r*.6+texture2D(uN,vec2(vW.y*.083,.7)).g*.4,v=texture2D(uN,vec2((vW.x+vW.z)*.013,vW.y*.004)).r; diffuseColor.rgb=mix(vec3(.245,.095,.060),vec3(.560,.275,.155),smoothstep(.3,.7,b))*(.62+.62*v); vec4 w=texture2D(uWall,vec2(vW.x+vW.z,vW.y)*.018),w3=texture2D(uWall,vec2(vW.x-vW.z,vW.y*.5)*.05); diffuseColor.rgb*=(.62+.40*w.b+.30*w3.r)*(1.-.35*w.g); }' });
  const mesa = (x, z, r, h, seed, y0 = -12) => { const n = 72, rows = [[1.75, 0], [1.42, .16], [1.12, .34], [1.02, .42], [1, .72], [.975, .74], [.965, .98], [.90, 1]], g = new T.CylinderGeometry(1, 1, 1, n, rows.length, true), p = g.attributes.position; for (let j = 0; j <= rows.length; j++) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, [k, t] = rows[rows.length - 1 - Math.min(rows.length - 1, j)] || rows[0], w = 1 + .20 * Math.sin(a * 2 + seed) + .11 * Math.sin(a * 5 + seed * 3) + .055 * Math.sin(a * 13 + seed * 7) * (t < .4 ? .4 : 1) + .03 * Math.sin(a * 31 + seed); p.setXYZ(j * (n + 1) + i, x + Math.cos(a) * r * k * w, y0 + h * t, z + Math.sin(a) * r * k * w); }
    g.computeVertexNormals(); const c = new T.CircleGeometry(r * .93, 24).rotateX(-Math.PI / 2).translate(x, y0 + h * .995, z); K.add(g, rock, 3); K.add(c, rock, 3); };
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + span(-.08, .08), R = span(1050, 1900), x = 700 + Math.cos(a) * R * 1.15, z = 350 + Math.sin(a) * R; if (Math.abs(Math.atan2(Math.sin(a - .60), Math.cos(a - .60))) < .16) continue; mesa(x, z, span(60, 210), span(70, 240), i * 1.7); if (rnd() < .5) mesa(x + span(-260, 260), z + span(-260, 260), span(14, 34), span(80, 190), i * 2.3); }

  await say('Scattering the rocks', .62);
  const boulder = detail => tint((() => { const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .16 * Math.sin(v.x * 4 + 1) * Math.cos(v.z * 3.4) + .12 * Math.sin(v.y * 6 + v.x * 3); p.setXYZ(i, v.x * k, Math.round(v.y * k * 3.2) / 3.2 * .5 + v.y * k * .5, v.z * k); } g.computeVertexNormals(); return g; })(), (x, y) => { const k = .72 + .34 * (y * .5 + .5); return [k, k, k]; });
  const reds = [0xb0694a, 0x9a5638, 0xc07c55, 0x8a4c36], rocks = layout.obstacles.map(o => [o.x, H(o.x, o.z) + o.r * .18, o.z, o.r * 1.08, o.r * span(.8, 1.25), o.r * 1.08, rnd() * 6, reds[Math.floor(rnd() * 4)]]);
  const shrubs = [], grass = [], cactus = [], pads = [];
  for (let i = 0; i < 700; i++) { const p = pts[Math.floor(rnd() * pts.length)], o = (rnd() < .5 ? -1 : 1) * span(12, 210), x = p.x + p.dirZ * o, z = p.z - p.dirX * o, d = layout.nearest(x, z).dist; if (d < 11) continue; const r = span(.25, 1.1) * (d > 60 && rnd() < .25 ? 4 : 1); rocks.push([x, H(x, z) + r * .1, z, r, r * span(.55, 1.1), r, rnd() * 6, reds[i & 3]]); }
  const [large, small] = [boulder(2), boulder(1)]; scatter(large, flat, rocks.filter(r => r[3] > 1.5)); scatter(small, flat, rocks.filter(r => r[3] <= 1.5)); K.far(large, { swap: boulder(1), at: 30 }); K.far(small, { swap: boulder(0), at: 60, hide: 260 });
  for (let i = 0; i < pts.length; i++) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const o = 6.2 + rnd() ** 1.7 * 26, x = pts[i].x + pts[i].dirZ * s * o + span(-1, 1), z = pts[i].z - pts[i].dirX * s * o + span(-1, 1), clump = Math.sin(x * .09) + Math.sin(z * .11 + 1) + Math.sin((x + z) * .043); if (layout.nearest(x, z).dist < 5.9 || clump < -.1 || rnd() < .35) continue; const h = span(.35, .95); grass.push([x, H(x, z) - .05, z, h * 1.5, h, h * 1.5, rnd() * 6, [0xf0d79a, 0xe0bd78, 0xc9b27c][k % 3]]); }
  scatter(K.tuft, M.grass, grass, false);
  for (let i = 0; i < 900; i++) { const p = pts[Math.floor(rnd() * pts.length)], o = (rnd() < .5 ? -1 : 1) * span(9, 160), x = p.x + p.dirZ * o, z = p.z - p.dirX * o; if (layout.nearest(x, z).dist < 8.5) continue; const h = span(.5, 1.5); shrubs.push([x, H(x, z) - .1, z, h * 1.3, h, h * 1.3, rnd() * 6, [0x8f8a5c, 0xa39a66, 0x7d7f58][i % 3]]); }
  { const bush = K.cards(9, .42, .34, .62); scatter(bush, M.leaf, shrubs); K.far(bush, { hide: 240 }); }
  // Saguaro: ribbed columns with one to three arms.
  const limb = (x0, y0, x1, y1, r) => { const c = new T.CatmullRomCurve3([[x0, y0, 0], [x0 + (x1 - x0) * .85, y0 + .03, 0], [x1, y0 + .16, 0], [x1, y1, 0]].map(p => new T.Vector3(...p))); return join(new T.TubeGeometry(c, 5, r, 6), new T.SphereGeometry(r, 6, 4).translate(x1, y1, 0)); };
  const plant = (...arms) => tint(join(new T.CylinderGeometry(.062, .056, .93, 11, 1).translate(0, .465, 0), new T.SphereGeometry(.062, 11, 4).translate(0, .93, 0), ...arms), (x, y, z) => { const k = .62 + .5 * Math.abs(Math.sin(Math.atan2(z, x) * 5.5)); return [k, k, k]; });
  const kinds = [plant(limb(.04, .38, .21, .74, .042), limb(-.04, .50, -.19, .80, .040)), plant(limb(.04, .45, .18, .70, .042)), plant()], stands = [[], [], []];
  for (let i = 0; i < 330; i++) { const p = pts[Math.floor(rnd() * pts.length)], o = (rnd() < .5 ? -1 : 1) * (12 + rnd() ** 1.4 * 190), x = p.x + p.dirZ * o, z = p.z - p.dirX * o; if (layout.nearest(x, z).dist < 11.5) continue; const h = span(2.6, 7.2); stands[i % 3].push([x, H(x, z) - .1, z, h * 1.15, h, h * 1.15, rnd() * 6, [0x6f8052, 0x7b8a58, 0x637449][i % 3]]); }
  const green = dress('cactus', lambert(), { e: K.glow('.25') }); kinds.forEach((g, i) => scatter(g, green, stands[i]));
  { const arm = (x, y0, y1) => join(new T.BoxGeometry(Math.abs(x), .07, .07).translate(x / 2, y0 + .04, 0), new T.CylinderGeometry(.042, .042, y1 - y0, 4, 1).translate(x, (y0 + y1) / 2, 0)), stem = () => new T.CylinderGeometry(.05, .058, .99, 5, 1).translate(0, .49, 0), shade = g => tint(g, () => [.86, .86, .86]); [shade(join(stem(), arm(.21, .38, .78), arm(-.19, .5, .84))), shade(join(stem(), arm(.18, .45, .74))), shade(stem())].forEach((swap, i) => K.far(kinds[i], { swap, at: 60, hide: 620 })); } // from far off, a few boxes read the same

  await say('Raising the poles', .75);
  const boxes = [], box = (x, y, z, w, h, d, c, yaw = 0, lean = 0) => boxes.push([x, y, z, w, h, d, yaw, c, lean]), wires = [], road = pts.filter(p => p.surface === 'tarmac');
  let last = null; for (let i = 0; i < road.length; i += 22) { const p = road[i], x = p.x + p.dirZ * 13, z = p.z - p.dirX * 13, y = H(x, z), yaw = Math.atan2(p.dirX, p.dirZ), lean = span(-.04, .04); box(x, y + 4.2, z, .26, 9, .26, 0x4a3426, yaw, lean); box(x, y + 8.0, z, 2.6, .16, .16, 0x4a3426, yaw); box(x, y + 7.2, z, 1.9, .14, .14, 0x4a3426, yaw); const ends = [-1.2, -.4, .4, 1.2].map(o => new T.Vector3(x + p.dirZ * o, y + 8.15, z - p.dirX * o)); if (last) ends.forEach((e, k) => { for (let j = 0; j < 10; j++) for (const t of [j / 10, (j + 1) / 10]) wires.push(last[k].x + (e.x - last[k].x) * t, last[k].y + (e.y - last[k].y) * t - 1.3 * 4 * t * (1 - t), last[k].z + (e.z - last[k].z) * t); }); last = ends; }
  { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(wires, 3)); const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x1c1310, transparent: true, opacity: .7 })); l.renderOrder = 3; scene.add(l); }
  // An old adobe station, at the spot along the tarmac where the ground is most level. beside the tarmac, one lamp still on.
  { const flatness = p => Math.abs(H(p.x - p.dirZ * 20, p.z + p.dirX * 20) - p.y) + Math.abs(H(p.x - p.dirZ * 27, p.z + p.dirX * 27) - p.y), p = road.slice(20, -20).reduce((a, b) => flatness(b) < flatness(a) ? b : a), yaw = Math.atan2(p.dirX, p.dirZ), put = (u, v, y, w, h, d, c, lean = 0) => { const x = p.x + p.dirZ * u + p.dirX * v, z = p.z - p.dirX * u + p.dirZ * v; box(x, base + y, z, w, h, d, c, yaw, lean); return new T.Vector3(x, base + y, z); }, base = Math.max(H(p.x - p.dirZ * 14, p.z + p.dirX * 14), H(p.x - p.dirZ * 22, p.z + p.dirX * 22)) - .3;
    put(-23, 0, 1.9, 8, 4.2, 15, 0xc98d62); put(-23, 0, 4.15, 8.5, .4, 15.5, 0xa86c48); for (const v of [-5, 0, 5]) { put(-18.96, v, 1.9, .12, 1.5, 1.5, 0x2a1a14); put(-18.7, v + 2.5, 3.6, .9, .2, .2, 0x5a3a28); } put(-13.5, 0, 4.3, 7.5, .28, 9, 0xb9b0a0); for (const v of [-3.6, 3.6]) { put(-10.6, v, 2.1, .2, 4.4, .2, 0x8a4a34); } for (const v of [-1.6, 1.6]) put(-13, v, .95, .65, 1.7, .5, v < 0 ? 0xb23a24 : 0xd8c8a8); put(-9.6, 9, 3.6, .22, 7.4, .22, 0x6a4a38); put(-9.6, 9, 7.2, .3, 1.8, 3.2, 0xb23a24);
    K.lampsAt([put(-13.5, 0, 4.0, .5, .14, 1.4, 0xffe0a0)], 0xffb060, 5); }
  // People who came to watch, and their trucks.
  const people = dress('people', lambert(), { e: K.glow('.5') }), crowd = [], heads = [], coats = [0xc8583c, 0xe8d8b8, 0x4a7a9a, 0xd8a040, 0x7a8a6a, 0x9a4a5a];
  for (const s of [30, 420, 980, 1700, 2380]) { const c = pts[Math.min(pts.length - 1, s >> 1)], side = s % 200 ? 1 : -1; for (let i = 0; i < 16; i++) { const o = side * span(10.5, 15), v = span(-14, 14), x = c.x + c.dirZ * o + c.dirX * v, z = c.z - c.dirX * o + c.dirZ * v; if (layout.nearest(x, z).dist < 9.5) continue; const h = span(1.5, 1.85), y = H(x, z); crowd.push([x, y + h * .42, z, .46, h * .82, .32, rnd() * 6, coats[i % 6]]); heads.push([x, y + h * .93, z, .25, .29, .25, 0, [0xc99a78, 0x9a6b4c, 0xe0b594][i % 3]]); }
    for (const v of [-22, 22]) { const o = side * 20, x = c.x + c.dirZ * o + c.dirX * v, z = c.z - c.dirX * o + c.dirZ * v, y = H(x, z), yaw = span(0, 3), col = coats[Math.floor(rnd() * 6)]; if (layout.nearest(x, z).dist < 14) continue; const f = (a, b) => [x + Math.sin(yaw) * b + Math.cos(yaw) * a, z + Math.cos(yaw) * b - Math.sin(yaw) * a], q = (a, b, h, w, t, l, k) => { const [X, Z] = f(a, b); box(X, y + h, Z, w, t, l, k, yaw); }; q(0, 0, .85, 1.9, .7, 5, col); q(0, .35, 1.55, 1.7, .75, 1.7, 0x1a1c20); q(0, .35, 1.95, 1.6, .08, 1.5, col); for (const a of [-.85, .85]) for (const b of [-1.55, 1.6]) q(a, b, .42, .3, .8, .8, 0x111114); } }
  scatter(tint(new T.CapsuleGeometry(.5, .55, 2, 6).scale(1, .64, 1), (x, y) => y < -.05 ? [.35, .37, .42] : [1, 1, 1]), people, crowd); scatter(tint(new T.SphereGeometry(.5, 8, 6), (x, y) => y > .12 ? [.3, .22, .16] : [1, 1, 1]), people, heads);
  K.far(people, { hide: 230 }); K.far(cube, { hide: 650 }); scatter(cube, flat, boxes); buildGates(K, layout, { bar: 0xe06a2a, title: 'DESERT' });
  await say('Calling the storm', .88);
  roadside(K, layout, 'desert');
  await K.finish(); return K.view;
}
