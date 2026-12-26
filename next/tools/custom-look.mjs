// Pictures of cars with looks fitted, on a plain lit stage: one sheet per job in next/tools/out/look-*.jpg.
//   node next/tools/custom-look.mjs kaze:race gt:street:side,rear34 svj:{"paint":"gulf"}:front34 m4:race:front34:lite
// A job is car : style : views : flags. Style = a name from STYLES or JSON. Flags: lite, inside (with the cockpit), night, draws,
// cut (no floor or background, a PNG: the pictures in ui/pics/fleet.webp are views 62/5/7.4/0/.6/0 of that).
// A view is a name from VIEWS, or yaw/pitch/distance/x/y/z/lens (degrees, metres; 0 looks at the nose, 90 at the car's left side).
// SIZE=640x360 is one picture, COLS=2 pictures side by side. Setup as in drive.mjs, with CHROME_PATH if Chrome is elsewhere.
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)),
  out = root + 'next/tools/out/';
const need = createRequire(import.meta.url),
  { chromium } = need('playwright'),
  three = resolve(dirname(need.resolve('three')), '..');
const [W, H] = (process.env.SIZE || '640x360').split('x').map(Number),
  COLS = +(process.env.COLS || 2);
const VIEWS = {
  front34: [-38, 12, 7.2, 0, 0.55, 0],
  rear34: [-142, 14, 7.2, 0, 0.6, 0],
  side: [-90, 4, 7.4, 0, 0.6, 0],
  front: [0, 6, 6.6, 0, 0.6, 0],
  rear: [180, 8, 6.6, 0, 0.6, 0],
  left34: [38, 12, 7.2, 0, 0.55, 0],
  top: [-140, 50, 7.4, 0, 0.5, 0],
  low: [-30, 3, 5, 0, 0.35, 0.6],
  tail: [-150, 16, 3.6, 0, 0.75, -1.9],
  nose: [-28, 8, 3.4, 0, 0.35, 1.9],
  sill: [-62, 4, 3.4, -0.8, 0.3, 0],
  wheel: [-80, 4, 1.9, -0.85, 0.36, 1.3],
  wheel2: [-118, 6, 1.9, -0.85, 0.36, -1.3],
  under: [-160, -6, 3.4, 0, 0.35, -1.9],
};
const STYLES = {
  stock: {},
  street: {
    paint: 'gulf',
    finish: 'metallic',
    rims: 'mesh',
    rimColor: 'bronze',
    tint: 'dark',
    glow: 'blue',
    plate: 'GUS 713',
    spoiler: 'street',
    splitter: 'street',
    skirts: 'street',
    diffuser: 'street',
  },
  race: {
    paint: 'brick',
    finish: 'gloss',
    rims: 'five',
    rimColor: 'silver',
    tint: 'dark',
    glow: 'none',
    plate: 'H TOWN',
    spoiler: 'gt',
    splitter: 'race',
    skirts: 'race',
    diffuser: 'race',
  },
  slab: {
    paint: 'plum',
    finish: 'pearl',
    rims: 'swanga',
    rimColor: 'chrome',
    tint: 'limo',
    glow: 'purple',
    plate: 'SLAB 84',
    spoiler: 'lip',
  },
  duck: {
    paint: 'chalk',
    finish: 'satin',
    rims: 'dish',
    rimColor: 'gold',
    tint: 'light',
    spoiler: 'duck',
    plate: '',
    splitter: 'street',
    skirts: 'street',
  },
};

const types = { '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const html = `<!DOCTYPE html><body style="margin:0"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></body>`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
page.on('pageerror', e => console.error('PAGE', e.stack || e));
page.on('console', e => {
  if (/error|warning/.test(e.type())) console.error('PAGE', e.text().slice(0, 1500));
});
await page.route('**/*', async route => {
  const path = new URL(route.request().url()).pathname;
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
  try {
    await route.fulfill({
      body: await readFile(path.startsWith('/three/') ? three + path.slice(6) : root + path.slice(1)),
      contentType: types[extname(path)] || 'application/octet-stream',
    });
  } catch {
    await route.fulfill({ status: 404, body: '' });
  }
});
await page.goto('http://127.0.0.1/');

await page.evaluate(async () => {
  const T = await import('three'),
    [{ mount }, { CARS }, models, ours, { dressUp }] = await Promise.all(
      ['/next/cars/kit.js', '/next/drive/cars.js', '/next/cars/models.js', '/next/cars/ours.js', '/next/cars/custom.js'].map(
        f => import(f),
      ),
    );
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  // The studio the paint reflects: a grey room, long lamps above, a bright panel on one side.
  const room = new T.Scene(),
    panel = (w, h, d, x, y, z, v, tint = 0xffffff) => {
      const m = new T.Mesh(
        new T.BoxGeometry(w, h, d),
        new T.MeshBasicMaterial({ color: new T.Color(tint).multiplyScalar(v), side: T.DoubleSide }),
      );
      m.position.set(x, y, z);
      room.add(m);
    };
  panel(30, 14, 30, 0, 6.9, 0, 0.045, 0xbfd0e6);
  panel(30, 0.1, 30, 0, 0, 0, 0.06);
  for (const s of [-1, 1]) {
    panel(0.1, 1.2, 26, s * 14.5, 1.6, 0, 0.55, 0xd8e4f4);
    panel(26, 1.2, 0.1, 0, 1.6, s * 14.5, 0.55, 0xd8e4f4);
  }
  for (const x of [-4, 0, 4]) panel(0.7, 0.1, 12, x, 7, 0, 9);
  panel(0.1, 3, 12, -14, 4, 0, 1.6, 0xffe2c0);
  panel(12, 2.5, 0.1, 0, 3.5, 14, 1.2, 0xcfe2ff);
  const pmrem = new T.PMREMGenerator(renderer),
    env = pmrem.fromScene(room, 0.01).texture;
  const scene = new T.Scene();
  scene.environment = env;
  const floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const sun = new T.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-4, 7, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  sun.shadow.bias = -0.001;
  scene.add(sun);
  let car = null,
    key = '';
  window.look = async ({ id, style, views, lite, inside, night, cut, W, H, COLS }) => {
    const k = [id, lite, style.dash].join();
    if (k !== key) {
      if (car) scene.remove(car.holder);
      car = mount(await (/kaze|suzume|tsubame/.test(id) ? ours : models).build(id, { lite, ...(/^charger/.test(id) && { dash: style.dash || 'chrome' }) }), CARS[{ charger67: 'charger', gtwide: 'gt' }[id] || id]);
      car.holder.position.y = -car.group.position.y;
      car.has = false;
      scene.add(car.holder);
      key = k;
      car.group.traverse(o => {
        if (o.isSprite) o.material.opacity = 0.1;
      });
    }
    scene.environmentIntensity = night ? 0.12 : 1;
    sun.intensity = night ? 0.05 : 1.6;
    floor.material.color.set(night ? 0x30343a : 0x7b8087);
    scene.background = cut ? null : new T.Color(night ? 0x0a0c10 : 0x9aa3ad);
    const t0 = performance.now();
    dressUp(car, style);
    const ms = performance.now() - t0;
    if (inside && !car.has) {
      car.has = true;
      await car.cabin();
    }
    car.setInside(!!inside);
    const canvas = document.createElement('canvas'),
      rows = Math.ceil(views.length / COLS);
    canvas.width = W * Math.min(COLS, views.length);
    canvas.height = H * rows;
    const x = canvas.getContext('2d');
    renderer.setSize(W, H, false);
    const camera = new T.PerspectiveCamera(inside ? 66 : 30, W / H, 0.05, 80);
    let info;
    views.forEach(([yaw, pitch, far, tx, ty, tz, fov = 30], i) => {
      if (!inside && camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      const a = (yaw * Math.PI) / 180,
        b = (pitch * Math.PI) / 180;
      if (inside) {
        camera.position.copy(car.eye).add(car.holder.position);
        camera.rotation.set(0, Math.PI + a, 0, 'YXZ');
        camera.rotation.x = b;
      } else {
        camera.position.set(
          tx + Math.sin(a) * Math.cos(b) * far,
          Math.max(0.05, ty + Math.sin(b) * far),
          tz + Math.cos(a) * Math.cos(b) * far,
        );
        camera.lookAt(tx, ty, tz);
      }
      floor.visible = camera.position.y > 0.06 && !cut;
      renderer.render(scene, camera);
      info = { ...renderer.info.render };
      x.drawImage(renderer.domElement, (i % COLS) * W, ((i / COLS) | 0) * H);
    });
    let draws = 0,
      tris = 0;
    car.group.traverse(o => {
      let seen = o.isMesh;
      for (let p = o; seen && p; p = p.parent) seen = p.visible;
      if (seen) {
        draws++;
        tris += (o.geometry.index || o.geometry.attributes.position).count / 3;
      }
    });
    return {
      url: canvas.toDataURL(cut ? 'image/png' : 'image/jpeg', 0.9),
      draws,
      tris,
      ms: Math.round(ms),
      memory: { ...renderer.info.memory },
      programs: renderer.info.programs.length,
    };
  };
});

let n = 0;
for (const job of process.argv.slice(2)) {
  const [, id, rest] = /^(\w+):?(.*)$/.exec(job),
    json = rest.startsWith('{') ? rest.slice(0, rest.lastIndexOf('}') + 1) : rest.split(':')[0],
    [views, flags = ''] = rest.slice(json.length + 1).split(':');
  const style = json.startsWith('{') ? JSON.parse(json) : STYLES[json || 'stock'],
    at = (views || 'front34,rear34,side,top').split(',').map(v => VIEWS[v] || v.split('/').map(Number));
  const o = await page.evaluate(o => window.look(o), {
    id,
    style,
    views: at,
    lite: /lite/.test(flags),
    inside: /inside/.test(flags),
    night: /night/.test(flags),
    cut: /cut/.test(flags),
    W,
    H,
    COLS,
  });
  const file = `${out}look-${id}-${json.startsWith('{') ? 'custom' + n++ : json || 'stock'}${flags ? '-' + flags : ''}${process.env.TAG || ''}.${/cut/.test(flags) ? 'png' : 'jpg'}`;
  await writeFile(file, Buffer.from(o.url.split(',')[1], 'base64'));
  console.log(
    file.slice(root.length),
    'draws',
    o.draws,
    'triangles',
    o.tris,
    'dressUp',
    o.ms + 'ms',
    'geometries',
    o.memory.geometries,
    'textures',
    o.memory.textures,
  );
}
await browser.close();
