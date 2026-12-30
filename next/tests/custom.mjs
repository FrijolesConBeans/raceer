// The custom looks, on the real cars but without a screen: everything fits every car, costs what it may, and comes off without a trace.
// How it looks is for next/tools/custom-look.mjs. Skipped where three.js isn't installed (see next/tools/drive.mjs for the setup).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { test } from 'node:test';

let three;
try {
  three = new URL(
    './',
    nodeModule
      .createRequire(new URL('../tools/x.js', import.meta.url))
      .resolve('three')
      .replace(/^/, 'file://')
      .replace('three.cjs', ''),
  ).href;
} catch {}
const skip = !three || !nodeModule.registerHooks ? 'needs three.js in next/tools and Node 22.15' : false;
let T, dressUp, unavailable, DEFAULT_LOOK, LOOKS_FOR_SALE, build, mount, CARS, createDirt;
const IDS = ['kaze', 'suzume', 'tsubame', 'gt', 'c5', 'a80', 'm4', 'svj', 'charger', 'charger67', 'mustang', 'jeep', 'gtwide'];
const carOf = id => ({ charger67: 'charger', gtwide: 'gt' })[id] || id; // two cars have a second body

if (!skip) {
  // the browser's three.js addresses, and just enough of a page to load the models and "draw" pictures
  nodeModule.registerHooks({
    resolve(name, from, next) {
      if (name === 'three') return { url: three + 'three.module.js', shortCircuit: true, format: 'module' };
      if (name.startsWith('three/addons/'))
        return { url: new URL('../examples/jsm/' + name.slice(13), three).href, shortCircuit: true, format: 'module' };
      const r = next(name, from);
      return /\/next\/(cars|drive|light)\//.test(r.url) ? { ...r, format: 'module' } : r;
    },
  });
  const context = () =>
    new Proxy(
      {},
      {
        get: (t, k) =>
          k in t
            ? t[k]
            : k === 'getImageData'
              ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(250) })
              : /Gradient/.test(k)
                ? () => ({ addColorStop() {} })
                : () => {},
        set: (t, k, v) => ((t[k] = v), true),
      },
    );
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: context }) };
  globalThis.self = globalThis;
  globalThis.ProgressEvent = class {};
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8, close() {} });
  globalThis.Image = class { height = 1; set src(_) { queueMicrotask(() => (this.onload || this.onerror)?.()); } }; // the loader asks whether this browser can show WebP
  globalThis.Request = class {
    constructor(url) {
      this.url = String(url);
    }
  };
  const fetched = globalThis.fetch;
  globalThis.fetch = async (r, o) => {
    const url = String(r.url || r);
    return url.startsWith('file:') ? new Response(readFileSync(new URL(url))) : fetched(url, o);
  };
  T = await import('three');
  ({ dressUp } = await import('../cars/custom.js'));
  ({ DEFAULT_LOOK, LOOKS_FOR_SALE, unavailable } = await import('../cars/custom-options.js'));
  ({ mount } = await import('../cars/kit.js'));
  ({ CARS } = await import('../drive/cars.js'));
  ({ createDirt } = await import('../cars/dirt.js'));
  const [theirs, ours] = [await import('../cars/models.js'), await import('../cars/ours.js')];
  build = (id, o) => (IDS.indexOf(id) < 3 ? ours : theirs).build(id, o);
}

const FULL = {
  paint: 'gulf',
  finish: 'pearl',
  rims: 'swanga',
  rimColor: 'gold',
  tint: 'limo',
  glow: 'purple',
  plate: 'HTX 713',
  spoiler: 'gt',
  splitter: 'race',
  skirts: 'race',
  diffuser: 'race',
  hood: 'carbon',
  roof: 'black',
  fenders: 'red',
  kit: 'gold',
  tires: 'white',
  caliper: 'yellow',
  ride: 'slam',
  stance: 'show',
  headlights: 'violet',
  taillights: 'ice',
  scoop: 'ram',
  flares: 'race',
  canards: 'race',
  exhaust: 'burnt',
};
const meshes = car => {
  const list = [];
  car.group.traverse(o => {
    if (o.isMesh) list.push(o);
  });
  return list;
};
const cost = car =>
  meshes(car).reduce(
    (s, o) => (o.visible ? [s[0] + 1, s[1] + (o.geometry.index || o.geometry.attributes.position).count / 3] : s),
    [0, 0],
  );
const sum = a => {
  let h = a.length;
  for (let i = 0; i < a.length; i++) h = (Math.imul(h, 31) + ((a[i] * 1e4) | 0)) | 0;
  return h;
};
// Everything that decides how a car is drawn.
const portrait = car =>
  meshes(car).map(o => {
    const g = o.geometry,
      m = o.material,
      c = m.userData.coat;
    return [
      o.name,
      o.visible,
      o.parent.children.indexOf(o),
      sum(g.attributes.position.array),
      g.index && sum(g.index.array),
      g.attributes.color && sum(g.attributes.color.array),
      g.attributes.aSkin && sum(g.attributes.aSkin.array),
      m.color.getHex(),
      m.opacity,
      m.roughness,
      m.metalness,
      m.clearcoat,
      m.clearcoatRoughness,
      m.map?.uuid,
      m.side,
      c ? c.coatOn.value.lengthSq() + c.coatHow.value.lengthSq() : 0,
    ].join();
  });

for (const id of IDS)
  for (const lite of [false, true])
    test(`${id}${lite ? ' lite' : ''}: every look fits, and comes off again`, { skip }, async () => {
      const car = await build(id, { lite }),
        before = portrait(car),
        stock = cost(car),
        sides = car.sides.size,
        known = new Set(),
        live = new Set();
      for (const o of meshes(car)) {
        known.add(o.geometry);
        known.add(o.material);
        if (o.material.map) known.add(o.material.map);
      }
      // (the pool of light is one picture for all cars, and stays)
      const watch = () => {
        for (const o of meshes(car))
          for (const x of [o.geometry, o.material, o.name === 'custom glow' ? null : o.material.map])
            if (x && !known.has(x)) {
              known.add(x);
              live.add(x);
              x.addEventListener('dispose', () => live.delete(x));
            }
      };
      dressUp(car, {});
      assert.deepEqual(portrait(car), before, 'the default look changes nothing');
      for (const [slot, { options }] of Object.entries(LOOKS_FOR_SALE))
        for (const o of options) {
          if (unavailable(carOf(id))[slot]?.includes(o.id)) continue;
          dressUp(car, { [slot]: o.id });
          watch();
          for (const m of meshes(car))
            if (m.userData.custom) {
              const g = m.geometry;
              for (const k of ['position', 'normal'])
                assert(g.attributes[k]?.array.every(Number.isFinite) ?? k === 'normal', `${slot} ${o.id}: a broken number`);
              g.computeBoundingBox();
              const b = g.boundingBox;
              if (!/rim|glow|paint/.test(m.name))
                assert(
                  b.min.y > 0.08 && b.max.y < (id === 'jeep' ? 2.1 : 1.75) && b.max.x < 1.2 && (o.id === 'cannon' || /lamp/.test(m.name) || Math.abs(b.max.x + b.min.x) < 0.01),
                  `${slot} ${o.id}: ${m.name} is out of place`,
                );
            }
        }
      dressUp(car, { spoiler: 'gt' });
      const plain = cost(car)[1];
      dressUp(car, { spoiler: 'gt', paint: 'gulf' });
      if (id !== 'gt') assert.equal(cost(car)[1], plain, 'a factory wing goes on painted cars too'); // (new paint brings the 350Z a plate)
      dressUp(car, FULL);
      watch();
      const all = cost(car);
      assert(all[0] - stock[0] <= 16, `${all[0] - stock[0]} extra draws`);
      assert(all[1] - stock[1] <= 24000, `${all[1] - stock[1]} extra triangles`);
      const count = live.size;
      for (let i = 0; i < 4; i++) {
        dressUp(car, { ...FULL, paint: 'rose', finish: 'matte', rims: 'mesh', spoiler: 'duck', plate: 'A' + i });
        watch();
        dressUp(car, FULL);
        watch();
      }
      assert.equal(live.size, count, 'nothing piles up');
      dressUp(car, FULL);
      watch();
      assert.equal(live.size, count);
      dressUp(car, DEFAULT_LOOK);
      assert.deepEqual(portrait(car), before, 'back to exactly the car it was');
      assert.equal(live.size, 0, 'everything was thrown away');
      assert.equal(car.sides.size, sides);
    });

test('rims sit in the tyre, the same on both sides', { skip }, async () => {
  for (const id of IDS) {
    const car = await build(id);
    for (const { id: rims } of LOOKS_FOR_SALE.rims.options.slice(1)) {
      dressUp(car, { rims });
      const size = car.wheels.map(w => {
        let r = 0,
          x = 0;
        for (const o of w.children)
          if (o.userData.custom) {
            const p = o.geometry.attributes.position;
            for (let i = 0; i < p.count; i++) {
              r = Math.max(r, Math.hypot(p.getY(i), p.getZ(i)));
              x = Math.abs(p.getX(i)) > Math.abs(x) ? p.getX(i) : x;
            }
          }
        return [r, x];
      });
      for (const i of [0, 2]) {
        assert(
          size[i][0] < CARS[carOf(id)].wheelRadius * 0.8 && size[i][0] > CARS[carOf(id)].wheelRadius * 0.6,
          `${id} ${rims} ${size[i][0]}`,
        );
        assert(size[i][1] > 0 && Math.abs(size[i][1] + size[i + 1][1]) < 0.004, `${id} ${rims}: left and right differ`);
        assert(size[i][1] < (rims === 'swanga' ? 0.36 : 0.19), `${id} ${rims} sticks out ${size[i][1]}`);
      }
    }
  }
});

test('works on a mounted car that already has dirt and street light, and from the seat', { skip }, async () => {
  for (const id of ['kaze', 'm4']) {
    const look = await build(id),
      car = mount(look, CARS[carOf(id)]);
    createDirt(car.holder, CARS[carOf(id)]);
    dressUp(car, FULL);
    const paint = meshes(car).find(o => o.name === 'custom paint');
    assert(paint);
    const sh = {
      uniforms: {},
      vertexShader: T.ShaderLib.physical.vertexShader,
      fragmentShader: T.ShaderLib.physical.fragmentShader,
    };
    paint.material.onBeforeCompile(sh);
    assert(sh.uniforms.dirtOn && sh.uniforms.coatOn, 'new paint gets dirty too');
    assert(
      sh.fragmentShader.indexOf('coatColor,coatA') < sh.fragmentShader.indexOf('dirtTint,dirtA'),
      'dirt lies on top of the paint',
    );
    car.setInside(true);
    if (id === 'kaze') assert.equal(paint.material.side, T.FrontSide);
    car.setInside(false);
    assert.equal(paint.material.side, T.DoubleSide);
    dressUp(look, {});
    assert(!meshes(car).some(o => o.userData.custom), 'the car is the same one before and after mounting');
  }
});

test('the Charger is the model its engine and dash say', { skip }, async () => {
  const { variant } = await import('../cars/charger.js');
  assert.deepEqual(variant('gt', { blower: false }), {});
  assert.deepEqual(variant('charger', null), { body: 'charger', dash: 'chrome' });
  assert.deepEqual(variant('charger', { ...DEFAULT_LOOK, blower: false }), { body: 'charger67', dash: 'chrome' });
  assert.deepEqual(variant('charger', { ...DEFAULT_LOOK, blower: true }), { body: 'charger', dash: 'chrome' });
  assert.deepEqual(variant('charger', { ...DEFAULT_LOOK, blower: false, dash: 'walnut' }), { body: 'charger67', dash: 'walnut' });
  for (const dash of ['chrome', 'walnut']) assert((await (await build('charger', { body: 'charger67', dash })).cabin()).isGroup);
});

test('the shop has a close-up for everything it sells, on every car', { skip }, async () => {
  const { viewOf } = await import('../ui/views.js'),
    { PART_LIST } = await import('../career/street-catalog.js');
  for (const id of IDS) {
    const car = mount(await build(id), CARS[carOf(id)]);
    for (const what of [...Object.keys(LOOKS_FOR_SALE).filter(k => k !== 'dash'), ...Object.keys(PART_LIST), 'plate', 'diff', 'blower']) {
      const v = viewOf(what, car);
      assert(v && [...v.at, v.yaw, v.pitch, v.far, ...(v.part || [])].every(Number.isFinite), `${id} ${what}`);
      assert(v.far >= 1.5 && v.far < 8 && Math.abs(v.at[0]) < 1.3 && Math.abs(v.at[2]) < 3.4 && v.at[1] > 0.1 && v.at[1] < 1.4, `${id} ${what} looks past the car`);
    }
  }
});

test('ride height moves the body and leaves the wheels on the road', { skip }, async () => {
  const car = mount(await build('m4'), CARS.m4),
    where = () => [car.group.position.y, car.wheels[0].position.y + car.group.position.y, car.eye.y].map(x => +x.toFixed(4)),
    [body, wheel, eye] = where();
  dressUp(car, { ride: 'slam', stance: 'show' });
  assert.deepEqual(where(), [body - 0.056, wheel, eye - 0.056].map(x => +x.toFixed(4)));
  dressUp(car, {});
  assert.deepEqual(where(), [body, wheel, eye]);
});
