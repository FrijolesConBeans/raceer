// Small things: how low the car sits and how the wheels stand, brake calipers, the colour of the lamps, and lettering on the tyres.
// All of it is looks. The car on the road, in drive/, knows nothing about it.
import * as T from 'three';
import { cut, partMeshes, recolor, shade } from './custom-parts.js';
import { lookOption } from './custom-options.js';
import { rasterOf } from './custom-kit.js';

// ---- Ride height and stance. drop goes to kit.js, which moves the body and leaves the wheels on the road.
export function stance(S, style, look) {
  const ride = lookOption('ride', style.ride) || {},
    { out = 0, camber = 0 } = lookOption('stance', style.stance) || {};
  look.group.userData.drop = ride.drop || 0;
  look.wheels.forEach((w, i) => {
    const side = Math.sign(S.home[i]);
    for (const o of [w, look.hubs?.[i]])
      if (o) {
        o.rotation.order = 'YZX'; // steer, then lean, then roll
        o.position.x = S.home[i] + side * out;
        o.rotation.z = (side * camber * Math.PI) / 180;
      }
  });
  look.settle?.();
}

// ---- Calipers
const CALIPER = /caliper|^Brake red/i;
export function calipers(S, style) {
  const c = lookOption('caliper', style.caliper)?.color;
  recolor(partMeshes([S.body, ...(S.look.hubs || [])], CALIPER), CALIPER, c ? shade(c, 0.32, 0.15) : null);
}

// ---- Lamps. The lit lenses at one end get a material of their own; the glow in front of them follows.
export function lamps(S, style, look) {
  for (const [end, slot, dir] of [
    ['head', 'headlights', 1],
    ['tail', 'taillights', -1],
  ]) {
    const L = look.lamps,
      color = lookOption(slot, style[slot])?.color,
      kept = ((S.lamps ||= {})[end] ||= []),
      key = 'lamps ' + end;
    for (const { mesh, from } of kept) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      S.release(mesh.material);
      L[end].splice(L[end].indexOf(mesh.material), 1);
      mesh.material.dispose();
      if (from) cut(from, key, null);
    }
    kept.length = 0;
    for (const s of L.glows?.[end] || []) s.material.color.set(color || s.userData.stock);
    if (!color) continue;
    const put = (geometry, was, from) => {
      const m = was ? was.clone() : new T.MeshStandardMaterial({ roughness: 0.2 });
      if (was) {
        m.onBeforeCompile = was.onBeforeCompile;
        if (Object.hasOwn(was, 'customProgramCacheKey')) m.customProgramCacheKey = was.customProgramCacheKey;
      }
      m.color.set(color).multiplyScalar(0.5);
      m.emissive.set(color);
      m.emissiveMap = null;
      m.emissiveIntensity = was?.emissiveIntensity ?? 1.3;
      const mesh = new T.Mesh(geometry, m);
      mesh.name = 'custom lamp';
      mesh.userData.custom = true;
      S.adopt(m);
      L[end].push(m);
      S.body.add(mesh);
      kept.push({ mesh, from });
    };
    for (const from of S.body.children.filter(o => o.isMesh && !o.userData.custom && L[end].includes(o.material))) {
      const g = from.geometry,
        A = g.attributes,
        I = ('whole' in from.userData ? from.userData.whole : g.index)?.array,
        n = I ? I.length : A.position.count,
        hit = new Uint8Array(n / 3),
        names = ['position', 'normal', 'uv'].filter(k => A[k]),
        list = Object.fromEntries(names.map(k => [k, []]));
      for (let t = 0; t < n; t += 3) {
        const c = [0, 1, 2].map(k => (I ? I[t + k] : t + k));
        if (c.reduce((s, i) => s + A.position.getZ(i), 0) * dir <= 0) continue;
        hit[t / 3] = 1;
        for (const k of names) for (const i of c) for (let j = 0; j < A[k].itemSize; j++) list[k].push(A[k].getComponent(i, j));
      }
      if (!hit.includes(1)) continue;
      cut(from, key, hit);
      const own = new T.BufferGeometry();
      for (const k of names) own.setAttribute(k, new T.Float32BufferAttribute(list[k], A[k].itemSize));
      put(own, from.material, from);
    }
    if (S.id === 'gt' && end === 'head') {
      // the 350Z's headlamps are part of its paint, so bulbs go in front of them
      const front = rasterOf(S, 'lamps', c => c.some(p => p[2] > 1.7), p => [Math.abs(p[0]), p[1], p[2]], [0.4, 0.5, 0.01, 50, 30]),
        pos = [],
        nor = [],
        ball = new T.SphereGeometry(1, 18, 10).toNonIndexed();
      for (const [x, y, r] of [
        [0.6, 0.665, 0.033],
        [0.715, 0.69, 0.036],
      ])
        for (const e of [-1, 1]) {
          const z = front(x, y),
            p = ball.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const v = [p.getX(i), p.getY(i), p.getZ(i)];
            pos.push(x * e + v[0] * r, y + v[1] * r, z + v[2] * 0.016);
            nor.push(...v);
          }
        }
      ball.dispose();
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      put(g, null, null);
    }
  }
}

// ---- Tyre lettering: a thin ring that lies on the side of the tyre, with a picture on it.
function letters(kind, color) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 2048, 128);
  x.fillStyle = color;
  if (kind === 'band') x.fillRect(0, 34, 2048, 62);
  else {
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (let i = 0; i < 2; i++) {
      x.font = 'italic 900 112px "Barlow Condensed","Arial Narrow",Arial,sans-serif';
      x.fillText('BAYOU TIRE', 270 + i * 1024, 68, 430);
      x.fillText('DUSK  GT', 760 + i * 1024, 68, 330);
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
const RUBBER = /rubber|tread|sport compound|P Zero/i;
export function tires(S, style) {
  for (const m of S.tires || []) {
    m.removeFromParent();
    m.geometry.dispose();
  }
  if (S.tires) {
    S.release(S.tires[0].material);
    S.tires[0].material.map.dispose();
    S.tires[0].material.dispose();
    S.tires = null;
  }
  const o = lookOption('tires', style.tires);
  if (!o?.color) return;
  const m = new T.MeshStandardMaterial({ map: letters(o.id, o.color), alphaTest: 0.45, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  S.adopt(m);
  S.tires = S.look.wheels.map((wheel, i) => {
    const side = Math.sign(S.home[i]),
      BINS = 24;
    let r0 = 9,
      r1 = 0;
    const points = [];
    for (const mesh of partMeshes([wheel], RUBBER)) {
      const p = mesh.geometry.attributes.position;
      for (const [name, a, n] of mesh.userData.parts || [[mesh.name, 0, p.count]])
        if (RUBBER.test(name))
          for (let k = a; k < a + n; k++) {
            const r = Math.hypot(p.getY(k), p.getZ(k));
            points.push([r, p.getX(k) * side]);
            r0 = Math.min(r0, r);
            r1 = Math.max(r1, r);
          }
    }
    const face = Array(BINS + 1).fill(0),
      bin = r => Math.round(((r - r0) / (r1 - r0)) * BINS);
    for (const [r, x] of points) face[bin(r)] = Math.max(face[bin(r)], x);
    // between the rings of corners the side of the tyre is straight
    const known = face.map((x, k) => [k, x]).filter(p => p[1] > 0.02),
      at = k => {
        const b = known.findIndex(p => p[0] >= k),
          q = known[Math.max(b, 0)] || known.at(-1),
          p = known[Math.max(b - 1, 0)];
        return q[0] === p[0] ? q[1] : p[1] + ((q[1] - p[1]) * (k - p[0])) / (q[0] - p[0]);
      };
    const N = 60,
      M = 7,
      lo = 0.17 * BINS,
      hi = 0.8 * BINS,
      pos = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= M; j++)
      for (let q = 0; q <= N; q++) {
        const k = lo + ((hi - lo) * j) / M,
          r = r0 + (k / BINS) * (r1 - r0),
          a = (q / N) * Math.PI * 2;
        pos.push(side * (at(k) + 0.0022), Math.sin(a) * r, Math.cos(a) * r);
        uv.push(side > 0 ? q / N : 1 - q / N, j / M);
      }
    for (let j = 0; j < M; j++)
      for (let q = 0; q < N; q++) {
        const a = j * (N + 1) + q,
          b = a + 1,
          c = a + N + 1,
          d = c + 1;
        idx.push(...(side > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, m);
    mesh.name = 'custom rim letters';
    mesh.userData.custom = true;
    wheel.add(mesh);
    return mesh;
  });
}
