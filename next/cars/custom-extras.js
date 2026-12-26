// Underglow and number plates.
import * as T from 'three';
import { Solid, cut, likeSkin, loose, shade } from './custom-parts.js';
import { lookOption } from './custom-options.js';
import { PLATES, SHAPE } from './custom-fit.js';

// ---- Underglow: a pool of light on the road, brightest under the sills, and the faint tube it comes from. One picture, one draw.
let glowMap = null; // shared by every car, drawn once
const pool = () =>
  (glowMap ||= (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const x = c.getContext('2d'),
      d = x.createImageData?.(128, 256);
    if (!d?.data) return new T.CanvasTexture(c);
    for (let j = 0; j < 256; j++)
      for (let i = 0; i < 128; i++) {
        const u = Math.min(1, Math.abs(i - 67.5) / 60),
          v = Math.abs(j - 127.5) / 128,
          q = Math.hypot(Math.max(0, u - 0.3) / 0.7, Math.max(0, v - 0.52) / 0.48),
          edge = Math.max(0, 1 - q),
          k = (j * 128 + i) * 4;
        const l = edge ** 2.1 * (0.55 + 0.45 * Math.exp(-(((Math.max(u / 0.58, v / 0.8) - 1) / 0.16) ** 2)));
        d.data[k] = d.data[k + 1] = d.data[k + 2] = 255 * l;
        d.data[k + 3] = 255;
      }
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 4; i++) {
        const k = (j * 128 + i) * 4;
        d.data[k] = d.data[k + 1] = d.data[k + 2] = 255;
      } // a white corner for the tubes
    x.putImageData(d, 0, 0);
    return new T.CanvasTexture(c);
  })());

export function glow(S, style) {
  const color = lookOption('glow', style.glow)?.color;
  if (!color) {
    if (S.glow) {
      S.glow.removeFromParent();
      S.glow.geometry.dispose();
      S.glow.material.dispose();
      S.glow = null;
    }
    return;
  }
  if (!S.glow) {
    const { front0, back0, half, tube } = SHAPE[S.id],
      w = half + 0.62,
      z0 = back0 - 0.55,
      z1 = front0 + 0.55,
      pos = [],
      uv = [],
      col = [],
      quad = (P, U, l) => {
        for (const i of [0, 1, 2, 0, 2, 3]) {
          pos.push(...P[i]);
          uv.push(...U[i]);
          col.push(l, l, l);
        }
      };
    quad(
      [
        [-w, 0, z1],
        [w, 0, z1],
        [w, 0, z0],
        [-w, 0, z0],
      ],
      [
        [0.0625, 0],
        [1, 0],
        [1, 1],
        [0.0625, 1],
      ],
      1,
    );
    const dot = [
      [0.012, 0.994],
      [0.012, 0.994],
      [0.012, 0.994],
      [0.012, 0.994],
    ];
    for (const e of [-1, 1]) {
      const [x, y, a, b] = tube,
        h = 0.008;
      quad(
        [
          [x * e, y - h, a],
          [x * e, y - h, b],
          [x * e, y + h, b],
          [x * e, y + h, a],
        ],
        dot,
        0.55,
      );
    }
    const g = new T.BufferGeometry();
    for (const [n, l, s] of [
      ['position', pos, 3],
      ['uv', uv, 2],
      ['color', col, 3],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(l, s));
    const m = new T.MeshBasicMaterial({
      map: pool(),
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    S.glow = new T.Mesh(g, m);
    S.glow.name = 'custom glow';
    S.glow.userData.custom = true;
    S.glow.position.y = S.glow.userData.ground = 0.04;
    S.glow.renderOrder = 2;
    S.look.group.add(S.glow);
  }
  S.glow.material.color.set(color).multiplyScalar(0.9);
}

// ---- Plates: American size, a wide sky fading to white, a star and a made-up county. Up to seven letters.
const W = 0.305,
  H = 0.152;
function draw(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d'),
    sky = x.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#c9d9ea');
  sky.addColorStop(0.32, '#f5f6f3');
  sky.addColorStop(1, '#f1f0ea');
  x.fillStyle = sky;
  x.fillRect(0, 0, 512, 256);
  x.strokeStyle = '#1b2437';
  x.lineWidth = 5;
  x.beginPath();
  x.roundRect?.(7, 7, 498, 242, 20);
  x.stroke();
  x.textAlign = 'center';
  x.fillStyle = '#23365c';
  x.font = '700 38px Georgia,serif';
  x.fillText('LONE STAR', 268, 50);
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      r = i % 2 ? 8 : 20;
    x.lineTo(62 + Math.cos(a) * r, 39 + Math.sin(a) * r);
  }
  x.closePath();
  x.fillStyle = '#a3201c';
  x.fill();
  x.fillStyle = '#141b2c';
  x.font = '700 152px "Barlow Condensed","Arial Narrow",Arial,sans-serif';
  x.fillText(text, 256, 194, 456);
  x.font = '600 23px Georgia,serif';
  x.fillStyle = '#23365c';
  x.fillText('DUSK COUNTY', 256, 232);
  x.fillStyle = '#5a6270';
  for (const [a, b] of [
    [32, 30],
    [480, 30],
    [32, 226],
    [480, 226],
  ]) {
    x.beginPath();
    x.arc(a, b, 6, 0, 7);
    x.fill();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
const clean = t =>
  String(t || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .trim()
    .slice(0, 7);

export function plate(S, style) {
  const text =
    clean(style.plate) || (S.id === 'gt' && S.painted[0]?.material.userData.coat?.coatOn.value.lengthSq() > 0 ? 'DUSK' : ''); // the 350Z's own plate is part of its paint, so new paint comes with a new plate
  if (text === (S.plateText || '')) return;
  S.plateText = text;
  const spots = PLATES[S.id];
  if (!text) {
    S.plate.removeFromParent();
    S.plate.geometry.dispose();
    S.plate.material.map.dispose();
    S.release(S.plate.material);
    S.plate.material.dispose();
    S.plate = null;
    for (const m of S.meshes()) cut(m, 'plate', null);
    return;
  }
  if (S.plate) {
    S.plate.material.map.dispose();
    S.plate.material.map = draw(text);
    return;
  }
  for (const mesh of S.meshes()) {
    const hits = spots.map(p => p.hide && loose(mesh, /./, p.hide)).filter(Boolean);
    if (hits.length)
      cut(
        mesh,
        'plate',
        hits[0].map((_, t) => (hits.some(h => h[t]) ? 1 : 0)),
      );
  }
  const s = new Solid(),
    white = shade('#ffffff', 0.42, 0),
    edge = shade('#15171a', 0.5, 0.3);
  for (const {
    at: [x, y, z],
    lean = 0,
    size = 1,
  } of spots) {
    // lean: degrees the top tips towards the car
    const face = Math.sign(z),
      a = (lean * Math.PI) / 180,
      w = (W / 2) * size,
      h = (H / 2) * size,
      place = (u, v, d) => [x - u * -face, y + v * Math.cos(a) + d * Math.sin(a), z + face * (d * Math.cos(a) - v * Math.sin(a))];
    const Q = (u, v, d) =>
        [
          [-u, -v, d],
          [u, -v, d],
          [u, v, d],
          [-u, v, d],
        ].map(p => place(...p)),
      [A, B, C, D] = Q(w, h, 0.0075),
      U = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
    s.add([A, B, C, A, C, D], white, { uv: [U[0], U[1], U[2], U[0], U[2], U[3]] });
    const f = Q(w + 0.006, h + 0.006, 0.006),
      b = Q(w + 0.006, h + 0.006, -0.006),
      sides = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      sides.push(b[i], b[j], f[j], b[i], f[j], f[i]);
    }
    s.add([...sides, f[0], f[1], f[2], f[0], f[2], f[3]], edge, { uv: Array(30).fill([0.5, 0.5]) });
  }
  const m = likeSkin(S.skin, T.MeshStandardMaterial, { map: draw(text) });
  S.adopt(m);
  m.addEventListener('dispose', () => m.map.dispose()); // the picture goes when the whole car does
  S.plate = new T.Mesh(s.geometry(), m);
  S.plate.name = 'custom plate';
  S.plate.userData.custom = true;
  S.plate.receiveShadow = !S.lite;
  S.body.add(S.plate);
}
