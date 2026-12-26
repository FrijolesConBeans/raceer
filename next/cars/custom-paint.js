// Paint, finish and window tint.
// The paint keeps its material and gets a few extra numbers ("coat"): new colour, finish, flakes and a colour that turns with the
// angle. All zero gives exactly the factory look. Where the paint shares one draw with other parts (our own cars, the M4 and every
// light copy) it is taken out into a mesh of its own while a custom colour or finish is on, and goes back after.
import * as T from 'three';
import { cut, likeSkin, partMeshes, partsOf, pick, recolor, shade } from './custom-parts.js';
import { lookOption } from './custom-options.js';
import { ZONES } from './custom-zones.js';

// skin: the paint's parts. stock: the factory colour, for finishes on factory paint. lines: coloured panel gaps that would look wrong
// on another colour. stripes: a livery that turns into a shade of the new paint. glass: windows.
export const PAINT = {
  kaze: { skin: /\| paint$/, stock: '#0d6470', glass: /\| glass$/ },
  mustang: { skin: /Candy apple/, stock: '#c80f0c', glass: /Smoked graphite/ },
  jeep: { skin: /black lacquer/, stock: '#1d1f24', glass: /Smoked graphite/ },
  suzume: { skin: /\| paint$/, stock: '#e6e0cf', stripes: /\| accent$/, glass: /\| glass$/ },
  tsubame: { skin: /\| paint$/, stock: '#16369a', glass: /\| glass$/ },
  charger: { skin: /Obsidian lacquer/, stock: '#1b1f26', glass: /Smoked laminated glass/ },
  charger67: { skin: /Obsidian lacquer/, stock: '#181c23', glass: /Smoked laminated glass/ },
  gt: { skin: /Rally paint|Midnight blue|Pearl white|Racing red/, stock: '#f6f7f6', livery: /Rally paint/ },
  gtwide: { skin: /black lacquer/, stock: '#17181b', glass: /Smoked graphite/ },
  c5: { skin: /Candy apple/, stock: '#bd0015', lines: /Claret shut lines/, glass: /Smoked graphite/ },
  a80: { skin: /Quicksilver/, stock: '#adb1b8', glass: /Windscreen|Smoked blue graphite glass/ },
  m4: { skin: /^Matte black/, stock: '#1c1d24', glass: /Solar glass/ },
  svj: { skin: /black lacquer/, stock: '#151620', glass: /Laminated windscreen|smoked glass/ },
};
// rough and metal of the colour coat, clear = the lacquer over it and how blurred that is, then flakes, colour shift and mirror.
const FINISH = {
  gloss: { rough: 0.5, metal: 0, clear: [1, 0.02] },
  metallic: { rough: 0.36, metal: 0.78, clear: [1, 0.04], flake: 1 },
  satin: { rough: 0.5, metal: 0.6, clear: [0, 0] },
  matte: { rough: 0.92, metal: 0, clear: [0, 0] },
  pearl: { rough: 0.34, metal: 0.5, clear: [1, 0.03], flake: 0.35, shift: 1 },
  chrome: { rough: 0.07, metal: 1, clear: [0, 0], mirror: 1 },
};
const TINT = { light: 0.55, dark: 0.28, limo: 0.06 };

const HEAD = `varying vec3 vCoat; uniform vec3 coatColor, coatNear, coatFar; uniform vec4 coatOn, coatHow;
uniform vec2 coatHood[7]; uniform vec3 coatDoor,coatFront,coatRoof; uniform vec2 coatSeam; uniform vec4 coatZone[4];
// Panels in a colour of their own. coatZone: hood, roof, fenders, everything. Its last number: 0 off, 1 a colour, 2 carbon.
float coatEdge(float d){ return smoothstep(-.0015,.0015,d); }
float coatAt(vec3 k,float y){ return y<.55?mix(k.x,k.y,clamp((y-.3)*4.,-1.,1.)):mix(k.y,k.z,clamp((y-.55)*4.,0.,1.6)); }
vec4 coatPanel(vec3 p){
  if(coatZone[3].w>0.) return coatZone[3];
  if(coatZone[0].w+coatZone[1].w+coatZone[2].w<=0.) return vec4(0.);
  float x=abs(p.x),w=0.; for(int i=1;i<7;i++) if(p.z<coatHood[i-1].y) w=p.z>=coatHood[i].y?mix(coatHood[i].x,coatHood[i-1].x,(p.z-coatHood[i].y)/max(coatHood[i-1].y-coatHood[i].y,1e-4)):coatHood[i].x;
  if(coatZone[0].w>0.&&x<w&&p.y>.42&&p.z>coatHood[6].y) return coatZone[0];
  if(coatZone[1].w>0.&&p.y>coatRoof.x-.17*smoothstep(.1,.6,p.z)&&p.z>coatRoof.y&&p.z<1.3&&x<coatRoof.z) return coatZone[1];
  if(coatZone[2].w>0.&&x>=w&&x>.45&&p.z>coatAt(coatDoor,p.y)&&p.z<coatAt(coatFront,p.y)&&(p.y>coatSeam.x||p.z<coatSeam.y)) return coatZone[2];
  return vec4(0.); }
// Twill: every thread goes over two and under two, and catches the light along its length.
vec3 coatWeave(vec3 p,vec3 n){
  n=abs(n); vec2 q=(n.y>max(n.x,n.z)?p.xz:n.x>n.z?p.zy:p.xy)/.0085,c=floor(q),f=fract(q)-.5; float far=smoothstep(.5,1.6,length(fwidth(q)));
  float over=step(2.,mod(c.x+c.y,4.)),t=over>.5?f.x:f.y; float k=mix(over>.5?.030:.0085,.017,far)*(1.+(1.-far)*(.35-1.7*t*t)); return vec3(k,k*1.02,k*1.08); }
float coatHash(vec3 p){ p=fract(p*vec3(.1031,.1130,.1377)); p+=dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z); }
`; // coatOn: repainted, finish on, mirror, flakes. coatHow: roughness, metalness, colour shift, -
// The colour goes in before the corner colours would, and dirt still lands on top of it.
const COLOUR = masked => `
${T.ShaderChunk.color_fragment}
#undef USE_COLOR
float coatA=${masked ? '1.-diffuseColor.a' : '1.'},coatOwn=0.,coatCarbon=0.;
{ diffuseColor.rgb=mix(diffuseColor.rgb,coatColor,coatA*coatOn.x);
  float seen=max(length(vNormal)*length(vViewPosition),1e-5),turn=1.-clamp(abs(dot(vNormal,vViewPosition))/seen,0.,1.),pearl=coatHow.z*coatA*.72;
  diffuseColor.rgb=mix(diffuseColor.rgb,coatNear,pearl*smoothstep(.04,.36,turn)); diffuseColor.rgb=mix(diffuseColor.rgb,coatFar,pearl*smoothstep(.36,.80,turn));
  vec4 panel=coatPanel(vCoat); coatOwn=step(.5,panel.w)*coatA; coatCarbon=step(1.5,panel.w)*coatA;
  if(coatOwn>0.) diffuseColor.rgb=mix(diffuseColor.rgb,coatCarbon>0.?coatWeave(vCoat,cross(dFdx(vCoat),dFdy(vCoat))):panel.rgb,coatA);
  vec3 grain=vCoat*330.; float close=1.-smoothstep(.45,1.6,length(fwidth(grain))); diffuseColor.rgb*=1.+(coatHash(floor(grain))-.42)*1.5*close*coatOn.w*coatA*(1.-coatCarbon);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.22,1.25,1.29),coatOn.z*coatA*(1.-coatOwn)); }
`;
const SURFACE = `
roughnessFactor=mix(roughnessFactor,coatHow.x,coatA*coatOn.y); float coatMetal=metalness;
#ifdef USE_METALNESSMAP
coatMetal*=texture2D(metalnessMap,vMetalnessMapUv).b;
#endif
#undef USE_METALNESSMAP
coatMetal=mix(coatMetal,coatHow.y,coatA*coatOn.y);
roughnessFactor=mix(roughnessFactor,mix(roughnessFactor,.34,step(.99,coatOn.z)),coatOwn); roughnessFactor=mix(roughnessFactor,.3,coatCarbon); coatMetal=mix(coatMetal,.25,coatCarbon);
#define metalness coatMetal
`;

function coat(m, masked) {
  if (m.userData.coat) return m.userData.coat;
  const U = {
    coatColor: { value: new T.Color() },
    coatNear: { value: new T.Color() },
    coatFar: { value: new T.Color() },
    coatOn: { value: new T.Vector4() },
    coatHow: { value: new T.Vector4() },
    coatHood: { value: Array.from({ length: 7 }, () => new T.Vector2()) },
    coatDoor: { value: new T.Vector3() },
    coatFront: { value: new T.Vector3() },
    coatRoof: { value: new T.Vector3() },
    coatSeam: { value: new T.Vector2(-1, 9) },
    coatZone: { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)) },
  };
  const before = m.onBeforeCompile,
    own = before !== T.Material.prototype.onBeforeCompile,
    key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null,
    name = 'coat' + (masked ? 'M' : '');
  const f = (sh, r) => {
    if (own) before.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader =
      'varying vec3 vCoat;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat=position;');
    sh.fragmentShader =
      HEAD +
      sh.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>' + COLOUR(masked))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + SURFACE);
  };
  f.toString = () => name + (own ? before.toString() : '');
  m.onBeforeCompile = f;
  if (key) m.customProgramCacheKey = () => name + key.call(m);
  m.needsUpdate = true;
  m.userData.coat = U;
  if ('clearcoat' in m) m.userData.clear = [m.clearcoat, m.clearcoatRoughness];
  return U;
}

// Pearl: the same paint seen flat on, at a slant and along the panel. Greys have no hue to turn, so they get a cool and a warm one.
function shifts(color) {
  const h = {};
  color.getHSL(h);
  const grey = h.s < 0.22 || h.l < 0.03,
    at = (hue, s, l) => new T.Color().setHSL(((hue % 1) + 1) % 1, s, l);
  if (grey) return [at(0.62, 0.55, Math.min(0.62, h.l * 0.9 + 0.05)), at(0.88, 0.6, Math.min(0.66, h.l * 0.9 + 0.1))];
  return [at(h.h + 0.035, h.s, Math.min(0.6, h.l * 1.15 + 0.02)), at(h.h - 0.13, h.s * 0.9, Math.min(0.62, h.l * 1.3 + 0.07))];
}

const PANELS = ['hood', 'roof', 'fenders'];
const zone = (v, option, on) => {
  const c = on && option?.id !== 'stock' && option;
  if (!c) return v.set(0, 0, 0, 0);
  const rgb = new T.Color(c.color || 0);
  return v.set(rgb.r, rgb.g, rgb.b, c.color ? 1 : 2);
};
function drawPanels(S, U, style) {
  const Z = ZONES[S.id];
  U.coatHood.value.forEach((v, i) => v.set(...(Z.hood[i] || Z.hood.at(-1))));
  U.coatDoor.value.set(...Z.door);
  U.coatFront.value.set(...Z.front);
  U.coatRoof.value.set(...(Z.roof || [9, 9, 0]));
  U.coatSeam.value.set(Z.seam ?? -1, Z.arch ?? 9);
  PANELS.forEach((slot, i) => zone(U.coatZone.value[i], lookOption(slot, style[slot]), slot !== 'roof' || Z.roof));
}
// The same paint coat, but all of it in one colour or carbon: for the body kit.
export function plainCoat(m, option) {
  zone(coat(m, false).coatZone.value[3], option, true);
  if ('clearcoat' in m) [m.clearcoat, m.clearcoatRoughness] = [1, 0.04];
}
function drawCoat(S, m, style) {
  const paint = lookOption('paint', style.paint)?.color,
    F = FINISH[style.finish];
  if (!paint && !F && !m.userData.coat && PANELS.every(k => style[k] === 'stock')) return;
  const U = coat(m, m.userData.masked),
    base = new T.Color(paint || PAINT[S.id].stock);
  U.coatColor.value.copy(base);
  drawPanels(S, U, style);
  U.coatOn.value.set(paint ? 1 : 0, F ? 1 : 0, (F?.mirror || 0) * 0.82, F?.flake || 0);
  U.coatHow.value.set(F?.rough ?? 0, F?.metal ?? 0, F?.shift || 0, 0);
  if (F?.shift) {
    const [near, far] = shifts(base);
    U.coatNear.value.copy(near);
    U.coatFar.value.copy(far);
  }
  if ('clearcoat' in m) [m.clearcoat, m.clearcoatRoughness] = F ? F.clear : m.userData.clear;
}

// Where the body colour is now: the split-off mesh, the paint's own material, or still inside the shared skin.
export const bodyMaterial = S => S.split?.material || S.panel || S.skin;

export function paint(S, style) {
  const P = PAINT[S.id],
    custom = !!(lookOption('paint', style.paint)?.color || FINISH[style.finish]) || PANELS.some(k => style[k] !== 'stock');
  if (custom && !S.split && S.shared.length) split(S, P);
  if (!custom && S.split) join(S);
  if (P.livery && custom) mask(S, P);
  for (const m of new Set([...S.painted.map(o => o.material), S.split?.material].filter(Boolean))) drawCoat(S, m, style);
  const c = lookOption('paint', style.paint)?.color,
    dark = c && new T.Color(c),
    h = {};
  dark?.getHSL(h);
  if (P.lines)
    recolor(
      partMeshes([S.body], P.lines),
      P.lines,
      c ? { color: dark.clone().multiplyScalar(0.12), rough: 0.4, metal: 0.1 } : null,
    );
  if (P.stripes) {
    const l = h.l > 0.32 ? h.l * 0.42 : h.l * 1.5 + 0.16;
    recolor(
      partMeshes([S.body], P.stripes),
      P.stripes,
      c ? { color: new T.Color().setHSL(h.h, h.s * 0.8, l), rough: 0.35, metal: 0.2 } : null,
    );
  }
}

function split(S, P) {
  // the shared skins stay as they are; the paint's triangles are hidden there and drawn by a copy
  const solid = { pos: [], nor: [], col: [], skin: [] };
  for (const mesh of S.shared) {
    const hit = pick(mesh, P.skin);
    cut(mesh, 'paint', hit);
    const g = mesh.geometry,
      A = g.attributes,
      I = mesh.userData.whole.array;
    for (let t = 0; t < hit.length; t++)
      if (hit[t])
        for (let k = 0; k < 3; k++) {
          const i = I[t * 3 + k];
          solid.pos.push(A.position.getX(i), A.position.getY(i), A.position.getZ(i));
          solid.nor.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i));
          solid.col.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i));
          solid.skin.push(A.aSkin.getX(i), A.aSkin.getY(i));
        }
  }
  const g = new T.BufferGeometry();
  for (const [n, l, s] of [
    ['position', solid.pos, 3],
    ['normal', solid.nor, 3],
    ['color', solid.col, 3],
    ['aSkin', solid.skin, 2],
  ])
    g.setAttribute(n, new T.Float32BufferAttribute(l, s));
  const m = likeSkin(S.shared[0].material, S.lite ? T.MeshStandardMaterial : T.MeshPhysicalMaterial),
    mesh = (S.split = new T.Mesh(g, m));
  mesh.name = 'custom paint';
  mesh.userData.custom = true;
  mesh.userData.parts = [[partsOf(S.shared[0]).find(p => P.skin.test(p[0]))[0], 0, solid.pos.length / 3]]; // keeps its name, so a factory wing can still be found in it
  mesh.castShadow = mesh.receiveShadow = !S.lite;
  S.adopt(m);
  S.body.add(mesh);
  S.trim();
}
function join(S) {
  const m = S.split;
  S.split = null;
  m.removeFromParent();
  S.release(m.material);
  m.geometry.dispose();
  m.material.dispose();
  for (const o of S.shared) cut(o, 'paint', null);
  S.trim();
}

// ---- The 350Z wears a livery that is one picture: paint, windows, lamps and rubber together. Find the paint in it once, and keep
// that in the picture's see-through channel (which the opaque body never uses): 0 = paint, 255 = leave alone.
const pixels = image => {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(image, 0, 0);
  return x.getImageData(0, 0, c.width, c.height).data;
};
function mask(S, P) {
  const m = S.painted.find(o => P.livery.test(o.name))?.material;
  if (!m || S.livery) return;
  const from = m.map,
    { width: w, height: h } = from.image,
    px = pixels(from.image),
    finish = pixels(m.roughnessMap.image),
    n = w * h;
  const kind = new Uint8Array(n); // 1 paint, 2 window, 0 the rest
  for (let i = 0; i < n; i++) {
    const r = px[i * 4],
      g = px[i * 4 + 1],
      b = px[i * 4 + 2],
      white = Math.min(r, g, b) > 239 && finish[i * 4 + 2] < 70,
      navy = b > 60 && b > r * 2.1 && r < 60,
      red = r > 183 && g < 45 && b < 80,
      acid = r > 200 && g > 215 && b < 120;
    kind[i] = white || navy || red || acid ? 1 : r < 48 && b < 66 && finish[i * 4 + 1] < 62 && finish[i * 4 + 2] > 55 ? 2 : 0;
  }
  // Close the paint over thin things inside it (letters, door gaps): grow it, then shrink it back. The unused black round the pieces
  // counts as paint, or letters that a piece's edge cuts through would stay.
  const reach = Math.max(2, Math.round((w / 1024) * 3));
  let area = kind.map((k, i) => (k === 1 || px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2] < 12 ? 1 : 0));
  const slide = (from, step, want) => {
    const to = from.slice();
    for (let i = reach * w; i < n - reach * w; i++)
      if (from[i] !== want)
        for (let k = -reach; k <= reach; k++)
          if (from[i + k * step] === want) {
            to[i] = want;
            break;
          }
    return to;
  };
  const near = slide(slide(kind, 1, 1), w, 1);
  for (const want of [1, 0]) area = slide(slide(area, 1, want), w, want);
  for (let i = 0; i < n; i++)
    if (area[i] && near[i] === 1 && kind[i] !== 1 && !(px[i * 4 + 1] > 95 && px[i * 4] - px[i * 4 + 2] > 90)) kind[i] = 1; // the gold badge stays
  // Then two steps outwards: over the soft light edges but not into the lamps, and into the unused black, so no seam shows.
  for (let round = 0; round < 2; round++) {
    const was = kind.slice();
    for (let i = w; i < n - w; i++)
      if (
        was[i] !== 1 &&
        ((px[i * 4] > 80 && (px[i * 4 + 1] > 80 || px[i * 4 + 1] < px[i * 4] * 0.6) && finish[i * 4 + 2] < 88) ||
          px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2] < 12) &&
        (was[i - 1] === 1 || was[i + 1] === 1 || was[i - w] === 1 || was[i + w] === 1)
      )
        kind[i] = 1;
  }
  // Soft edges: at the border the picture shows its dark neighbour's colour, and the paint fades over one step.
  const round8 = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1],
    old = px.slice();
  for (let i = w + 1; i < n - w - 1; i++) {
    let paint = kind[i] === 1 ? 2 : 0,
      m = 0,
      r = 0,
      g = 0,
      b = 0;
    for (const d of round8) {
      const q = i + d;
      if (kind[q] === 1) paint++;
      else {
        m++;
        r += old[q * 4];
        g += old[q * 4 + 1];
        b += old[q * 4 + 2];
      }
    }
    px[i * 4 + 3] = 255 - paint * 25.5;
    if (kind[i] === 1 && m) {
      px[i * 4] = r / m;
      px[i * 4 + 1] = g / m;
      px[i * 4 + 2] = b / m;
    }
  }
  const map = new T.DataTexture(new Uint8Array(px), w, h);
  for (const k of ['wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'colorSpace', 'flipY', 'generateMipmaps', 'channel'])
    map[k] = from[k];
  map.needsUpdate = true;
  S.livery = { m, from, map, kind, clean: new Uint8Array(px) };
  m.userData.masked = true;
  m.addEventListener('dispose', () => map.dispose()); // the picture goes when the whole car does
  m.map = map;
  m.needsUpdate = true;
}

export function tint(S, style) {
  const P = PAINT[S.id],
    dark = TINT[style.tint];
  if (P.livery) {
    // its windows are in the picture
    if (dark) mask(S, P);
    const L = S.livery;
    if (!L) return;
    const out = L.map.image.data,
      k = dark ?? 1;
    for (let i = 0; i < L.kind.length; i++)
      if (L.kind[i] === 2) for (let c = 0; c < 3; c++) out[i * 4 + c] = L.clean[i * 4 + c] * k;
    L.map.needsUpdate = true;
    return;
  }
  const meshes = partMeshes([S.body], P.glass),
    clear = meshes.filter(o => o.material.transparent),
    solid = meshes.filter(o => !o.material.transparent);
  recolor(solid, P.glass, dark ? shade(new T.Color(0x0d1016).multiplyScalar(dark * 1.4), 0.05, 0.25) : null);
  for (const { material: m } of clear) {
    const kept = (m.userData.clearGlass ||= { color: m.color.clone(), opacity: m.opacity }); // see-through glass really gets darker
    m.color.copy(kept.color);
    m.opacity = kept.opacity;
    if (dark) {
      m.color.multiplyScalar(dark);
      m.opacity = 1 - (1 - kept.opacity) * (dark + 0.02) * 0.85;
    }
  }
}
export function forget(S) {
  const L = S.livery;
  if (L) {
    L.m.map = L.from;
    L.m.userData.masked = false;
    L.map.dispose();
    S.livery = null;
  }
}
export const paintParts = (S, P = PAINT[S.id]) =>
  partMeshes([S.body], P.skin).reduce(
    (o, m) => {
      (m.userData.parts ? o.shared : o.own).push(m);
      return o;
    },
    { shared: [], own: [] },
  );
