// node next/tools/pack-models.mjs [name ...]   Makes models/web/: what players download. Same shapes, same corners, same names as the files in models/, models/drive/ and
// models/lite/, which stay as they are: only the pictures inside become WebP and the whole file is gzipped (browsers unpack that themselves). Run it again after changing a model.
// Setup, once: npm install --prefix next/tools --no-save --no-package-lock sharp
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const root = fileURLToPath(new URL('../../models/', import.meta.url)), QUALITY = { base: 90, rough: 90, normal: 93, other: 90 };
const cabins = ['cabin', 'c5-interior', 'svj-dash', 'm4-cabin', 'a80-cabin', 'charger-walnut-cabin', 'charger-chrome-cabin'].map(n => n + '.glb'), names = [...cabins, ...(await Promise.all(['drive', 'lite'].map(async d => (await readdir(root + d)).filter(f => f.endsWith('.glb')).map(f => d + '/' + f)))).flat()].filter(n => process.argv.length < 3 || process.argv.slice(2).some(a => n.includes(a)));
export function open(b) { const n = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + n)), at = 20 + n + 8; return { json, bin: b.length > at ? b.subarray(at, at + b.readUInt32LE(20 + n)) : Buffer.alloc(0) }; }
function close(json, bin) { let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); bin = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]); const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + bin.length, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16); mid.writeUInt32LE(bin.length, 0); mid.write('BIN\0', 4); return Buffer.concat([head, j, mid, bin]); }
let was = 0, now = 0;
for (const name of names) {
  const raw = await readFile(root + name), { json, bin } = open(raw), views = json.bufferViews, role = new Map(); for (const m of json.materials || []) for (const [k, t] of [['base', m.pbrMetallicRoughness?.baseColorTexture], ['rough', m.pbrMetallicRoughness?.metallicRoughnessTexture], ['normal', m.normalTexture]]) if (t) role.set(json.textures[t.index].source, k);
  const fresh = new Map(); for (const [i, im] of (json.images || []).entries()) { if (!/jpeg|png/.test(im.mimeType || '')) continue; const v = views[im.bufferView], from = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), small = await sharp(from).webp({ quality: QUALITY[role.get(i) || 'other'], smartSubsample: true, effort: 6 }).toBuffer(); if (small.length < from.length) { fresh.set(im.bufferView, small); im.mimeType = 'image/webp'; for (const t of json.textures) if (t.source === i) { t.extensions = { ...t.extensions, EXT_texture_webp: { source: i } }; delete t.source; } } }
  if (fresh.size) for (const k of ['extensionsUsed', 'extensionsRequired']) json[k] = [...new Set([...(json[k] || []), 'EXT_texture_webp'])];
  // Lay everything out again: a view keeps its bytes in the file itself, or, when squeezed by meshopt, in its extension.
  const out = []; let at = 0; const lay = d => { const pad = (4 - at % 4) % 4; if (pad) { out.push(Buffer.alloc(pad)); at += pad; } const o = at; out.push(d); at += d.length; return o; };
  for (const [i, v] of views.entries()) { const e = v.extensions?.EXT_meshopt_compression; if (e) { e.byteOffset = lay(bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength)); } else if (v.buffer === 0) { const d = fresh.get(i) || bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); v.byteOffset = lay(d); v.byteLength = d.length; } }
  json.buffers[0].byteLength = at; const zip = gzipSync(close(json, Buffer.concat(out)), { level: 9 }); await mkdir(dirname(root + 'web/' + name), { recursive: true }); await writeFile(root + 'web/' + name + '.gz', zip); open(gunzipSync(zip)); was += raw.length; now += zip.length; console.log(name.padEnd(30), (raw.length / 1000 | 0) + 'k', '->', (zip.length / 1000 | 0) + 'k');
}
// next/cars/packed.js: which files there are, with a print of each. FROM: a print of what each was made from, so a test can tell when a model changed and this was not run.
const print = async f => createHash('sha256').update(await readFile(f)).digest('hex').slice(0, 10), all = [...cabins, ...(await Promise.all(['drive', 'lite'].map(async d => (await readdir(root + d)).filter(f => f.endsWith('.glb')).sort().map(f => d + '/' + f)))).flat()], list = async f => (await Promise.all(all.map(async n => `  '${n}': '${await print(f(n))}',`))).join('\n');
await writeFile(fileURLToPath(new URL('../cars/packed.js', import.meta.url)), `// Made by next/tools/pack-models.mjs. Don't edit by hand.\nexport const PACKED = {\n${await list(n => root + 'web/' + n + '.gz')}\n};\nexport const FROM = {\n${await list(n => root + n)}\n};\n`);
console.log('all', (was / 1e6).toFixed(1), 'MB ->', (now / 1e6).toFixed(1), 'MB');
