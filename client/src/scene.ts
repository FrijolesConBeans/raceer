import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { boxes, lamps } from "../../shared/map.ts";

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

  // The building is two meshes (ceilings and everything else), with the texture sized in metres
  const shell = (list: typeof boxes) => mergeGeometries(list.map(({ c, s }) => {
    const g = new THREE.BoxGeometry(...s); g.translate(...c);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i) / 3, Y = p.getY(i) / 3, Z = p.getZ(i) / 3;
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, X, Z); else if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, Z, Y); else uv.setXY(i, X, Y);
    }
    return g;
  }));
  const { t, b } = concrete();
  const wallMat = new THREE.MeshStandardMaterial({ map: t, bumpMap: b, bumpScale: 2.2, roughness: 0.93 });
  const [walls, ceilings] = [boxes.filter((b) => !b.roof), boxes.filter((b) => b.roof)].map((l) => new THREE.Mesh(shell(l), wallMat));
  for (const m of [walls, ceilings]) { m.castShadow = m.receiveShadow = true; scene.add(m); }

  // Lamps never move, so their shadows are worked out once and then cost almost nothing
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), metal = new THREE.MeshStandardMaterial({ color: 0x1d1c1a, roughness: 0.6 });
  for (const at of lamps) {
    const l = new THREE.PointLight(0xffcf9e, 24, 13, 2); l.position.set(...at);
    l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.004; l.shadow.camera.near = 0.2; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), bulb); glow.position.set(...at);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.16, 0.12, 12), metal); cap.position.set(at[0], at[1] + 0.12, at[2]);
    scene.add(l, glow, cap);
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
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 14), grip); tube.rotation.x = Math.PI / 2;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.07, 14), grip); head.rotation.x = -Math.PI / 2; head.position.z = -0.13;
  const glove = new THREE.MeshStandardMaterial({ color: 0x4a443b, roughness: 0.95 }), fist = new THREE.Group();
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.052, 3, 8), glove); f.rotation.z = Math.PI / 2 - 0.25; f.position.set(-0.004, 0.022, -0.036 + i * 0.026); fist.add(f); }
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.055, 4, 10), glove); palm.rotation.x = Math.PI / 2; palm.position.set(0.026, -0.012, 0.012);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0135, 0.05, 3, 8), glove); thumb.rotation.x = Math.PI / 2 + 0.2; thumb.position.set(-0.026, 0.006, -0.012); fist.add(palm, thumb);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 0.36, 12), new THREE.MeshStandardMaterial({ color: 0x2f3a38, roughness: 1 })); sleeve.rotation.x = 1.25; sleeve.position.set(0.04, -0.075, 0.23);
  hand.add(tube, head, fist, sleeve); hand.position.set(0.27, -0.25, -0.55); hand.rotation.set(0.05, 0.1, 0);
  camera.add(beam, beam.target);
  // Drawn on top in its own little scene: your own beam can't bleach it and it never pokes into a wall
  const front = new THREE.Scene(), key = new THREE.DirectionalLight(0xffdcb0, 0.75); key.position.set(-0.6, 1, 0.3);
  front.add(hand, key, new THREE.HemisphereLight(0x8a8f96, 0x2a2420, 0.35));
  const eye = new THREE.PerspectiveCamera(60, 1, 0.02, 5);

  function avatar(name: string) {
    // Placeholder person until the Quaternius models go in (Phase 2)
    const root = new THREE.Group(), body = new THREE.Group(), top = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: 0x5d6f6b, roughness: 1 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 1 });
    const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = body) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    part(new THREE.CapsuleGeometry(0.2, 0.36, 4, 12), cloth, 0, 1.16, 0);
    const legs = [-0.11, 0.11].map((x) => { const l = new THREE.Group(); l.position.set(x, 0.86, 0); part(new THREE.CapsuleGeometry(0.085, 0.66, 4, 10), dark, 0, -0.42, 0, l); body.add(l); return l; });
    top.position.y = 1.5; part(new THREE.SphereGeometry(0.135, 16, 12), skin, 0, 0.13, 0, top); part(new THREE.SphereGeometry(0.145, 16, 8, 0, 7, 0, 1.5), dark, 0, 0.15, 0.015, top);
    const arm = part(new THREE.CapsuleGeometry(0.06, 0.4, 4, 10), cloth, 0.24, -0.16, -0.2, top); arm.rotation.x = 1.2;
    part(new THREE.CylinderGeometry(0.035, 0.025, 0.16, 12), grip, 0.24, -0.08, -0.46, top).rotation.x = -Math.PI / 2;
    const lens = part(new THREE.CircleGeometry(0.032, 14), bulb, 0.24, -0.08, -0.545, top); lens.rotation.y = Math.PI; lens.castShadow = false;
    const light = torch(false); light.position.set(0.24, -0.08, -0.55); light.target.position.set(0.1, -0.1, -10); top.add(light, light.target);
    const c = document.createElement("canvas"); c.width = 256; c.height = 48; const g = c.getContext("2d")!; g.font = "600 32px 'Barlow Condensed',sans-serif"; g.textAlign = "center"; g.fillStyle = "#e9e4d8"; g.fillText(name, 128, 34);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.8 })); tag.scale.set(0.9, 0.17, 1); tag.position.y = 2.02;
    body.add(top); root.add(body, tag); scene.add(root);
    let phase = 0;
    return {
      root,
      set(p: { x: number; y: number; z: number; yaw: number; pitch: number }, crouch: boolean, lit: boolean, dt: number) {
        const v = Math.hypot(p.x - root.position.x, p.z - root.position.z) / Math.max(dt, 0.001);
        phase += Math.min(v, 9) * dt * 2; const swing = Math.min(1, v / 4.5) * 0.6;
        legs[0].rotation.x = Math.sin(phase) * swing; legs[1].rotation.x = -Math.sin(phase) * swing;
        root.position.set(p.x, p.y, p.z); body.rotation.y = p.yaw;
        body.scale.y += ((crouch ? 0.56 : 1) - body.scale.y) * Math.min(1, dt * 12); tag.position.y = 2.02 * body.scale.y;
        top.rotation.x = p.pitch * 0.8; light.intensity = lit ? 60 : 0; lens.visible = lit;
      },
      remove() { scene.remove(root); light.dispose(); },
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

  const fog = scene.fog as THREE.FogExp2;
  /** Flying turns the work lights on, and takes the ceilings off once you're above them. */
  const draw = (flying: boolean) => {
    ambient.intensity = flying ? 3 : 0.25; fog.density = flying ? 0 : 0.035;
    ceilings.visible = !(flying && camera.position.y > 3.6);
    renderer.autoClear = true; renderer.render(scene, camera);
    if (hand.visible) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(front, eye); }
  };
  /** Keeps the hand on screen on a narrow phone. */
  const reach = () => Math.min(0.27, 0.27 * camera.aspect);

  return { camera, marker, beam, hand, avatar, pace, draw, reach };
}
