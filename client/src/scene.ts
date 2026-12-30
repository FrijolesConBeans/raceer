import * as THREE from "three";
import { lamps } from "../../shared/map.ts";
import { along, layout, pointOn, RANGE, WIDTH, type Face } from "../../shared/lightmap.ts";
import { boxes } from "../../shared/map.ts";
import { wallsBetween } from "../../shared/sim.ts";
import { props } from "./props.ts";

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
export function lampAt(x: number, y: number, z: number) {
  let e = 0.12;
  for (const l of lamps) { const d = Math.hypot(l.at[0] - x, l.at[1] - y, l.at[2] - z); if (d < 13 && wallsBetween({ x, y, z }, { x: l.at[0], y: l.at[1], z: l.at[2] }) === 0) e += ((l.power ?? 1) * 5 * (1 - (d / 13) ** 4) ** 2) / Math.max(1, d * d); }
  return Math.min(1.6, e);
}

export function build(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030303);
  scene.fog = new THREE.FogExp2(0x030303, 0.035);
  const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 80);
  camera.rotation.order = "YXZ";
  const ambient = new THREE.HemisphereLight(0x6a6f76, 0x3a342e, 0.25);
  scene.add(camera, ambient);

  // The building is two meshes (ceilings and everything else). One set of texture coordinates is in metres for the
  // concrete, the other points into the baked light picture, so the lamps cost nothing while playing.
  const { faces, height } = layout();
  const shell = (list: Face[]) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], uv1: number[] = [], idx: number[] = [];
    for (const f of list) {
      const n = pos.length / 3, [a, b] = along(f.axis), flip = (f.sign > 0) !== (f.axis === 2);
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = pointOn(f, u, v, 0); pos.push(...p); nor.push(...[0, 1, 2].map((k) => (k === f.axis ? f.sign : 0)));
        uv.push(p[a] / 3, p[b] / 3); uv1.push((f.x + 0.5 + u * (f.w - 1)) / WIDTH, 1 - (f.y + 0.5 + v * (f.h - 1)) / height);
      }
      idx.push(...(flip ? [n, n + 2, n + 1, n, n + 3, n + 2] : [n, n + 1, n + 2, n, n + 2, n + 3]));
    }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    for (const [name, data, size] of [["position", pos, 3], ["normal", nor, 3], ["uv", uv, 2], ["uv1", uv1, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    return g;
  };
  const { t, b } = concrete();
  const baked = new THREE.TextureLoader().load("./light.png"); baked.colorSpace = THREE.SRGBColorSpace; baked.channel = 1; baked.generateMipmaps = false; baked.minFilter = THREE.LinearFilter;
  const wallMat = new THREE.MeshStandardMaterial({ map: t, bumpMap: b, bumpScale: 2.2, roughness: 0.93, lightMap: baked, lightMapIntensity: RANGE });
  const [walls, ceilings] = [false, true].map((roof) => new THREE.Mesh(shell(faces.filter((f) => !!boxes[f.box].roof === roof)), wallMat));
  for (const m of [walls, ceilings]) { m.castShadow = m.receiveShadow = true; scene.add(m); }

  const bulb = new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), tube = new THREE.MeshBasicMaterial({ color: 0xe2f1ff }), metal = new THREE.MeshStandardMaterial({ color: 0x1d1c1a, roughness: 0.6 });
  for (const { at, cold } of lamps) {
    const glow = new THREE.Mesh(cold ? new THREE.BoxGeometry(1.1, 0.06, 0.1) : new THREE.SphereGeometry(0.09, 12, 8), cold ? tube : bulb); glow.position.set(...at);
    const cap = new THREE.Mesh(cold ? new THREE.BoxGeometry(1.2, 0.07, 0.18) : new THREE.CylinderGeometry(0.07, 0.16, 0.12, 12), metal); cap.position.set(at[0], at[1] + (cold ? 0.07 : 0.12), at[2]);
    scene.add(glow, cap);
  }

  // Shows where the sound test is, only while flying
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff4a2e, depthTest: false, transparent: true })); marker.visible = false; scene.add(marker);

  const torch = (shadow: boolean) => {
    const s = new THREE.SpotLight(0xfff3dc, 60, 26, 0.46, 0.65, 1.7);
    if (shadow) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.002; s.shadow.camera.near = 0.15; }
    return s;
  };

  // Your own flashlight, held low on the right
  const beam = torch(true); beam.position.set(0.22, -0.2, 0); beam.target.position.set(0, -0.03, -10);
  const hand = new THREE.Group();
  const grip = new THREE.MeshStandardMaterial({ color: 0x3a3b3a, roughness: 0.45, metalness: 0.6 }), skin = new THREE.MeshStandardMaterial({ color: 0x9b7259, roughness: 0.8 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 14), grip); barrel.rotation.x = Math.PI / 2;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.07, 14), grip); head.rotation.x = -Math.PI / 2; head.position.z = -0.13;
  const glove = new THREE.MeshStandardMaterial({ color: 0x4a443b, roughness: 0.95 }), fist = new THREE.Group();
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.052, 3, 8), glove); f.rotation.z = Math.PI / 2 - 0.25; f.position.set(-0.004, 0.022, -0.036 + i * 0.026); fist.add(f); }
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.055, 4, 10), glove); palm.rotation.x = Math.PI / 2; palm.position.set(0.026, -0.012, 0.012);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0135, 0.05, 3, 8), glove); thumb.rotation.x = Math.PI / 2 + 0.2; thumb.position.set(-0.026, 0.006, -0.012); fist.add(palm, thumb);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 0.36, 12), new THREE.MeshStandardMaterial({ color: 0x2f3a38, roughness: 1 })); sleeve.rotation.x = 1.25; sleeve.position.set(0.04, -0.075, 0.23);
  hand.add(barrel, head, fist, sleeve); hand.position.set(0.27, -0.25, -0.55); hand.rotation.set(0.05, 0.1, 0);
  camera.add(beam, beam.target);
  // Drawn on top in its own little scene: your own beam can't bleach it and it never pokes into a wall
  const front = new THREE.Scene(), key = new THREE.DirectionalLight(0xffdcb0, 0.75); key.position.set(-0.6, 1, 0.3);
  front.add(hand, key, new THREE.HemisphereLight(0x8a8f96, 0x2a2420, 0.35));
  const eye = new THREE.PerspectiveCamera(60, 1, 0.02, 5);
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); to.add(o); return o; };
  const pistol = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x5b5e60, roughness: 0.4, metalness: 0.7 });
  const slide = box(0.034, 0.036, 0.2, steel, 0, 0.022, -0.05, pistol); box(0.03, 0.026, 0.18, grip, 0, -0.006, -0.045, pistol); box(0.03, 0.105, 0.045, grip, 0, -0.06, 0.03, pistol).rotation.x = 0.22;
  const gunHand = palm.clone(); gunHand.position.set(0, -0.055, 0.035); gunHand.scale.set(1.15, 1.1, 1.2); const cuff = sleeve.clone(); cuff.position.set(0.02, -0.12, 0.24); pistol.add(gunHand, cuff);
  const blast = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0xffe9b0 })); blast.position.set(0, 0.022, -0.2); blast.scale.z = 2.2; blast.visible = false; pistol.add(blast);
  pistol.visible = false; front.add(pistol);
  const flesh = new THREE.MeshStandardMaterial({ color: 0x8c8272, roughness: 1 });
  const claws = [-1, 1].map((s) => { const a = new THREE.Group(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.5, 4, 10), flesh); m.rotation.x = 1.35; a.add(m); a.visible = false; a.position.set(s * 0.3, -0.34, -0.5); front.add(a); return a; });

  // The three nearest lit players throw real light. Making the lights once avoids a stutter when someone joins
  const beams = [0, 1, 2].map(() => { const l = torch(false); l.intensity = 0; scene.add(l, l.target); return l; });
  const lit: { d: number; x: number; y: number; z: number; yaw: number; pitch: number }[] = [];

  /** Someone else. People are simple figures until the Quaternius models go in; the monster is a plain shape on purpose. */
  function avatar(name: string, monster: boolean) {
    const root = new THREE.Group(), body = new THREE.Group(), top = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: monster ? 0x8c8272 : 0x5d6f6b, roughness: 1 }), dark = monster ? cloth : new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 1 }), face = monster ? cloth : skin.clone();
    const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = body) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const limb = (r: number, l: number, m: THREE.Material, x: number, y: number, to: THREE.Object3D) => { const j = new THREE.Group(); j.position.set(x, y, 0); part(new THREE.CapsuleGeometry(r, l, 4, 10), m, 0, -l / 2, 0, j); to.add(j); return j; };
    let legs: THREE.Object3D[], arms: THREE.Object3D[] = [], lens: THREE.Object3D | null = null, gun: THREE.Object3D | null = null;
    if (monster) {
      part(new THREE.CapsuleGeometry(0.24, 0.62, 4, 10), cloth, 0, 1.4, 0);
      legs = [-0.14, 0.14].map((x) => limb(0.08, 0.95, cloth, x, 1.05, body));
      top.position.y = 1.86; part(new THREE.SphereGeometry(0.19, 14, 10), cloth, 0, 0.24, -0.1, top);
      arms = [-0.34, 0.34].map((x) => { const a = limb(0.065, 1.2, cloth, x, 0, top); a.rotation.x = 0.35; return a; });
      for (const x of [-0.07, 0.07]) part(new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf4efe2 }), x, 0.27, -0.27, top);
    } else {
      part(new THREE.CapsuleGeometry(0.2, 0.36, 4, 12), cloth, 0, 1.16, 0);
      legs = [-0.11, 0.11].map((x) => limb(0.085, 0.72, dark, x, 0.88, body));
      top.position.y = 1.5; part(new THREE.SphereGeometry(0.135, 16, 12), face, 0, 0.13, 0, top); part(new THREE.SphereGeometry(0.145, 16, 8, 0, 7, 0, 1.5), dark, 0, 0.15, 0.015, top);
      part(new THREE.CapsuleGeometry(0.06, 0.4, 4, 10), cloth, 0.24, -0.16, -0.2, top).rotation.x = 1.2;
      part(new THREE.CylinderGeometry(0.035, 0.025, 0.16, 12), grip, 0.24, -0.08, -0.46, top).rotation.x = -Math.PI / 2;
      lens = part(new THREE.CircleGeometry(0.032, 14), bulb, 0.24, -0.08, -0.545, top); lens.rotation.y = Math.PI; lens.castShadow = false;
      gun = new THREE.Group(); part(new THREE.CapsuleGeometry(0.06, 0.4, 4, 10), cloth, -0.24, -0.16, -0.2, gun).rotation.x = 1.2; part(new THREE.BoxGeometry(0.04, 0.07, 0.24), grip, -0.24, -0.06, -0.5, gun); top.add(gun);
    }
    const c = document.createElement("canvas"); c.width = 256; c.height = 48; const g = c.getContext("2d")!; g.font = "600 30px sans-serif"; g.textAlign = "center"; g.fillStyle = "#e9e4d8"; g.fillText(name, 128, 34);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.8 })); tag.scale.set(0.9, 0.17, 1); tag.visible = !monster;
    body.add(top); root.add(body, tag); scene.add(root);
    let phase = 0, swing = 0, fall = 0, glow = 0, wait = 0;
    return {
      root, monster,
      swing() { swing = 1; },
      set(p: { x: number; y: number; z: number; yaw: number; pitch: number }, o: { crouch: boolean; light: boolean; gun: boolean; dead: boolean; leap: boolean }, dt: number) {
        const v = Math.hypot(p.x - root.position.x, p.z - root.position.z) / Math.max(dt, 0.001);
        phase += Math.min(v, 9) * dt * (monster ? 1.5 : 2); const stride = o.dead ? 0 : Math.min(1, v / 4.5) * 0.6;
        legs[0].rotation.x = Math.sin(phase) * stride; legs[1].rotation.x = -Math.sin(phase) * stride;
        swing = Math.max(0, swing - dt * 2.6); const reach = o.leap ? 2.4 : swing > 0 ? 0.35 + Math.sin(swing * Math.PI) * 2.3 : 0.35;
        arms.forEach((a, i) => { a.rotation.x = reach + (i ? 1 : -1) * Math.sin(phase) * stride * 0.5; });
        root.position.set(p.x, p.y, p.z); body.rotation.y = p.yaw;
        fall += ((o.dead ? 1 : 0) - fall) * Math.min(1, dt * 7); body.rotation.x = -fall * 1.5; body.position.y = fall * 0.22;
        body.scale.y += ((o.crouch ? 0.56 : 1) - body.scale.y) * Math.min(1, dt * 12); tag.position.y = 2.02 * body.scale.y - fall * 1.4;
        top.rotation.x = p.pitch * 0.8; if (lens) lens.visible = o.light && !o.dead; if (gun) gun.visible = o.gun;
        // Baked light doesn't reach moving things, so they pick up the brightness of the spot they stand on
        if ((wait -= dt) < 0) { wait = 0.12; glow = lampAt(p.x, p.y + 1.2, p.z); }
        for (const m of [cloth, dark, face]) { m.emissive.copy(m.color); m.emissiveIntensity += (glow * 0.3 - m.emissiveIntensity) * Math.min(1, dt * 6); }
        if (o.light && !o.dead) lit.push({ d: camera.position.distanceToSquared(root.position), x: p.x + Math.cos(p.yaw) * 0.24, y: p.y + 1.42 * body.scale.y, z: p.z - Math.sin(p.yaw) * 0.24, yaw: p.yaw, pitch: p.pitch });
      },
      remove() { scene.remove(root); },
    };
  }

  // Drops the resolution when a machine can't keep up, and raises it again when it can
  let scale = Math.min(devicePixelRatio, 1.5), slow = 0, fast = 0;
  const floor = 0.6, ceil = scale;
  const size = () => {
    renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 88 : 75; camera.updateProjectionMatrix();
    eye.aspect = camera.aspect; eye.updateProjectionMatrix();
  };
  addEventListener("resize", size); size();
  const pace = (dt: number) => {
    if (dt > 0.2) return;
    if (dt > 1 / 45) { slow += dt; fast = 0; } else { fast += dt; slow = Math.max(0, slow - dt); }
    if (slow > 1.2 && scale > floor) { scale = Math.max(floor, scale * 0.82); slow = 0; size(); }
    if (fast > 12 && scale < ceil) { scale = Math.min(ceil, scale * 1.15); fast = 0; size(); }
  };

  const flash = new THREE.PointLight(0xffd9a0, 0, 14, 1.6); scene.add(flash);
  const alarm = new THREE.PointLight(0xff2a1a, 0, 22, 1.2); alarm.position.set(24, 3.2, 1.2); scene.add(alarm);
  const things = props(scene, { grip, metal });
  const fog = scene.fog as THREE.FogExp2;
  /** Flying turns the work lights on and takes the ceilings off once you're above them. The monster sees in the dark. */
  const draw = (view: "human" | "monster" | "fly", hands = true) => {
    ambient.intensity = view === "fly" ? 3 : view === "monster" ? 1.5 : 0.2; fog.density = view === "fly" ? 0 : view === "monster" ? 0.02 : 0.03;
    ceilings.visible = !(view === "fly" && camera.position.y > 3.6);
    lit.sort((a, b) => a.d - b.d);
    beams.forEach((l, i) => { const o = lit[i]; l.intensity = o ? 60 : 0; if (!o) return; const c = Math.cos(o.pitch); l.position.set(o.x, o.y, o.z); l.target.position.set(o.x - Math.sin(o.yaw) * c * 5, o.y + Math.sin(o.pitch) * 5, o.z - Math.cos(o.yaw) * c * 5); });
    lit.length = 0;
    renderer.autoClear = true; renderer.render(scene, camera);
    if (hands) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(front, eye); }
  };
  /** Keeps the hand on screen on a narrow phone. */
  const reach = () => Math.min(0.27, 0.27 * camera.aspect);

  return { camera, marker, beam, hand, pistol, slide, blast, claws, flash, alarm, things, avatar, pace, draw, reach };
}
