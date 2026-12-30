// node next/tools/preloads.mjs   Which files belong together. A page used to find out one step at a time: load a file, read which others it needs, ask for those, and so on, up to
// seven trips to the server in a row. Now the list is known beforehand and everything is asked for at once. Writes next/core/preloads.js and the lists in roam/ and rally/.
// Run it after adding, removing or moving a file; tests/packing.mjs says when it is needed.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
const next = fileURLToPath(new URL('../', import.meta.url)), THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js', ADDONS = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/';
const bare = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''), known = new Map();
const imports = async f => { if (!known.has(f)) { const s = bare(await readFile(next + f, 'utf8')); known.set(f, [...s.matchAll(/^\s*(?:import|export)\s(?:[^'"`;]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)].map(m => m[1]).filter(p => /^\.|^three$/.test(p)).map(p => p === 'three' ? THREE : posix.normalize(posix.join(dirname(f), p)))); } return known.get(f); };
async function all(...from) { const seen = new Set(), go = async f => { if (seen.has(f)) return; seen.add(f); if (!f.startsWith('http')) for (const g of await imports(f)) await go(g); }; for (const f of from) await go(f); return [...seen]; }
export async function lists() {
  const main = await readFile(next + 'core/main.js', 'utf8'), shell = await all('core/main.js'), less = (l, ...no) => l.filter(f => !no.some(n => n.includes(f)));
  const drive = less(await all(...[...main.slice(main.indexOf('const parts = '), main.indexOf('async function open(')).matchAll(/import\('\.\.?\/([^']+)'\)/g)].map(m => m[0].includes("'./") ? 'core/' + m[1] : m[1]), 'cars/cabin-350z.js'), shell);
  const place = async id => less(await all(`places/${id}.js`, `places/${id}-look.js`), shell, drive);
  drive.push(...['loaders/GLTFLoader.js', 'utils/BufferGeometryUtils.js', 'libs/meshopt_decoder.module.js'].map(f => ADDONS + f)); // for the models
  return { shell, drive, houston: await place('houston'), akagi: await place('akagi'), momiji: await place('momiji'), desert: await place('desert'), city: less(await all('race/police.js', 'cars/patrol.js', 'cars/traffic.js', 'cars/ours.js', 'cars/models.js'), shell, drive), race: less(await all('race/ai.js', 'race/line.js'), shell, drive) };
}
export const links = l => l.map(f => `<link rel="modulepreload" href="${f}"${f === THREE ? ' crossorigin' : ''}>`).join('\n');
export const file = L => `// Made by next/tools/preloads.mjs. Don't edit by hand. What each part of the game is made of, so it can be asked for in one go.\nexport const LISTS = ${JSON.stringify(Object.fromEntries(Object.entries(L).filter(([k]) => k !== 'shell')), null, 1)};\nconst asked = new Set();\nexport function ahead(...names) { for (const n of names) for (const f of LISTS[n] || []) { if (asked.has(f)) continue; asked.add(f); const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = f.startsWith('http') ? f : new URL('../' + f, import.meta.url).href; if (f.startsWith('http')) l.crossOrigin = ''; document.head.append(l); } }\n`;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(next + 'core/preloads.js', await readFile(next + 'core/preloads.js', 'utf8').catch(() => 'export const ahead = () => {};')); const L = await lists(); await writeFile(next + 'core/preloads.js', file(L)); for (const [k, l] of Object.entries(L)) console.log(k, l.length);
  for (const p of ['roam', 'rally']) { const f = `${next}../${p}/index.html`, s = await readFile(f, 'utf8'), block = `<!-- made by next/tools/preloads.mjs -->\n${links(L.shell)}\n<!-- /made -->`; await writeFile(f, /<!-- made by/.test(s) ? s.replace(/<!-- made by[\s\S]*?<!-- \/made -->/, block) : s.replace('</head>', block + '\n</head>')); }
}
