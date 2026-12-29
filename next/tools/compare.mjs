// node next/tools/compare.mjs <folder> [place ...]   The same camera spots every time, for before and after pictures.
// Saves next/tools/out/<folder>/*.jpg and numbers.json: draws, triangles, software frame time, textures and errors at every spot.
// Setup as in drive.mjs; CHROME_PATH as there. CAR=gt picks the car. Software drawing: compare times only with another run on the same machine.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { openGame } from './page.mjs';
const [folder = 'now', ...only] = process.argv.slice(2), car = process.env.CAR, dir = `${folder}/`, all = {};
// at: metres along the road, or [x, z, dx, dz] in Houston. eye: a free camera, relative to the car: [left, up, ahead, look left, look up, look ahead].
const PLACES = {
  akagi: { car: 'gt', spots: [40, 420, 900, 1500], cockpit: 420, close: 0 },
  momiji: { car: 'suzume', spots: [60, 700, 1500, 2300], cockpit: 700, close: 0 },
  desert: { car: 'gt', spots: [60, 700, 1500, 2300], cockpit: 700, close: 0 },
  houston: { car: 'gt', spots: [[-24, 105], [-300, 40], [330, -190], [676, 72], [1460, 100], [2262, 664]], cockpit: 1, close: 0 },
  sunset: { car: 'm4', spots: [[-24, 105], [-494, -221], [1235, -75], [1700, 460]], cockpit: 1, close: 0 },
};
const EYES = { front: [2.6, .9, 4.6, 0, .55, .6], wheel: [2.5, .55, 1.9, .3, .4, 1.2], rear: [-2.4, 1.0, -4.4, 0, .6, 0] };
for (const place of only.length ? only : Object.keys(PLACES)) {
  const P = PLACES[place], roam = place === 'houston' || place === 'sunset', rows = all[place] = {}, g = await openGame(roam ? '/roam/' : '/rally/');
  await mkdir(g.out + dir, { recursive: true });
  await g.page.evaluate(roam => { const S = __dusk.save.settings; S.traffic = 'off'; S.line = 'off'; S.fps = false; if (roam) S.time = roam; }, roam && (place === 'sunset' ? 'sunset' : 'night'));
  const t0 = Date.now(); await g.start({ place: roam ? 'houston' : place, route: null, car: car || P.car, race: null }); await g.page.waitForFunction(() => __dusk.game.cabin, null, { timeout: 90000 }); rows.loadSeconds = (Date.now() - t0) / 1000;
  const go = at => g.page.evaluate(at => { const G = __dusk.game, c = G.car; let x, y, z, h; if (Array.isArray(at)) { const n = G.base.nearest(at[0], at[1]); x = n.sx; z = n.sz; h = Math.atan2(n.r.dx, n.r.dz); y = G.base.roadHeight(n.r, x, z); } else { const p = G.place.centerline[Math.min(G.place.centerline.length - 9, Math.round(at / 2))]; ({ x, y, z } = p); h = Math.atan2(p.dirX, p.dirZ); c.s = at; }
    for (let k = 0; k < 3; k++) { Object.assign(c.pos, { x, y: y + .6, z }); c.quat = { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; c.vel = { x: 0, y: 0, z: 0 }; c.angVel = { x: 0, y: 0, z: 0 }; G.count = 9; G.rig.snap(); __dusk.draw = false; for (let n = 0; n < 500 && G.world.streaming?.(c.pos); n++) G.world.update(0, c.pos, null); __dusk.draw = true; for (let i = 0; i < 10; i++) __tick(); } }, at);
  const measure = () => g.page.evaluate(() => { const G = __dusk.game, gl = G.renderer.getContext(), px = new Uint8Array(4), i = G.renderer.info, a = []; for (let k = 0; k < 5; k++) { const t = performance.now(); __tick(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } return { draws: i.render.calls, tris: i.render.triangles, ms: Math.round(a.sort((x, y) => x - y)[2]), textures: i.memory.textures, geometries: i.memory.geometries }; });
  const view = v => g.page.evaluate(v => { const G = __dusk.game; G.rig.view = v; G.rig.snap(); G.car3d.setInside(v === 'cockpit'); for (let i = 0; i < 6; i++) __tick(); }, v);
  for (const [i, s] of P.spots.entries()) { await go(s); await g.shot(`${dir}${place}-${i}-chase`); rows[i] = await measure();
    if (i === P.close) for (const [name, e] of Object.entries(EYES)) { await g.page.evaluate(e => { const G = __dusk.game, V = G.T.Vector3, C = G.camera, k = G.pose, a = new V(e[0], e[1] - .5, e[2]).applyQuaternion(k.quat).add(k.pos), b = new V(e[3], e[4] - .5, e[5]).applyQuaternion(k.quat).add(k.pos); C.position.copy(a); C.up.set(0, 1, 0); C.lookAt(b); C.updateMatrixWorld(); G.renderer.render(G.scene, C); (G.world.present || (() => {}))(); }, e); await g.page.evaluate(() => { document.querySelector('#hud').style.visibility = 'hidden'; }); await g.shot(`${dir}${place}-car-${name}`); await g.page.evaluate(() => { document.querySelector('#hud').style.visibility = ''; }); }
    if (i === P.cockpit || s === P.cockpit) { await view('cockpit'); await g.shot(`${dir}${place}-${i}-cockpit`); rows.cockpit = await measure(); await view('chase'); } }
  rows.light = await g.page.evaluate(() => __dusk.game.world.light); rows.errors = g.errors.slice(0, 6); await g.close(); console.log(place, JSON.stringify(rows));
  const file = g.out + dir + 'numbers.json', was = JSON.parse(await readFile(file, 'utf8').catch(() => '{}')); await writeFile(file, JSON.stringify({ ...was, [place]: rows }, null, 1));
}
