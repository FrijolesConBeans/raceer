// Houston after a storm: downtown here, the East End in east-end-look.js, built in tiles as the car gets near it. Downtown: wet asphalt, sodium haze, thousands of lit windows. Same streets, buildings and landmarks as
// the first game, on the light kit. The street lamps are painted once into a map of light that the ground and the walls read.
import * as T from 'three';
import { createLight } from '../light/kit.js';
import { clearFrontage } from './commerce-layout.js';
import { commerceArt, commerceMaterials } from './commerce-art.js';
import { shopArt, shopMaterials } from './shops-art.js';
import { buildTraps } from './traps-art.js';
import { halo } from '../cars/kit.js';
import { landmarks, crown } from './houston-landmarks.js';
import { franklinCorner, trees as CORNER, bushes } from './franklin-corner.js';
import downtown from '../../data/houston-data.js';
import { OLD } from './east-end-data.js';
import { buildings } from './commerce-layout.js';
import { dive, underpass } from './east-end-city.js';
import { eastEnd, EAST_KINDS, EAST_MAP } from './east-end-look.js';
import { TIMES } from './houston-times.js';
import { streetLife } from './street-life.js';
import { createHidden } from '../light/hidden.js';
import { createBlocks, lookThrough, inView } from '../light/blocks.js';

// What everything in the city is lit by: the lamp map, the player's headlights, and a little sky (night() is in houston-times.js).
const FIELD = `
uniform sampler2D uField,uField2; uniform vec4 uHead,uMap,uMap2; uniform vec3 uBeam;
vec3 field(vec2 p){ return p.x<920.?textureLod(uField,(p-uMap.xy)/uMap.zw,0.).rgb:textureLod(uField2,(p-uMap2.xy)/uMap2.zw,0.).rgb; } // downtown's map, then the East End's
float beam(vec3 p){ vec2 o=p.xz-uHead.xy; float f=dot(o,uHead.zw),side=abs(dot(o,vec2(uHead.w,-uHead.z))); return smoothstep(1.6,4.,f)*(1.-smoothstep(9.,58.,f))*(1.-smoothstep(.45,1.,side/(1.4+max(f,0.)*.40)))*(1.-smoothstep(.6,3.2,p.y-f*.03)); }
vec3 flatN(){ vec3 n=cross(dFdx(vW),dFdy(vW)); return n/max(length(n),1e-9); }
`;
// vLane marks the driving surface itself: x = metres along + 1000 x lanes, y = 10 + lanes from one edge. Everything else painted with this has small numbers there.
const STREET = `{ vec3 base=diffuseColor.rgb; float grass=step(base.r*1.5,base.g)*step(base.b,base.g),paint=step(.34,base.g)*(1.-grass),asphalt=step(base.r,.062)*(1.-grass),dry=1.-DAMP;
  vec4 A=texture2D(uN,vW.xz*.019),B=texture2D(uN,vW.xz*.11+.4); float g=texture2D(uN,vW.xz*1.7).a,m=B.r*.55+B.g*.3+B.b*.15,patchy=A.r*.6+A.g*.4,smoothTar=0.; tarmacLean=vec3(0.); tarmacGap=1.;
  pool=DAMP*asphalt*smoothstep(.56,.68,m*.72+patchy*.34); wet=mix(mix(.55,.20,1.-asphalt),1.,pool)*(1.-grass)*(.72+.5*patchy)*DAMP; vec3 a=base;
  if(asphalt+paint>.5){ float age=smoothstep(.46,.68,texture2D(uN,vW.xz*.0041+.2).r*.7+A.b*.3); vec4 t=tarmac(vW.xz,1.-age*.95); vec3 road=t.rgb*(.80+.42*patchy); smoothTar=t.w; pool*=1.-.35*tarmacGap*(1.-smoothstep(.2,.9,pool));
    if(vLane.y>5.){ float lanes=floor(vLane.x*.001),u=vLane.x-lanes*1000.,v=vLane.y-10.,l=fract(v),t2=abs(l-.5),run=texture2D(uN,vec2(u*.011,floor(v*2.)*.37+.1)).r; // wheel tracks, the oily strip between them, and black lines where somebody braked
      road*=1.-.20*exp(-(t2-.25)*(t2-.25)*130.); road*=1.-.42*A.g*exp(-(l-.5)*(l-.5)*160.); road*=1.-.62*smoothstep(.60,.72,run)*exp(-(t2-.25)*(t2-.25)*900.)*(.5+.5*tarmacGap);
      float c=floor(u/43.); vec2 k=vec2(h3(vec2(c+3.,floor(v))),h3(vec2(c+9.,floor(v)+3.))); vec2 d=vec2(u-(c+.2+.6*k.y)*43.,(l-.5-(k.y-.5)*.3)*3.3); float r=length(d); // iron covers in the lanes
      if(k.x>.60&&r<.47){ vec2 q=abs(fract(d*11.)-.5); float lid=1.-smoothstep(.335,.350,r),gap=smoothstep(.345,.355,r)*(1.-smoothstep(.37,.38,r)); vec3 iron=vec3(.050,.046,.043)*(.62+.75*step(.22,min(q.x,q.y))*step(r,.29)+.4*step(.30,r)); road=mix(mix(road*.55,iron*.9,lid),vec3(.006),gap); road=mix(road,t.rgb*.7,smoothstep(.42,.47,r)); smoothTar=mix(.9,smoothTar,smoothstep(.36,.47,r)); pool*=smoothstep(.36,.47,r); }
      float w=min(v,lanes-v)*3.3; c=floor(u/52.); vec2 e=vec2(u-(c+.35)*52.,w-.36); // and drains along the kerb
      if(abs(e.x)<.62&&abs(e.y)<.27&&h3(vec2(c,lanes+floor(v+.5)))>.35){ float bar=step(.42,fract(e.x*9.5))*step(abs(e.x),.55)*step(abs(e.y),.21); road=mix(vec3(.045,.042,.040),vec3(.003),bar); smoothTar=.6; pool=0.; } }
    float left=paintLeft(vW.xz,.30+.55*age); a=asphalt>.5?road:mix(road,base*(.62+.42*g),left); if(asphalt<.5) smoothTar=mix(smoothTar,.4,left); }
  else if(grass>.5){ a=grassAt(vW.xz)*mix(vec3(1.),vec3(1.15,1.05,.9),A.g); a=mix(a,earthAt(vW.xz)*vec3(.115,.088,.060),smoothstep(.58,.72,m)*.75); }
  else { vec4 w=texture2D(uWall,vW.xz*.25),z=texture2D(uWear,vW.xz*.0625+.4); float slab=max(step(.965,fract(vW.x*.55+vW.z*.38)),step(.965,fract(vW.z*.55-vW.x*.38))),tint=h3(floor(vec2(vW.x*.55+vW.z*.38,vW.z*.55-vW.x*.38)));
    a=base*(.50+.72*w.r)*(.86+.24*tint)*(.82+.32*patchy); a*=1.-.40*slab; a*=1.-.55*z.r*step(.45,tint); a*=1.-.42*z.g; a*=1.-.20*w.a; float gum=step(.86,texture2D(uSoil,vW.xz*.23).a); a*=1.-.22*gum; }
  a*=1.-.35*pool; a*=mix(vec3(1.),mix(vec3(.62,.60,.54),vec3(1.95,1.80,1.50),asphalt),dry*(1.-paint)); // a dry road is lighter than a wet one
  wet=clamp(wet*(.80+.45*smoothTar),0.,1.); diffuseColor.rgb=a*night(vW); }`;
const WALL = (kind, share, cool) => { // share: how many of the usual windows are lit, cool: how many of the cool white ones
   const [w, h, on, warm] = { glass: [.93, .82, .40, .45], brick: [.46, .60, .30, .78], stone: [.54, .60, .33, .68], shop: [.90, .70, .74, .72], office: [.94, .84, .50, .74], ...EAST_KINDS }[kind] || [1, 1, 0, 0], tall = kind === 'office' || kind === 'glass', bricks = kind === 'brick' || kind === 'works', shop = kind === 'shop'; return `{ vec2 g=vMapUv*16.,id=floor(g),f=fract(g); vec2 fw=fwidth(g); float blur=clamp(max(fw.x,fw.y)*1.3-.25,0.,1.); vec3 tone=diffuseColor.rgb,L=night(vW);
  float r=h3(id),r2=h3(id+37.),floorR=h3(vec2(floor(id.x/5.),id.y)),lit=step(1.-${(on * share).toFixed(3)}*mix(.35,1.55,floorR),r); vec2 e=abs(f-vec2(.5,${shop ? '.44' : '.50'})),half2=vec2(${(w / 2).toFixed(3)},${(h / 2).toFixed(3)}),aa=fw*.7+.004; float win=(1.-smoothstep(half2.x-aa.x,half2.x+aa.x,e.x))*(1.-smoothstep(half2.y-aa.y,half2.y+aa.y,e.y));
  // Which way the wall runs and how many metres one window bay is, from the picture itself.
  vec3 V=vW-cameraPosition; V/=max(length(V),1e-3); vec3 n=flatN(); if(dot(n,V)>0.)n=-n; vec3 px=dFdx(vW),py=dFdy(vW); vec2 ux=dFdx(g),uy=dFdy(g); float det=ux.x*uy.y-ux.y*uy.x,way=det<0.?-1.:1.; vec3 Tu=(px*uy.y-py*ux.y)*way; float lu=max(length(Tu),1e-9),cw=clamp(lu/max(abs(det),1e-9),.8,9.); Tu/=lu; float ch=clamp(length(py*ux.x-px*uy.x)/max(abs(det),1e-9),1.5,9.);
  float um=dot(vW,Tu); vec4 W=texture2D(uWall,vec2(um,vW.y)*.25); float grime=texture2D(uWall,vec2(um*.045+.3,vW.y*.028)).a;
  ${bricks ? `vec2 b=vec2(um/.225,vW.y/.078); b.x+=.5*step(.5,fract(b.y*.5)); vec2 bi=floor(b),bf=fract(b),bw=fwidth(b)+.001; float soft=clamp(max(bw.x,bw.y)*1.3-.25,0.,1.),br=h3(bi); vec2 jo=smoothstep(vec2(0.),bw+vec2(.055,.13),min(bf,1.-bf)); float mortar=1.-jo.x*jo.y;
    vec3 clay=mix(vec3(.098,.046,.034),vec3(.158,.084,.060),br)*(.72+.5*h3(bi+3.))*mix(1.,.42,step(.93,h3(bi+11.)))*(.75+.5*W.r); clay*=1.+.35*(1.-smoothstep(.0,.35,bf.y))*(1.-mortar)-.18; vec3 wall=mix(mix(clay,vec3(.108,.100,.092)*(.6+.6*W.r),mortar),vec3(.120,.066,.050),soft);`
  : kind === 'wood' ? `float bd=fract(vMapUv.y*16.*13.); vec3 wall=vec3(.165)*(1.-.55*smoothstep(.80,1.,bd)*(1.-blur))*(.86+.18*bd)*(.78+.34*texture2D(uWall,vec2(vW.y*.9,um*.08)).r); wall=mix(wall,vec3(.095,.080,.066),smoothstep(.72,.95,W.a)*step(.45,texture2D(uWall,vec2(um*.5,vW.y*2.)).b)*.55);`
  : tall ? 'vec3 wall=vec3(.030,.034,.044)*(.8+.4*W.r);' : `vec3 wall=vec3(.118,.110,.110)*(.46+.92*W.r); vec2 pj=abs(f-.5); wall*=1.-.38*max(smoothstep(.485,.497,pj.x),smoothstep(.485,.497,pj.y))*(1.-blur);`}
  wall*=tone*1.2*(.82+.36*fb(vW.xz*.06+vW.y*.09)); wall*=1.-.42*W.g*(1.-blur)*${tall ? '.3' : '1.'}; wall*=1.-.34*grime; wall*=mix(.58,1.,smoothstep(-.2,1.5,vW.y-W.r*.6)); wall*=1.-.35*smoothstep(.93,.99,f.y)*(1.-blur);
  ${tall || shop ? '' : `{ float sx=1.-smoothstep(half2.x+.03,half2.x+.045,e.x),low=f.y-(.5-half2.y); float sill=sx*smoothstep(-.058,-.050,low)*(1.-smoothstep(-.012,-.004,low)),head=sx*smoothstep(.0,.008,f.y-.5-half2.y)*(1.-smoothstep(.055,.065,f.y-.5-half2.y)); wall=mix(wall,vec3(.150,.140,.130)*(.6+.6*W.r)*tone,max(sill,head*.8)*(1.-blur)); wall*=1.-.45*sx*smoothstep(-.11,-.062,low)*(1.-smoothstep(-.062,-.056,low))*(1.-blur); wall*=1.-.40*W.g*sx*(1.-smoothstep(-.42,-.06,low))*0.; }`}
  vec3 c=wall*(L*1.25+vec3(.05,.028,.016));
  vec3 lamp=mix(vec3(.62,.80,1.),mix(vec3(1.,.72,.40),vec3(1.,.86,.62),r2),step(${((1 - warm) * (.15 + .85 * cool)).toFixed(4)},h3(vec2(id.y,floor(id.x/7.))+5.))); float up=clamp((f.y-.5)/max(half2.y,.01)*.5+.5,0.,1.),blind=step(1.-up,h3(id+11.)*.55);
  // A room behind every window: follow the look through the glass to the first wall, floor or ceiling of a box one bay wide.
  vec3 D=vec3(dot(V,Tu)/cw,V.y/ch,max(-dot(V,n),.03)/cw); D.xy+=vec2(D.x<0.?-1e-4:1e-4,D.y<0.?-1e-4:1e-4); float deep=${shop ? '1.7' : '1.05'},tx=((D.x>0.?1.:0.)-f.x)/D.x,ty=((D.y>0.?.98:.02)-f.y)/D.y,tz=deep/D.z,t=min(tz,min(tx,ty)); vec3 H=vec3(f+D.xy*t,D.z*t); float back=step(tz,t+1e-4),flatw=step(ty,t+1e-4)*(1.-back);
  vec2 q=mix(vec2(H.z*1.3,H.y),H.xy,back); float hue=h3(id+71.); vec3 room=mix(vec3(.62,.58,.52),mix(vec3(.50,.56,.60),vec3(.66,.50,.40),step(.5,hue)),.6)*(.62+.38*back); float inside0=0.;
  ${shop ? `if(h3(vec2(floor(id.x/3.),id.y+9.))<.45){ float rows=q.y*5.2,sh=fract(rows); vec2 it=vec2(floor(q.x*13.),floor(rows)+id.x*5.); float thing=step(.12,sh)*step(sh,.30+.55*h3(it))*step(.10,q.y)*step(q.y,.80)*step(.22,h3(it+3.)); room=mix(room,mix(vec3(.34,.17,.12),mix(vec3(.16,.24,.29),vec3(.46,.40,.27),step(.5,h3(it+8.))),h3(it+5.))*.8,thing*.8); room*=1.-.55*step(sh,.10)*step(q.y,.82); } else { // a counter, wood on the wall, pictures and hanging lamps
    room=mix(room,vec3(.30,.19,.11)*(.7+.5*step(.5,fract(q.x*14.))),step(q.y,.42)*back); room=mix(room,vec3(.10,.09,.08),step(q.y,.24)*step(.2,h3(id+3.))*back); float art=step(abs(fract(q.x*3.)-.5),.30)*step(abs(q.y-.62),.085); room=mix(room,vec3(.14,.17,.16)+.3*h3(vec2(floor(q.x*3.),id.x)),art*back); vec2 pd=vec2(fract(f.x*4.)-.5,(f.y-.70)*3.); inside0=(1.-smoothstep(.05,.11,length(pd)))*2.2; }`
  : `{ vec2 it=vec2(floor(q.x*3.),id.x*3.+id.y*7.); float cab=step(q.y,.26+.42*h3(it))*step(.35,h3(it+2.)); room=mix(room,vec3(.16,.12,.09)*(1.+hue),cab*.85); float art=step(abs(fract(q.x*2.)-.5),.20)*step(abs(q.y-.62),.10)*step(.55,h3(it+6.)); room=mix(room,vec3(.30,.34,.30)*(.5+h3(it+4.)),art*.8*(1.-cab)); }`}
  float roof=flatw*step(0.,D.y); room=mix(room,vec3(.80),roof); room=mix(room,vec3(.20,.15,.11),flatw*(1.-roof)); float tube=roof*step(abs(H.x-.5),.16)*step(abs(fract(H.z*${shop ? '1.6' : '1.2'})-.5),.30);
  vec3 inside=lamp*(room*(1.25-.45*clamp(H.z/deep,0.,1.))*(.55+.75*r2)+tube*2.4+inside0); inside=mix(inside,lamp*(.50+.10*sin(f.x*70.))*(.6+.6*r2),blind*${shop ? '0.' : '.80'}); inside*=1.-.75*max(step(abs(f.x-.5),${shop ? '.012' : '.018'}),step(abs(up-${shop ? '.76' : '.62'}),.012));
  R3
  float fr=.05+.6*pow(clamp(1.-abs(dot(V,n)),0.,1.),4.); vec3 sky2=min(max(textureCube(uSky,R,1.5).rgb,0.),6.); vec3 dark=vec3(.006,.009,.015)+room*L*.05+sky2*(fr+${tall ? '.16' : '.05'}); vec2 in2=half2-e; float set=${tall ? '1.' : 'smoothstep(-.005,.075,in2.y+(f.y<.5?.08:0.))*smoothstep(-.005,.04,in2.x)'}; // the pane sits back in the wall, so its edges are in shade
  vec3 pane=mix(dark,inside*${shop ? '1.05' : tall ? '1.0' : '.95'}+sky2*fr*.5,lit)*mix(.35,1.,set); vec3 avg=mix(c,mix(dark,lamp*.50,${(on * share * .95).toFixed(3)}*mix(.35,1.55,floorR)),${(w * h).toFixed(3)}); diffuseColor.rgb=mix(mix(c,pane,win),avg,blur); }`.replace('R3', 'vec3 R=reflect(V,n);').replace(/wall\*=1\.-\.40\*W\.g\*sx\*[^;]*;/, ''); };
const GARAGE = `{ vec2 g=vMapUv*16.,f=fract(g),id=floor(g); float blur=clamp(max(fwidth(g).x,fwidth(g).y)*1.3-.2,0.,1.); vec3 L=night(vW),slab=vec3(.13,.125,.13)*diffuseColor.rgb*(.8+.4*fb(vW.xz*.1+vW.y*.2))*L; float open=step(.30,f.y)*step(f.y,.93)*step(.04,f.x),on=step(.25,h3(id)); vec3 deep=mix(vec3(.012,.012,.016),vec3(.42,.47,.40)*(.25+.75*f.y),on*.8)+vec3(1.,1.05,.9)*on*step(.84,f.y)*step(abs(f.x-.5),.22)*.9; diffuseColor.rgb=mix(mix(slab,deep,open),mix(slab,vec3(.17,.19,.165),.5),blur); }`;
const HASH = damp => `#define DAMP ${damp.toFixed(2)}\n` + 'float h3(vec2 p){ p=fract(p*vec2(.1031,.1030)+.137); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.31); }\n';

export async function buildHouston(scene, renderer, city, say = async () => {}, time = 'night') {
  const LOOK = TIMES[time] || TIMES.night, CITY = FIELD + LOOK.lit + '\n', damp = HASH(LOOK.wet);
  const { nearest } = city, data = { ...downtown, buildings: buildings(downtown) }, [bx0, bz0, bx1, bz1] = data.box, byEnds = new Map(city.roads.map(r => [r.a.join() + ';' + r.b.join(), r])), east = city.roads.slice(-city.eastRoads), crossings = city.crossings.filter(c => c.p[0] <= bx1),
    roads = data.roads.map(([a, b], i) => ({ r: byEnds.get(a.join() + ';' + b.join()), i })).filter(q => q.r && !(dive((q.r.a[0] + q.r.b[0]) / 2, (q.r.a[1] + q.r.b[1]) / 2)?.deep > 0 && /^Navigation/.test(q.r.name))).map(q => ({ ...q.r, i: q.i })),
    FX = bx0 - 220, FZ = bz0 - 220, FW = Math.max(bx1 - bx0, bz1 - bz0) + 440, FP = 2048, px = FP / FW;
  const K = createLight(scene, renderer, { id: 'houston', seed: 279, sky: LOOK.sky, clouds: LOOK.clouds, post: LOOK.post, minLight: .04, ...LOOK.light, lampReach: 5200,
    eye: [-470, 5, -30], leave: o => o.name === 'east' || /^houston-c-/.test(o.isBatchedMesh ? o.name : ''), bake: { at: [0, 0, 0], half: [900, 200], depth: 2400, size: [64, 64] } });
  const { rnd, dress, WET, U } = K, rgbOf = new Map(), rgb = c => rgbOf.get(c) || rgbOf.set(c, new T.Color(c).toArray()).get(c);
  U.uField = { value: null }; U.uField2 = { value: null }; U.uMap2 = { value: new T.Vector4(...EAST_MAP) }; U.uHead = { value: new T.Vector4(0, 0, 0, 1) }; U.uBeam = { value: new T.Vector3(1, 1, 1) }; U.uMap = { value: new T.Vector4(FX, FZ, FW, FW) };
  const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
  const texture = ctx => { const t = new T.CanvasTexture(ctx.canvas); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

  // ---- light map, halos, light cones
  const lamps = paper(FP, FP); let glows = [], cones = []; const lit = []; lamps.fillStyle = '#000'; lamps.fillRect(0, 0, FP, FP); lamps.globalCompositeOperation = 'lighter';
  const pool = (x, z, r = 24, warm = true, power = .68) => { if (quiet) return; const u = (x - FX) * px, v = (z - FZ) * px, R = r * px, g = lamps.createRadialGradient(u, v, 0, u, v, R), c = warm ? '255,138,52' : '150,190,255'; g.addColorStop(0, `rgba(${c},${power})`); g.addColorStop(.32, `rgba(${c},${power * .52})`); g.addColorStop(.7, `rgba(${c},${power * .13})`); g.addColorStop(1, `rgba(${c},0)`); lamps.fillStyle = g; lamps.fillRect(u - R, v - R, R * 2, R * 2); };
  const glow = (x, z, y, c, s = 4) => quiet || glows.push([x, y, z, ...rgb(c), s]);

  // ---- triangles are collected by material, then cut into tiles
  const batches = new Map(), add = (k, mat) => batches.set(k, { mat, p: [], uv: [], c: [], idx: [] }); let into = batches, quiet = false; // into: where triangles go. quiet: throw them away
  const side = T.DoubleSide, plain = (key, c, o = {}, p = {}) => dress(key, new T.MeshBasicMaterial({ vertexColors: true, side, ...p }), { sun: 0, fHead: damp + CITY + (o.head || ''), c, ...o });
  // Plain things: concrete with its pits and rain streaks on walls, shingles on anything that slopes like a roof.
  const SOLID = `{ float m=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),e=smoothstep(.55,.95,m); vec3 n=flatN(); float ny=abs(n.y),side=1.-smoothstep(.3,.6,ny); vec2 q=ny>.6?vW.xz:vec2(dot(vW.xz,vec2(n.z,-n.x)),vW.y); vec4 w=texture2D(uWall,q*.25); float age=(.60+.72*w.r)*(1.-.40*w.g*side)*(1.-.22*w.a);
    if(ny>.30&&ny<.975){ vec2 d=vec2(dot(vW.xz,vec2(n.z,-n.x))/max(length(n.xz),.05),vW.y/max(length(n.xz),.05)); vec2 s=vec2(d.x/.30,d.y/.15); s.x+=.5*step(.5,fract(s.y*.5)); vec2 b=fwidth(s); float fade=1.-clamp(max(b.x,b.y)*1.4-.3,0.,1.),f1=fract(s.y); age*=mix(1.,(.72+.55*h3(floor(s)))*(1.-.55*smoothstep(.78,.98,f1))*(1.-.4*step(.95,fract(s.x))),fade); }
    diffuseColor.rgb*=mix(night(vW)*(.62+.38*ny)*(.8+.4*fb(vW.xz*.13+vW.y*.17))*age,vec3(1.15),e); }`;
  add('solid', plain('solid', SOLID)); add('trim', batches.get('solid').mat); // trim: relief on walls and tree trunks, the same paint but only drawn close by
  const STREET_SHINE = { vHead: 'varying vec2 vLane;\n', v: 'vLane=uv;', head: WET + 'varying vec2 vLane; float wet,pool;', f: 'if(wet>.02){ vec2 r=(texture2D(uN,vW.xz*.62+uT*.003).ba-.5)*.06*(1.-pool)+(texture2D(uN,vW.xz*.21+uT*.011).rg-.5)*.010+tarmacLean.xz*.10*(1.-pool); gl_FragColor.rgb=mix(gl_FragColor.rgb,shine(vW,r,mix(2.8,.6,pool)),clamp(fresnel(vW)*1.25,0.,.92)*wet); }' }; add('street', plain('street', STREET, STREET_SHINE));
  // Round the underpass the flat ground is cut away where the ramp goes down.
  const DIVE = underpass.line, cutMat = plain('cut', `{ if(vW.x>${(DIVE[0][0] + .2).toFixed(1)}&&vW.x<${(DIVE.at(-1)[0] - .4).toFixed(1)}){ float best=1e9,along=0.; ${DIVE.slice(1).map((b, i) => { const a = DIVE[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), from = DIVE.slice(1, i + 1).reduce((t, q, k) => t + Math.hypot(q[0] - DIVE[k][0], q[1] - DIVE[k][1]), 0); return `{ vec2 o=vW.xz-vec2(${a.map(x => x.toFixed(2))}),d=vec2(${((b[0] - a[0]) / L).toFixed(5)},${((b[1] - a[1]) / L).toFixed(5)}); float u=clamp(dot(o,d),0.,${L.toFixed(2)}),r=length(o-d*u); if(r<best){ best=r; along=${from.toFixed(2)}+u; } }`; }).join(' ')}
    if(best<${underpass.half.toFixed(2)}&&(along<${underpass.deck[0].toFixed(2)}||along>${underpass.deck[1].toFixed(2)})) discard; } }` + STREET, STREET_SHINE);
  const white = paper(4, 4); white.fillStyle = '#fff'; white.fillRect(0, 0, 4, 4); const blank = texture(white); for (const k of ['glass', 'brick', 'stone', 'shop', 'office', ...Object.keys(EAST_KINDS)]) add(k, plain(k, WALL(k, LOOK.windows, LOOK.warm), {}, { map: blank })); add('garage', plain('garage', GARAGE, {}, { map: blank }));
  // Textured pieces of the shop keep their own pictures and take the street's light.
  const basic = map => new T.MeshBasicMaterial({ map, vertexColors: true, side }); commerceMaterials({ canvas: paper, texture, basic, add }); shopMaterials({ canvas: paper, texture, basic, add });
  for (const k of ['masonry', 'links', 'stall']) dress('c-' + k, batches.get(k).mat, { sun: 0, fHead: CITY, c: 'diffuseColor.rgb*=night(vW);' }); for (const k of ['dealerSign', 'partsSign', 'showroomGlass', 'partsGlass']) dress('c-' + k, batches.get(k).mat, { sun: 0, c: `diffuseColor.rgb*=${/Glass/.test(k) ? '.85' : '1.25'};` });
  dress('c-logo', batches.get('gusLogo').mat, { sun: 0, c: 'diffuseColor.rgb*=1.1;' });
  function quad(k, a, b, c, d, color, w = 1, h = 1, u = 0, v = 0) { if (quiet) return; const m = into.get(k), i = m.p.length / 3, cc = rgb(color); m.p.push(...a, ...b, ...c, ...d); m.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); m.c.push(...cc, ...cc, ...cc, ...cc); m.uv.push(u, v, u + w, v, u + w, v + h, u, v + h); }
  function fill(p, y, color, k = 'street') { if (quiet) return; const pts = p.map(([x, z]) => new T.Vector2(x, z)), m = into.get(k), base = m.p.length / 3; for (const a of pts) { m.p.push(a.x, y, a.y); m.c.push(...rgb(color)); m.uv.push(0, 0); } for (const f of T.ShapeUtils.triangulateShape(pts, [])) m.idx.push(f[0] + base, f[1] + base, f[2] + base); }
  function strip(a, b, w, y, c, offset = 0, k = 'street', ext = 0, lanes = 0) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < .001) return; const pt = (p, o, s) => [p[0] + (dx * s - dz * o) / l, y, p[1] + (dz * s + dx * o) / l]; quad(k, pt(a, offset - w / 2, -ext), pt(b, offset - w / 2, ext), pt(b, offset + w / 2, ext), pt(a, offset + w / 2, -ext), c, ...(lanes ? [l, lanes, lanes * 1000, 10] : [])); }
  function wall(a, b, lo, hi, c, k = 'solid', w = 1, h = 1, u = 0, v = 0) { quad(k, [a[0], lo, a[1]], [b[0], lo, b[1]], [b[0], hi, b[1]], [a[0], hi, a[1]], c, w, h, u, v); }
  function box(x, z, y, w, d, h, c, ang = 0, k = 'solid') { const ux = Math.cos(ang) * w / 2, uz = Math.sin(ang) * w / 2, vx = -Math.sin(ang) * d / 2, vz = Math.cos(ang) * d / 2, p = [[x + ux + vx, z + uz + vz], [x - ux + vx, z - uz + vz], [x - ux - vx, z - uz - vz], [x + ux - vx, z + uz - vz]]; for (let i = 0; i < 4; i++) wall(p[i], p[(i + 1) % 4], y, y + h, c, k); quad(k, ...p.map(([a, b]) => [a, y + h, b]), c); if (y > 1) quad(k, ...p.map(([a, b]) => [a, y, b]), c); }
  const signs = paper(2048, 2048), slots = new Map();
  function sign(a, b, y, h, str, bg = '#006659', fg = '#ffffff') { const id = str + bg; if (!slots.has(id)) { const i = slots.size, x = i % 4 * 512, z = Math.floor(i / 4) * 64; signs.fillStyle = bg; signs.fillRect(x, z, 512, 64); signs.strokeStyle = fg; signs.lineWidth = 1.8; signs.strokeRect(x + 4, z + 4, 504, 56); signs.fillStyle = fg; signs.font = 'bold 45px Arial'; signs.textAlign = 'center'; signs.fillText(str, x + 256, z + 48, 478); slots.set(id, [x, z]); }
    const [x, z] = slots.get(id); for (const [p, q] of [[a, b], [b, a]]) wall(p, q, y, y + h, 0xffffff, 'sign', 508 / 2048, 60 / 2048, (x + 2) / 2048, 1 - (z + 62) / 2048); } // one face per side, so it reads from both
  add('sign', dress('sign', new T.MeshBasicMaterial({ map: texture(signs), vertexColors: true, side: T.FrontSide }), { sun: 0, c: 'diffuseColor.rgb*=.85;' }));
  const api = { box, wall, quad, strip, sign, glow, pool, fill }, len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

  // Street furniture: lit by the lamps like the walls, and a little brighter on the side that faces the nearest light.
  const PROP = '{ vec3 n=flatN(); vec3 L=night(vW); vec2 e=vec2(2.5,0.); vec2 g=vec2(dot(field(vW.xz+e)-field(vW.xz-e),vec3(1.)),dot(field(vW.xz+e.yx)-field(vW.xz-e.yx),vec3(1.))); float side=dot(n.xz,g/max(length(g),.04)); float glow=step(2.9,diffuseColor.r+diffuseColor.g+diffuseColor.b); diffuseColor.rgb*=mix(L*(.66+.40*max(n.y,0.)+.42*side)*(.85+.3*fb(vW.xz*.7+vW.y)),vec3(1.5,1.2,.8),glow); }';
  const life = streetLife(K, city, plain('prop', PROP)); K.view.extras.push(life.P);
  const spaces = []; await say('Paving the streets', .15);
  const CUT = [676, -24, 899, 82], ground = (x0, z0, x1, z1, c) => quad('street', [x0, -.3, z0], [x1, -.3, z0], [x1, -.3, z1], [x0, -.3, z1], c), W0 = 0x4b5061, G0 = 0x46563e; // concrete downtown, grass out east. The square round the underpass is cut out of it
  ground(-1700, -1700, CUT[0], 1700, W0); ground(CUT[0], -1700, 860, CUT[1], W0); ground(CUT[0], CUT[3], 860, 1700, W0); ground(CUT[0], CUT[1], CUT[2], CUT[3], W0); ground(860, -1700, 3600, CUT[1], G0); ground(CUT[2], CUT[1], 3600, CUT[3], G0); ground(860, CUT[3], 3600, 1700, G0);
  for (const p of data.parks) fill(p, -.16, 0x2c5a30); for (const p of data.lots) fill(p, -.22, 0x47474f); for (const p of data.water) fill(p, -.12, 0x0a1014);
  for (const p of data.rail) for (let i = 1; i < p.length; i++) for (const s of [-.73, .73]) strip(p[i - 1], p[i], .115, .026, 0x8793a1, s);
  // A kerb: its face to the road, a worn top, and a step down to the pavement.
  const kerb = (P, from, to, s, w, c, y = .075) => { const at = (u, l, h) => { const p = P(u, s * l); return [p[0], h, p[1]]; }, q = (l0, y0, l1, y1, c) => s > 0 ? quad('street', at(from, l0, y0), at(to, l0, y0), at(to, l1, y1), at(from, l1, y1), c) : quad('street', at(from, l1, y1), at(to, l1, y1), at(to, l0, y0), at(from, l0, y0), c); q(w / 2 - .02, -.02, w / 2 + .02, y, 0x6a665e); q(w / 2 + .02, y, w / 2 + .24, y, c); q(w / 2 + .24, y, w / 2 + .27, -.06, 0x74706a); };
  const local = r => (s, l = 0) => [r.a[0] + r.dx * s - r.dz * l, r.a[1] + r.dz * s + r.dx * l], many = p => city.junctions.get(p.join()).list.length > 2;
  for (const r of roads) {
    const { a, b, w, len: L, lanes, one, dx, dz } = r, P = local(r), from = many(a) ? 10 : 0, to = L - (many(b) ? 10 : 0); strip(a, b, w + 5.4, -.057, 0x81818c, 0, 'street', 2.1); strip(a, b, w, 0, 0x33343c, 0, 'street', .55, Math.max(1, Math.round(w / 3.3)));
    if (to > from) { for (const s of [-1, 1]) { strip(P(from), P(to), .13, .03, 0xc9c4b4, s * (w / 2 - .29)); kerb(P, from, to, s, w, 0x9b978f); } for (let j = 1; j < lanes; j++) { const o = w * (j / lanes - .5); if (!one && j === Math.floor(lanes / 2)) for (const f of [-.13, .13]) strip(P(from), P(to), .11, .03, 0xe8a83a, o + f); else for (let s = from + 1; s < to; s += 9) strip(P(s), P(Math.min(s + 3, to)), .14, .03, 0xc6c9c7, o); } }
    if (L < 21) continue; const n = Math.max(1, Math.round(L / 34)), ang = Math.atan2(dz, dx);
    for (let j = 0; j < n; j++) { const s = L * (j + .5) / n, q = (j + r.i) % 2 ? 1 : -1, at = P(s, q * (w / 2 + .87)), head = P(s, q * (w / 2 - 1.2)); if (clearFrontage(...at) || nearest(...at).dist < w * .41) continue;
      box(...at, 0, .14, .14, 8.1, 0x667084); city.props.push([at[0], at[1], .2]); box(...P(s, q * (w / 2 - .1)), 7.96, .16, 2.25, .14, 0x8490a1, ang); box(...head, 7.83, 1.18, .48, .19, 0xfff0cf, ang); pool(...head, 25, true, .9); glow(...head, 7.8, 0xffa246, 9); cones.push(head); life.lampPost(at, head); lit.push(new T.Vector3(head[0], 7.7, head[1])); }
  }
  // Bayou bridges: parapets along the deck, piers at the banks.
  const boxOf = data.water.map(w => w.reduce(([a, b, c, d], [x, z]) => [Math.min(a, x), Math.min(b, z), Math.max(c, x), Math.max(d, z)], [1e9, 1e9, -1e9, -1e9])), within = (w, x, z) => { let o = false; for (let i = 0, j = w.length - 1; i < w.length; j = i++) { const p = w[i], q = w[j]; if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) o = !o; } return o; };
  const wet = (x, z) => data.water.some((w, k) => { const [a, b, c, d] = boxOf[k]; return x >= a && x <= c && z >= b && z <= d && within(w, x, z); });
  for (const r of roads) { const P = local(r), L = r.len, ang = Math.atan2(r.dz, r.dx), spans = []; for (let s = 0; s <= L; s++) if (wet(...P(s))) { const t = spans.at(-1); if (t && s - t[1] < 9) t[1] = s; else spans.push([s, s]); }
    for (const [s0, s1] of spans) { const a = Math.max(0, s0 - 4), b = Math.min(L, s1 + 4), blocked = m => { const n = nearest(...m); return n.r !== r && n.dist < n.r.w / 2 + 2.5; }; for (const q of [-1, 1]) { const o = q * (r.w / 2 + 2.75); for (let s = a; s < b - .01; s += 4) { const e = Math.min(b, s + 4), m = P((s + e) / 2, o); if (blocked(m)) continue; box(...m, -.3, e - s + .02, .56, .55, 0x34323f, ang); box(...m, .25, e - s + .02, .4, .72, 0x7b7784, ang); box(...m, .97, e - s + .02, .5, .11, 0xb3ada0, ang); } for (const s of [a, b]) { const m = P(s, o); if (!wet(...P(s)) && !blocked(m)) box(...m, -.3, 1.3, 1.3, 1.75, 0x8f8a93, ang); } } } }
  for (const pts of data.lots) { if (pts.length < 4) continue; const mid = pts.slice(1).reduce(([a, b], [x, z]) => [a + x / (pts.length - 1), b + z / (pts.length - 1)], [0, 0]); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = len(a, b); if (L < 23) continue; const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, s = Math.sign((mid[1] - a[1]) * dx - (mid[0] - a[0]) * dz); for (let j = 6; j < L - 5; j += 2.8) { const Q = d => [a[0] + dx * j - s * dz * d, a[1] + dz * j + s * dx * d]; if (nearest(...Q(5)).edge > 1) spaces.push([...Q(.7), dx, dz, s]), strip(Q(.7), Q(5.65), .105, -.19, 0xb2ab94); } } }

  await say('Hanging the signals', .28);
  const done = [], crossing = ({ p, list, light }, sign) => {
    if (dive(...p)) return; // the deck over Navigation: railway gates, no traffic lights
    if (done.some(q => len(q, p) < 14)) return; done.push(p); const r = list.reduce((a, b) => a.len > b.len ? a : b), P = (u, v) => [p[0] + u * r.dx - v * r.dz, p[1] + u * r.dz + v * r.dx], ang = Math.atan2(r.dz, r.dx), s = r.w / 2 + 1.35; pool(...p, 22, false, .30);
    for (const e of list) { const t = e.a === p ? 1 : -1; if (e.len < 15 || (e.one && e.w < 5)) continue; const Q = (u, v) => [p[0] + u * e.dx * t - v * e.dz * t, p[1] + u * e.dz * t + v * e.dx * t]; for (let j = -e.w / 2 + .55; j < e.w / 2; j += 1.15) strip(Q(8.35, j), Q(10.6, j), .54, .05, 0xccccbd); strip(Q(11.6, -e.w / 2 + .35), Q(11.6, e.w / 2 - .35), .32, .05, 0xc6c3b4); }
    if (!light) return; for (const t of [-1, 1]) {
      const pole = P(t * 9, t * s); box(...pole, 0, .21, .21, 6.75, 0x454658); city.props.push([pole[0], pole[1], .25]); box(...P(t * 9, t * (s - 5)), 6.42, .17, 10, .18, 0x616478, ang);
      for (const d of [-2.4, 2.4]) { const m = P(t * 9, d), color = Math.abs(r.dx) > .71 ? 0x46ffb1 : 0xff4430, l = P(t * 9, d + (color === 0x46ffb1 ? .41 : -.41)); box(...m, 5.72, .5, 1.32, .59, 0xb8742a, ang); box(...m, 5.77, .56, 1.24, .48, 0x131a26, ang); box(...l, 5.88, .59, .24, .24, color, ang); glow(...l, 6, color, 2.8); life.signal(m, ang); }
      const other = list.find(e => e.name !== r.name), short = n => n.replace(' Street', ' St').replace(' Avenue', ' Ave').replace(' Boulevard', ' Blvd'); if (!other) continue; const here = (a, b) => [pole[0] + a * r.dx - b * r.dz, pole[1] + a * r.dz + b * r.dx];
      sign(here(t * .12, -t * .17), here(-t * 3.7, -t * .17), 4.06, .61, short(r.name), '#006657'); sign(here(-t * .17, -t * 3.7), here(-t * .17, t * .12), 3.4, .61, short(other.name), '#006657'); sign(P(t * 8.77, t * Math.max(s - 5.6, 2.98)), P(t * 8.77, t * (s - .4)), 5.59, .8, short(other.name)); }
  }; for (const c of crossings) crossing(c, sign);
  // Where the built map ends: orange and white barriers.
  for (const [ax, az, bx, bz] of [[bx0, bz0, bx1, bz0], [bx1, bz0, bx1, bz1], [bx1, bz1, bx0, bz1], [bx0, bz1, bx0, bz0]]) { const L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax), n = Math.ceil(L / 20), ux = (bx - ax) / L, uz = (bz - az) / L; for (let i = 0; i < n; i++) { const c = [ax + ux * (i + .5) * L / n - uz * 1.2, az + uz * (i + .5) * L / n + ux * 1.2], w = L / n - .3; if (c[0] > bx1 - 3 && c[1] > -500 && c[1] < 215) continue; box(...c, 0, w, .6, .9, 0xd85a14, ang); box(...c, .6, w, .62, .12, 0xd8d0c0, ang); } }
  for (const [pts, w, y] of data.freeways) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = len(a, b); strip(a, b, w, y, 0x364053, 0, 'solid', .4); strip(a, b, w, y - 1.18, 0x5c5b58, 0, 'solid', .45); for (const s of [-1, 1]) { const Q = ([x, z]) => [x - s * w * (b[1] - a[1]) / (2 * L), z + s * w * (b[0] - a[0]) / (2 * L)]; wall(Q(a), Q(b), y - 1.18, y + .88, 0x8d8b84); wall(Q(a), Q(b), y + .44, y + .55, 0x7888a0); } const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, U = (u, o) => [a[0] + dx * u - dz * o, a[1] + dz * u + dx * o], beams = Math.max(2, Math.round(w / 2.5)); // underneath: concrete beams along it, a crossbeam on round columns every 32 m
    for (let k = 0; k < beams; k++) { const o = (k + .5) / beams * w - w / 2; strip(a, b, .62, y - 2, 0x77756f, o, 'solid'); for (const e of [-.31, .31]) wall(U(0, o + e), U(L, o + e), y - 2, y - 1.18, 0x8a8881); }
    for (let at = 15; at < L; at += 32) { const cols = w > 14 ? [-.4, 0, .4] : [-.3, .3], clear = j => j > 1 && j < L - 1 && cols.every(q => nearest(...U(j, q * w)).edge > 1.7), j = [0, 4, -4, 8, -8, 12, -12].map(o => at + o).find(clear); if (j === undefined) { box(...U(at, 0), y - 2.16, .5, .5, .15, 0xffe9c0); glow(...U(at, 0), y - 2.3, 0xffcf90, 4); pool(...U(at, 0), 17, true, .5); continue; } box(...U(j, 0), y - 3, 1.25, w - .4, 1.02, 0x94928a, Math.atan2(dz, dx)); for (const q of cols) { const c = U(j, q * w); city.props.push([...c, .62]); for (let n = 0; n < 8; n++) { const r = t => [c[0] + .6 * Math.cos(t * Math.PI / 4), c[1] + .6 * Math.sin(t * Math.PI / 4)]; wall(r(n), r(n + 1), -.2, y - 2.95, n % 2 ? 0xa5a39b : 0x9a9890); } } if (at % 64 < 32) glow(...U(j, 0), y + 7, 0xffa246, 6); } }

  await say('Lighting the windows', .42);
  const hidden = createHidden(); // which blocks stand in front of which
  let bi = 0; const inside = (p, x, z) => within(p, x, z);
  for (const [pts, height, kind, name] of data.buildings) {
    if (kind === 'custom') continue; quiet = city.own.taken.has(pts) || OLD.includes(downtown.buildings.findIndex(b => b[0] === pts)); const park = kind === '129025430', shell = kind === '261098257', grb = kind === '44129959', union = kind === '44129794', h = park ? 26 : shell ? 19 : height, k = park || union ? 'brick' : shell ? 'garage' : grb || kind === '44130644' ? 'glass' : kind === '25312761' ? 'stone' : kind;
    if (!quiet && !shell) hidden.block(pts, h);
    if (!shell) fill(pts, h, grb ? 0x2e3242 : [0x373749, 0x3e3a44, 0x33394a][bi % 3], 'solid'); const cx = pts.reduce((t, q) => t + q[0], 0) / pts.length, cz = pts.reduce((t, q) => t + q[1], 0) / pts.length; if (!shell && !park && !grb && h > 12 && bi % 3 === 0 && inside(pts, cx, cz)) box(cx, cz, h, 4 + bi % 5, 3 + bi % 4, 1.6 + bi % 3 * .7, 0x4b4a57);
    if (grb) for (let u = -260; u < 260; u += 26) for (let v = -260; v < 260; v += 30) { const x = cx + Math.cos(.601) * u + Math.sin(.601) * v, z = cz + Math.sin(.601) * u - Math.cos(.601) * v; if (inside(pts, x, z) && inside(pts, x + 8, z + 8) && inside(pts, x - 8, z - 8)) box(x, z, h, 5, 14, 1.1, 0x7fb6dc, .601); }
    bi++; const tone = [0xf4e2d8, 0xc6d4ee, 0xffeadb, 0xc4c6d2][Math.floor(rnd() * 4)];
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = len(a, b), w = Math.max(1, Math.round(L / (k === 'glass' ? 2.9 : 3.9))) / 16, u = Math.floor(rnd() * 64) / 16, v = Math.floor(rnd() * 64) / 16, shop = h > 7 && L > 9 && k !== 'garage' && !park && !union, base = shop ? 4.55 : -.25;
      if (shop) { wall(a, b, -.25, base, 0xd8ccd0, 'shop', w, 1 / 16, u, v); if (rnd() < .5) { const n = nearest((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (n.edge < 16) pool((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 11, rnd() < .7, .34); } } if (park) { wall(a, b, base, 5.5, 0xa89c88); wall(a, b, 5.5, h, 0xd8ccc4, 'masonry', L / 5, 7); wall(a, b, 17, 17.7, 0xa89c88); } else wall(a, b, base, h, h > 100 ? 0xffffff : tone, h > 100 ? 'office' : k, w, Math.max(1, Math.round((h - base) / 3.8)) / 16, u, v);
      if (L > 5 && !quiet) { // relief: a plinth, a belt over the shops, piers between them and a cornice, and what hangs on the wall
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ox = (b[1] - a[1]) / L, oz = -(b[0] - a[0]) / L, way = inside(pts, mx + ox * .4, mz + oz * .4) ? -1 : 1, nx = ox * way, nz = oz * way, edge = nearest(mx, mz).edge, cells = Math.round(w * 16), rows = Math.max(1, Math.round((h - base) / 3.8));
        if (edge < 16 && h < 100) { const T1 = park ? 0xa89c88 : k === 'brick' ? 0x8a7a6a : k === 'glass' ? 0x4a4e58 : 0x7c7672, band = (y0, o0, y1, o1, c) => quad('trim', [a[0] + nx * o0, y0, a[1] + nz * o0], [b[0] + nx * o0, y0, b[1] + nz * o0], [b[0] + nx * o1, y1, b[1] + nz * o1], [a[0] + nx * o1, y1, a[1] + nz * o1], c);
          if (k !== 'glass') { band(h - .55, .02, h - .12, .34, 0x4c4844); band(h - .12, .34, h + .1, .38, T1); band(h + .1, .38, h + .1, -.02, T1); }
          if (shop) { band(base - .1, .02, base - .02, .16, 0x3c3a38); band(base - .02, .16, base + .24, .16, T1); band(base + .24, .16, base + .24, 0, T1); if (edge < 9) for (let i = 0; i <= cells; i += 2) { const s = Math.min(L - .2, Math.max(.2, i * L / cells)), c = [a[0] + (b[0] - a[0]) / L * s + nx * .07, a[1] + (b[1] - a[1]) / L * s + nz * .07]; box(...c, -.25, .38, .14, base + .15, T1, Math.atan2(b[1] - a[1], b[0] - a[0]), 'trim'); } }
          else { band(-.25, .08, .5, .08, 0x5c5854); band(.5, .08, .56, 0, 0x7a766e); } }
        life.facade({ a, b, L, nx, nz, base, h, rows, n: cells, brick: k === 'brick' && !park, shop, edge }); }
      if (L > 5) { wall(a, b, h, h + .52, park ? 0xa66c50 : 0x525264); if (shop) strip(a, b, 1.3, base + .04, 0x242033, 0, 'solid'); if ((h > 76 && h <= 100) || grb || park) wall(a, b, h + .52, h + .91, grb ? 0x40aeff : park ? 0xffbb73 : 0x7ddaf6); } }
    if (h > 100) crown(pts, h, name, { wall, box, glow }); if (h > 73) { const [x, z] = pts[0]; box(x, z, h + .6, .4, .4, .8, 0xff4040); glow(x, z, h + 1.4, 0xff3f37, 6); }
  } quiet = false;
  landmarks(api); commerceArt(api); shopArt(api); franklinCorner(api, data.buildings);

  await say('Planting the trees', .60);
  // A trunk that tapers and forks into four limbs, in a square of earth.
  const limb = (p, q, r0, r1, n, c) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dy, dz), u = Math.abs(dy / l) > .9 ? [1, 0, 0] : [0, 1, 0], ax = [dy * u[2] - dz * u[1], dz * u[0] - dx * u[2], dx * u[1] - dy * u[0]], al = Math.hypot(...ax), A = ax.map(v => v / al), B = [(dy * A[2] - dz * A[1]) / l, (dz * A[0] - dx * A[2]) / l, (dx * A[1] - dy * A[0]) / l], at = (e, r, i) => { const t = i / n * Math.PI * 2, k = Math.cos(t) * r, m = Math.sin(t) * r; return [e[0] + A[0] * k + B[0] * m, e[1] + A[1] * k + B[1] * m, e[2] + A[2] * k + B[2] * m]; }; for (let i = 0; i < n; i++) quad(quiet || into.has('trim') ? 'trim' : 'solid', at(p, r0, i), at(p, r0, i + 1), at(q, r1, i + 1), at(q, r1, i), c); };
  const trunk = (x, z, s, w = 1) => { const c = 0x43352b, h = s * .40, a0 = x * 1.7 + z; limb([x, -.2, z], [x, h, z], .20 * w, .13 * w, 6, c); for (let i = 0; i < 4; i++) { const a = a0 + i * 1.571, r = s * .17; limb([x, h - .15, z], [x + Math.cos(a) * r, s * (.62 + .05 * (i & 1)), z + Math.sin(a) * r], .085 * w, .03, 3, c); } };
  const crowns = [], tree = (x, z) => { if (clearFrontage(x, z) || nearest(x, z).edge < 1.25 || x < bx0 - 130 || x > bx1 + 130 || Math.abs(z) > 940 || (x > -229 && x < -199 && z > 424 && z < 437)) return; const s = 4.6 + rnd() * 3.8, yaw = rnd() * 6; crowns.push([x, -.15, z, s, s, s, yaw, [0x4c6a3c, 0x5c7644, 0x43603a][Math.floor(rnd() * 3)]]); trunk(x, z, s); city.props.push([x, z, .4]); };
  for (const p of [...data.trees, ...CORNER]) tree(...p); for (const [i, [x, z, s]] of bushes.entries()) crowns.push([x, -.25 - s * .3, z, s, s, s, i * 1.7, [0x4c6a3c, 0x5c7644, 0x3a5434][i % 3]]); for (const p of data.parks) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], L = len(a, b); for (let j = 3; j < L; j += 10) tree(a[0] + (b[0] - a[0]) * j / L, a[1] + (b[1] - a[1]) * j / L); }
  for (const r of roads) if (r.len > 55 && rnd() < .56) { const P = local(r); for (let j = 17; j < r.len - 12; j += 14) tree(...P(j, r.w / 2 + 2.24)); }
  K.scatter(K.cards(19, .30, .72, .37), dress('leaves', new T.MeshBasicMaterial({ vertexColors: true, map: K.M.leaf.map, alphaTest: .42, side }), { ...K.sway('.014'), sun: 0, fHead: CITY, c: 'diffuseColor.rgb*=(night(vW)*1.5+field(vW.xz)*exp(-abs(vW.y-5.)*.25)*1.6)*(.55+.45*smoothstep(1.5,5.,vW.y))*' + LOOK.leaves.toFixed(2) + ';' }), crowns, false);

  // ---- hand the triangles to the graphics card: cut into small blocks, one draw for each material (light/blocks.js)
  const BLOCK = 80, plots = new Map(), plot = (k, b) => { if (!plots.has(k)) plots.set(k, { box: [1e9, 1e9, -1e9, -1e9, -1e9] }); const p = plots.get(k), q = p.box; q[0] = Math.min(q[0], b[0]); q[1] = Math.min(q[1], b[1]); q[2] = Math.max(q[2], b[2]); q[3] = Math.max(q[3], b[3]); q[4] = Math.max(q[4], b[4]); return p; };
  const inCut = (X, Z) => Math.max(...X) > CUT[0] && Math.min(...X) < CUT[2] && Math.max(...Z) > CUT[1] && Math.min(...Z) < CUT[3], shown = []; add('cut', cutMat);
  const cellOf = (s, x, z) => s + ':' + Math.floor(x / s) + ',' + Math.floor(z / s);
  for (const [key, { mat, p, c, idx, uv }] of batches) {
    const cells = new Map(), put = (k, t) => (cells.get(k) || cells.set(k, []).get(k)).push(t); for (let t = 0; t < idx.length; t += 3) { const [a, b, d] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], X = [p[a], p[b], p[d]], Z = [p[a + 2], p[b + 2], p[d + 2]], x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z), e = Math.max(x1 - x0, z1 - z0); if (key === 'street' && inCut(X, Z)) { put('cut', t); continue; } put(e > 1000 ? 'all' : cellOf(e > BLOCK * 2 ? 1000 : BLOCK, (x0 + x1) / 2, (z0 + z1) / 2), t); }
    const parts = [], cut = [];
    for (const [cell, list] of cells) { const map = new Map(), P = [], C = [], V = [], I = []; for (const t of list) for (let j = 0; j < 3; j++) { const v = idx[t + j]; let n = map.get(v); if (n === undefined) { n = P.length / 3; map.set(v, n); P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); C.push(c[v * 3], c[v * 3 + 1], c[v * 3 + 2]); V.push(uv[v * 2], uv[v * 2 + 1]); } I.push(n); } const boxes = hidden.boxes(I.length, i => { const v = I[i] * 3; return [P[v], P[v + 1], P[v + 2]]; }); (cell === 'cut' ? cut : parts).push({ P, C, V, I, boxes, block: plot(cell, boxes) }); }
    for (const [list, m] of [[parts, mat], [cut, cutMat]]) if (list.length) shown.push([createBlocks(scene, m, list, key === 'street' ? 2 : key === 'links' ? 3 : 0), key]);
  }
  const mats = new Map([...batches].map(([k, b]) => [k, b.mat])); batches.clear();

  // Lamps seen from afar are points of light with a halo; close by, a cone of lit drizzle hangs under each.
  const haloMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uScale: { value: 700 } }, vertexShader: 'attribute vec3 tint; attribute float size; uniform float uScale; varying vec3 c; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); float d=max(1.,-p.z); gl_Position=projectionMatrix*p; gl_Position.z-=.0005; gl_PointSize=clamp(size*uScale/d,1.5,190.); c=tint*(1.-smoothstep(260.,900.,d)); }', fragmentShader: 'varying vec3 c; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c,(.36*exp(-4.*r)+.95*exp(-22.*r))*(1.-smoothstep(.78,1.,r))*'+LOOK.halo.toFixed(2)+'); }' });
  function pointsOf(list, to = scene) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap(q => q.slice(0, 3)), 3)); g.setAttribute('tint', new T.Float32BufferAttribute(list.flatMap(q => q.slice(3, 6)), 3)); g.setAttribute('size', new T.Float32BufferAttribute(list.map(q => q[6]), 1)); const o = new T.Points(g, haloMat); o.renderOrder = 5; to.add(o); return o; }
  const coneGeo = new T.ConeGeometry(3.6, 7.6, 18, 1, true).translate(0, 3.97, 0), coneMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'varying float h,face,fade; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vec3 e=cameraPosition-w.xyz; float d=max(length(e),.01); h=uv.y; fade=smoothstep(3.,9.,d)*(1.-smoothstep(70.,150.,d)); vec3 n=mat3(modelMatrix*instanceMatrix)*normal; face=abs(dot(n/max(length(n),.001),e/d)); gl_Position=fade>0.?projectionMatrix*viewMatrix*w:vec4(2.,2.,2.,1.); }', fragmentShader: `varying float h,face,fade; void main(){ float k=max(h,0.); gl_FragColor=vec4(vec3(1.,.50,.17)*${LOOK.cones.toFixed(2)}*fade*face*face*k*sqrt(k),1.); }` }), one = new T.Object3D();
  function conesOf(list, to = scene, y = 0) { const m = new T.InstancedMesh(coneGeo, coneMat, list.length); list.forEach(([x, z], i) => { one.position.set(x, y, z); one.updateMatrix(); m.setMatrixAt(i, one.matrix); }); m.computeBoundingSphere(); m.renderOrder = 5; to.add(m); return m; }
  pointsOf(glows).frustumCulled = false; { const groups = new Map(); for (const c of cones) { const k = cellOf(500, c[0], c[1]); (groups.get(k) || groups.set(k, []).get(k)).push(c); } for (const list of groups.values()) conesOf(list); }


  const treeBoxes = m => { const e = m.instanceMatrix.array, s = m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere), out = [1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < m.count; i++) { const o = i * 16, x = e[o + 12], z = e[o + 14], k = Math.hypot(e[o], e[o + 2]), up = e[o + 5], r = (Math.hypot(s.center.x, s.center.z) + s.radius) * k; out.push(x - r, z - r, x + r, z + r, e[o + 13] + (s.center.y + s.radius) * up); for (let j = 0; j < 2; j++) { out[j] = Math.min(out[j], out[out.length - 5 + j]); out[j + 2] = Math.max(out[j + 2], out[out.length - 3 + j]); } out[4] = Math.max(out[4], out.at(-1)); } return Float32Array.from(out); };
  // ---- the East End: planned now, built later in slices
  const kit = { T, K, LOOK, city, data, east, mats, basic, texture, paper, plain, api, crossing, pointsOf, conesOf, rgb, kerb, trunk, life, CITY, SOLID, CUT, lit, street: STREET_SHINE, cellOf, pool, hidden, treeBoxes,
    swap(o) { const was = { into, glows, cones }; into = o.into; glows = o.glows; cones = o.cones; return was; } }, EE = await eastEnd(kit, say);
  const map = new T.CanvasTexture(lamps.canvas); map.flipY = false; map.colorSpace = T.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = T.LinearFilter; U.uField.value = map; // always read at full size

  // Steam from the drains, lit by the street lamps. Only downtown.
  { const rows = []; for (const r of roads) if (r.len > 60 && (r.i * 7) % 5 < 2) { const P = local(r), at = P(18 + (r.i * 13) % 20, (r.i % 2 ? 1 : -1) * (r.w / 2 + .9)); if (nearest(...at).edge > .4 && !clearFrontage(...at)) rows.push([at[0], 1.55, at[1], 2.3, 3.4]); } if (rows.length) K.sheets(rows, { cold: [.42, .27, .17], warm: [.42, .27, .17], alpha: LOOK.steam, rise: .16, from: 3, to: 9, far: 120 }); }
  // Furniture goes in last, when every pole and tree already stands.
  for (const r of roads) life.downtown(r); for (const r of east) if (!/^Link/.test(r.name)) life.east(r); for (const r of [...roads, ...east]) life.signs(r); for (const q of spaces) life.parking(...q);
  const boxes = data.parks.map(p => [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]), inPark = (x, z) => { for (let i = 0; i < boxes.length; i++) { const b = boxes[i]; if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && inside(data.parks[i], x, z)) return true; } return false; };
  K.view.extras.push(life.lawns(dress('lawn', new T.MeshBasicMaterial({ vertexColors: true, side }), { ...K.sway('.25'), sun: 0, fHead: CITY, c: 'diffuseColor.rgb*=night(vW)*(.75+.7*n1(vW.xz*.3));' }), inPark));

  // ---- race dressing: arrows at the turns, a gantry. Built when a race first uses its route.
  const sets = new Map(), key = new T.PointLight(0xffb878, 0, 26, 1.6); scene.add(key);
  function dressRoute(id) {
    const r = city.route(id), pts = r.centerline, g = new T.Group(), arrows = [], M = pts.length - 1;
    const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), head = p => Math.atan2(p.dirX, p.dirZ); let last = -99;
    for (let i = 8; i < M - 8; i++) { const t = turn(head(pts[i - 6]), head(pts[i + 6])); if (Math.abs(t) < .7 || i - last < 16) continue; last = i; const a = pts[Math.max(0, i - 9)]; let d = 10; while (d < 70 && r.nearest(a.x + a.dirX * d, a.z + a.dirZ * d).dist < r.wall({ halfWidth: a.halfWidth }) + .8) d++; arrows.push({ x: a.x + a.dirX * d, z: a.z + a.dirZ * d, yaw: head(a), left: t > 0 }); }
    const lampBox = dress('racebar', new T.MeshBasicMaterial({ vertexColors: true }), { sun: 0, fHead: CITY, c: '{ float e=smoothstep(.9,1.,diffuseColor.r)*step(diffuseColor.b,.2); diffuseColor.rgb*=mix(night(vW)*.85,vec3(1.6),e); }' });
    const art = left => K.canvas(256, 128, (c, w, h) => { c.fillStyle = '#15181d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffb03a'; c.lineWidth = 17; c.lineCap = 'round'; c.lineJoin = 'round'; for (let k = 0; k < 3; k++) { const x = 48 + k * 80, d = left ? -20 : 20; c.beginPath(); c.moveTo(x - d, 26); c.lineTo(x + d, 64); c.lineTo(x - d, 102); c.stroke(); } }), mats = [false, true].map(l => dress('arrow' + l, new T.MeshBasicMaterial({ map: art(l) }), { sun: 0, c: 'diffuseColor.rgb*=1.25;' }));
    for (const a of arrows) { const m = new T.Mesh(new T.PlaneGeometry(5, 2.2), mats[+a.left]); m.position.set(a.x, 2.6, a.z); m.rotation.y = a.yaw + Math.PI; g.add(m); }
    const line = pts[r.routes[0].laps ? 0 : Math.round(r.finishS / 2)], yaw = head(line), across = (o, y, w, h, d, c) => [line.x + line.dirZ * o, y, line.z - line.dirX * o, w, h, d, yaw, c], W = line.halfWidth + 1.6, checks = []; for (let i = -Math.floor(line.halfWidth / .8); i < line.halfWidth / .8; i++) for (const k of [0, 1]) if ((i + k) & 1) checks.push([line.x + line.dirZ * (i * .8 + .4) + line.dirX * k * .8, .045, line.z - line.dirX * (i * .8 + .4) + line.dirZ * k * .8, .8, .01, .8, yaw, 0xd8d8d0]);
    K.scatter(K.cube, lampBox, [across(W, 3.4, .35, 6.8, .35, 0x2a2c34), across(-W, 3.4, .35, 6.8, .35, 0x2a2c34), across(0, 6.4, W * 2, 1.5, .3, 0x1a1c22), ...checks], false, g);
    const title = new T.Mesh(new T.PlaneGeometry(W * 2 - 1, 1.2), dress('gantry', new T.MeshBasicMaterial({ map: K.canvas(1024, 96, (c, w, h) => { c.fillStyle = '#0c0e12'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb347'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 700 78px Barlow,"Arial Narrow",sans-serif'; c.fillText(r.name.toUpperCase(), w / 2, h * .55, w * .94); }) }), { sun: 0, c: 'diffuseColor.rgb*=1.3;' })); title.position.set(line.x - line.dirX * .2, 6.4, line.z - line.dirZ * .2); title.rotation.y = yaw + Math.PI; g.add(title); scene.add(g); return g;
  }
  // Free drive: a pillar of light where each race starts.
  const markers = new T.Group(), pillar = new T.CylinderGeometry(4.6, 4.6, 46, 32, 1, true), circle = new T.TorusGeometry(5, .2, 8, 48);
  function lights(color, tint) {
    const beam = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: U.uT, tint: { value: new T.Vector3(...tint) } },
      vertexShader: 'varying float h; void main(){ h=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float t; uniform vec3 tint; varying float h; void main(){ float k=max(1.-h,0.); gl_FragColor=vec4(tint*(.34+.10*sin(t*3.))*k*sqrt(k),1.); }' });
    return { beam, ring: new T.MeshBasicMaterial({ color, transparent: true, blending: T.AdditiveBlending, depthWrite: false }) };
  }
  const drift = lights(0xc79aff, [.6, .25, 1]), fresh = lights(0xff7a2a, [1, .45, .12]), nextLights = lights(0x428aff, [.05, .24, 1]), wonLights = lights(0x62ed99, [.12, 1, .35]), retry = lights(0xff4539, [1, .06, .03]);
  const shopLights = Object.fromEntries((city.shops || []).map(s => [s.id, lights(new T.Color(s.color), new T.Color(s.color).toArray().map(v => v * .3))])); // fainter than a starting line: you stop inside it
  const starts = [...city.spots, ...(city.shops || [])].map(spot => {
    const p = new T.Mesh(pillar, fresh.beam), o = new T.Mesh(circle, fresh.ring);
    p.position.set(spot.x, 23, spot.z); o.position.set(spot.x, .12, spot.z); o.rotation.x = -Math.PI / 2;
    p.renderOrder = o.renderOrder = 5; markers.add(p, o);
    return { spot, p, o };
  });
  scene.add(markers); const cameras = buildTraps(city.traps || [], city.heightAt, halo()); scene.add(cameras.group); cameras.group.visible = false;
  function refreshMarkers() {
    for (const { spot, p, o } of starts) {
      p.visible = o.visible = !spot.hidden && spot.status !== 'locked';
      const pair = spot.shop ? shopLights[spot.id] : spot.drift ? drift : spot.status === 'next' ? nextLights : spot.status === 'done' ? wonLights : spot.status === 'retry' ? retry : fresh;
      p.material = pair.beam; o.material = pair.ring;
    }
  }
  await say('Painting the sky', .86);
  // greenery: downtown's trees and light cones
  markers.visible = false; await K.finish(); markers.visible = true; const greenery = scene.children.filter(o => o.isInstancedMesh && (o.geometry === coneGeo || o.material.alphaTest > .4)), trees = greenery.map(m => ({ m, boxes: treeBoxes(m) })); const view = K.view, base = view.update, near = new T.Vector3(), seen = new T.Vector3(1e9, 0, 0), seat = new T.Vector3(), REACH = { trim: 150, street: 420, shop: 320, sign: 220, links: 160, solid: 520, stone: 800, brick: 520, glass: 9999, office: 9999, garage: 420 };
  return Object.assign(view, {
    refreshMarkers,
    headlights(c) { const k = c ? new T.Color(c) : null, most = k ? Math.max(k.r, k.g, k.b) : 1; k ? U.uBeam.value.set(k.r / most, k.g / most, k.b / most).lerp(new T.Vector3(1, 1, 1), .25) : U.uBeam.value.set(1, 1, 1); }, // the colour they throw on the road
    trapFlash: cameras.flash,
    setRoute(id) { markers.visible = cameras.group.visible = !id; if (!id) refreshMarkers(); if (id && !sets.has(id)) sets.set(id, dressRoute(id)); for (const [k, g] of sets) g.visible = k === id; },
    hidden, // the same question for things that move: hidden.box(x0, z0, x1, z1, top)
    sees: (x, y, z) => inView(x, y, z, 3.2) && !hidden.box(x - 2.6, z - 2.6, x + 2.6, z + 2.6, y + 1.2), // a car there
    // Just before a frame is drawn: leave out what stands wholly behind other buildings from here.
    hide(camera) { lookThrough(camera); { const e = camera.matrixWorld.elements, n = Math.hypot(e[8], e[10]), P = camera.projectionMatrix.elements, wide = (1 + Math.abs(P[8])) / P[0], side = Math.atan(camera.parent ? Math.hypot(wide, (1 + Math.abs(P[9])) / P[5]) : wide) + .15; /* in a headset (the camera hangs in a seat) the head can tilt: count the corners too */ hidden.look(seat.setFromMatrixPosition(camera.matrixWorld), seen.x < 700 ? 420 : 260, n > .5 ? -e[8] / n : 0, n > .5 ? -e[10] / n : 0, n > .5 ? Math.cos(Math.min(3, side / n)) : -2); } for (const [b] of shown) b.pick(seat, hidden); for (const t of trees) if (t.m.userData.near) { const s = t.m.boundingSphere, c = s.center; t.m.visible = inView(c.x, c.y, c.z, s.radius) && !hidden.gone(t); } EE.hide(); },
    streaming: p => EE.waiting(p), sentAll: () => EE.sentAll(), ready: p => EE.ready(p), // ready: build the East End round a starting point before the first frame
    update(dt, p, q) {
      if (cameras.group.visible) cameras.update(dt, p);
      if (Math.hypot(p.x - seen.x, p.z - seen.z) > 12) { seen.copy(p); K.setLamps(lit.filter(l => Math.abs(l.x - p.x) < 130 && Math.abs(l.z - p.z) < 130)); const town = p.x < 700; for (const m of greenery) m.userData.near = m.visible = Math.hypot(m.boundingSphere.center.x - p.x, m.boundingSphere.center.z - p.z) - m.boundingSphere.radius < (m.geometry === coneGeo ? 170 : town ? 700 : 320); for (const [b, key] of shown) { const reach = town ? { trim: 150, street: 900, shop: 700, sign: 420, links: 280, solid: 760 }[key] ?? 9999 : REACH[key] ?? 900; for (const c of b.cells) c.near = Math.hypot(c.x - p.x, c.z - p.z) - c.r < reach; } } // in the mist this far off nothing is missed. From the East End only the towers are left of downtown
      EE.update(dt, p); base(dt, p, q); U.uDim.value = 1 - .55 * Math.min(1, Math.max(0, -p.y - .6) / 3) * (dive(p.x, p.z) ? 1 : 0); /* it is darker down in the underpass */ if (q) U.uHead.value.set(p.x, p.z, 2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); let power = 0; near.set(0, 0, 0); for (const l of U.uL.value) { const d = Math.hypot(l.x - p.x, l.z - p.z), w = Math.exp(-d * d / 160); power += w; near.x += l.x * w; near.z += l.z * w; } if (power > 1e-4) key.position.set(near.x / power, 6.4, near.z / power); key.intensity = Math.min(1, power) * LOOK.key; },
  });
}
