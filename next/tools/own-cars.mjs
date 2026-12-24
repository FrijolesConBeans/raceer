// Turns the cars and dashboards Gus makes in Blender into the files the game wants:
//   node next/tools/own-cars.mjs a80 Dusk_A80_Complete.glb    models/a80.glb (for lite-models.mjs) and models/a80-cabin.glb (the cockpit)
//   node next/tools/own-cars.mjs m4 Dusk_M4_Dashboard.glb     models/m4-cabin.glb
// Setup as in lite-models.mjs, plus @gltf-transform/functions@4. The measurements are taken from the models.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { fileURLToPath } from 'node:url';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), models = fileURLToPath(new URL('../../models/', import.meta.url));
const CABINS = { // slope: how far the dials lean back. Pivots are where the needles turn: x, y. base puts them on the face of the dials
  a80: { slope: .2351, base: .1545, pivots: { tach: [.355, .753], speed: [.223, .7383], fuel: [.4836, .7401], temp: [.4838, .7001] } },
  m4: { slope: .25, base: .1338, pivots: { tach: [.3, .8384], speed: [.43, .8384], fuel: [.532, .8256], temp: [.198, .8256] } },
}, [,, CAR, FILE] = process.argv, { slope: SLOPE, base: BASE, pivots: PIVOTS } = CABINS[CAR], FLAT = Math.hypot(1, SLOPE), at = ([x, y]) => [x, y, SLOPE * y + BASE], AXIS = [0, -SLOPE / FLAT, 1 / FLAT];
const spin = (p, a) => { const c = Math.cos(a), s = Math.sin(a), [x, y, z] = AXIS, d = p[0] * x + p[1] * y + p[2] * z; return [p[0] * c + (y * p[2] - z * p[1]) * s + x * d * (1 - c), p[1] * c + (z * p[0] - x * p[2]) * s + y * d * (1 - c), p[2] * c + (x * p[1] - y * p[0]) * s + z * d * (1 - c)]; };

function islands(prim) { // loose parts of a primitive: lists of triangles
  const P = prim.getAttribute('POSITION'), I = prim.getIndices().getArray(), key = new Map(), id = []; for (let i = 0; i < P.getCount(); i++) { const k = P.getElement(i, []).map(x => Math.round(x * 1e4)).join(); if (!key.has(k)) key.set(k, key.size); id.push(key.get(k)); }
  const up = [...key.values()], f = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < I.length; i += 3) { up[f(id[I[i]])] = f(id[I[i + 1]]); up[f(id[I[i + 1]])] = f(id[I[i + 2]]); }
  const out = new Map(); for (let i = 0; i < I.length; i += 3) { const g = f(id[I[i]]); (out.get(g) || out.set(g, []).get(g)).push(I[i], I[i + 1], I[i + 2]); } return [...out.values()].map(idx => { const c = [0, 0, 0]; for (const i of idx) P.getElement(i, []).forEach((x, k) => c[k] += x / idx.length); return { idx, c }; });
}
function take(doc, prim, idx, mat, move = p => p) { // some of a primitive's triangles as a primitive of their own
  const map = new Map(), ids = idx.map(i => { if (!map.has(i)) map.set(i, map.size); return map.get(i); }), buffer = doc.getRoot().listBuffers()[0], out = doc.createPrimitive().setMaterial(mat).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ids)).setBuffer(buffer));
  for (const [name, f] of [['POSITION', move], ['NORMAL', p => move(p, true)]]) { const A = prim.getAttribute(name), a = new Float32Array(map.size * 3); for (const [i, j] of map) a.set(f(A.getElement(i, [])), j * 3); out.setAttribute(name, doc.createAccessor().setType('VEC3').setArray(a).setBuffer(buffer)); } return out;
}
const node = (doc, n) => doc.getRoot().listNodes().find(x => x.getName() === n), prim = (n, m) => n.getMesh().listPrimitives().find(p => p.getMaterial().getName() === m), plain = doc => { for (const m of doc.getRoot().listMaterials()) m.setExtension('KHR_materials_clearcoat', null); for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) for (const s of p.listSemantics()) if (s !== 'POSITION' && s !== 'NORMAL') p.setAttribute(s, null); };

if (CAR === 'a80') { // ---- the car
  const doc = await io.read(FILE), R = doc.getRoot(); plain(doc); for (const w of R.listNodes()) { const m = /^Wheel_(.*)/.exec(w.getName()); if (m) w.setName(`10 spoke ${m[1]}`); }
  const body = node(doc, 'A80 | Quicksilver bodywork'), white = prim(body, 'Silver reflector'), back = islands(white).filter(x => x.c[2] < 0), rear = R.listMaterials().find(m => m.getName() === 'Silver reflector').clone().setName('Reverse crystal'); // the clear lens in the tail lamps
  body.getMesh().addPrimitive(take(doc, white, back.flatMap(x => x.idx), rear)); const front = take(doc, white, islands(white).filter(x => x.c[2] >= 0).flatMap(x => x.idx), white.getMaterial()); body.getMesh().removePrimitive(white).addPrimitive(front); white.dispose();
  for (const n of ['Dashboard', 'Cabin', 'Steering', 'Shifter']) { const x = node(doc, n), mesh = x.getMesh(); for (const p of mesh.listPrimitives()) if (!/^(Nero|Graphite vinyl|Graphite satin|Footwell|Perforated|Smoked titanium)/.test(p.getMaterial().getName())) { mesh.removePrimitive(p); p.dispose(); } x.setName('Interior ' + n); } // through the windows you only see shapes
  await doc.transform(prune(), weld()); const inside = new Set(R.listNodes().filter(n => /^Interior/.test(n.getName())).flatMap(n => n.getMesh()?.listPrimitives() || [])); let n = 0; for (const p of inside) { const pos = p.getAttribute('POSITION').getArray(), idx = new Uint32Array(p.getIndices().getArray()), s = MeshoptSimplifier.getScale(pos, 3), [less] = MeshoptSimplifier.simplify(idx, pos, 3, 0, .006 / s, ['Prune']); n += less.length / 3; if (less.length) p.getIndices().setArray(less); else p.dispose(); }
  await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' })); await io.write(models + 'a80.glb', doc); console.log('car: interior', Math.round(n), 'triangles');
}
{ // ---- the cockpit: dash, seats, wheel, gear lever, and each needle on its own pivot, pointing straight up
  const doc = await io.read(FILE), R = doc.getRoot(); plain(doc); for (const n of R.listNodes()) if (!['Dashboard', 'Cabin', 'Steering', 'Shifter'].includes(n.getName())) n.dispose();
  const dash = node(doc, 'Dashboard'), needles = prim(dash, 'Tangerine needle'), scene = R.listScenes()[0], near = {}; for (const isl of islands(needles)) { const k = Object.keys(PIVOTS).map(k => [Math.hypot(isl.c[0] - PIVOTS[k][0], isl.c[1] - PIVOTS[k][1]), k]).sort((a, b) => a[0] - b[0])[0][1]; (near[k] ??= []).push(...isl.idx); }
  for (const [k, idx] of Object.entries(near)) { const o = at(PIVOTS[k]), P = needles.getAttribute('POSITION'); let tip = [0, 0, 0], far = 0; for (const i of idx) { const p = P.getElement(i, []).map((x, j) => x - o[j]), l = Math.hypot(...p); if (l > far) { far = l; tip = p; } } const a = Math.atan2(-tip[0], tip[1] * FLAT); // where it points now, clockwise from up as the driver sees it
    const mesh = doc.createMesh('Needle ' + k).addPrimitive(take(doc, needles, idx, needles.getMaterial(), (p, n) => spin(n ? p : p.map((x, j) => x - o[j]), -a))); scene.addChild(doc.createNode('Needle ' + k).setTranslation(o).addChild(doc.createNode(k + ' shape').setMesh(mesh))); console.log('needle', k, 'length', far.toFixed(3), 'was at', (a * 57.3).toFixed(1), 'deg'); }
  { const w = node(doc, 'Steering'), shape = doc.createNode('Wheel shape').setMesh(w.getMesh()); w.setMesh(null).addChild(shape); } // what turns keeps a node of its own: compressing moves the origin of any node that holds a mesh
  if (CAR === 'm4') { // the seven shift lights become parts of their own, and the printed gear makes room for one that changes
    for (const p of dash.getMesh().listPrimitives()) { const m = p.getMaterial().getName(); if (!/^(Acid orange|Switch backlight|Rosso|White dial print)/.test(m)) continue; const all = islands(p), light = all.filter(x => x.c[1] > .895 && x.c[1] < .905 && x.c[0] > .335 && x.c[0] < .395 && m !== 'White dial print' && x.c[2] < .4), gear = m === 'White dial print' ? all.filter(x => Math.hypot(x.c[0] - .3752, x.c[1] - .8113) < .004) : []; if (!light.length && !gear.length) continue;
      for (const x of light) scene.addChild(doc.createNode('Light ' + Math.round((.389 - x.c[0]) / .008)).setMesh(doc.createMesh().addPrimitive(take(doc, p, x.idx, p.getMaterial())))); console.log(m, light.length, 'lights', gear.length, 'gear');
      const keep = all.filter(x => !light.includes(x) && !gear.includes(x)); dash.getMesh().addPrimitive(take(doc, p, keep.flatMap(x => x.idx), p.getMaterial())).removePrimitive(p); }
  }
  dash.getMesh().removePrimitive(needles); needles.dispose(); await doc.transform(prune(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0, error: .00012 }), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' })); await io.write(models + CAR + '-cabin.glb', doc);
  console.log('cockpit', Math.round(R.listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0)), 'triangles');
}
