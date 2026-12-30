// Turns a map into something to look at: walls with baked light, lamps, furniture. Knows nothing about rounds or players.
import * as THREE from "three";
import { along, layout, pointOn, RANGE, WIDTH, type Face } from "../../shared/lightmap.ts";
import type { World } from "../../shared/world.ts";

/** Stained poured concrete, drawn once at load so there are no image files to download. */
function concrete() {
  const N = 512, c = document.createElement("canvas"); c.width = c.height = N;
  const g = c.getContext("2d")!, img = g.createImageData(N, N);
  let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const layer = (n: number) => { const a = Array.from({ length: n * n }, rnd); return (x: number, y: number) => {
    const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), fu = s(u - i), fv = s(v - j);
    const at = (p: number, q: number) => a[(q % n) * n + (p % n)];
    return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv; }; };
  const big = layer(4), mid = layer(13), small = layer(47), drip = layer(29);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 96 + big(x, y) * 44 + mid(x, y) * 34 + small(x, y) * 22 + rnd() * 16;
    v -= Math.max(0, drip(x, y * 0.12) - 0.62) * 130 * mid(x, y);
    if (y % 256 < 2) v *= 0.62; // form-board seams
    const k = (y * N + x) * 4; img.data[k] = v * 1.02; img.data[k + 1] = v * 0.97; img.data[k + 2] = v * 0.9; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(20,18,15,${0.25 + rnd() * 0.5})`; g.beginPath(); g.arc(rnd() * N, rnd() * N, 0.6 + rnd() * 2.4, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const b = new THREE.CanvasTexture(c); b.wrapS = b.wrapT = THREE.RepeatWrapping;
  return { t, b };
}

/** Rough brightness from the lamps at a point, for things that move. */
export function lampAt(w: World, x: number, y: number, z: number) {
  let e = 0.12;
  for (const l of w.def.lamps) { const d = Math.hypot(l.at[0] - x, l.at[1] - y, l.at[2] - z); if (d < 13 && w.firstHit({ x, y, z }, { x: l.at[0], y: l.at[1], z: l.at[2] }) === 1) e += ((l.power ?? 1) * 5 * (1 - (d / 13) ** 4) ** 2) / Math.max(1, d * d); }
  return Math.min(1.6, e);
}

let stone: ReturnType<typeof concrete> | null = null;
export type Building = {
  root: THREE.Group;
  /** Called every frame. `above`: flying over the building, so lift the ceilings off. */
  update(cam: THREE.Vector3, above: boolean, dt: number, now: number): void;
  dispose(): void;
};
export function raise(world: World): Building {
  const root = new THREE.Group(), { boxes, lamps } = world.def;
  const { faces, height } = layout(world);
  const shell = (list: Face[]) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], uv1: number[] = [], idx: number[] = [];
    for (const f of list) {
      const n = pos.length / 3, [a, b] = along(f.axis), flip = (f.sign > 0) !== (f.axis === 2);
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = pointOn(world, f, u, v, 0); pos.push(...p); nor.push(...[0, 1, 2].map((k) => (k === f.axis ? f.sign : 0)));
        uv.push(p[a] / 3, p[b] / 3); uv1.push((f.x + 0.5 + u * (f.w - 1)) / WIDTH, 1 - (f.y + 0.5 + v * (f.h - 1)) / height);
      }
      idx.push(...(flip ? [n, n + 2, n + 1, n, n + 3, n + 2] : [n, n + 1, n + 2, n, n + 2, n + 3]));
    }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    for (const [name, data, size] of [["position", pos, 3], ["normal", nor, 3], ["uv", uv, 2], ["uv1", uv1, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    return g;
  };
  const { t, b } = (stone ??= concrete());
  const baked = new THREE.TextureLoader().load(`./light-${world.def.id}.png`); baked.colorSpace = THREE.SRGBColorSpace; baked.channel = 1; baked.generateMipmaps = false; baked.minFilter = THREE.LinearFilter;
  const wallMat = new THREE.MeshStandardMaterial({ map: t, bumpMap: b, bumpScale: 2.2, roughness: 0.93, lightMap: baked, lightMapIntensity: RANGE });
  const [walls, ceilings] = [false, true].map((roof) => new THREE.Mesh(shell(faces.filter((f) => !!boxes[f.box].roof === roof)), wallMat));
  for (const m of [walls, ceilings]) { m.castShadow = m.receiveShadow = true; root.add(m); }

  const bulb = new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), tube = new THREE.MeshBasicMaterial({ color: 0xe2f1ff }), metal = new THREE.MeshStandardMaterial({ color: 0x1d1c1a, roughness: 0.6 });
  for (const { at, cold } of lamps) {
    const glow = new THREE.Mesh(cold ? new THREE.BoxGeometry(1.1, 0.06, 0.1) : new THREE.SphereGeometry(0.09, 12, 8), cold ? tube : bulb); glow.position.set(...at);
    const cap = new THREE.Mesh(cold ? new THREE.BoxGeometry(1.2, 0.07, 0.18) : new THREE.CylinderGeometry(0.07, 0.16, 0.12, 12), metal); cap.position.set(at[0], at[1] + (cold ? 0.07 : 0.12), at[2]);
    root.add(glow, cap);
  }

  return {
    root,
    update(cam, above) { ceilings.visible = !(above && cam.y > 3.6); },
    dispose() { root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); baked.dispose(); wallMat.dispose(); },
  };
}
