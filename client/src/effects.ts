// What fights leave behind: streaks, sparks, dust, marks on the walls, spent cases, smoke and flashbangs.
import * as THREE from "three";
import type { Match } from "../../shared/state.ts";
import type { Point, World } from "../../shared/world.ts";

const blur = (stops: [number, string][], size = 64) => { const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d")!, r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); for (const [a, b] of stops) r.addColorStop(a, b); g.fillStyle = r; g.fillRect(0, 0, size, size); return new THREE.CanvasTexture(c); };

/** Which way the surface under a bullet faces, from the blocks around it. */
function faceAt(w: World, p: Point) {
  let best = 0.2, n: [number, number, number] | null = null;
  for (const s of w.touching(p.x, p.y - 0.1, p.z, 0.2, 0.1)) for (const [d, v] of [[p.x - s.x0, [-1, 0, 0]], [s.x1 - p.x, [1, 0, 0]], [p.y - s.y0, [0, -1, 0]], [s.y1 - p.y, [0, 1, 0]], [p.z - s.z0, [0, 0, -1]], [s.z1 - p.z, [0, 0, 1]]] as [number, [number, number, number]][]) if (Math.abs(d) < best) { best = Math.abs(d); n = v; }
  return n;
}

type Bit = { p: THREE.Vector3; v: THREE.Vector3; life: number; most: number; size: number; grow: number; fall: number; color: THREE.Color; fade: number };
/** One cloud of soft dots, drawn in a single call. */
function cloud(scene: THREE.Scene, max: number, map: THREE.Texture, add: boolean) {
  const geo = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1); geo.index = plane.index; geo.setAttribute("position", plane.attributes.position); geo.setAttribute("uv", plane.attributes.uv);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); geo.setAttribute("at", at); geo.setAttribute("tint", tint);
  const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: map } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: "attribute vec4 at, tint; varying vec2 u; varying vec4 t; void main() { u = uv; t = tint; vec4 v = modelViewMatrix * vec4(at.xyz, 1.0); v.xy += position.xy * at.w; gl_Position = projectionMatrix * v; }",
    fragmentShader: "uniform sampler2D map; varying vec2 u; varying vec4 t; void main() { gl_FragColor = vec4(t.rgb, t.a) * texture2D(map, u); }" });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh); const bits: Bit[] = [];
  return {
    add(b: Omit<Bit, "most">) { if (bits.length >= max) bits.shift(); bits.push({ ...b, most: b.life }); },
    clear() { bits.length = 0; },
    update(dt: number) {
      let n = 0;
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; if ((b.life -= dt) <= 0) { bits.splice(i, 1); continue; } b.v.y -= b.fall * dt; b.p.addScaledVector(b.v, dt); b.v.multiplyScalar(Math.exp(-dt * 1.6)); b.size += b.grow * dt; }
      for (const b of bits) { const k = b.life / b.most; at.setXYZW(n, b.p.x, b.p.y, b.p.z, b.size); tint.setXYZW(n++, b.color.r, b.color.g, b.color.b, b.fade * Math.min(1, k * 2)); }
      geo.instanceCount = n; mesh.visible = n > 0; at.needsUpdate = tint.needsUpdate = true;
    },
  };
}

export function effects(scene: THREE.Scene, shapes: Record<string, () => THREE.Object3D>) {
  const sparks = cloud(scene, 220, blur([[0, "#fff"], [0.3, "#ffffffb0"], [1, "#fff0"]]), true), dust = cloud(scene, 160, blur([[0, "#ffffff90"], [0.5, "#ffffff40"], [1, "#fff0"]]), false);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), rnd = (k: number) => (Math.random() - 0.5) * 2 * k, C = (c: number) => new THREE.Color(c);
  const hot = C(0xffb45a), blood = C(0x4a0c08), grey = C(0x8b8780), fog = C(0x7d8082);

  // Bullet holes: the oldest is reused, so a long fight never slows down
  const holeTex = blur([[0, "#000000f0"], [0.22, "#0a0908e8"], [0.34, "#6b665da0"], [0.6, "#4a463f50"], [1, "#0000"]]); holeTex.colorSpace = THREE.SRGBColorSpace;
  const holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 1 }), 90); holes.count = 0; holes.frustumCulled = false; scene.add(holes); let hole = 0;
  const cases = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 6), new THREE.MeshStandardMaterial({ color: 0xc79a4a, roughness: 0.3, metalness: 0.5 }), 40); cases.count = 0; cases.frustumCulled = false; scene.add(cases);
  const spent: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; floor: number; rest: boolean }[] = []; let next = 0;
  // Streaks are thin crossed strips, because lines are one dot wide on every screen
  const streaks = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffdf9e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; scene.add(m); return m; }); let streak = 0;
  const X = v(0, 0, 0), Y = v(0, 0, 0), Z = v(0, 0, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = v(1, 1, 1), up = v(0, 0, 1);
  const flying = new Map<string, { o: THREE.Object3D; puff: number }>(), flare = new THREE.PointLight(0xf4f8ff, 0, 30, 1.2); scene.add(flare);

  // Where the monster's echo found someone: rings seen through walls
  const ringTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!; g.strokeStyle = "#fff"; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.stroke(); return new THREE.CanvasTexture(c); })();
  const rings = Array.from({ length: 7 }, () => { const r = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: 0xff6a4a, transparent: true, depthTest: false, sizeAttenuation: false })); r.visible = false; r.renderOrder = 9; scene.add(r); return r; }); let ringLeft = 0;

  return {
    ping(at: [number, number, number][], seconds: number) { ringLeft = seconds; rings.forEach((r, i) => { r.visible = !!at[i]; if (at[i]) r.position.set(at[i][0], at[i][1] + 1.1, at[i][2]); }); },
    clear() { sparks.clear(); dust.clear(); holes.count = cases.count = 0; hole = next = 0; spent.length = 0; for (const f of flying.values()) scene.remove(f.o); flying.clear(); },
    shot(w: World, from: Point, to: Point, hit: boolean, loud: number) {
      const m = streaks[streak++ % streaks.length], a = v(from.x, from.y, from.z), b = v(to.x, to.y, to.z), len = a.distanceTo(b); if (len < 0.05) return;
      X.subVectors(b, a).normalize(); Y.set(-X.z, 0, X.x).normalize(); if (!Y.lengthSq()) Y.set(1, 0, 0); Z.crossVectors(X, Y);
      M.makeBasis(X, Z, Y); m.quaternion.setFromRotationMatrix(M); m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(len, 0.011, 1); m.visible = true; (m.material as THREE.MeshBasicMaterial).opacity = 0.5;
      if (hit) { for (let i = 0; i < 7; i++) dust.add({ p: b.clone(), v: v(-X.x + rnd(1.3), rnd(1.2) + 0.5, -X.z + rnd(1.3)), life: 0.35 + Math.random() * 0.3, size: 0.05 + Math.random() * 0.07, grow: 0.35, fall: 6, color: blood, fade: 0.85 }); return; }
      const n = faceAt(w, to); if (!n) return; const N = v(...n);
      for (let i = 0; i < 4 + loud * 3; i++) sparks.add({ p: b.clone().addScaledVector(N, 0.02), v: N.clone().multiplyScalar(1.5 + Math.random() * 3.5).add(v(rnd(2.4), rnd(2.4), rnd(2.4))), life: 0.12 + Math.random() * 0.22, size: 0.022, grow: -0.03, fall: 9, color: hot, fade: 1 });
      for (let i = 0; i < 3; i++) dust.add({ p: b.clone().addScaledVector(N, 0.05), v: N.clone().multiplyScalar(0.5 + Math.random() * 0.7).add(v(rnd(0.25), rnd(0.25) + 0.15, rnd(0.25))), life: 0.6 + Math.random() * 0.6, size: 0.08, grow: 0.42, fall: -0.1, color: grey, fade: 0.22 });
      Q.setFromUnitVectors(up, N); const s = 0.055 + Math.random() * 0.035; M.compose(b.addScaledVector(N, 0.004), Q, S.set(s, s, s)); holes.setMatrixAt(hole++ % 90, M); holes.count = Math.min(90, hole); holes.instanceMatrix.needsUpdate = true;
    },
    /** A spent case hopping out of your own gun. */
    casing(at: THREE.Vector3, right: THREE.Vector3, floor: number) { spent[next++ % 40] = { p: at.clone(), v: right.clone().multiplyScalar(1.3 + Math.random() * 0.7).add(v(rnd(0.3), 1.5 + Math.random() * 0.6, rnd(0.3))), r: new THREE.Euler(rnd(3), rnd(3), rnd(3)), floor, rest: false }; },
    /** Smoke drifting off the muzzle. */
    puff(at: THREE.Vector3, dir: THREE.Vector3) { for (let i = 0; i < 2; i++) dust.add({ p: at.clone(), v: dir.clone().multiplyScalar(0.9 + Math.random()).add(v(rnd(0.15), 0.2, rnd(0.15))), life: 0.5 + Math.random() * 0.4, size: 0.05, grow: 0.32, fall: -0.2, color: grey, fade: 0.14 }); },
    bang(kind: string, p: Point) { if (kind === "flash") { flare.position.set(p.x, p.y + 0.4, p.z); flare.intensity = 900; for (let i = 0; i < 30; i++) sparks.add({ p: v(p.x, p.y + 0.1, p.z), v: v(rnd(6), Math.random() * 6, rnd(6)), life: 0.2 + Math.random() * 0.4, size: 0.05, grow: -0.04, fall: 9, color: C(0xffffff), fade: 1 }); } },
    update(m: Match | null, dt: number, now: number, cam: THREE.Vector3) {
      for (const s of streaks) { const k = s.material as THREE.MeshBasicMaterial; if (s.visible) { k.opacity -= dt * 6; s.visible = k.opacity > 0; } }
      spent.forEach((c, i) => { if (!c.rest) { c.v.y -= 12 * dt; c.p.addScaledVector(c.v, dt); c.r.x += dt * 14; c.r.z += dt * 9; if (c.p.y < c.floor + 0.006) { c.p.y = c.floor + 0.006; if (Math.abs(c.v.y) < 0.9) { c.rest = true; c.r.set(Math.PI / 2, c.r.y, 0); } c.v.multiplyScalar(0.4); c.v.y = Math.abs(c.v.y); } M.compose(c.p, Q.setFromEuler(c.r), S.set(1, 1, 1)); cases.setMatrixAt(i, M); } }); if (spent.length) { cases.count = spent.length; cases.instanceMatrix.needsUpdate = true; }
      flare.intensity *= Math.exp(-dt * 9);
      if (ringLeft > 0) { ringLeft -= dt; for (const r of rings) { r.scale.setScalar(0.05 + 0.02 * Math.sin(now / 90)); r.material.opacity = Math.min(1, ringLeft); if (ringLeft <= 0) r.visible = false; } }
      const seen = new Set<string>();
      m?.devices.forEach((d, id) => {
        seen.add(id); let f = flying.get(id); if (!f) { f = { o: new THREE.Group(), puff: 0 }; f.o.add((shapes[d.kind] ?? shapes.sensor)()); f.o.position.set(d.x, d.y, d.z); scene.add(f.o); flying.set(id, f); }
        const moved = Math.hypot(d.x - f.o.position.x, d.y - f.o.position.y, d.z - f.o.position.z); f.o.position.lerp(X.set(d.x, d.y, d.z), Math.min(1, dt * 18)); if (moved > 0.05) f.o.rotation.x += dt * 12; else if (d.kind !== "smoke") f.o.rotation.x = 0;
        if (d.kind === "smoke" && d.on && (f.puff -= dt) < 0 && cam.distanceTo(f.o.position) < 45) { f.puff = 0.075; const a = Math.random() * 6.28, r = Math.random() * 2.6; dust.add({ p: v(d.x + Math.cos(a) * r, d.y + 0.3 + Math.random() * 1.6, d.z + Math.sin(a) * r), v: v(Math.cos(a) * 0.3, 0.12, Math.sin(a) * 0.3), life: 3.2, size: 1.9, grow: 0.5, fall: 0, color: fog, fade: 0.5 }); }
      });
      for (const [id, f] of flying) if (!seen.has(id)) { scene.remove(f.o); flying.delete(id); }
      sparks.update(dt); dust.update(dt);
    },
  };
}
