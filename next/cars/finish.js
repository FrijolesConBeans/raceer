// What each part of a car is made of, up close. The models only say colour, shine and a name; from the name this works out the material (tyre
// rubber, brushed alloy, carbon weave, leather, a drilled brake disc...) and adds its grain in the shader. No picture is stretched over the
// model, so it fits every car, every colour and every part bought in the shop. Colours stay exactly as they are.
import * as T from 'three';

export const KIND = { plain: 0, rubber: 1, tread: 2, brushed: 3, carbon: 4, leather: 5, plastic: 6, disc: 7, wood: 8, chrome: 9, paint: 10, glass: 11 };
const NAMES = [ // the first that fits wins
  [/\| paint$/i, KIND.paint], [/rotor|ceramic disc|carbon ceramic|^wheel \| steel/i, KIND.disc], [/tread/i, KIND.tread], [/rubber|compound|P Zero|^Radial$/i, KIND.rubber], [/walnut|wood/i, KIND.wood],
  [/carbon/i, KIND.carbon], [/leather|suede|alcantara|\| grain|vinyl|airbag|bolster|perforated|padded|cloth|carpet/i, KIND.leather], [/brightwork|bright trim|polished|chrome|lens edging/i, KIND.chrome],
  [/\| glass$|smoked graphite|window glass/i, KIND.glass], [/caliper/i, KIND.plain], [/alumin|alloy|barrel|steel|titanium|machined|bronze|spokes|\| copper$|gunmetal|anodi/i, KIND.brushed],
  [/satin|graphite|trim|matte|grille|recess|cavity|charcoal|plastic|slate|console|vent|switch|keys|\| black$/i, KIND.plastic],
];
export const kindOf = name => NAMES.find(([k]) => k.test(name || ''))?.[1] ?? KIND.plain;

// One small tile, four grains: r = leather pebbles, g = carbon twill, b = brushing, a = loose grain (metal flakes, moulded plastic).
let grain = null, words = null;
function grains() {
  if (grain) return grain; const n = 256, d = new Uint8Array(n * n * 4), C = 26; let s = 4242; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const px = Float32Array.from({ length: C * C }, r), py = Float32Array.from({ length: C * C }, r), rows = Float32Array.from({ length: n }, r), streak = Float32Array.from({ length: n * 8 }, r);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * C, v = y / n * C, i = u | 0, j = v | 0; let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q + C) % C) * C + (i + p + C) % C, w = Math.hypot(i + p + px[k] - u, j + q + py[k] - v); if (w < a) { b = a; a = w; } else if (w < b) b = w; }
    const X = x / n * 16, Y = y / n * 16, cx = X | 0, cy = Y | 0, over = (cx + cy) % 4 < 2, f = over ? Y - cy : X - cx, along = over ? X - cx : Y - cy, tow = Math.sqrt(Math.max(0, 1 - (f * 2 - 1) ** 2)), o = (y * n + x) * 4, st = streak[y * 8 + (x >> 5)] * (1 - (x & 31) / 32) + streak[y * 8 + ((x >> 5) + 1) % 8] * ((x & 31) / 32);
    d[o] = 255 * Math.min(1, (b - a) * 1.9); d[o + 1] = 255 * (over ? .55 + .45 * tow : .12 + .30 * tow) * (.86 + .14 * Math.sin(along * 3.14)); d[o + 2] = 255 * (rows[y] * .55 + st * .45); d[o + 3] = 255 * r();
  }
  grain = new T.DataTexture(d, n, n); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.magFilter = T.LinearFilter; grain.minFilter = T.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.anisotropy = 4; grain.needsUpdate = true; return grain;
}
function sidewall() { // the lettering moulded into every tyre. An invented make
  if (words) return words; const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 64); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.font = 'italic 900 50px Arial,sans-serif'; x.fillText('DUSK SPORT', 26, 34, 330); x.font = 'bold 26px Arial,sans-serif'; x.fillText('R18  95Y', 470, 34, 150); x.font = 'bold 17px Arial,sans-serif'; x.fillText('RADIAL TUBELESS   MADE FOR WET ROADS', 690, 34, 310); for (let i = 0; i < 9; i++) x.fillRect(388 + i * 8, 20, 4, 28);
  words = new T.CanvasTexture(c); words.wrapS = T.RepeatWrapping; words.anisotropy = 4; return words;
}

const HEAD = `
uniform sampler2D uGrain,uWords; varying vec3 vObj,vObjN; float mk,mNear,mHi,mDark;
vec2 mFace(){ vec3 a=abs(vObjN); return a.x>a.y&&a.x>a.z?vObj.zy:a.y>a.z?vObj.xz:vObj.xy; }
// Tilt the surface by a height given in metres. Never divides by nothing: a flat or edge-on spot keeps its own normal.
vec3 mBump(vec3 N,vec3 P,float h){ vec3 sx=dFdx(P),sy=dFdy(P),r1=cross(sy,N),r2=cross(N,sx); float det=dot(sx,r1); vec3 o=abs(det)*N-(det<0.?-1.:1.)*(dFdx(h)*r1+dFdy(h)*r2); float l=length(o); return l>1e-14?o/l:N; }
float mLine(float x,float w){ float f=abs(fract(x)-.5)*2.,e=fwidth(x)*2.+.001; return smoothstep(1.-w-e,1.-w+e,f)*(1.-smoothstep(.35,.8,e)); }
`;
// R = the tyre's radius when this is a wheel seen from its hub, else 0.
const MATTER = R => `
{ mHi=0.; mDark=1.; mNear=1.-smoothstep(1.6,8.,length(vViewPosition)); vec2 q=mFace(); float R=${R},rr=0.,ang=0.; if(R>.01){ rr=length(vObj.yz)/R; ang=atan(vObj.y,vObj.z+(abs(vObj.z)+abs(vObj.y)<1e-5?1e-4:0.))*.159155; }
  if(mk<.5){}
  else if(mk<2.5){ roughnessFactor=.86; metalnessFactor=0.; float shoulder=smoothstep(.952,.958,rr);
    if(R>.01){ if(shoulder<.5&&mk<1.5){ float v=(rr-.80)/.105,w=v>0.&&v<1.?texture2D(uWords,vec2(ang*(vObj.x>0.?2.:-2.),v)).r*mNear:0.; float rib=mLine(rr*46.,.22)*step(rr,.79)+mLine(rr*70.,.3)*step(.915,rr); mHi=w*.0011+rib*.0004; diffuseColor.rgb*=1.+w*.9-.25*rib; roughnessFactor=.80-.16*w; }
      else { float x=vObj.x,c=mLine(x/.047,.17),s=mLine(ang*58.+abs(x)*5.,.16)*step(.02,abs(x)); float cut=clamp(c+s,0.,1.); mDark=1.-.72*cut; mHi=-.004*cut*mNear; roughnessFactor=.93; } }
    diffuseColor.rgb*=.92+.16*texture2D(uGrain,q*9.).a; }
  else if(mk<3.5){ vec2 b=R>.01?vec2(ang*3.,rr*2.6):q*vec2(2.2,11.); float s=texture2D(uGrain,b).b; roughnessFactor=clamp(roughnessFactor+(s-.5)*.26*mNear,.12,.9); mHi=s*.00005*mNear; }
  else if(mk<4.5){ float g=texture2D(uGrain,q*15.).g; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.006),vec3(.060,.062,.066),g),.80*mNear+.1); roughnessFactor=mix(.30,.20,g); metalnessFactor=.25; mHi=g*.00012*mNear; }
  else if(mk<5.5){ float h=texture2D(uGrain,q*21.).r; diffuseColor.rgb*=mix(1.,.74+.36*h,mNear); roughnessFactor=clamp(roughnessFactor+.10+(.5-h)*.22*mNear,.3,1.); mHi=h*.00017*mNear; }
  else if(mk<6.5){ float h=texture2D(uGrain,q*13.).a*.6+texture2D(uGrain,q*5.).a*.4; mHi=h*.00010*mNear; roughnessFactor=clamp(roughnessFactor+.08*(h-.3),.2,1.); }
  else if(mk<7.5){ roughnessFactor=.34; metalnessFactor=.88; diffuseColor.rgb=max(diffuseColor.rgb,vec3(.20)); if(R>.01){ float r=length(vObj.yz),face=abs(vObjN.x),lines=texture2D(uGrain,vec2(ang*.5,r*9.)).b; roughnessFactor=.26+.20*lines; diffuseColor.rgb*=.72+.42*lines;
      float a=ang*22.,k=floor(fract(r*46.)*1.); vec2 h=vec2(fract(a+floor(r*52.)*.34)-.5,fract(r*52.)-.5); float hole=(1.-smoothstep(.20,.30,length(h*vec2(r*6.283/22.*52.,1.))))*step(.6,face)*step(R*.36,r)*mNear; mDark=1.-.93*hole; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.10,.095),(1.-smoothstep(R*.30,R*.33,r))*.7); } }
  else if(mk<8.5){ float h=texture2D(uGrain,q*vec2(1.1,5.)).b,g=texture2D(uGrain,q*vec2(.35,2.2)+.4).b; diffuseColor.rgb*=.55+.75*(h*.4+g*.6); roughnessFactor=.22; }
  else if(mk<9.5){ roughnessFactor=min(roughnessFactor,.09); metalnessFactor=1.; diffuseColor.rgb=max(diffuseColor.rgb,vec3(.55)); }
  else if(mk<10.5){}
  else { roughnessFactor=.045; metalnessFactor=0.; diffuseColor.rgb*=.6; }
  diffuseColor.rgb*=mDark; }
`;
const FLAKE = `#ifdef USE_CLEARCOAT
if(MKPAINT){ vec2 q=mFace(); vec2 f=texture2D(uGrain,q*17.).ar-.5+(texture2D(uGrain,q*41.+.3).ra-.5)*.6; float k=1.-smoothstep(1.4,5.,length(vViewPosition)); vec3 n=normal+vec3(f,0.)*.10*k*FLAKES; float l=length(n); if(l>1e-4) normal=n/l;
  float peel=texture2D(uGrain,q*2.3).r; vec3 c=mBump(clearcoatNormal,-vViewPosition,peel*.000035*k); clearcoatNormal=c; }
#endif`;

// Lamps: a clear cover over a bowl of small mirrors with a lens in the middle (front), or red ribs with a bright band (back).
const LENS = (at, front) => `{ vec2 p=vec2(abs(vObj.x),vObj.y)-vec2(${at.x.toFixed(3)},${at.y.toFixed(3)}); float near=1.-smoothstep(4.,14.,length(vViewPosition));
  ${front ? `float d=length(p*vec2(1.,1.25)),lens=1.-smoothstep(.030,.040,d),ring=smoothstep(.040,.044,d)*(1.-smoothstep(.052,.058,d)); vec2 c=abs(fract(p*vec2(34.,46.))-.5); float cell=1.-smoothstep(.30,.5,max(c.x,c.y));
  float k=lens*2.1+ring*1.1+(.20+.30*cell)*(1.-lens); totalEmissiveRadiance*=mix(.62,k,near); diffuseColor.rgb*=mix(1.,.35+.65*cell,near*.7); roughnessFactor=.07;`
  : `float rib=.5+.5*sin(vObj.y*520.),prism=.5+.5*sin((abs(vObj.x)+vObj.z)*330.),band=1.-smoothstep(.010,.034,abs(p.y)); totalEmissiveRadiance*=mix(.80,.34+.42*rib*prism+.85*band,near); diffuseColor.rgb*=mix(1.,.7+.3*prism,near); roughnessFactor=.08;`} }`;

const own = m => (m.onBeforeCompile !== T.Material.prototype.onBeforeCompile ? m.onBeforeCompile : null);
function wrap(m, name, change) {
  const before = own(m), f = (sh, r) => { before?.call(m, sh, r); change(sh); }; f.toString = () => name + (before ? before.toString() : ''); m.onBeforeCompile = f; m.customProgramCacheKey = () => f.toString(); m.needsUpdate = true;
}
function common(sh) { // where we are on the part itself, in metres whatever scale the model was packed in
  sh.uniforms.uGrain = { value: grains() }; sh.uniforms.uWords = { value: sidewall() };
  sh.vertexShader = 'varying vec3 vObj,vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 k=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz)); vObj=position*k; vObjN=normal; }');
  sh.fragmentShader = HEAD + sh.fragmentShader;
}

// Give one car (or one cockpit) its materials. `look` brings the lamps; leave it out for a cockpit.
export function finish(group, look) {
  const seen = new Set(), L = look?.lamps, front = new Set(L?.head), back = new Set(L?.tail);
  group.traverse(o => { const m = o.material; if (!o.isMesh || !m?.isMeshStandardMaterial || seen.has(m) || o.userData.custom) return; seen.add(m); if (m.userData.finish) return; m.userData.finish = true;
    if (front.has(m) || back.has(m)) { const at = front.has(m) ? L.headAt : L.tailAt; wrap(m, `lens${front.has(m)}${at.x.toFixed(3)}${at.y.toFixed(3)}`, sh => { common(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + LENS(at, front.has(m))); }); return; }
    if (m.transparent) { m.roughness = Math.min(m.roughness, .05); wrap(m, 'pane', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '{ float g=1.-abs(dot(normal,normalize(vViewPosition+vec3(0.,0.,1e-6)))); g=clamp(g,0.,1.); diffuseColor.a=mix(diffuseColor.a,.92,g*g*g*g); }\n#include <opaque_fragment>'); }); return; } // glass gets less see-through and more mirror the flatter you look at it
    const skin = !!o.geometry.attributes.aSkin, kind = skin ? null : m.isMeshPhysicalMaterial && m.clearcoat > .5 ? KIND.paint : kindOf(m.name); if (!skin && !kind) return;
    wrap(m, `finish${skin ? 'S' : kind}`, sh => { common(sh); const flakes = /pearl|white|livery|rally paint/i.test(m.name) ? '.35' : '1.';
      sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmk=${skin ? 'floor(vSkin.z+.5)' : kind + '.'};\n` + MATTER(skin ? 'vSkin.w' : '0.'))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(mHi!=0.) normal=mBump(normal,-vViewPosition,mHi);')
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n' + FLAKE.replace('MKPAINT', 'mk>9.5&&mk<10.5').replace('FLAKES', flakes))
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + (skin ? '\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=mk>9.5&&mk<10.5?1.:0.;\n#endif' : '')); }); });
}
