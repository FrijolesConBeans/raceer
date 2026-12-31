// The gun on the workbench: its own small picture, turned by hand.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { gun, gunCopy, gunsIn } from "./guns.ts";

let view: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; hold: THREE.Group; canvas: HTMLCanvasElement } | null = null, shown = "", yaw = 0.5, tilt = 0.12, idle = 0, last = 0;
/** Draws the gun. Call it every frame while the bench is open. */
export function showGun(canvas: HTMLCanvasElement, kind: string, parts = "") {
  if (!view || view.canvas !== canvas) {
    view?.r.dispose(); const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.25;
    const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), key = new THREE.DirectionalLight(0xffe2bd, 2.6), hold = new THREE.Group(); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.7; key.position.set(-0.4, 1, 0.8); scene.add(key, hold); pm.dispose();
    view = { r, scene, cam: new THREE.PerspectiveCamera(26, 1, 0.05, 10), hold, canvas }; shown = "";
  }
  const v = view, now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, k = `${kind}|${parts}|${gunsIn}`; last = now;
  if (k !== shown) {
    shown = k; v.hold.clear(); const o = gunCopy(kind, parts, true), box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()); o.position.sub(c); v.hold.add(o);
    v.hold.userData.reach = Math.max(size.z, size.y * 1.8, gun(kind, parts).long ? 0.4 : 0.2);
  }
  const ratio = Math.min(devicePixelRatio, 2); if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { v.r.setPixelRatio(ratio); v.r.setSize(w, h, false); }
  if ((idle += dt) > 2.5) yaw += dt * 0.35;
  v.hold.rotation.set(0, yaw + Math.PI / 2, 0); v.cam.aspect = w / h; const d = (v.hold.userData.reach * 0.62) / Math.tan((v.cam.fov * Math.PI) / 360) / Math.min(1, w / h / 1.1) / (w / h > 1.1 ? Math.min(w / h, 2) * 0.62 : 1);
  v.cam.position.set(0, Math.sin(tilt) * d, Math.cos(tilt) * d); v.cam.lookAt(0, 0, 0); v.cam.updateProjectionMatrix(); v.r.render(v.scene, v.cam);
}
export function turnGun(dx: number, dy: number) { idle = 0; yaw += dx * 0.01; tilt = Math.max(-0.9, Math.min(0.9, tilt + dy * 0.008)); }
/** Frees the second picture when the bench is left. */
export function hideGun() { view?.r.dispose(); view?.r.forceContextLoss(); view = null; }
