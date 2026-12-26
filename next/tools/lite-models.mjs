// node next/tools/lite-models.mjs   Makes models/lite/ (14,000 triangles) for rivals.  node next/tools/lite-models.mjs drive   Makes models/drive/ (64,000)
// for the car you drive. A name after that makes only that car. Both are lighter copies of Gus's cars in models/, which stay untouched; same node, material and wheel names.
// Setup, once: npm install --prefix next/tools --no-save --no-package-lock three@0.170.0 playwright @gltf-transform/core@4 @gltf-transform/extensions@4 meshoptimizer sharp
// Every part may move by the same few millimetres, worked out so that the whole car lands on the target. Parts too small to see go.
import { mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const root = fileURLToPath(new URL('../../models/', import.meta.url)), io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), DIR = process.argv[2] === 'drive' ? 'drive' : 'lite', MAIN = DIR === 'drive', WANT = MAIN ? 64000 : 14000, TINY = MAIN ? .003 : .07, PIXELS = MAIN ? 1024 : 320;
await mkdir(root + DIR, { recursive: true });

const pictured = prim => { const m = prim.getMaterial(); return m?.getBaseColorTexture() || (MAIN && m?.getNormalTexture()); }; // the C5's paint has a picture of its panel gaps, for the drive copy only
function weld(prim, scale) { // one vertex per place (and per spot on the texture, if it has one)
  const P = prim.getAttribute('POSITION'), uv = pictured(prim) && prim.getAttribute('TEXCOORD_0'), seen = new Map(), from = [], pos = [], to = [], e = []; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.getCount(); i++) { P.getElement(i, e); const p = e.slice(0, 3).map((x, k) => x * scale[k]), key = p.map(x => Math.round(x * 5000)).join() + (uv ? uv.getElement(i, []).map(x => Math.round(x * 2000)).join() : ''); if (!seen.has(key)) { seen.set(key, from.length); from.push(i); pos.push(...p); lo = lo.map((x, k) => Math.min(x, p[k])); hi = hi.map((x, k) => Math.max(x, p[k])); } to.push(seen.get(key)); }
  const I = prim.getIndices(), n = I ? I.getCount() : P.getCount(), idx = []; for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map(k => to[I ? I.getScalar(i + k) : i + k]); if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) idx.push(...t); }
  return { prim, from, pos: new Float32Array(pos), idx: new Uint32Array(idx), size: Math.max(...hi.map((x, k) => x - lo[k])) };
}
const simplify = (w, mm) => !w.idx.length || (MAIN && w.size < .09 && w.idx.length < 900) ? w.idx : MeshoptSimplifier.simplify(w.idx, w.pos, 3, 0, mm / 1000 / Math.max(MeshoptSimplifier.getScale(w.pos, 3), 1e-6), MAIN ? [] : ['Prune'])[0];

function write(doc, w, idx) { // new normals, sharp where the surface folds more than 40 degrees
  const { prim, pos, from } = w, face = [], at = new Map(), out = new Map(), pick = [], nor = [], I = [], sub = (a, b) => [0, 1, 2].map(k => pos[a * 3 + k] - pos[b * 3 + k]);
  for (let i = 0; i < idx.length; i += 3) { const a = sub(idx[i + 1], idx[i]), b = sub(idx[i + 2], idx[i]); face.push([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]); for (let k = 0; k < 3; k++) (at.get(idx[i + k]) || at.set(idx[i + k], []).get(idx[i + k])).push(i / 3); }
  const len = v => Math.hypot(...v) || 1e-12, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  idx.forEach((v, i) => { const f = face[i / 3 | 0], n = [0, 0, 0]; for (const j of at.get(v)) { const g = face[j]; if (dot(f, g) > .76 * len(f) * len(g)) for (let k = 0; k < 3; k++) n[k] += g[k]; } const l = len(n), q = n.map(x => Math.round(x / l * 127)), key = v + ',' + q; if (!out.has(key)) { out.set(key, pick.length); pick.push(from[v]); nor.push(...q); } I.push(out.get(key)); });
  const buffer = doc.getRoot().listBuffers()[0]; for (const name of prim.listSemantics()) { const A = prim.getAttribute(name), keep = name === 'POSITION' || name === 'NORMAL' || (name === 'TEXCOORD_0' && pictured(prim)); if (!keep) { prim.setAttribute(name, null); continue; } const n = A.getElementSize(), src = A.getArray(), B = doc.createAccessor().setType(A.getType()).setBuffer(buffer);
    if (name === 'NORMAL') B.setArray(new Int8Array(nor)).setNormalized(true); else { const a = new src.constructor(pick.length * n); pick.forEach((v, i) => { for (let k = 0; k < n; k++) a[i * n + k] = src[v * n + k]; }); B.setArray(a).setNormalized(A.getNormalized()); } prim.setAttribute(name, B); }
  prim.setIndices(doc.createAccessor().setType('SCALAR').setBuffer(buffer).setArray(pick.length < 65536 ? new Uint16Array(I) : new Uint32Array(I)));
}

for (const [from, to] of [['car', 'gt'], ['c5', 'c5'], ['m4', 'm4'], ['svj', 'svj'], ['a80', 'a80'], ['charger', 'charger'], ['charger67', 'charger67'], ['mustang', 'mustang'], ['jeep', 'jeep'], ['gtwide', 'gtwide']]) {
  const only = process.argv.slice(2).filter(x => !['drive', 'lite'].includes(x)); if (only.length && !only.includes(to)) continue;
  const doc = await io.read(root + from + '.glb'), R = doc.getRoot(), parts = [], done = new Set(); let before = 0;
  for (const node of R.listNodes()) { const mesh = node.getMesh(); if (!mesh || done.has(mesh)) continue; done.add(mesh); const m = node.getWorldMatrix(), scale = [0, 1, 2].map(k => Math.hypot(m[k * 4], m[k * 4 + 1], m[k * 4 + 2])); for (const p of mesh.listPrimitives()) { const w = weld(p, scale); before += w.idx.length / 3; w.name = p.getMaterial()?.getName() || ''; parts.push(w); } }
  if (!MAIN) for (const m of R.listMaterials()) m.setNormalTexture(null);
  const keep = parts.filter(w => { const ok = w.size > TINY || /light|lens|diode|optic|LED|crystal/i.test(w.name); if (!ok) { const mesh = w.prim.listParents().find(p => p.propertyType === 'Mesh'); mesh.removePrimitive(w.prim); } return ok; });
  let lo = .02, hi = 60, best; for (let i = 0; i < 14; i++) { const mm = Math.sqrt(lo * hi), all = keep.map(w => simplify(w, mm)), n = all.reduce((s, a) => s + a.length / 3, 0); if (n > WANT * (!MAIN ? 1 : to === 'm4' ? 1.5 : /c5|mustang|jeep|wide/.test(to) ? 1.4 : to === 'a80' ? 1.05 : /^charger/.test(to) ? 1.15 : 1)) lo = mm; else { hi = mm; best = { mm, all, n }; } }
  keep.forEach((w, i) => { if (best.all[i].length) write(doc, w, best.all[i]); else w.prim.listParents().find(p => p.propertyType === 'Mesh').removePrimitive(w.prim); });
  for (const mesh of R.listMeshes()) if (!mesh.listPrimitives().length) mesh.dispose(); for (const mat of R.listMaterials()) if (!mat.listParents().some(p => p.propertyType === 'Primitive')) mat.dispose();
  for (const t of R.listTextures()) { if (!t.listParents().some(p => p.propertyType === 'Material')) { t.dispose(); continue; } const jpg = MAIN && (await sharp(t.getImage()).stats()).isOpaque; t.setImage(new Uint8Array(await sharp(t.getImage()).resize(PIXELS, PIXELS, { fit: 'inside', withoutEnlargement: true }).toFormat(jpg ? 'jpeg' : t.getMimeType().slice(6), jpg ? { quality: 90, chromaSubsampling: '4:4:4' } : {}).toBuffer())); if (jpg) t.setMimeType('image/jpeg').setURI(''); }
  for (const a of R.listAccessors()) if (!a.listParents().some(p => p.propertyType !== 'Root')) a.dispose();
  await io.write(`${root}${DIR}/${to}.glb`, doc); console.log(to.padEnd(4), `${before} -> ${best.n} triangles, nothing moves more than ${best.mm.toFixed(1)} mm, ${((await stat(`${root}${DIR}/${to}.glb`)).size / 1024).toFixed(0)} KB`);
}
