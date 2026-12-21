// Browser renders + scene checks for the Houston map.
// Usage: node tools/inspect/render.mjs [overview] [tiles] [street] [aerial] [scene]   (default: all)
// Needs the game served: node /home/claude/bench/serve.mjs <repo> 8140   (PORT env overrides)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const out = path.join(here, 'out');
const PORT = process.env.PORT || 8140;
const { chromium } = await import('/opt/npm-tools/node_modules/playwright-core/index.mjs');
const data = (await import(pathToFileURL(path.join(root, 'js/houston-data.js')))).default;
const { createHouston } = await import(pathToFileURL(path.join(root, 'js/houston.js')));
const track = createHouston();
const modes = process.argv.slice(2).length ? process.argv.slice(2) : ['overview', 'tiles', 'street', 'aerial', 'scene'];
const LIMIT = +process.env.LIMIT || 1e9;
const slug = s => (s || 'unnamed').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const dir = n => { const d = path.join(out, n); fs.mkdirSync(d, { recursive: true }); return d; };

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/accounts\.google|favicon|ERR_/.test(m.text())) errors.push(m.text()); });
await page.goto(`http://localhost:${PORT}/?course=houston`);
await page.waitForFunction(() => window.__probe?.last && window.__game?.view, null, { timeout: 120000 });
await page.evaluate(() => { window.__game.start(); });
await page.waitForTimeout(1500);
// freeze the game loop; we drive the renderer ourselves
await page.evaluate(async () => {
  window.requestAnimationFrame = () => 0;
  const THREE = await import('three'); window.THREE = THREE;
  const { scene, renderer } = window.__probe;
  window.__S = { scene, renderer, ground: null, fog: scene.fog, hidden: [] };
  scene.traverse(o => { if (o.material?.uniforms?.beam) window.__S.ground = o.material; });
  // hide non-city objects (car, etc): top-level Groups
  for (const c of scene.children) if (c.type === 'Group' || c.isSkinnedMesh) { window.__S.hidden.push(c); c.visible = false; }
  window.__S.origFrag = window.__S.ground.fragmentShader;
  renderer.setPixelRatio(1);
  window.__shot = (o) => {
    const { scene, renderer, ground, fog } = window.__S;
    const { w, h } = o; renderer.setSize(w, h, false);
    let cam;
    if (o.ortho) { const [cx, cz, half] = o.ortho; cam = new THREE.OrthographicCamera(-half * w / h, half * w / h, half, -half, 1, 3000); cam.position.set(cx, 1500, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); }
    else { cam = new THREE.PerspectiveCamera(o.fov || 72, w / h, .1, 2600); cam.position.set(...o.pos); cam.lookAt(...o.look); }
    cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    // The game keeps the sky dome on the player; follow this camera instead, or far views clip the dome into a false 'dark dome'.
    const sky = scene.children.find(c => c.geometry?.parameters?.radius === 2050); if (sky && !o.ortho) sky.position.copy(cam.position);
    const nofog = !!o.nofog;
    scene.fog = nofog ? null : fog;
    if (nofog) { ground.fragmentShader = window.__S.origFrag.replace(/1\.-exp\(-dist\*dist\*[\d.]+\)/, '0.'); ground.needsUpdate = true; }
    if (o.beam) ground.uniforms.beam.value.set(...o.beam);
    const pts = scene.children.filter(c => c.isPoints), pv = pts.map(c => c.visible); if (o.ortho) pts.forEach(c => (c.visible = false));
    renderer.render(scene, cam);
    const c2 = document.createElement('canvas'); c2.width = w; c2.height = h; const g = c2.getContext('2d');
    if (o.bright) g.filter = `brightness(${o.bright}) contrast(1.1)`;
    g.drawImage(renderer.domElement, 0, 0, w, h);
    if (nofog) { ground.fragmentShader = window.__S.origFrag; ground.needsUpdate = true; }
    scene.fog = fog; pts.forEach((c, i) => (c.visible = pv[i]));
    return c2.toDataURL('image/jpeg', .86).split(',')[1];
  };
});
const save = (f, b64) => fs.writeFileSync(f, Buffer.from(b64, 'base64'));
const shot = async o => page.evaluate(o => window.__shot(o), o);
const index = [];
const [bx0, bz0, bx1, bz1] = data.box;

if (modes.includes('overview')) {
  const d = dir('overview'); const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2, half = 860;
  save(path.join(d, 'overview_topdown_whole.jpg'), await shot({ w: 2600, h: 2600, ortho: [cx, cz, half], nofog: true, bright: 2.4 }));
  // wider including freeway/rail/bayou scenery
  save(path.join(d, 'overview_topdown_wide.jpg'), await shot({ w: 2000, h: 2000, ortho: [0, 0, 1300], nofog: true, bright: 2.4 }));
  console.log('overview done');
}
if (modes.includes('tiles')) {
  const d = dir('tiles'); const T = 200, px = 1000; let n = 0;
  for (let gz = 0; gz * T < bz1 - bz0; gz++) for (let gx = 0; gx * T < bx1 - bx0; gx++) {
    if (n++ >= LIMIT) break;
    const x0 = bx0 + gx * T, z0 = bz0 + gz * T;
    save(path.join(d, `tile_r${String(gz).padStart(2, '0')}_c${String(gx).padStart(2, '0')}_x${x0}_z${z0}.jpg`), await shot({ w: px, h: px, ortho: [x0 + T / 2, z0 + T / 2, T / 2], nofog: true, bright: 2.4 }));
  }
  console.log('tiles done', n);
}
// street-level sample points
function streetPoints() {
  const pts = [], used = [];
  const near = (x, z, r) => used.some(u => Math.hypot(u[0] - x, u[1] - z) < r);
  const eye = (x, z, dx, dz, name, tag) => { // right-hand lane, look along dir
    pts.push({ name, tag, x, z, dx, dz }); used.push([x, z]);
  };
  // junctions: major (max width >= 10) first
  const junc = track.crossings.map(c => ({ ...c, mw: Math.max(...c.list.map(r => r.w)) })).sort((a, b) => b.mw - a.mw || b.list.length - a.list.length);
  for (const c of junc) {
    if (c.mw < 10 && pts.length > 90) break;
    if (pts.length >= 110) break;
    if (near(c.p[0], c.p[1], 60)) continue;
    const r = c.list.reduce((a, b) => (a.len > b.len ? a : b)), s = c.p.join() === r.a.join() ? 1 : -1;
    // stand 22 m up the longest road from the junction, look back at it (drive-in view)
    eye(c.p[0] + r.dx * s * 22, c.p[1] + r.dz * s * 22, -r.dx * s, -r.dz * s, r.name + '_at_' + (c.list.find(e => e.name !== r.name)?.name || 'x'), 'junction');
  }
  // mid-segment samples every ~220 m along named roads
  const byName = new Map(); track.roads.forEach(r => { if (r.len > 25) (byName.get(r.name) || byName.set(r.name, []).get(r.name)).push(r); });
  const used2 = [];
  for (const [name, rs] of byName) {
    let last = null;
    rs.sort((a, b) => a.a[0] - b.a[0] + a.a[1] - b.a[1]);
    for (const r of rs) { const mx = (r.a[0] + r.b[0]) / 2, mz = (r.a[1] + r.b[1]) / 2; if (last && Math.hypot(mx - last[0], mz - last[1]) < 240) continue; if (near(mx, mz, 70)) continue; last = [mx, mz]; eye(mx, mz, r.dx, r.dz, name, 'segment'); if (pts.length > 235) break; }
  }
  return pts;
}
if (modes.includes('street')) {
  const d = dir('street'); const pts = streetPoints().slice(0, LIMIT); let i = 0;
  for (const p of pts) {
    const nx = -p.dz, nz = p.dx; // right side in +x east,+z south frame is (-dz, dx)
    const ex = p.x + nx * 1.5, ez = p.z + nz * 1.5;
    const o = { w: 960, h: 540, fov: 72, pos: [ex, 1.1, ez], look: [ex + p.dx * 40, 1.0, ez + p.dz * 40], beam: [ex + p.dx * 1.5, ez + p.dz * 1.5, p.dx, p.dz], bright: 1.15 };
    const f = `street_${p.tag}_${slug(p.name)}_x${Math.round(p.x)}_z${Math.round(p.z)}.jpg`;
    save(path.join(d, f), await shot(o)); index.push(f); i++;
  }
  fs.writeFileSync(path.join(d, 'index.json'), JSON.stringify(pts, null, 1)); console.log('street done', i);
}
if (modes.includes('aerial')) {
  const d = dir('aerial');
  const ang = .601, ux = Math.cos(ang), uz = Math.sin(ang);
  const L = (x, z) => (u, v) => [x + ux * u + uz * v, z + uz * u - ux * v];
  const P = L(12.28, 128.61), B = L(42.57, 415.06), D = L(-191, 421);
  const V = (f, u, v, y) => { const [x, z] = f(u, v); return [x, y, z]; };
  const views = [
    ['daikin_park_from_SW', V(P, -60, -90, 70), V(P, 140, 130, 15)],
    ['daikin_park_from_NE', V(P, 300, 330, 90), V(P, 140, 130, 20)],
    ['daikin_park_marquee_ground', V(P, -8, 60, 1.8), V(P, 20, 20, 9)],
    ['daikin_roof_down', V(P, 142, 140, 420), V(P, 142, 141, 0)],
    ['union_station_front_crawford', V(P, -5, 20, 2), V(P, 14, 55, 8)],
    ['grb_from_south', V(B, -40, -230, 40), V(B, 5, -230, 15)],
    ['grb_from_east', V(B, 60, -40, 25), V(B, -1, -240, 12)],
    ['discovery_green_gate', [-212, 2, 412], [-214, 2.6, 432.5]],
    ['discovery_green_park_lake', V(D, 60, 30, 30), V(D, 20, -10, 0)],
    ['shell_energy_stadium', [242, 50, 796], [502, 12, 656]],
    ['shell_energy_bowl_top', [600, 150, 760], [502, 0, 656]],
    ['grb_roof_top', [150, 160, 560], [-30, 20, 650]],
    ['chase_tower_base', [-546, 15, -165], [-626, 150, -265]],
    ['chase_tower_far', [-300, 100, 220], [-626, 150, -265]],
    ['bayou_north_edge', [100, 80, -400], [100, 0, -640]],
    ['bayou_bridge_main_street', [-142.9, 8, -700], [-142.9, 0, -790]],
    ['freeway_I69_east', [640, 14, 100], [800, 8, 100]],
    ['market_square', [-190, 12, -330], [-200, 8, -300]],
    ['skyline_from_south', [-100, 40, 800], [-400, 100, -100]],
    ['skyline_from_east', [780, 30, 0], [-400, 90, -100]],
    ['start_position', [-24.3, 1.1, 105.6], [-24.3 + 40 * Math.cos(.601), 1, 105.6 + 40 * Math.sin(.601)]],
  ];
  for (const [name, a, b] of views) save(path.join(d, `aerial_${name}.jpg`), await shot({ w: 1280, h: 720, fov: 62, pos: a, look: b, bright: 1.2 }));
  console.log('aerial done');
}
if (modes.includes('scene')) {
  const r = await page.evaluate(() => {
    const { scene, renderer } = window.__S; const T = window.THREE;
    const res = { meshes: [], probe: window.__probe.last, yLevels: [], sunk: {}, floating: {}, hiddenGroups: window.__S.hidden.length };
    const names = ['solid', 'street(ground)', 'glass', 'brick', 'garage', 'stone', 'shop', 'sign'];
    let bi = 0;
    const L = [];
    for (const o of scene.children) {
      if (!(o.isMesh || o.isPoints)) continue; // city objects are direct children of the scene
      const g = o.geometry; g.computeBoundingBox(); const pos = g.attributes.position;
      let name = o.isPoints ? 'halo points (' + pos.count + ' lamps)' : o.isInstancedMesh ? 'tree crowns x' + o.count : g.type === 'SphereGeometry' ? 'sky sphere' : names[bi++];
      res.meshes.push({ name, type: o.type, mat: o.material.type, verts: pos.count, tris: o.isPoints ? 0 : (g.index ? g.index.count / 3 : pos.count / 3), instances: o.isInstancedMesh ? o.count : undefined, frustumCulled: o.frustumCulled, bboxMin: g.boundingBox.min.toArray().map(Math.round), bboxMax: g.boundingBox.max.toArray().map(Math.round), texture: o.material.map ? o.material.map.image?.width + 'x' + o.material.map.image?.height : null });
      if (!o.isMesh || o.isInstancedMesh || !g.index || name === 'sky sphere') continue;
      const p = pos.array, ix = g.index.array, lv = {};
      for (let t = 0; t < ix.length; t += 3) {
        const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, ya = p[a + 1], yb = p[b + 1], yc = p[c + 1];
        const lo = Math.min(ya, yb, yc), hi = Math.max(ya, yb, yc);
        const flat = ya === yb && yb === yc;
        if (flat) { const k = Math.round(ya * 1000) / 1000; const e = (lv[k] ||= { n: 0, x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }); e.n++; for (const q of [a, b, c]) { e.x0 = Math.min(e.x0, p[q]); e.x1 = Math.max(e.x1, p[q]); e.z0 = Math.min(e.z0, p[q + 2]); e.z1 = Math.max(e.z1, p[q + 2]); } }
        if (lo < -.3 && !flat && name !== 'street(ground)') { const k = name + '|' + Math.round(lo * 10) / 10; const e = (res.sunk[k] ||= { n: 0, ex: [Math.round(p[a]), Math.round(p[a + 2])] }); e.n++; }
        // vertical-ish triangle whose bottom edge floats >1.2 m above ground: awnings, landmark glass, signs
        if (!flat && lo > 1.2 && hi - lo < 14) { const k = name + '|' + Math.round(lo); const e = (res.floating[k] ||= { n: 0, ex: [Math.round(p[a]), Math.round(p[a + 2])] }); e.n++; }
      }
      for (const [y, e] of Object.entries(lv)) res.yLevels.push({ batch: name, y: +y, ...e, x0: Math.round(e.x0), x1: Math.round(e.x1), z0: Math.round(e.z0), z1: Math.round(e.z1) });
    }
    const cam = new T.PerspectiveCamera(62, 16 / 9, .1, 3000); cam.position.set(-24, 1.1, 105); cam.lookAt(-24 + 40 * Math.cos(.601), 1, 105 + 40 * Math.sin(.601)); renderer.setSize(960, 540, false); renderer.info.reset(); renderer.render(scene, cam); res.startView = { ...window.__probe.last };
    renderer.info.reset(); cam.position.set(-190, 300, -300); cam.lookAt(-190, 0, -100); renderer.render(scene, cam); res.aerialView = { ...window.__probe.last };
    res.renderer = { calls: renderer.info.render.calls, programs: renderer.info.programs?.length, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
    res.cam = { near: window.__probe.camera.near, far: window.__probe.camera.far, fov: window.__probe.camera.fov };
    return res;
  });
  fs.writeFileSync(path.join(out, 'scene-checks.json'), JSON.stringify(r, null, 1));
  console.log('scene meshes', r.meshes.length, 'calls', r.renderer.calls, 'tris', r.probe.tris);
}
fs.writeFileSync(path.join(out, 'render-errors.json'), JSON.stringify(errors, null, 1));
console.log('page errors', errors.length);
await browser.close();
