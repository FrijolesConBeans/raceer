// The custom look of a car: dressUp(look3d, style). look3d is what models.js and ours.js build, before or after kit.js mounts it; style
// is DEFAULT_LOOK from custom-options.js with changes. Call it as often as you like: it only touches what differs from last time,
// throws away what it replaces, and DEFAULT_LOOK gives back exactly the car as it came.
import { DEFAULT_LOOK } from './custom-options.js';
import { aero, repaintAero, trim } from './custom-aero.js';
import { glow, plate } from './custom-extras.js';
import { forget, paint, paintParts, tint } from './custom-paint.js';
import { rims } from './custom-rims.js';

const cars = new WeakMap(); // one state per car, found by its group, which mount() keeps

function state(look) {
  const body = look.group.children[0],
    { shared, own } = paintParts({ id: look.id, body }),
    skins = body.children.filter(o => o.isMesh && o.userData.parts && !/zBody/.test(o.material.onBeforeCompile.toString())); // not the C5's hood, which hides from the seat
  const S = {
    look,
    id: look.id,
    body,
    shared,
    painted: own,
    skin: skins.sort((a, b) => b.material.side - a.material.side)[0].material,
    worn: { ...DEFAULT_LOOK },
    split: null,
    panel: null,
  };
  S.lite = !own.concat(shared).some(o => o.receiveShadow);
  S.panel = shared.length ? null : own[0]?.material;
  if (look.id === 'gt') S.panel = own.find(o => o.name === 'Pearl white')?.material || null;
  S.meshes = () =>
    [...body.children.filter(o => o.isMesh && !o.userData.custom && o.geometry.attributes.normal), S.split].filter(Boolean);
  S.trim = () => trim(S, S.worn);
  S.adopt = m => look.sides?.set(m, look.sides.get(S.skin) ?? m.side);
  S.release = m => look.sides?.delete(m); // the cockpit view makes these one-sided too
  return S;
}

export function dressUp(look, style) {
  const want = { ...DEFAULT_LOOK, ...style };
  let S = cars.get(look.group),
    differs = keys => keys.some(k => want[k] !== S.worn[k]);
  if (!S) {
    if (Object.keys(DEFAULT_LOOK).every(k => want[k] === DEFAULT_LOOK[k])) return;
    cars.set(look.group, (S = state(look)));
  }
  const was = S.worn,
    body = differs(['paint', 'finish']),
    glass = differs(['tint']),
    parts = differs(['spoiler', 'splitter', 'skirts', 'diffuser']),
    wheels = differs(['rims', 'rimColor']),
    light = differs(['glow']);
  S.worn = want;
  if (body) {
    paint(S, want);
    if (!parts) repaintAero(S);
  }
  if (glass) tint(S, want);
  if (wheels) rims(S, want);
  if (parts) aero(S, want);
  if (light) glow(S, want);
  if (body || want.plate !== was.plate) plate(S, want);
  if (S.livery && want.paint === 'stock' && want.finish === 'stock' && want.tint === 'stock') forget(S);
}

// Looks not sold for a car: { slot: [ids] }. Only the A80 and the SVJ have windows that show a tint: the others leave the factory nearly black,
// so it would cost money and change nothing you can see.
export const unavailable = id => id === 'a80' || id === 'svj' ? {} : { tint: ['light', 'dark', 'limo'] };
