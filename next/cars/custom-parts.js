// The tools the custom looks are built with: solids made of numbers, and careful edits to a car that is already built.
// Every edit can be undone, so a car can always go back to exactly how it came.
import * as T from 'three';

// ---- Solids. Every corner carries its colour, roughness and metalness, like the parts kit.js gathers, so black trim, metal and
// rims all use the car's own 'skin' material and get dirt, sky and street light for free.
export const shade = (color, rough, metal) => ({ color: new T.Color(color), rough, metal });

export class Solid {
  pos = [];
  nor = [];
  col = [];
  skin = [];
  uv = [];
  // tris: flat list of corners. Edges sharper than `crease` degrees stay sharp.
  add(tris, look, { crease = 32, mirror = false, uv } = {}) {
    const start = this.pos.length;
    addCreased(this, tris, Math.cos((crease * Math.PI) / 180));
    const n = (this.pos.length - start) / 3;
    for (let i = 0; i < n; i++) {
      this.col.push(look.color.r, look.color.g, look.color.b);
      this.skin.push(look.rough, look.metal);
      this.uv.push(...(uv?.[i] || [0, 0]));
    }
    if (mirror) this.add(mirrored(tris), look, { crease, uv: uv && uv.map((u, i) => uv[i - (i % 3) + [0, 2, 1][i % 3]]) });
    return this;
  }
  get empty() {
    return !this.pos.length;
  }
  geometry() {
    const g = new T.BufferGeometry();
    for (const [name, list, size] of [
      ['position', this.pos, 3],
      ['normal', this.nor, 3],
      ['color', this.col, 3],
      ['aSkin', this.skin, 2],
      ['uv', this.uv, 2],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(list, size));
    return g;
  }
}
export const mirrored = tris =>
  tris.map((_, i) => {
    const [x, y, z] = tris[i - (i % 3) + [0, 2, 1][i % 3]];
    return [-x, y, z];
  });

function addCreased(into, tris, limit) {
  const faces = [],
    near = new Map(),
    keys = tris.map(p => `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)}`);
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]],
      u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      area = Math.hypot(...n),
      f = { n, area, unit: n.map(x => x / (area || 1)) };
    faces.push(f);
    for (let k = 0; k < 3; k++) (near.get(keys[i + k]) || near.set(keys[i + k], []).get(keys[i + k])).push(f);
  }
  tris.forEach((p, i) => {
    const own = faces[(i / 3) | 0];
    if (own.area < 1e-10) return;
    const s = [0, 0, 0]; // slivers are dropped whole
    for (const f of near.get(keys[i]))
      if (f.area && f.unit[0] * own.unit[0] + f.unit[1] * own.unit[1] + f.unit[2] * own.unit[2] > limit)
        for (let k = 0; k < 3; k++) s[k] += f.n[k];
    const l = Math.hypot(...s) || 1;
    into.pos.push(...p);
    into.nor.push(s[0] / l, s[1] / l, s[2] / l);
  });
}

// Skin a row of rings (each the same number of points, counter-clockwise seen from the end they travel towards).
export function loft(rings, { closed = true, caps = true } = {}) {
  const out = [],
    n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < (closed ? n : n - 1); j++) {
      const k = (j + 1) % n,
        [a, b, c, d] = [rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]];
      out.push(a, b, c, a, c, d);
    }
  if (caps)
    for (const [ring, flip] of [
      [rings[0], true],
      [rings.at(-1), false],
    ]) {
      const mid = [0, 1, 2].map(k => ring.reduce((s, p) => s + p[k], 0) / n);
      for (let j = 0; j < n; j++) {
        const a = ring[j],
          b = ring[(j + 1) % n];
        out.push(...(flip ? [mid, b, a] : [mid, a, b]));
      }
    }
  return out;
}
export const box = (w, h, d, [x, y, z] = [0, 0, 0]) =>
  loft(
    [-d / 2, d / 2].map(e =>
      [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ].map(p => [x + p[0], y + p[1], z + e]),
    ),
  );
// A straight round bar from a to b.
export function rod(a, b, r0, r1 = r0, sides = 10) {
  const d = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize(),
    u = new T.Vector3(...(Math.abs(d.y) < 0.9 ? [0, 1, 0] : [1, 0, 0])).cross(d).normalize(),
    v = d.clone().cross(u);
  return loft(
    [
      [a, r0],
      [b, r1],
    ].map(([p, r]) =>
      Array.from({ length: sides }, (_, i) => {
        const t = (i / sides) * Math.PI * 2,
          c = Math.cos(t) * r,
          s = Math.sin(t) * r;
        return [p[0] + u.x * c + v.x * s, p[1] + u.y * c + v.y * s, p[2] + u.z * c + v.z * s];
      }),
    ),
  );
}

// ---- Edits to a finished car.
const corners = g => (g.index ? g.index.array : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i));
export const partsOf = mesh => mesh.userData.parts || [[mesh.name, 0, mesh.geometry.attributes.position.count]];
export const partMeshes = (roots, name) =>
  roots.flatMap(r => r.children).filter(o => o.isMesh && !o.userData.custom && partsOf(o).some(p => name.test(p[0])));

// Hide some triangles of a mesh. `key` names who asked, so two looks can cut the same mesh and undo it apart from each other.
// The buffers are freed first: three.js forgets an index that is swapped out, and would leak it.
export function cut(mesh, key, hidden) {
  const D = mesh.userData,
    g = mesh.geometry,
    cuts = (D.cuts ||= new Map());
  if (!hidden && !cuts.has(key)) return;
  if (!('whole' in D)) D.whole = g.index;
  if (hidden) cuts.set(key, hidden);
  else cuts.delete(key);
  g.dispose();
  g.setIndex(D.whole);
  if (cuts.size) {
    const I = corners(g),
      all = [...cuts.values()],
      keep = [];
    for (let t = 0; t < I.length; t += 3) if (!all.some(h => h[t / 3])) keep.push(I[t], I[t + 1], I[t + 2]);
    g.setIndex(new T.BufferAttribute(new Uint32Array(keep), 1));
  }
  mesh.visible = !g.index || g.index.count > 0;
}
// Which triangles belong to the parts called `name` (and pass `test`, given the three corners' numbers).
export function pick(mesh, name, test) {
  const g = mesh.geometry,
    was = g.index;
  if ('whole' in mesh.userData) g.setIndex(mesh.userData.whole);
  const I = corners(g);
  g.setIndex(was);
  const ranges = partsOf(mesh).filter(p => name.test(p[0])),
    out = new Uint8Array(I.length / 3);
  if (!ranges.length) return out;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t];
    if (ranges.some(r => a >= r[1] && a < r[1] + r[2]) && (!test || test(a, I[t + 1], I[t + 2]))) out[t / 3] = 1;
  }
  return out;
}
// Which triangles make up whole loose pieces that lie inside a box [x0, y0, z0, x1, y1, z1]: a wing, but not the deck under it.
export function loose(mesh, name, [x0, y0, z0, x1, y1, z1]) {
  const p = mesh.geometry.attributes.position,
    inside = i => {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      return x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1;
    };
  const ids = new Map(),
    up = [],
    bad = [],
    root = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    },
    list = [];
  const id = i => {
    const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
    let n = ids.get(k);
    if (n === undefined) {
      ids.set(k, (n = up.length));
      up.push(n);
    }
    return n;
  };
  let t = 0;
  const hits = pick(mesh, name, (a, b, c) => inside(a) || inside(b) || inside(c)),
    g = mesh.geometry,
    was = g.index;
  g.setIndex('whole' in mesh.userData ? mesh.userData.whole : was);
  const I = corners(g);
  g.setIndex(was);
  for (t = 0; t < hits.length; t++)
    if (hits[t]) {
      const tri = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]],
        [a, b, c] = tri.map(id);
      up[root(a)] = root(b);
      up[root(b)] = root(c);
      list.push([t, a]);
      if (!tri.every(inside)) bad.push(a);
      hits[t] = 0;
    }
  const spoiled = new Set(bad.map(root));
  for (const [k, a] of list) if (!spoiled.has(root(a))) hits[k] = 1;
  return hits.includes(1) ? hits : null;
}

// Recolour the parts called `name`: in their own material, or corner by corner where many parts share one. look = null puts it back.
export function recolor(meshes, name, look) {
  for (const mesh of meshes) {
    const g = mesh.geometry,
      C = g.attributes.color,
      S = g.attributes.aSkin;
    if (C && S) {
      const kept = (mesh.userData.colors ||= new Map());
      for (const [part, a, n] of partsOf(mesh)) {
        if (!name.test(part)) continue;
        if (!kept.has(a)) {
          if (!look) continue;
          kept.set(a, [C.array.slice(a * 3, (a + n) * 3), S.array.slice(a * 2, (a + n) * 2)]);
        }
        const [c, s] = kept.get(a);
        if (!look) {
          C.array.set(c, a * 3);
          S.array.set(s, a * 2);
          kept.delete(a);
        } else
          for (let i = a; i < a + n; i++) {
            look.color.toArray(C.array, i * 3);
            S.array[i * 2] = look.rough;
            S.array[i * 2 + 1] = look.metal;
          }
        C.needsUpdate = S.needsUpdate = true;
      }
    } else {
      const m = mesh.material,
        kept = m.userData.stock;
      if (look) {
        m.userData.stock ||= { color: m.color.clone(), roughness: m.roughness, metalness: m.metalness };
        m.color.copy(look.color);
        m.roughness = look.rough;
        m.metalness = look.metal;
      } else if (kept) {
        m.color.copy(kept.color);
        m.roughness = kept.roughness;
        m.metalness = kept.metalness;
        delete m.userData.stock;
      }
    }
  }
}

// A new material that behaves like the car's own 'skin': it carries on with whatever dirt, sky and street light that one was given.
export function likeSkin(skin, Kind = T.MeshStandardMaterial, o = {}) {
  const m = new Kind({ vertexColors: true, side: skin.side, envMapIntensity: skin.envMapIntensity, ...o });
  m.envMap = skin.envMap;
  m.onBeforeCompile = skin.onBeforeCompile;
  if (Object.hasOwn(skin, 'customProgramCacheKey')) m.customProgramCacheKey = skin.customProgramCacheKey;
  if (skin.userData.lit) m.userData.lit = true;
  return m;
}
