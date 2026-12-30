// node next/tools/parts.mjs   What every car is made of after the game has merged it: mesh, material, triangles, roughness, metalness, picture.
import { openGame } from './page.mjs';
const g = await openGame('/roam/');
console.log(await g.page.evaluate(async () => {
  const m = await import('/next/cars/models.js'), o = await import('/next/cars/ours.js'), out = [];
  for (const id of ['gt', 'gtwide', 'c5', 'm4', 'a80', 'charger', 'mustang', 'jeep', 'svj', 'kaze', 'suzume']) {
    const v = await (id === 'kaze' || id === 'suzume' ? o : m).build(id, {}); await v.cabin().catch(() => {});
    out.push(`== ${id}  sides ${[...v.wheels.keys()].length}`);
    const list = (r, tag) => r.traverse(x => { if (!x.isMesh) return; const a = x.material, t = (x.geometry.index?.count || x.geometry.attributes.position.count) / 3 | 0; out.push(`${tag} ${(x.userData.parts ? 'skin[' + x.userData.parts.map(p => p[0] + ':' + p[2]).join(', ').slice(0, 260) + ']' : x.name)} ${t}t r${a.roughness?.toFixed(2)} m${a.metalness?.toFixed(2)} #${a.color?.getHexString()}${a.map ? ' MAP' : ''}${a.normalMap ? ' N' : ''}${a.transparent ? ' T' + a.opacity.toFixed(2) : ''}${a.isMeshPhysicalMaterial ? ' PHYS' : ''}`); });
    list(v.group.children[0], 'B'); list(v.wheels[0], 'W'); if (v.hubs) list(v.hubs[0], 'H'); 
  }
  return out.join('\n');
})); if (g.errors.length) console.log(g.errors); await g.close();
