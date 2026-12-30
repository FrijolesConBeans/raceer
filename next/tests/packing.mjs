// What players download: the packed models and the lists of files must match what is really there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PACKED, FROM } from '../cars/packed.js';
import { lists, links, file } from '../tools/preloads.mjs';
const models = fileURLToPath(new URL('../../models/', import.meta.url)), next = fileURLToPath(new URL('../', import.meta.url)), print = b => createHash('sha256').update(b).digest('hex').slice(0, 10);
const read = b => { const n = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + n)); };

test('every packed model is the model it was made from, only smaller', async () => {
  for (const name of Object.keys(FROM)) {
    const from = await readFile(models + name), zip = await readFile(`${models}web/${name}.gz`); assert.equal(print(from), FROM[name], `${name} changed: run next/tools/pack-models.mjs`); assert.equal(print(zip), PACKED[name], `${name}: run next/tools/pack-models.mjs`); assert(zip.length < from.length * .8, name);
    const a = read(from), b = read(gunzipSync(zip)); assert.deepEqual(b.nodes, a.nodes); assert.deepEqual(b.meshes, a.meshes); assert.deepEqual(b.accessors, a.accessors); assert.deepEqual(b.materials, a.materials); assert.equal(b.images?.length, a.images?.length);
  }
});

test('the lists of files to ask for at once are up to date', async () => {
  const L = await lists(), why = 'run node next/tools/preloads.mjs'; assert.equal(await readFile(next + 'core/preloads.js', 'utf8'), file(L), why); for (const p of ['roam', 'rally']) assert((await readFile(`${next}../${p}/index.html`, 'utf8')).includes(links(L.shell)), `${p}: ${why}`);
  assert(L.houston.includes('places/houston-look.js') && L.houston.includes('../data/houston-data.js') && L.akagi.includes('light/kit.js') && !L.shell.some(f => /houston-look|three/.test(f)), 'the menu does not fetch the city or the 3D library');
});
