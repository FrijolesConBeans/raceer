// Momiji Pass on a cold early morning. The sun has just cleared the far ridge: mist lies in the valley, frost-blue shadows cross
// a damp gravel road, and the maples burn against the dark cedars. Trees, rails, lanterns and gates stand where the layout says.
import * as T from 'three';
import { createLight } from '../light/kit.js';
import { roadside } from './roadside.js';
import { buildGates, buildLand, fitBake } from './stage-look.js';
import { ridgeY } from './momiji-layout.js';

const SUN = [.80, .40, -.50], VERMILION = 0xd23a20, INK = 0x17181b;
const SKY = `
float ridge(vec2 a,float k,float s){ return cl(a*k+vec2(s*3.1+9.,s*1.7+9.)); }
vec3 sky(vec3 d,vec3 sun){
  float up=max(d.y,0.),s=max(dot(d,sun),0.),l=max(length(d.xz),1e-4),toward=pow(clamp(.5+.5*dot(d.xz/l,normalize(sun.xz)),0.,1.),1.6),a=atan(d.x,d.z);
  vec3 low=mix(vec3(.60,.50,.58),vec3(1.12,.80,.46),toward),mid=mix(vec3(.36,.47,.66),vec3(.72,.70,.66),toward),top=vec3(.115,.225,.42);
  vec3 c=mix(mix(low,mid,smoothstep(0.,.20,up)),top,smoothstep(.12,.80,up)); c+=vec3(1.2,.72,.30)*pow(s,24.)*.55+vec3(.9,.55,.25)*pow(s,5.)*.16;
  // the snow peak, front-lit across the valley
  float q=a+2.02; q=atan(sin(q),cos(q)); float side=abs(q),n=cl(vec2(q*22.,up*26.)),peak=.265*exp(-side*4.4)-.018+.012*(n-.5); peak=min(peak,.232+.010*n);
  if(up<peak&&side<.9){ float face=.5+.5*sin(q*46.+n*7.+up*30.),snow=smoothstep(.095,.135,up+.05*(n-.5)+.02*face),lit=clamp(.55+q*3.2+(face-.5)*.8,0.,1.); vec3 rock=mix(vec3(.17,.23,.36),vec3(.40,.36,.42),lit),ice=mix(vec3(.42,.52,.74),vec3(1.12,.88,.74),lit); c=mix(mix(rock,ice,snow),low,(1.-smoothstep(0.,.13,up))*.45); }
  // ridge behind ridge, each one bluer and nearer, with mist lying between them
  for(int i=0;i<4;i++){ float f=float(i),h=.128-.029*f+(.070-.008*f)*(ridge(d.xz/l,2.2+f*1.1,f*3.7+1.)-.5)*2.+.008*(ridge(d.xz/l,26.+f*9.,f+2.)-.5); float e=smoothstep(h+.0022,h-.0022,up); vec3 blue=mix(mix(vec3(.43,.50,.64),vec3(.86,.70,.55),toward*.8),mix(vec3(.13,.21,.31),vec3(.40,.34,.30),toward*.8),f/3.); c=mix(c,mix(blue,low,(1.-smoothstep(h-.075,h,up))*.62),e); }
  vec3 haze=mix(vec3(.50,.55,.67),vec3(.98,.74,.47),pow(s,2.4)*.8)+vec3(1.,.66,.32)*pow(s,14.)*.5; return mix(c,haze,1.-smoothstep(.0,.05,up)); } // the same haze as the mist, so land and sky meet
`;
const LAND = `
vec3 litter(vec2 p,out float leafy){ vec4 L=texture2D(uN,p*.055),Q=texture2D(uN,p*.055+.37); float h=Q.a*.75+texture2D(uN,p*.03+.6).r*.4; leafy=L.a*.62+texture2D(uSoil,p*.47).a*.42; return mix(mix(vec3(.300,.030,.014),vec3(.470,.140,.022),smoothstep(.25,.62,h)),vec3(.520,.300,.050),smoothstep(.62,.95,h))*(.55+.75*Q.b)*(.62+.62*texture2D(uSoil,p*.47).a+.2*texture2D(uSoil,p*.8).r); }
vec3 land(vec3 p,float steep){ vec4 A=texture2D(uN,p.xz*.0093),B=texture2D(uN,p.xz*.083+.3); float a=A.r*.6+A.g*.4,b=B.r*.55+B.b*.45,f=texture2D(uN,p.xz*.9).a,q; vec3 leaf=litter(p.xz,q);
  vec3 c=mix(vec3(.052,.040,.026),vec3(.050,.070,.024),smoothstep(.42,.62,a+b*.25-.12))*(.30+.95*earthAt(p.xz).r)*(.7+.35*f+.25*b); float thick=smoothstep(.30,.68,a*.75+b*.35); c=mix(c,leaf,smoothstep(.78,.62,q+(1.-thick)*.42)*.9);
  vec4 rk=texture2D(uWall,vec2(p.x+p.z,p.y*1.3)*.13),r2=texture2D(uWall,vec2(p.x-p.z,p.y)*.041); c=mix(c,vec3(.112,.104,.097)*(.30+.75*rk.r+.45*r2.b)*(1.-.4*rk.g)*(.75+.5*b),smoothstep(.20,.42,steep+b*.10)); return c; }`;
const ROAD = `
vec4 track(float s,float o,vec3 g){ float n=texture2D(uN,vec2(o*.05,s*.012)).r,m=texture2D(uN,vec2(o*.31,s*.043)+.2).g,f=texture2D(uN,vW.xz*1.1).a,f2=texture2D(uN,vW.xz*2.7+.4).a,q; vec3 leaf=litter(vW.xz*1.25+3.,q);
  float lane=o+(n-.5)*1.1,rut=exp(-pow(abs(abs(lane)-.88)/.40,2.)),w=abs(o)+(m-.5)*1.7; vec4 G=texture2D(uN,vW.xz*.21),Q2=texture2D(uN,vW.xz*.17+.7); vec4 st=texture2D(uStone,vW.xz*.23),s3=texture2D(uStone,vW.xz.yx*.094+.4); float grit=G.b*.15+f*.15+st.r*.55+s3.r*.45; vec3 c=mix(vec3(.150,.122,.094),vec3(.262,.226,.184),n*.6+Q2.g*.4)*(.42+.55*grit+.38*f2); c=mix(c,vec3(.34,.315,.28)*(.7+.5*f2),smoothstep(.74,.90,Q2.a+(1.-rut)*.06)*.6); c=mix(c,vec3(.105,.080,.058)*(.45+.95*grit),rut*.80);
  float p=texture2D(uN,vec2(o*.045+.1,s*.021)).r*.65+texture2D(uN,vW.xz*.09).g*.35,pool=smoothstep(.640,.685,p+rut*.075)*(1.-smoothstep(3.2,4.2,w)); c*=.72+.42*st.a; c=mix(c,vec3(.030,.027,.024),pool*.85);
  float drift=smoothstep(2.4,4.9,w)*.85+(1.-smoothstep(.15,.75,abs(lane)))*.33+.05; c=mix(c,leaf,smoothstep(1.02,.80,q+1.-drift)*.92*(1.-pool*.8)); return vec4(mix(c,g,smoothstep(4.6,6.2,w)),max(pool*.95,(.03+.13*rut)*(1.-smoothstep(3.5,4.8,w)))); }`;

export async function buildMomiji(scene, renderer, layout, say = async () => {}) {
  const pts = layout.centerline, K = createLight(scene, renderer, { id: 'momiji', leaf: 'maple', seed: 1126, sky: SKY,
    // Fair weather clouds, lit from the side, drifting behind the peak
    clouds: { base: 1500, thick: 850, size: 5200, cover: .43, dense: .9, sun: [6.6, 5.0, 3.4], top: [.80, .90, 1.10], under: [.42, .48, .60], wind: [46, -18], shade: .45, haze: 24000, mask: 'smoothstep(.0,.03,d.y-max(.125,.262*exp(-abs(atan(sin(atan(d.x,d.z)+2.02),cos(atan(d.x,d.z)+2.02)))*4.4)))' },
    post: { bloom: .30, threshold: .80, shafts: .55, vignette: .18, key: .34 }, sun: SUN, sunColor: 0xffd9a4, sunPower: 4.6, hemi: [0xb4cbf0, 0x7a5a48, 2.25], back: 0x8fa0b8, disc: [16, 12, 7], discSize: 1.1, aura: [1.5, 1, .5], leafGlow: [1.1, .62, .26], glint: [1, .78, .48], lamp: [1, .55, .2], lampReach: 5000,
    mist: { density: .0036, patchy: .8, fall: .0115, base: 14, cold: [.50, .55, .67], warm: [.98, .74, .47], burst: [1, .66, .32] }, eye: [120, 60, 262], bake: fitBake(pts, SUN, 60, 24, [4096, 3072]) });
  const { rnd, span, scatter, tint, join, M, flat, cube, dress, lambert, cards, cedar, glow } = K, H = layout.heightAt, B = layout.built, pick = a => a[Math.floor(rnd() * a.length)], roadOff = (x, z) => layout.nearest(x, z).dist;
  await say('Cutting the pass', .15);
  buildLand(K, layout, { land: LAND, road: ROAD, reach: 260, step: 4, far: (mat, hole) => { // the mountain goes on: valley floor in front, high forest behind
    const g = new T.PlaneGeometry(5200, 5200, 64, 64).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 200, z = p.getZ(i) + 430, out = Math.max(0, Math.abs(x - 200) - 500, z - 1100, -230 - z), y = ridgeY(x, z); p.setXYZ(i, x, Math.max(-95 + 12 * Math.sin(x * .004) * Math.cos(z * .005), Math.min(y, 205 + 40 * Math.sin(x * .005))) - 7 - 9 * (1 - K.smooth(0, 260, out)), z); } g.computeVertexNormals(); K.add(hole(g), mat, 2).name = 'terrain'; } });

  await say('Planting the maples', .4);
  // ---- maples: a leaning trunk that forks, and flat clouds of leaves. Cedars are the dark between them.
  const limb = (a, b, r0, r1) => { const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), g = new T.CylinderGeometry(r1, r0, D.length(), 5, 1, true).translate(0, D.length() / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.normalize())); return g.translate(...a); };
  const wood = tint(join(limb([0, -.03, 0], [.02, .30, .01], .024, .017), limb([.02, .29, .01], [.20, .62, .08], .014, .005), limb([.02, .27, .01], [-.20, .60, -.10], .013, .005), limb([.02, .30, .01], [.02, .72, .05], .013, .005), limb([.02, .24, .01], [-.05, .52, .22], .009, .003)), () => [1, 1, 1]);
  const cloud = (n, size) => { const lumps = [[.02, .74, .04, .24], [.23, .60, .10, .20], [-.23, .58, -.11, .21], [-.05, .52, .25, .17], [.10, .54, -.24, .17]], gs = []; for (const [x, y, z, r] of lumps) gs.push(cards(Math.max(2, Math.round(n * r / .99)), r, 0, size * (.75 + r)).scale(1.15, .62, 1.15).translate(x, y, z)); return join(...gs); };
  const RED = [0xf23a1c, 0xd92c1a, 0xff5426, 0xe43a24], ORANGE = [0xf0741c, 0xe85a16, 0xf58a28], GOLD = [0xf6b52e, 0xeea022, 0xf2c648], GREEN = [0x33523c, 0x2c4a38, 0x3d5a40, 0x2a4636], leafColour = () => { const k = rnd(); return pick(k < .52 ? RED : k < .8 ? ORANGE : GOLD); };
  const trunks = [], crowns = [], dark = [], shy = { trunks: [], crowns: [], dark: [] }, far = [], farLeaves = []; // shy = casts no shadow, so sun still reaches the road in bars
  layout.trees.forEach((t, i) => { const y = H(t.x, t.z) - .25, yaw = rnd() * 6, to = i % 5 < 2 ? { trunks, crowns, dark } : shy; if (t.maple || i % 7 < 2) { const h = Math.min(13.5, t.h * .72), c = leafColour(); to.trunks.push([t.x, y, t.z, h * 1.1, h, h * 1.1, yaw, 0x6a5244]); to.crowns.push([t.x, y, t.z, h * 1.1, h, h * 1.1, yaw, c]); } else to.dark.push([t.x, y, t.z, t.h * .86, t.h * 1.08, t.h * .86, yaw, pick(GREEN)]); });
  const clump = (x, z) => .5 + .3 * Math.sin(x * .023 + 2 * Math.sin(z * .017)) * Math.cos(z * .021) + .2 * Math.sin(x * .049 - z * .041);
  for (let i = 0; i < 15000 && far.length + farLeaves.length < 5200; i++) { const p = pts[Math.floor(rnd() * pts.length)], o = (rnd() < .5 ? -1 : 1) * (25 + rnd() ** 1.5 * 230), x = p.x + p.dirZ * o, z = p.z - p.dirX * o, d = roadOff(x, z); if (d < 25 || (Math.hypot(x - B.house.x, z - B.house.z) < 95 && z < B.house.z + 6 && d < 70) || (z < p.z - 8 && Math.sin(p.s / 95) > -.1 && rnd() < .8)) continue; const y = H(x, z) - .4, c = clump(x, z);
    if (c > .54 ? rnd() < .8 : rnd() < .22) { const h = span(7, 13), yaw = rnd() * 6; farLeaves.push([x, y, z, h * 1.2, h, h * 1.2, yaw, leafColour()]); } else { const h = span(12, 24); far.push([x, y, z, h * 1.05, h, h * 1.05, rnd() * 6, pick(GREEN)]); } }
  const low = cards(9, .42, .34, .62), big = cloud(24, .34), tall = cedar(8, 10); scatter(wood, M.trunk, trunks); scatter(wood, M.trunk, shy.trunks, false); scatter(big, M.leaf, crowns); scatter(big, M.leaf, shy.crowns, false); scatter(tall, M.cedar, dark); scatter(tall, M.cedar, shy.dark, false);
  const spire = cedar(4, 6), wild = cloud(11, .46), spire2 = cedar(5, 7), wild2 = cloud(13, .46); scatter(spire, M.cedar, far, false); scatter(wild, M.leaf, farLeaves, false);
  // Ferns and dry grass at the road's edge, low red bushes between the trunks.
  const grass = [], bush = []; for (let i = 0; i < pts.length; i++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const o = 6 + rnd() ** 1.8 * 15, x = pts[i].x + pts[i].dirZ * s * o + span(-1, 1), z = pts[i].z - pts[i].dirX * s * o + span(-1, 1); if (clump(x * 3, z * 3) < .42 || roadOff(x, z) < 6) continue; const h = span(.3, .8); if (k || rnd() > .16) grass.push([x, H(x, z) - .06, z, h * 1.7, h, h * 1.7, rnd() * 6, pick([0xa8b070, 0x8a9a58, 0xc8b070])]); else if (roadOff(x, z) > 7.6) bush.push([x, H(x, z) - .1, z, h * 2.4, h * 1.7, h * 2.4, rnd() * 6, leafColour()]); }
  scatter(K.tuft, M.grass, grass, false); scatter(low, M.leaf, bush, false);
  const stone = tint((() => { const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .17 * Math.sin(v.x * 4 + 1) * Math.cos(v.z * 3.4) + .12 * Math.sin(v.y * 5 + v.x * 3); p.setXYZ(i, v.x * k, v.y * k * .8, v.z * k); } g.computeVertexNormals(); return g; })(), (x, y) => y > .35 ? [.62, .78, .42] : [.8, .82, .86]), rocks = []; // moss on top
  for (let i = 0; i < 420; i++) { const p = pick(pts), o = pick([-1, 1]) * span(10, 60), x = p.x + p.dirZ * o, z = p.z - p.dirX * o, r = span(.4, 1.9); if (roadOff(x, z) > 25 + r) rocks.push([x, H(x, z) + r * .1, z, r, r * span(.7, 1.1), r, rnd() * 6, pick([0x8a8e94, 0x74797f, 0x9a9a98])]); }
  scatter(stone, flat, rocks); K.far(wood, { hide: 210 }); K.far(low, { hide: 130 }); K.far(big, { swap: wild2, at: 62, hide: 340 }); K.far(tall, { swap: spire2, at: 52, hide: 340 }); K.far(wild, { hide: 430 }); K.far(spire, { swap: cedar(3, 4), at: 110, hide: 430 }); K.far(stone, { hide: 170 }); K.far(M.lit, { hide: 420 }); K.far(cube, { hide: 380 });

  await say('Setting the rails', .65);
  { // ---- guard rails: a folded steel beam on posts, one strip per run
    const pos = [], idx = [], posts = [], prof = [[.80, 0], [.74, .07], [.64, .01], [.56, .07], [.48, 0]]; let prev = null;
    for (const r of layout.rails) { const c = pts[r.i], n = pos.length / 3, y = H(r.x, r.z); for (const [h, o] of prof) pos.push(r.x - c.dirZ * r.side * (o - .02), y + h, r.z + c.dirX * r.side * (o - .02)); if (prev && prev.i === r.i - 1 && prev.side === r.side) for (let k = 0; k < 4; k++) { const a = n - 5 + k; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } if (r.i % 2) posts.push([r.x + c.dirZ * r.side * .1, y + .3, r.z - c.dirX * r.side * .1, .13, 1.1, .13, Math.atan2(c.dirX, c.dirZ), 0x6d7278]); prev = r; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); K.add(g, dress('rail', new T.MeshLambertMaterial({ color: 0xb4bcc4, side: T.DoubleSide }), { c: '{ float r=texture2D(uN,vW.xz*.12+vW.y*.6).r*.6+texture2D(uN,vW.xz*.9).a*.4; diffuseColor.rgb*=.7+.45*r; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.085,.035),smoothstep(.60,.72,r)*.7); }', f: 'gl_FragColor.rgb+=sheen(vW,.30);' }), 0, true); scatter(cube, flat, posts); }

  // ---- built by hand: vermilion gates, lanterns, the tea house, the shrine
  const boxes = [], glowing = [], lights = [], kit = (o, lift = 0) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), y = H(o.x, o.z) + lift; return (u, Y, v, w, h, d, color, lean = 0, warm = false) => { const row = [o.x + c * u + s * v, y + Y, o.z - s * u + c * v, w, h, d, o.yaw, color, lean]; (warm ? glowing : boxes).push(row); return new T.Vector3(row[0], row[1], row[2]); }; };
  for (const g of B.gates) { const P = kit(g), w = 13.4, h = 8.4; for (const e of [-1, 1]) { P(e * w / 2, h * .46, 0, .62, h * 1.02, .62, VERMILION, e * .025); P(e * w / 2, .35, 0, .95, 1.2, .95, INK); P(e * w * .32, h * .985, 0, w * .665, .56, .8, VERMILION, e * .05); P(e * w * .32, h * 1.045, 0, w * .70, .34, 1.15, INK, e * .05); } P(0, h * .77, 0, w * 1.16, .5, .46, VERMILION); P(0, h * .87, 0, .8, 1.15, .26, INK); P(0, h * .87, -.15, .58, .92, .06, 0xe0b050);
    for (let k = -5; k <= 5; k++) P(k * 1.05, h * .70, -.26, .05, .75, .03, 0xf3ead6); P(0, h * .735, -.26, 11.4, .16, .16, 0xc9a566); } // the rope and its paper
  for (const l of B.lanterns) { const P = kit(l), G = 0x8b8f92; P(0, .12, 0, .74, .34, .74, 0x74787c); P(0, .62, 0, .26, .9, .26, G); P(0, 1.12, 0, .62, .14, .62, G); lights.push(P(0, 1.37, 0, .38, .38, .38, 0xffb65c, 0, true)); for (const a of [-.2, .2]) for (const b of [-.2, .2]) P(a, 1.37, b, .08, .42, .08, G); P(0, 1.64, 0, .86, .14, .86, G); P(0, 1.77, 0, .52, .14, .52, 0x6f7a62); P(0, 1.92, 0, .16, .2, .16, G); }
  { const P = kit(B.house, .1), W = 0x4a2f20, R = 0x2a3038, face = -Math.sign(B.house.off); P(0, -.9, 0, 9, 2.6, 15.6, 0x6d7074); P(0, 1.9, 0, 6, 3.2, 12.6, 0x3a261b); P(face * 3.9, .48, 0, 2.2, .16, 14, 0x7a5236); // veranda toward the road
    for (let k = -4; k <= 4; k++) { P(face * 3.06, 1.85, k * 1.38, .06, 2.2, 1.22, k % 3 ? 0xffbf70 : 0xffa850, 0, true); P(face * 3.12, 1.85, k * 1.38 + .69, .12, 2.5, .12, W); for (const y of [1.3, 1.85, 2.4]) P(face * 3.11, y, k * 1.38, .05, .05, 1.22, W); } for (const v of [-6.6, -2.2, 2.2, 6.6]) P(face * 4.8, 1.75, v, .16, 2.6, .16, W); P(face * 3.1, 3.15, 0, .3, .3, 13, W);
    for (const e of [-1, 1]) { P(e * 2.35, 4.35, 0, 6, .2, 15.4, R, -e * .42); P(e * 5.1, 3.42, 0, 1.6, .14, 15.4, R, -e * .20); } P(0, 5.52, 0, .7, .42, 15.8, 0x20252c); for (const v of [-6.4, 6.4]) { P(0, 3.75, v, 4.6, .7, .2, 0xe4d9c2); P(0, 4.35, v, 2.6, .7, .2, 0xe4d9c2); P(0, 4.0, v * 1.02, .16, 1.6, .16, W); };
    for (const v of [-5, 0, 5]) lights.push(P(face * 4.7, 2.55, v, .42, .62, .42, 0xffa045, 0, true)); for (const v of [-3, 3]) { P(face * 6.2, .35, v, .7, .12, 2.2, VERMILION); P(face * 6.2, .1, v, .5, .5, 1.6, W); } }
  { const P = kit(B.shrine), f = -Math.sign(B.shrine.off); P(0, .1, 0, 3.4, 1, 3.4, 0x7c8084); P(0, 1.5, 0, 2, 1.9, 2, VERMILION); P(f * 1.02, 1.5, 0, .06, 1.3, 1.1, 0xffb055, 0, true); for (const e of [-1, 1]) P(e * .85, 2.85, 0, 2.3, .16, 3.2, 0x2a3038, -e * .5); P(0, 3.4, 0, .3, .24, 3.5, 0xd8a840); P(f * 1.9, .35, 0, .9, .3, 1.8, 0x8b8f92); lights.push(P(f * 1.35, 2.3, .95, .26, .36, .26, 0xffa045, 0, true), P(f * 1.35, 2.3, -.95, .26, .36, .26, 0xffa045, 0, true)); }
  K.lampsAt(lights, 0xffa850, 2.6);

  // A crowd at the start, the finish and the first gate, dressed for the cold.
  const people = dress('people', lambert(), { e: glow('.5') }); K.far(people, { hide: 200 }); const crowd = [], heads = [], coats = [0x35506e, 0xb0432f, 0xd9cdb4, 0x4c5a4a, 0x8a5a7a, 0xd89a3a];
  for (const [s, side] of [[26, 1], [26, -1], [B.gates[0].s + 34, 1], [1246, 1], [3690, 1], [3690, -1]]) { const c = pts[s >> 1]; for (let i = 0; i < 15; i++) { const o = side * span(7.8, 11), v = span(-15, 15), x = c.x + c.dirZ * o + c.dirX * v, z = c.z - c.dirX * o + c.dirZ * v; if (roadOff(x, z) < 7.4 || layout.obstacles.some(t => Math.hypot(t.x - x, t.z - z) < t.r + .5)) continue; const h = span(1.5, 1.82), y = H(x, z); crowd.push([x, y + h * .42, z, .5, h * .82, .36, rnd() * 6, pick(coats)]); heads.push([x, y + h * .93, z, .26, .3, .26, 0, pick([0xc99a78, 0x9a6b4c, 0xe0b594])]); } }
  scatter(tint(new T.CapsuleGeometry(.5, .55, 2, 6).scale(1, .64, 1), (x, y) => y < -.05 ? [.32, .34, .4] : [1, 1, 1]), people, crowd); scatter(tint(new T.SphereGeometry(.5, 8, 6), (x, y) => y > .1 ? [.35, .16, .14] : [1, 1, 1]), people, heads);
  scatter(cube, flat, boxes); scatter(cube, M.lit, glowing, false); buildGates(K, { ...layout, checkpoints: layout.checkpoints.filter(c => c.finish) }, { bar: VERMILION, title: 'MOMIJI' });

  { // ---- mist between the trees: sheets that lie in the hollows beside and below the road
    const rows = []; for (let i = 20; i < pts.length - 20; i += 24) for (const s of [-1, 1]) { const o = s * (22 + (i * 7 % 5) * 9), x = pts[i].x + pts[i].dirZ * o, z = pts[i].z - pts[i].dirX * o, y = H(x, z); if (roadOff(x, z) > 17 && y < pts[i].y + 7) rows.push([x, y + 2.5, z, 46 + i % 4 * 9, 8 + i % 3 * 2.5]); }
    K.sheets(rows, { cold: [.62, .67, .78], warm: [1.05, .82, .56], alpha: .34, from: 16, to: 60, far: 420 }); }

  await say('Letting the leaves fall', .85);
  { // ---- leaves in the air: a box of them that travels with the camera, one draw
    const n = 420, box = new Float32Array(n * 3).map(() => rnd()), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(box, 3)); const m = new T.ShaderMaterial({ uniforms: { uT: K.U.uT, uSun: K.U.uSun }, vertexShader: `uniform float uT; uniform vec3 uSun; varying vec4 vC; varying float vR; void main(){ float id=position.x*91.7+position.z*37.; vec3 B=vec3(46.,16.,46.),p=position*B+vec3(uT*.9+sin(uT*1.1+id)*.9,-uT*(.7+.5*fract(id)),uT*.5+cos(uT*.9+id)*.9); p=mod(p-cameraPosition+B*.5,B)-B*.5; vec4 mv=viewMatrix*vec4(p+cameraPosition,1.); float d=max(-mv.z,.3); vec3 r=p/max(length(p),.1);
      vec3 c=mix(vec3(.55,.05,.02),mix(vec3(.72,.24,.04),vec3(.75,.46,.08),step(.75,fract(id*3.1))),step(.45,fract(id*1.7))); vC=vec4(c*(.55+1.5*pow(max(dot(r,uSun),0.),3.)),smoothstep(1.5,4.,d)*(1.-smoothstep(17.,23.,length(p)))); vR=uT*(1.+2.*fract(id*5.))+id; gl_Position=projectionMatrix*mv; gl_PointSize=clamp(95.*(.6+.6*fract(id*7.))/d,1.,26.); }`,
      fragmentShader: `varying vec4 vC; varying float vR; void main(){ vec2 p=gl_PointCoord-.5; p=mat2(cos(vR),sin(vR),-sin(vR),cos(vR))*p; p.y*=1.4+1.2*abs(sin(vR*.7)); if(vC.a<.5||length(p)>.46-.12*abs(p.x)) discard; gl_FragColor=vec4(vC.rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }); const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 3; o.name = 'leaves'; scene.add(o); }
  roadside(K, layout, 'momiji');
  await K.finish(); return K.view;
}
