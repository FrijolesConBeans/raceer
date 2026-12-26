// The custom look of a car: dressUp(look3d, style). look3d is what models.js and ours.js build, before or after kit.js mounts it; style
// is DEFAULT_LOOK from custom-options.js with changes. Call it as often as you like: it only touches what differs from last time,
// throws away what it replaces, and DEFAULT_LOOK gives back exactly the car as it came.
import { DEFAULT_LOOK } from './custom-options.js';
import { aero, repaintAero, trim } from './custom-aero.js';
import { glow, plate } from './custom-extras.js';
import { forget, paint, paintParts, tint } from './custom-paint.js';
import { rims } from './custom-rims.js';
import { calipers, lamps, stance, tires } from './custom-details.js';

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
    home: look.wheels.map(w => w.position.x), // where the wheels stand from the factory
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
  delete want.blower; // that is another model of the car: see charger.js
  let S = cars.get(look.group);
  if (!S) {
    if (Object.keys(DEFAULT_LOOK).every(k => want[k] === DEFAULT_LOOK[k])) return;
    cars.set(look.group, (S = state(look)));
  }
  const was = S.worn,
    changed = (...keys) => keys.some(k => want[k] !== was[k]),
    body = changed('paint', 'finish', 'hood', 'roof', 'fenders'),
    glass = changed('tint'),
    parts = changed('spoiler', 'splitter', 'skirts', 'diffuser', 'scoop', 'flares', 'canards', 'exhaust', 'kit') || (look.id === 'gt' && changed('paint', 'hood')), // (the 350Z's scoop goes from blue to painted)
    wheels = changed('rims', 'rimColor'),
    light = changed('glow');
  S.worn = want;
  if (body) {
    paint(S, want);
    if (!parts) repaintAero(S);
  }
  if (glass) tint(S, want);
  if (wheels) rims(S, want);
  if (parts) aero(S, want);
  if (light) glow(S, want);
  if (changed('tires')) tires(S, want);
  if (changed('caliper')) calipers(S, want);
  if (changed('headlights', 'taillights')) lamps(S, want, look);
  if (light || changed('ride', 'stance')) stance(S, want, look);
  if (body || want.plate !== was.plate) plate(S, want);
  if (S.livery && want.paint === 'stock' && want.finish === 'stock' && ['hood', 'roof', 'fenders'].every(k => want[k] === 'stock') && want.tint === 'stock') forget(S);
}
