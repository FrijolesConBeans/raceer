// Turns a map into something to look at: walls with baked light, trim, stains, signs, furniture and lamps. Knows nothing about rounds or players.
import * as THREE from "three";
import { along, layout, pointOn, RANGE, WIDTH, type Face } from "../../shared/lightmap.ts";
import { GLOOM, wiring, type Wiring } from "./power.ts";
import type { KitLamp } from "../../shared/maps/kit.ts";
import { World } from "../../shared/world.ts";
import { COLOURS, furnish, litAt, propMaterial } from "./propmesh.ts";
import { decals, dirt, surface } from "./surfaces.ts";

/** Rough brightness from the lamps at a point, for things that move. */
export function lampAt(w: World, x: number, y: number, z: number, live?: (n: number) => number) {
  let e = 0.045, n = -1;
  for (const l of w.def.lamps) { n++; const d = Math.hypot(l.at[0] - x, l.at[1] - y, l.at[2] - z); if (d < 13 && w.firstHit({ x, y, z }, { x: l.at[0], y: l.at[1], z: l.at[2] }) === 1) e += ((live ? live(n) : 1) * (l.power ?? 1) * 3 * (1 - (d / 13) ** 4) ** 2) / Math.max(1, d * d); }
  return Math.min(1.6, e);
}

export type Building = {
  root: THREE.Group;
  power: Wiring;
  /** Called every frame. `above`: flying over the building, so lift the ceilings off. */
  update(cam: THREE.Vector3, above: boolean, dt: number, now: number): void;
  /** How open each door is, 0 to 1, and how much something real standing on the far side blocks the light under it. */
  doors(open: (n: number) => number, shade: (n: number, side: number) => number): void;
  /** 1 is normal, 0 is every lamp out. */
  dim(k: number): void;
  /** Could this spot be in sight from where the camera last was? For skipping doors and loot behind walls. */
  sees(x: number, y: number, z: number): boolean;
  dispose(): void;
};

/** Painted band on the walls in the district's colour: from, to (metres above the floor) and how strongly. */
const BANDS: Record<string, [number, number, number]> = { paint: [-1, 1.32, 0.92], plaster: [0.9, 1.12, 0.9], tile: [1.35, 1.65, 0.8], brick: [1.2, 1.5, 0.75], concrete: [1.3, 1.5, 0.85], steel: [1.2, 1.4, 0.85] };
const STOREY = 4.4, PATCH = 24, SPOT = 2, floorOf = (y: number) => Math.floor((y + 0.15) / STOREY);
const white = new THREE.Color(1, 1, 1);
type Buf = { pos: number[]; nor: number[]; uv: number[]; uv1: number[]; tint: number[]; rise: number[]; idx: number[] };
const buf = (): Buf => ({ pos: [], nor: [], uv: [], uv1: [], tint: [], rise: [], idx: [] });

export function raise(world: World): Building {
  const root = new THREE.Group(), { boxes } = world.def, lamps = world.def.lamps as KitLamp[], { faces, height } = layout(world), kit = boxes.some((b) => b.mat);
  const power = { value: 1 }, wires = wiring(world), table = new THREE.DataTexture(new Float32Array(256 * 4).fill(1), 256, 1, THREE.RGBAFormat, THREE.FloatType), shine = { value: [0, 1, 2].map(() => new THREE.Vector4(0, -99, 0, 0)) }, shineHue = { value: [0, 1, 2].map(() => new THREE.Vector3()) };
  const baked = new THREE.TextureLoader().load(`./light-${world.def.id}.png`); baked.colorSpace = THREE.SRGBColorSpace; baked.channel = 1; baked.generateMipmaps = false; baked.minFilter = THREE.LinearFilter;

  // Which circuits light each spot and how much of it is theirs, so a room can go dark without touching the one next door
  const two = (filter: THREE.MagnificationTextureFilter, fill: number) => { const t = new THREE.DataTexture(new Uint8Array(4 * 1).fill(fill), 1, 2, THREE.RGFormat, THREE.UnsignedByteType); t.magFilter = filter; t.minFilter = filter; t.flipY = true; t.unpackAlignment = 1; t.needsUpdate = true; return { value: t }; };
  const whose = two(THREE.NearestFilter, 255), share = two(THREE.LinearFilter, 0), live = { value: table }; table.needsUpdate = true; let gone = false;
  fetch(`./light-${world.def.id}.pack`).then(async (r) => {
    if (!r.ok || !r.body) throw new Error(String(r.status)); const d = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), n = WIDTH * height; if (gone) return; if (d.length !== n * 4) throw new Error("wrong size");
    for (const [u, a] of [[whose, 0], [share, n * 2]] as const) { const o = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { o[i * 2] = d[a + i]; o[i * 2 + 1] = d[a + n + i]; } u.value.dispose(); const t = new THREE.DataTexture(o, WIDTH, height, THREE.RGFormat, THREE.UnsignedByteType); t.magFilter = u.value.magFilter; t.minFilter = u.value.minFilter; t.flipY = true; t.unpackAlignment = 1; t.needsUpdate = true; u.value = t; }
  }).catch((e) => console.warn("Lamps stay on everywhere:", e));
  /** Baked light, with each circuit's own power. */
  const wired = (p: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(p.uniforms, { power, whose, share, live, trace: { value: GLOOM.trace }, harsh: { value: world.def.horde ? 1 : 0 } });
    p.fragmentShader = p.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D whose; uniform sampler2D share; uniform sampler2D live; uniform float power; uniform float trace; uniform float harsh;")
      .replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>
          vec2 id = texture2D(whose, vLightMapUv).rg * 255.0, part = texture2D(share, vLightMapUv).rg * 1.028; float both = part.r + part.g; vec3 on = both > 0.02 ? (part.r * texture2D(live, vec2((id.r + 0.5) / 256.0, 0.5)).rgb + part.g * texture2D(live, vec2((id.g + 0.5) / 256.0, 0.5)).rgb) / both : texture2D(live, vec2(0.998, 0.5)).rgb;
          float e = max(irradiance.r, max(irradiance.g, irradiance.b)); irradiance *= mix(1.0, 1.35 * e / (e + 0.45), harsh); // Zombies: hard pools under the tubes, less light creeping into the corners
          irradiance *= on * mix(0.05, 1.0, power); irradiance += vec3(0.030, 0.036, 0.046) * trace * mix(0.45, 1.0, power); // a trace, so a wall is never a hole`);
  };
  // ---- one surface for each kind of wall and floor
  const mats = new Map<string, THREE.MeshStandardMaterial>(), blot = dirt();
  const matFor = (name: string) => {
    let m = mats.get(name); if (m) return m; const s = surface(name), band = BANDS[name], floor = ["floortile", "terrazzo", "lino", "wet", "steel"].includes(name);
    m = new THREE.MeshStandardMaterial({ map: s.colour, normalMap: s.relief, normalScale: new THREE.Vector2(1, 1), roughness: 1, metalness: name === "steel" ? 0.25 : 0, lightMap: baked, lightMapIntensity: RANGE }); for (const t of [s.colour, s.relief]) t.repeat.set(1 / s.metres, 1 / s.metres);
    m.onBeforeCompile = (p) => {
      wired(p); Object.assign(p.uniforms, { dirt: { value: blot }, shine, shineHue });
      p.vertexShader = p.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 tint; attribute float rise; varying vec3 vTint; varying float vRise; varying vec3 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTint = tint; vRise = rise; vAt = position;");
      p.fragmentShader = p.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D dirt; uniform vec4 shine[3]; uniform vec3 shineHue[3]; varying vec3 vTint; varying float vRise; varying vec3 vAt; float worn;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          { vec2 g = vMapUv; vec4 big = texture2D(dirt, g * 0.31), mid = texture2D(dirt, g * 1.13 + 0.4); worn = big.b * 0.6 + big.r * 0.4;
          diffuseColor.rgb *= 0.62 + 0.72 * worn; diffuseColor.rgb *= 0.9 + 0.2 * mid.g; vec4 close = texture2D(dirt, g * 6.7); diffuseColor.rgb *= 0.9 + 0.2 * close.g; // still something to see with your nose against it
          ${band ? `float edge = (big.r - 0.5) * 0.02, inside = smoothstep(${band[0].toFixed(2)}, ${band[0].toFixed(2)} + 0.012, vRise + edge) * (1.0 - smoothstep(${band[1].toFixed(2)}, ${band[1].toFixed(2)} + 0.012, vRise + edge)); float chip = smoothstep(0.30, 0.36, sampledDiffuseColor.g) * (1.0 - smoothstep(0.7, 0.74, mid.r * 0.6 + big.b * 0.4));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vTint * 1.55, inside * chip * ${band[2].toFixed(2)});
          diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.35, vRise)) * (0.4 + big.g); if (vRise < -5.0) diffuseColor.rgb = vTint * (0.5 + 0.7 * worn);` : "diffuseColor.rgb *= vTint;"} }`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(texture2D(normalMap, vNormalMapUv).a * (0.8 + 0.45 * worn), 0.04, 1.0);")
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
          ${floor ? `{ vec3 toEye = normalize(cameraPosition - vAt), n = inverseTransformDirection(normal, viewMatrix); float gloss = 1.0 - roughnessFactor, lit = smoothstep(0.02, 0.5, dot(irradiance, vec3(0.33))), a = max(0.02, roughnessFactor * roughnessFactor);
          for (int i = 0; i < 3; i++) { vec3 d = shine[i].xyz - vAt; float r2 = dot(d, d); vec3 l = d / sqrt(r2), h = normalize(l + toEye); float nh = max(dot(n, h), 0.0), k = nh * nh * (a * a - 1.0) + 1.0, f = 0.04 + 0.96 * pow(1.0 - max(dot(toEye, h), 0.0), 5.0); reflectedLight.directSpecular += shineHue[i] * shine[i].w * power * lit * gloss * f * min(60.0, a * a / (3.14159 * k * k)) * 1.6 / max(1.0, r2) * max(dot(n, l), 0.0); } }` : ""}`);
    };
    m.customProgramCacheKey = () => name; mats.set(name, m); return m;
  };
  const stain = new THREE.MeshStandardMaterial({ map: decals(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.8, lightMap: baked, lightMapIntensity: RANGE }); stain.onBeforeCompile = wired; stain.customProgramCacheKey = () => "stain";

  // ---- walls, cut into patches so whatever is out of sight can be skipped
  type Patch = { x: number; z: number; lv: number; bufs: Map<string, Buf>; meshes: THREE.Mesh[] };
  const patches = new Map<string, Patch>(), at = (x: number, y: number, z: number) => { const room = world.def.rooms.find(({ area: [a, b, e, g], y: q, h }) => x > a && x < b && z > e && z < g && y > q - 0.1 && y < q + h), i = Math.floor((x - 0.5) / PATCH), j = Math.floor((z - 0.5) / PATCH), lv = floorOf(room && room.h < 7.2 ? room.y + 1 : y) /* a pit in the floor still belongs to that floor */, k = `${i},${j},${lv}`; let p = patches.get(k); if (!p) patches.set(k, (p = { x: i, z: j, lv, bufs: new Map(), meshes: [] })); return p; };
  const into = (p: Patch, name: string) => { let b = p.bufs.get(name); if (!b) p.bufs.set(name, (b = buf())); return b; };
  let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, c = new THREE.Color();
  const lightUv = (f: Face, u: number, v: number): [number, number] => [(f.x + 0.5 + u * (f.w - 1)) / WIDTH, 1 - (f.y + 0.5 + v * (f.h - 1)) / height];
  const quad = (b: Buf, ps: number[][], n: number[], uv: number[][], uv1: number[][], tint: THREE.Color, rise: number[]) => {
    const k = b.pos.length / 3, u = ps[1].map((v, i) => v - ps[0][i]), w = ps[2].map((v, i) => v - ps[0][i]), out = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
    ps.forEach((p, i) => { b.pos.push(...p); b.nor.push(...n); b.uv.push(...uv[i]); b.uv1.push(...uv1[i]); b.tint.push(tint.r, tint.g, tint.b); b.rise.push(rise[i]); }); b.idx.push(...(out > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
  };
  const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const f of faces) {
    const def = boxes[f.box], [a, b] = along(f.axis), n = [0, 0, 0]; n[f.axis] = f.sign; const s = world.solids[f.box], len = (k: number) => (k === 0 ? s.x1 - s.x0 : k === 1 ? s.y1 - s.y0 : s.z1 - s.z0), [w, h] = [len(a), len(b)];
    // "one|other": the two sides of a wall. After the colon comes the district's colour
    const parts = (def.mat ?? "concrete").split("|"), [name, hue] = (parts.length > 1 && f.axis !== 1 && f.sign > 0 && w > 0.4 ? parts[1] : parts[0]).split(":"), wall = parts.length > 1 && f.axis !== 1, base = Math.floor((s.y0 + s.y1) / 2 / STOREY + 1e-6) * STOREY;
    const tint = wall || !hue ? c.setHex(COLOURS[hue ?? "grey"] ?? 0x6d6f6c).clone() : c.setHex(COLOURS[hue] ?? 0xffffff).clone().multiplyScalar(2.1); if (!wall && !hue) tint.copy(white); else if (!wall) tint.lerp(white, 0.42);
    // Long faces are cut at patch borders
    const cuts = (k: number) => { const lo = k === 0 ? s.x0 : k === 1 ? s.y0 : s.z0, hi = lo + len(k), l = [0]; if (k !== 1) for (let q = (Math.floor((lo - 0.5) / PATCH) + 1) * PATCH + 0.5; q < hi - 0.01; q += PATCH) l.push((q - lo) / (hi - lo)); l.push(1); return l; }, U = cuts(a), V = cuts(b);
    for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) {
      const uv = CORNERS.map(([p, q]) => [p ? U[i + 1] : U[i], q ? V[j + 1] : V[j]]), ps = uv.map(([p, q]) => pointOn(world, f, p, q, 0)), m = pointOn(world, f, (U[i] + U[i + 1]) / 2, (V[j] + V[j + 1]) / 2, 0.05);
      const patch = at(m[0], m[1], m[2]), key = def.roof ? `^${name}` : name, l1 = uv.map(([p, q]) => lightUv(f, p, q));
      quad(into(patch, key), ps, n, ps.map((p) => [p[a], p[b]]), l1, tint, ps.map((p) => p[1] - base));
      if (wall && h > 1.8 && Math.abs(s.y0 - base) < 0.05 && w > 0.4) { // skirting board, lit like the foot of the wall behind it
        const ink = c.setHex(name === "tile" || name === "plaster" ? 0x68726a : name === "paint" ? 0x55504a : 0x6d685f).clone(), high = name === "brick" || name === "concrete" ? 0.1 : 0.14, foot = Math.min(0.99, 0.35 / h), q = (u: number, y: number, o: number) => { const p = pointOn(world, f, u, 0, o); p[1] = s.y0 + y; return p; }, lu = [U[i], U[i + 1]];
        quad(into(patch, key), [q(lu[0], 0, 0.02), q(lu[1], 0, 0.02), q(lu[1], high, 0.02), q(lu[0], high, 0.02)], n, CORNERS, [lightUv(f, lu[0], foot / 3), lightUv(f, lu[1], foot / 3), lightUv(f, lu[1], foot), lightUv(f, lu[0], foot)], ink, [-9, -9, -9, -9]);
        quad(into(patch, key), [q(lu[0], high, 0), q(lu[1], high, 0), q(lu[1], high, 0.02), q(lu[0], high, 0.02)], [0, 1, 0], CORNERS, lu.concat(lu[1], lu[0]).map((u) => lightUv(f, u, foot)), ink, [-9, -9, -9, -9]);
      }
    }
    if (!kit) continue;
    // Marks: runs under the ceiling, patches, cracks. Painted straight on the face, so they share its light
    const mark = (u: number, v: number, dw: number, dh: number, col: number, row: number, flip = false) => { const u0 = u - dw / 2 / w, u1 = u + dw / 2 / w, v0 = v - dh / 2 / h, v1 = v + dh / 2 / h; if (u0 < 0 || u1 > 1 || v0 < 0 || v1 > 1) return; const uv = CORNERS.map(([p, q]) => [p ? u1 : u0, q ? v1 : v0]), m = pointOn(world, f, u, v, 0.05); if (world.solidAt(...m)) return; quad(into(at(...m), "stain"), uv.map(([p, q]) => pointOn(world, f, p, q, 0.004)), n, CORNERS.map(([p, q]) => [(col + 0.01 + (flip ? 1 - p : p) * 0.98) / 4, 1 - (row + 0.01 + (1 - q) * 0.98) / 4]), uv.map(([p, q]) => lightUv(f, p, q)), white, [0, 0, 0, 0]); };
    const area = w * h, pickU = () => 0.06 + rnd() * 0.88;
    if (wall && h > 1.8) { const room = world.roomAt({ x: pointOn(world, f, 0.5, 0.5, 0.3)[0], y: base + 1, z: pointOn(world, f, 0.5, 0.5, 0.3)[2] }), roof = Math.min(0.99, (room?.h ?? h) / h); for (let i = 0; i < area / 13; i++) { const q = 1 + rnd() * 1.1; mark(pickU(), roof - q / 2 / h, 0.7 + rnd() * 1.2, q, Math.floor(rnd() * 4), 0, rnd() < 0.5); } for (let i = 0; i < area / 26; i++) mark(pickU(), 0.2 + rnd() * 0.5, 0.8 + rnd(), 0.8 + rnd(), Math.floor(rnd() * 4), 2, rnd() < 0.5); for (let i = 0; i < area / 40; i++) mark(pickU(), 0.02 + 0.6 / h, 1.4 + rnd() * 1.4, 1.1, Math.floor(rnd() * 4), 1); }
    else if (f.axis === 1 && f.sign > 0 && area > 3 && !def.roof) { for (let i = 0; i < area / 11; i++) { const q = 1.6 + rnd() * 2.4; mark(pickU(), pickU(), q, q, Math.floor(rnd() * 4), rnd() < 0.8 ? 1 : 2); } for (let i = 0; i < area / 40; i++) mark(pickU(), pickU(), 1.4, 1.4, 3, 3); }
    else if (def.roof && area > 6 && f.sign < 0 && name !== "ceiltile") for (let i = 0; i < area / 40; i++) { const q = 1.2 + rnd() * 1.6; mark(pickU(), pickU(), q, q, Math.floor(rnd() * 4), 1); }
  }
  // Warning stripes on the floor before every big door
  for (const g of [world.def.gates.vault, ...world.def.gates.exits]) for (const side of [-1, 1]) {
    const wide = g.s[0] > g.s[2], x = g.c[0] + (wide ? 0 : side * 0.55), z = g.c[2] + (wide ? side * 0.55 : 0), y = g.c[1] - g.s[1] / 2, f = faces.find((q) => q.axis === 1 && q.sign > 0 && !boxes[q.box].roof && Math.abs(world.solids[q.box].y1 - y) < 0.02 && x > world.solids[q.box].x0 && x < world.solids[q.box].x1 && z > world.solids[q.box].z0 && z < world.solids[q.box].z1); if (!f) continue;
    const s = world.solids[f.box], long = (wide ? g.s[0] : g.s[2]) / 2, box = CORNERS.map(([p, q]) => (wide ? [x - long + p * long * 2, y + 0.004, z - 0.28 + q * 0.56] : [x - 0.28 + q * 0.56, y + 0.004, z - long + p * long * 2]));
    for (let i = 0; i < 4; i++) { const at0 = i / 4, at1 = (i + 1) / 4, ps = [[at0, 0], [at1, 0], [at1, 1], [at0, 1]].map(([p, q]) => box[0].map((_, k) => box[0][k] + (box[1][k] - box[0][k]) * p + (box[3][k] - box[0][k]) * q)); quad(into(at(x, y + 0.05, z), "stain"), ps, [0, 1, 0], CORNERS.map(([p, q]) => [(0.01 + p * 0.98) / 4, (0.01 + q * 0.98) / 4]), ps.map((p) => lightUv(f, (p[0] - s.x0) / (s.x1 - s.x0), (p[2] - s.z0) / (s.z1 - s.z0))), white, [0, 0, 0, 0]); }
  }
  for (const p of patches.values()) for (const [name, b] of p.bufs) {
    const g = new THREE.BufferGeometry(); g.setIndex(b.idx); for (const [k, v, n] of [["position", b.pos, 3], ["normal", b.nor, 3], ["uv", b.uv, 2], ["uv1", b.uv1, 2], ["tint", b.tint, 3], ["rise", b.rise, 1]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    const m = new THREE.Mesh(g, name === "stain" ? stain : matFor(name.replace("^", ""))); m.name = `wall ${name}`; m.userData.roof = name[0] === "^"; m.receiveShadow = true; if (name === "stain") m.renderOrder = 1; p.meshes.push(m); root.add(m);
  }

  // One plain copy of the walls does all the shadow casting: drawing every patch again for the flashlight would cost far more
  const cast: number[] = [], castIdx: number[] = []; for (const f of faces) { if (f.axis === 1 || boxes[f.box].roof) continue; const k = cast.length / 3; for (const [u, v] of CORNERS) cast.push(...pointOn(world, f, u, v, 0)); castIdx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const castGeo = new THREE.BufferGeometry(); castGeo.setIndex(castIdx); castGeo.setAttribute("position", new THREE.Float32BufferAttribute(cast, 3));
  const ghostMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), ghost = new THREE.Mesh(castGeo, ghostMat); ghost.castShadow = true; ghost.name = "ghost"; root.add(ghost);

  // ---- furniture, signs, lamp glow
  const bare = new World({ ...world.def, doors: [], boxes: boxes.filter((b) => !b.unseen && !b.roof) }); // the map without furniture or ceilings, for quick sight lines
  const propMat = propMaterial(blot, power, live), stuff = furnish(world, bare, propMat, wires.wire); root.add(stuff.root);
  const plates = signs(world, bare, blot, power, live, wires.wire); if (plates) root.add(plates);
  const halo = document.createElement("canvas"); halo.width = halo.height = 64; { const g = halo.getContext("2d")!, q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, "rgba(255,255,255,0.9)"); q.addColorStop(0.12, "rgba(255,255,255,0.34)"); q.addColorStop(0.4, "rgba(255,255,255,0.09)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  const HUE = [[1, 0.72, 0.4], [0.7, 0.88, 1], [1, 0.16, 0.08]], hueOf = (l: KitLamp) => HUE[l.red ? 2 : l.cold ? 1 : 0], glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute("position", new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.at[0], l.at[1] - 0.05, l.at[2]]), 3)); glowGeo.setAttribute("color", new THREE.Float32BufferAttribute(lamps.flatMap((l) => hueOf(l).map((v) => v * Math.min(1, l.power ?? 1))), 3));
  const glowMat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(halo), size: 1.9, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.42 }); glowGeo.setAttribute("wire", new THREE.Float32BufferAttribute(wires.wire, 1));
  // Halos go out with their lamp
  glowMat.onBeforeCompile = (p) => { p.uniforms.live = live; p.vertexShader = p.vertexShader.replace("#include <common>", "#include <common>\nattribute float wire; uniform sampler2D live;").replace("#include <color_vertex>", "#include <color_vertex>\nvColor.rgb *= min(vec3(1.0), 5.4 * texture2D(live, vec2((wire + 0.5) / 256.0, 0.5)).rgb);"); }; const glow = new THREE.Points(glowGeo, glowMat); glow.renderOrder = 2; glow.name = "glow"; root.add(glow);

  // ---- what can be seen from here: rays all round, twice: at eye height and near the floor
  // The floor is counted in 2 m squares that line up with the rooms, so a square is never on both sides of a wall.
  const seen = new Set<number>(), side = new Map<number, boolean>(), key = (x: number, z: number, lv: number) => (lv + 4) * 1e6 + Math.floor((x - 0.5) / SPOT + 500) * 1000 + Math.floor((z - 0.5) / SPOT + 500);
  const open = world.def.rooms.filter((q) => q.kind === "stairs" || q.kind === "shaft");
  const sweep = (x: number, y: number, z: number, lv: number, rays: number, far: number) => { const end = { x: 0, y, z: 0 }, from = { x, y, z }; for (let i = 0; i < rays; i++) { const g = ((i + (y % 1)) / rays) * 6.28319, dx = Math.cos(g), dz = Math.sin(g); end.x = x + dx * far; end.z = z + dz * far; const stop = bare.firstHit(from, end) * far; for (let d = 0; d < stop; d += 1) seen.add(key(x + dx * d, z + dz * d, lv)); seen.add(key(x + dx * (stop - 0.05), z + dz * (stop - 0.05), lv)); } };
  const look = (cam: THREE.Vector3) => {
    seen.clear(); const lv = floorOf(cam.y), feet = lv * STOREY; sweep(cam.x, cam.y, cam.z, lv, 260, 50); sweep(cam.x, Math.max(feet + 0.5, Math.min(cam.y, feet + 0.7)), cam.z, lv, 130, 30);
    // Up and down any stairs in sight: look round again from both ends, on the other floor
    for (const { area: [a, b, e, f], y, h } of open) { if (cam.y < y - 1 || cam.y > y + h || ![[a + 1, e + 1], [b - 1, f - 1]].some(([x, z]) => seen.has(key(x, z, lv)))) continue; for (let q = y; q < y + h - 1.5; q += STOREY) { const l = floorOf(q); if (l !== lv) for (const [x, z] of b - a > f - e ? [[a + 0.5, (e + f) / 2], [b - 0.5, (e + f) / 2]] : [[(a + b) / 2, e + 0.5], [(a + b) / 2, f - 0.5]]) sweep(x, q + 1.3, z, l, 60, 12); } }
    // A square next to a seen one counts too, unless a wall is between them: things stick out past their own square
    for (const k of [...seen]) { const l = Math.floor(k / 1e6) - 4, i = Math.floor((k % 1e6) / 1000), j = k % 1000; for (const [d, dx, dz] of [[1000, 1, 0], [-1000, -1, 0], [1, 0, 1], [-1, 0, -1]]) { if (seen.has(k + d)) continue; const name = Math.min(k, k + d) * 2 + (dx ? 1 : 0); let clear = side.get(name); if (clear === undefined) { const x = (i - 500) * SPOT + 1.5, z = (j - 500) * SPOT + 1.5, y = l * STOREY + 1.65; side.set(name, (clear = bare.firstHit({ x, y, z }, { x: x + dx * SPOT, y, z: z + dz * SPOT }) === 1)); } if (clear) seen.add(k + d); } }
  };
  const was = new THREE.Vector3(1e9, 0, 0), tall = world.def.rooms.filter((q) => q.h > STOREY && q.h < 7.2); let up = false;
  const level = (x: number, y: number, z: number) => { const lv = floorOf(y - 0.05), t = tall.find(({ area: [a, b, e, f], y: g, h }) => x > a && x < b && z > e && z < f && y >= g && y < g + h + 0.1); return t ? floorOf(t.y) : lv; };
  const ok = (x: number, y: number, z: number) => up || seen.has(key(x, z, level(x, y, z)));
  let lampTime = 0; const want: (KitLamp | null)[] = [null, null, null], have: (KitLamp | null)[] = [null, null, null], strong = [0, 0, 0], sill = sills(world, wires, live, power); if (sill) root.add(sill.mesh);
  return {
    root,
    power: wires,
    update(cam, above, dt, now) {
      const T = table.image.data as Float32Array; for (let i = 0; i < 256; i++) { T[i * 4] = wires.now[i * 3]; T[i * 4 + 1] = wires.now[i * 3 + 1]; T[i * 4 + 2] = wires.now[i * 3 + 2]; } table.needsUpdate = true; sill?.update(cam);
      if (was.distanceToSquared(cam) > 0.8 || above !== up) {
        was.copy(cam); up = above; if (!above) look(cam); stuff.see(cam, ok);
        for (const p of patches.values()) {
          const x0 = p.x * PATCH + 0.5, z0 = p.z * PATCH + 0.5; let show = above; if (!show) for (let i = 1; i <= PATCH && !show; i += SPOT) for (let j = 1; j <= PATCH && !show; j += SPOT) show = seen.has(key(x0 + i, z0 + j, p.lv));
          for (const m of p.meshes) m.visible = show && !(above && m.userData.roof && cam.y > p.lv * STOREY + 3.6) && !(above && cam.y > p.lv * STOREY + 3.6 && p.lv > Math.floor((cam.y - 3.6) / STOREY));
        }
      }
      if (now - lampTime > 250) { // the three lamps whose shine on the floor matters most, and the nearest bad one
        lampTime = now; const l = lamps.map((q) => ({ q, d: Math.hypot(q.at[0] - cam.x, q.at[2] - cam.z) + Math.abs(q.at[1] - cam.y) * 0.5 })).filter((n) => n.d < 26 && Math.abs(n.q.at[1] - cam.y) < 4.5).sort((p, q) => p.d - q.d).slice(0, 12).filter((n) => bare.firstHit(cam, { x: n.q.at[0], y: n.q.at[1], z: n.q.at[2] }) === 1);
        const three = l.slice(0, 3).map((n) => n.q); for (let i = 0; i < 3; i++) if (want[i] && !three.includes(want[i]!)) want[i] = null; for (const q of three) if (!want.includes(q)) want[want.indexOf(null)] = q; // a lamp keeps its place while it matters
      }
      // One fades out before the next fades in, so nothing on the floor ever pops
      for (let i = 0; i < 3; i++) {
        if (have[i] !== want[i]) { strong[i] = Math.max(0, strong[i] - dt * 5); if (!strong[i]) have[i] = want[i]; } else strong[i] = Math.min(1, strong[i] + dt * 5);
        const q = have[i]; if (!q) { shine.value[i].w = 0; continue; } const c = wires.wire[lamps.indexOf(q)], h = hueOf(q); shine.value[i].set(q.at[0], q.at[1], q.at[2], (q.power ?? 1) * 13 * strong[i]); shineHue.value[i].set(h[0] * wires.now[c * 3], h[1] * wires.now[c * 3 + 1], h[2] * wires.now[c * 3 + 2]);
      }
    },
    sees: (x, y, z) => ok(x + 0.6, y, z) || ok(x - 0.6, y, z) || ok(x, y, z + 0.6) || ok(x, y, z - 0.6), // doors stand between two rooms
    dim(k) { power.value = k; glowMat.opacity = 0.42 * k; },
    doors: (open, shade) => sill?.doors(open, shade),
    dispose() { gone = true; for (const t of [whose.value, share.value, table]) t.dispose(); root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); stuff.dispose(); baked.dispose(); for (const m of [...mats.values(), stain, ghostMat, propMat, glowMat]) m.dispose(); (plates?.material as THREE.MeshStandardMaterial | undefined)?.map?.dispose(); },
  };
}

/** Light under shut doors, and the strip that falls through open ones. The bake has every door shut; this is what gets past. */
function sills(world: World, wires: Wiring, live: { value: THREE.Texture }, power: { value: number }) {
  const doors = world.def.doors; if (!doors.length) return null; const n = doors.length * 2, g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), hue = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), wire = new THREE.InstancedBufferAttribute(new Float32Array(n), 1), wide = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); // each strip starts at the door and runs into the room, along +z
  const HUE = [[1, 0.72, 0.4], [0.72, 0.9, 1], [1, 0.14, 0.07]], lamps = world.def.lamps as KitLamp[], list = doors.flatMap((d, k) => [1, -1].map((s) => {
    // Lit from the other side by whatever lamp is strongest there
    const o = (q: number) => ({ x: d.at[0] + (d.along === "z" ? q : 0), y: d.at[1] + 0.4, z: d.at[2] + (d.along === "x" ? q : 0) }), from = o(-s * 0.7); let best = -1, e = 0;
    lamps.forEach((l, i) => { const far = Math.hypot(l.at[0] - from.x, l.at[1] - from.y, l.at[2] - from.z); if (far > 11 || Math.abs(l.at[1] - from.y) > 5 || world.firstHit(from, { x: l.at[0], y: l.at[1], z: l.at[2] }) < 1) return; const v = (l.power ?? 1) / Math.max(4, far * far); if (v > e) { e = v; best = i; } });
    return { d, k, s, at: o(s * 0.05), yaw: (d.along === "x" ? 0 : Math.PI / 2) + (s < 0 ? Math.PI : 0), e: Math.min(1, e * 13), lamp: best };
  }));
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  mat.onBeforeCompile = (p) => { Object.assign(p.uniforms, { live, power }); p.vertexShader = p.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 hue; attribute float wire; attribute float wide; varying vec2 vAt; varying vec3 vHue; varying float vWide; uniform sampler2D live;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = vec2(position.x * 2.0, position.z); vHue = hue * 4.2 * texture2D(live, vec2((wire + 0.5) / 256.0, 0.5)).rgb; vWide = wide; transformed.x *= 1.0 + wide * position.z * 0.7;"); p.fragmentShader = p.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt; varying vec3 vHue; varying float vWide; uniform float power;").replace("#include <color_fragment>", "float edge = smoothstep(1.0, mix(0.9, 0.5, vWide), abs(vAt.x)); diffuseColor.rgb = vHue * edge * pow(1.0 - vAt.y, mix(2.6, 1.5, vWide)) * power;"); };
  const mesh = new THREE.InstancedMesh(g, mat, n); g.setAttribute("hue", hue); g.setAttribute("wire", wire); g.setAttribute("wide", wide); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = "sills";
  let opened = (_n: number) => 0, shaded = (_n: number, _s: number) => 0; const o = new THREE.Object3D(); list.forEach((q, i) => { wire.setX(i, q.lamp < 0 ? 255 : wires.wire[q.lamp]); });
  return {
    mesh, doors(open: (n: number) => number, shade: (n: number, side: number) => number) { opened = open; shaded = shade; },
    update(cam: THREE.Vector3) {
      let c = 0; list.forEach((q, i) => {
        const near = q.e > 0.02 && Math.abs(cam.x - q.at.x) < 30 && Math.abs(cam.z - q.at.z) < 30 && Math.abs(cam.y - q.at.y) < 3.5; if (!near) return; const k = opened(q.k), h = HUE[lamps[q.lamp].red ? 2 : lamps[q.lamp].cold ? 1 : 0], v = q.e * (0.5 - 0.27 * k) * (1 - shaded(q.k, -q.s));
        o.position.set(q.at.x, q.d.at[1] + 0.008, q.at.z); o.rotation.y = q.yaw; o.scale.set((q.d.w - 0.14) * 1, 1, 0.42 + k * 2.6); o.updateMatrix(); mesh.setMatrixAt(c, o.matrix); hue.setXYZ(c, h[0] * v, h[1] * v, h[2] * v); wire.setX(c, wires.wire[list[i].lamp]); wide.setX(c, k); c++;
      });
      mesh.count = c; mesh.visible = c > 0; if (c) for (const a of [mesh.instanceMatrix, hue, wire, wide]) a.needsUpdate = true;
    },
  };
}

/** Enamel plates with room names and arrows. All the words sit on one picture. */
function signs(world: World, bare: World, blot: THREE.Texture, power: { value: number }, live: { value: THREE.Texture }, wire: number[]) {
  const list = world.def.props.filter((p) => p.kind.startsWith("sign:")); if (!list.length) return null;
  const kinds = [...new Set(list.map((p) => p.kind))].map((k) => { const [, tint, ...rest] = k.split(":"), text = rest.join(":"), lines = text.split("|"); return { k, tint, text, lines, guide: /[<>]/.test(text), h: /[<>]/.test(text) ? 26 + lines.length * 46 : 84, x: 0, y: 0 }; }).sort((a, b) => b.h - a.h);
  const W = 2048, w = 512; let x = 0, y = 0, row = 0; for (const s of kinds) { if (x + w > W) { x = 0; y += row; row = 0; } s.x = x; s.y = y; x += w; row = Math.max(row, s.h); }
  const c = document.createElement("canvas"); c.width = W; c.height = Math.ceil((y + row) / 4) * 4; const g = c.getContext("2d")!, hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
  for (const s of kinds) {
    const ink = s.tint === "white" || s.tint === "yellow" ? "#17150f" : "#efe9d8", back = hex(COLOURS[s.tint] ?? 0x555555); g.save(); g.translate(s.x, s.y); g.fillStyle = "#1c1b18"; g.fillRect(0, 0, w, s.h); g.fillStyle = s.guide ? "#d9d3bf" : back; g.beginPath(); g.roundRect(4, 4, w - 8, s.h - 8, 12); g.fill();
    if (s.guide) { g.fillStyle = back; g.fillRect(4, 4, w - 8, 14); g.fillStyle = "#1b1914"; g.font = "600 34px 'DIN Alternate', 'Bahnschrift', 'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif"; g.textBaseline = "middle"; s.lines.forEach((t, i) => { const left = t.startsWith("<"), y0 = 40 + i * 46, name = t.replace(/^< | >$/g, ""); g.textAlign = left ? "left" : "right"; g.fillText(name, left ? 66 : w - 66, y0, w - 100); g.lineWidth = 6; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#1b1914"; const a = left ? 22 : w - 22, d = left ? 1 : -1; g.beginPath(); g.moveTo(a + d * 30, y0); g.lineTo(a, y0); g.moveTo(a + d * 12, y0 - 11); g.lineTo(a, y0); g.lineTo(a + d * 12, y0 + 11); g.stroke(); }); }
    else { const [name, card] = s.text.split("~"); g.strokeStyle = ink; g.globalAlpha = 0.5; g.lineWidth = 2; g.beginPath(); g.roundRect(12, 12, w - 24, s.h - 24, 7); g.stroke(); g.globalAlpha = 1; g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${card ? 38 : 46}px 'DIN Alternate', 'Bahnschrift', 'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif`; g.fillText(name, w / 2, card ? 33 : s.h / 2 + 2, w - 50); if (card) { g.font = "500 22px Arial, sans-serif"; g.fillText(card, w / 2, 62, w - 50); } }
    for (const q of [[12, 12], [w - 12, 12], [12, s.h - 12], [w - 12, s.h - 12]]) { g.fillStyle = "rgba(40,30,20,0.7)"; g.beginPath(); g.arc(q[0], q[1], 4, 0, 7); g.fill(); } g.restore();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], data: Record<string, number[]> = { color: [], mat: [], lampA: [], lampB: [], fill: [], hue: [], tint: [] }, idx: number[] = [], find = new Map(kinds.map((s) => [s.k, s]));
  for (const p of list) {
    const s = find.get(p.kind)!, wide = s.guide ? 1.5 : 1.35, tall = (wide * s.h) / w, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), k = pos.length / 3, y0 = s.guide ? p.at[1] : p.at[1] - tall / 2, l = litAt(bare, p.at[0] + sin * 0.5, y0, p.at[2] + cos * 0.5, wire, world.doors);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const o = (u - 0.5) * wide; pos.push(p.at[0] + o * cos + sin * 0.012, y0 + v * tall, p.at[2] - o * sin + cos * 0.012); nor.push(sin, 0, cos); uv.push((s.x + u * w) / W, 1 - (s.y + (1 - v) * s.h) / c.height); data.color.push(1, 1, 1); data.mat.push(0.4, 0, 0.1, 0); data.lampA.push(...l.a); data.lampB.push(...l.b); data.fill.push(...l.fill); data.hue.push(...l.hue); data.tint.push(1, 1, 1); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setIndex(idx); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); for (const [k, v] of Object.entries(data)) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, v.length / (pos.length / 3)));
  const mesh = new THREE.Mesh(geo, propMaterial(blot, power, live, { map })); mesh.receiveShadow = true; mesh.name = "signs"; return mesh;
}
