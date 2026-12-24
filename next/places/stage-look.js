// What the point-to-point stages share to look at: land that matches the ground the car drives on, a loose road with ruts and
// stones, gates at start, checkpoints and finish. Each place brings its own colours, plants and sky.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The box of world that casts baked shadows: the road and `margin` metres round it, seen from the sun.
export function fitBake(pts, sun, margin, tall, size) {
  const s = new T.Vector3(...sun).normalize(), cam = new T.OrthographicCamera(); cam.position.copy(s); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const box = new T.Box3(), v = new T.Vector3(); for (const p of pts) for (const y of [p.y - 8, p.y + tall]) for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) box.expandByPoint(v.set(p.x + a * margin, y, p.z + b * margin).applyMatrix4(cam.matrixWorldInverse));
  const at = box.getCenter(new T.Vector3()).applyMatrix4(cam.matrixWorld), half = box.getSize(new T.Vector3()).multiplyScalar(.5); return { at: at.toArray(), half: [half.x, half.y], depth: half.z * 2 + 400, size };
}

// land: GLSL `vec3 land(vec3 p, float steep)`; road: GLSL `vec4 track(float s, float o, vec3 ground)` returning colour and how wet it is.
export function buildLand(K, layout, { land, road, tarmac, reach = 420, far = null, extra = '', step = 3 }) {
  const { dress, lambert, WET, scene } = K, { centerline: pts, halfWidth: hw } = layout, V = 'varying vec3 vN;', vHead = 'varying vec3 vN;\n', v = 'vN=normal;';
  const groundMat = dress('land', new T.MeshLambertMaterial(), { vHead, v, lift: '+vec3(0.,.15,0.)', fHead: V + land, c: 'diffuseColor.rgb=land(vW,1.-clamp(vN.y,0.,1.));' });
  // A square of ground `size` m wide with a point every `step` m. Its rim hangs down, so squares of different detail never show a gap.
  const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x)), minZ = Math.min(...pts.map(p => p.z)), maxZ = Math.max(...pts.map(p => p.z)), S = 96;
  const away = (x, z) => { let d = 1e12; for (let i = 0; i < pts.length; i += 6) d = Math.min(d, (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2); return Math.sqrt(d); };
  function square(x0, z0, size, step, dip) {
    const n = Math.round(size / step) + 3, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), idx = [], h = (x, z) => { const y = layout.heightAt(x, z); return dip ? y - .55 * (1 - K.smooth(hw + 2.2, hw + 5, layout.nearest(x, z).dist)) : y; };
    const H = new Float32Array((n + 2) * (n + 2)); for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) H[(j + 1) * (n + 2) + i + 1] = h(x0 + (i - 1) * step, z0 + (j - 1) * step);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, q = (j + 1) * (n + 2) + i + 1, rim = !i || !j || i === n - 1 || j === n - 1, ci = Math.min(n - 2, Math.max(1, i)), cj = Math.min(n - 2, Math.max(1, j)), c = (cj + 1) * (n + 2) + ci + 1; pos.set([x0 + (ci - 1) * step, H[c] - (rim ? 7 : 0), z0 + (cj - 1) * step], k * 3);
      const gx = (H[c - 1] - H[c + 1]) / (2 * step), gz = (H[c - n - 2] - H[c + n + 2]) / (2 * step), l = Math.hypot(gx, 1, gz); nor.set([gx / l, 1 / l, gz / l], k * 3); if (i < n - 1 && j < n - 1) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
  // The same square with a point every `skip`-th step, for when it is far away. Near the road it takes the lowest point around, so it never covers it.
  function coarse(g, x0, z0, skip) {
    const n = Math.round(Math.sqrt(g.attributes.position.count)), P = g.attributes.position.array, N = g.attributes.normal.array, at = [0]; for (let i = 1; i < n - 1; i += skip) at.push(i); if (at.at(-1) !== n - 2) at.push(n - 2); at.push(n - 1); const m = at.length, pos = [], nor = [], idx = [];
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) { const i = at[a], j = at[b], k = (j * n + i) * 3; let y = P[k + 1]; if (layout.nearest(P[k], P[k + 2]).dist < hw + 4 + skip * step * 1.5) { for (let v = Math.max(1, j - skip); v <= Math.min(n - 2, j + skip); v++) for (let u = Math.max(1, i - skip); u <= Math.min(n - 2, i + skip); u++) y = Math.min(y, P[(v * n + u) * 3 + 1]); } pos.push(P[k], y - (i % (n - 1) && j % (n - 1) ? 0 : 7), P[k + 2]); nor.push(N[k], N[k + 1], N[k + 2]); if (a < m - 1 && b < m - 1) { const q = b * m + a; idx.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); } }
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); o.setIndex(idx); return o;
  }
  const near = [], blocks = new Map(), show = g => { const m = K.add(g, groundMat, 2, true); m.name = 'terrain'; return m; };
  for (let x = Math.floor((minX - reach) / S) * S; x < maxX + reach; x += S) for (let z = Math.floor((minZ - reach) / S) * S; z < maxZ + reach; z += S) { const d = away(x + S / 2, z + S / 2); if (d > reach + S) continue; const g = square(x, z, S, d < S * .82 ? step : d < 220 ? 8 : 16, d < S * .82), k = Math.floor(x / 384) + ',' + Math.floor(z / 384); if (d < S * .82) K.far(show(g), { swap: coarse(g, x, z, 4), at: 130 }); else (blocks.get(k) || blocks.set(k, []).get(k)).push(g); near.push([x, z]); }
  for (const list of blocks.values()) show(mergeGeometries(list)); // far squares share draws
  if (far) far(groundMat, g => { // cut the hole where the fine ground is, so the distant land never covers the road
    const p = g.attributes.position, close = Uint8Array.from({ length: p.count }, (_, i) => away(p.getX(i), p.getZ(i)) < reach - 20), idx = []; for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(k => g.index.getX(i + k)); if (!t.every(k => close[k])) idx.push(...t); } g.setIndex(idx); return g;
  });

  // The road and its shoulders, drawn on the very heights the tyres feel.
  const cols = []; for (let o = -hw - 5.5; o <= hw + 5.51; o += (2 * hw + 11) / 14) cols.push(o); const nc = cols.length, pos = [], nor = [], at = [], idx = [], chunks = [];
  const flush = () => { if (!idx.length) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aRoad', new T.Float32BufferAttribute(at, 3)); g.setIndex(idx.slice()); chunks.push(g); pos.length = nor.length = at.length = idx.length = 0; };
  for (let from = 0; from < pts.length - 1; from += 60) { const to = Math.min(pts.length - 1, from + 60); for (let i = from; i <= to; i++) { const p = pts[i]; cols.forEach(o => { const x = p.x + p.dirZ * o, z = p.z - p.dirX * o, n = layout.normalAt(x, z), edge = Math.abs(o) > hw + 5; pos.push(x, layout.heightAt(x, z) + (edge ? -.25 : .015), z); nor.push(n.x, n.y, n.z); at.push(p.s, o, p.surface === 'tarmac' ? 1 : 0); }); if (i < to) for (let k = 0; k < nc - 1; k++) { const a = (i - from) * nc + k; idx.push(a, a + nc, a + 1, a + 1, a + nc, a + nc + 1); } } flush(); }
  const roadMat = dress('road', new T.MeshLambertMaterial(), { vHead: vHead + 'attribute vec3 aRoad; varying vec3 vR;\n', v: v + 'vR=aRoad;', lift: '+vec3(0.,.06,0.)', fHead: V + 'varying vec3 vR;' + land + WET + extra + road + (tarmac || '') + 'float wetness;',
    c: `{ vec3 g=land(vW,1.-clamp(vN.y,0.,1.)); vec4 t=track(vR.x,vR.y,g); ${tarmac ? 'if(vR.z>.001) t=mix(t,paved(vR.x,vR.y,g),smoothstep(.0,1.,vR.z));' : ''} diffuseColor.rgb=t.rgb; wetness=t.a; }`,
    e: 'totalEmissiveRadiance+=diffuseColor.rgb*lamps(vW);', f: 'if(wetness>.01){ vec2 r=(texture2D(uN,vW.xz*.5+uT*.004).ba-.5)*.03; gl_FragColor.rgb=mix(gl_FragColor.rgb,shine(vW,r,1.2),clamp(fresnel(vW)*1.2,0.,.9)*wetness); }' });
  const simple = g => { const rows = g.attributes.position.count / nc, idx = [], cs = cols.map((_, i) => i).filter(i => i % 2 === 0), rs = []; for (let i = 0; i < rows - 1; i += 2) rs.push(i); rs.push(rows - 1); for (let j = 1; j < rs.length; j++) for (let i = 1; i < cs.length; i++) { const a = rs[j - 1] * nc + cs[i - 1], b = rs[j - 1] * nc + cs[i], c = rs[j] * nc + cs[i - 1], d = rs[j] * nc + cs[i]; idx.push(a, c, b, b, c, d); } const o = new T.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(idx); return o; }; // a quarter of the triangles, for the road far ahead
  for (const g of chunks) { const m = K.add(g, roadMat, 1); K.far(m, { swap: simple(g), at: 160 }); m.receiveShadow = true; m.name = 'road'; }
  return { groundMat, roadMat, away };
}

// Gates over the road, and a pair of flags at each checkpoint. Colours are the place's own.
export function buildGates(K, layout, { ink = 0x15181d, bar = 0xd8381e, paper = '#f3e7cf', title }) {
  const boxes = [], hw = layout.halfWidth, board = (text, w, h, color, back) => K.canvas(1024, Math.round(1024 * h / w), (c, W, H) => { c.fillStyle = back; c.fillRect(0, 0, W, H); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `italic 700 ${H * .78}px Barlow,"Arial Narrow",sans-serif`; c.fillText(text, W / 2, H * .54, W * .92); });
  const put = (p, o, y, w, h, d, color, along = 0) => boxes.push([p.x + p.dirZ * o + p.dirX * along, p.y + y, p.z - p.dirX * o + p.dirZ * along, w, h, d, Math.atan2(p.dirX, p.dirZ), color, 0]);
  const gate = (p, text, back) => {
    const half = hw + 2.4; for (const s of [-1, 1]) { put(p, s * half, 3.2, .34, 7, .34, ink); put(p, s * half, 3.2, .3, 7, .3, bar, .9); } put(p, 0, 6.1, half * 2 + .5, 1.5, .3, ink, .45);
    const m = new T.Mesh(new T.PlaneGeometry(half * 2 - .4, 1.25), K.dress('sign', new T.MeshBasicMaterial({ map: board(text, half * 2 - .4, 1.25, back ? '#15181d' : paper, back || '#15181d') }), { sun: 0 })); const yaw = Math.atan2(p.dirX, p.dirZ); m.position.set(p.x + p.dirX * .28, p.y + 6.1, p.z + p.dirZ * .28); m.rotation.y = yaw + Math.PI; m.material.color.setScalar(.85); K.scene.add(m);
  };
  const first = layout.centerline[8]; gate(first, title); for (const c of layout.checkpoints) { const p = layout.centerline[Math.round(c.s / 2)]; if (c.finish) gate(p, 'FINISH', paper); else for (const s of [-1, 1]) { put(p, s * (hw + 1.6), 1.5, .1, 3.4, .1, ink); put(p, s * (hw + 2.15), 2.75, 1.05, .8, .04, bar); } }
  K.scatter(K.cube, K.flat, boxes);
}
