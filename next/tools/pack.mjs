// node next/tools/pack.mjs file.glb ...   Packs models small (meshopt), in place. Setup as in own-cars.mjs.
import { stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const file of process.argv.slice(2)) {
  const doc = await io.read(file), before = (await stat(file)).size;
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 12, quantizeTexcoord: 13 }));
  await io.write(file, doc); console.log(file, `${before >> 10} -> ${(await stat(file)).size >> 10} KB`);
}
