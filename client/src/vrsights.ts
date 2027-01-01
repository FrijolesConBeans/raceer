// Sights for the guns in the headset: a red dot, a holo window, an ACOG that zooms, or just the metal ones. Only looks: aiming in VR is where the barrel points.
// The mark is not painted on the glass. It floats far away on the bullet's own line, like in a real one, so it stays on the target when the head moves behind it.
import * as THREE from "three";
import type { Gun } from "./guns.ts";

import { INKS, MARKS, OPTICS } from "./sightnames.ts";

const FAR = 12, ZOOM = 3, FOV = 10; // metres to where the mark sits, and what the ACOG's own camera sees
const shape = { value: 0 }, ink = { value: new THREE.Color() };
/** Every sight shares one mark, so a change shows at once. */
export function setMark(s: string, c: string) { shape.value = Math.max(0, MARKS.indexOf(s as "dot")); ink.value.setHex(INKS[c as "red"] ?? INKS.red, THREE.LinearSRGBColorSpace); }

const VERT = `varying vec3 at; flat varying vec3 eye; void main() { at = position; eye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// off: how far this bit of glass is from the bullet's line, as the eye sees it
const MARK = `varying vec3 at; flat varying vec3 eye; uniform float shape, rise; uniform vec3 ink;
  vec2 offset() { vec3 d = at - eye; return (eye.xy + d.xy * ((-${FAR}.0 - eye.z) / d.z) - vec2(0.0, rise)) / ${FAR}.0; }
  float line(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, l = b - a; return length(q - l * clamp(dot(q, l) / dot(l, l), 0.0, 1.0)); }
  float mark(vec2 p) {
    float w = 0.0011, d = length(p) - 0.0036; vec2 m = vec2(abs(p.x), p.y);
    if (shape > 3.5) d = min(min(line(m, vec2(0.0), vec2(0.011, -0.019)), line(m, vec2(0.0, -0.019), vec2(0.011, -0.019))) - w, length(p) - 0.0013);
    else if (shape > 2.5) d = line(m, vec2(0.0), vec2(0.010, -0.013)) - w * 1.5;
    else if (shape > 1.5) d = min(min(line(m, vec2(0.006, 0.0), vec2(0.022, 0.0)), line(vec2(p.x, abs(p.y)), vec2(0.0, 0.006), vec2(0.0, 0.022))) - w, length(p) - 0.0013);
    else if (shape > 0.5) d = min(abs(length(p) - 0.019) - w, length(p) - 0.002);
    float soft = max(fwidth(p.x), fwidth(p.y)) * 0.8; return 1.0 - smoothstep(-soft, soft, d); }`;

const metal = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.6, metalness: 0.4 }), strip = new THREE.MeshStandardMaterial({ color: 0xa8431c, roughness: 0.4 });
// Everything below is in centimetres from the grip: x forward, y up
const box = (x0: number, x1: number, y0: number, y1: number, wide: number, side = 0, m = metal) => { const o = new THREE.Mesh(new THREE.BoxGeometry(wide * 0.01, (y1 - y0) * 0.01, (x1 - x0) * 0.01), m); o.position.set(side * 0.01, (y0 + y1) * 0.005, -(x0 + x1) * 0.005); return o; };
/** A hollow tube along the barrel. `out`: how thick it is from the back to the front. */
const pipe = (x0: number, y: number, inner: number, out: [along: number, r: number][]) => { const p = [...out.map(([x, r]) => [r, x]), [inner, out.at(-1)![0]], [inner, out[0][0]], [out[0][1], out[0][0]]]; const o = new THREE.Mesh(new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r * 0.01, x * 0.01)), 28).rotateX(-Math.PI / 2), metal); o.geometry.computeVertexNormals(); o.position.set(0, y * 0.01, -x0 * 0.01); return o; };

export type Sight = { body: THREE.Group; glass: THREE.Mesh; sight: number; lens?: THREE.PerspectiveCamera; on?: { value: number } };
/** Builds one for this gun. The glass has its corners in the gun's own space, because the mark is worked out there. */
export function makeSight(kind: string, g: Gun, picture: THREE.Texture): Sight | null {
  if (!OPTICS.includes(kind as "dot") || kind === "none") return null;
  const [x, y] = g.rail ?? [1.5, g.sight - 0.4], body = new THREE.Group(), mid = y + (kind === "holo" ? 2.9 : 2.7), rise = g.muzzle[1] / 100, uniforms: Record<string, { value: unknown }> = { shape, ink, rise: { value: rise } };
  let geo: THREE.BufferGeometry, at = x + 1.4;
  if (kind === "dot") { geo = new THREE.CircleGeometry(0.0172, 28); body.add(pipe(x, mid, 1.7, [[0, 2], [3.4, 2]]), box(x, x + 3.4, y - 0.3, mid - 1.75, 1.6), box(x + 1, x + 2.4, mid - 0.6, mid + 0.6, 0.9, 2.2)); }
  else if (kind === "holo") { geo = new THREE.PlaneGeometry(0.039, 0.033); at = x + 2; body.add(box(x - 2, x + 5, y - 0.3, mid - 1.6, 3.4), box(x + 1, x + 3, mid - 1.7, mid + 1.9, 0.35, 2.1), box(x + 1, x + 3, mid - 1.7, mid + 1.9, 0.35, -2.1), box(x + 1, x + 3, mid + 1.65, mid + 2, 4.5)); }
  else { geo = new THREE.CircleGeometry(0.0168, 32); at = x - 3; body.add(pipe(x - 4, mid, 1.65, [[0, 2], [2.4, 2], [3.4, 1.8], [8, 1.8], [10, 2.3], [14, 2.3]]), box(x - 0.5, x + 5, y - 0.3, mid - 1.7, 1.7), box(x + 0.6, x + 2.2, mid + 1.7, mid + 2.3, 1.3), box(x + 0.6, x + 2.2, mid - 0.7, mid + 0.7, 0.8, 2.1), box(x + 3, x + 9.4, mid + 1.75, mid + 2.1, 0.35, 0, strip)); }
  geo.translate(0, mid / 100, -at / 100); let lens, on;
  if (kind === "acog") { on = { value: 0 }; lens = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80); lens.position.set(0, mid / 100, -x / 100); lens.rotation.x = Math.atan2(rise - mid / 100, FAR - x / 100); Object.assign(uniforms, { on, picture: { value: picture } }); }
  const glass = new THREE.Mesh(geo, new THREE.ShaderMaterial(kind === "acog"
    ? { uniforms, vertexShader: VERT, fragmentShader: `${MARK} uniform sampler2D picture; uniform float on; void main() { vec2 off = offset(), uv = off / ${(ZOOM * 2 * Math.tan((FOV * Math.PI) / 360)).toFixed(5)}; float round = 1.0 - smoothstep(0.43, 0.49, length(uv));
        gl_FragColor = vec4(mix(vec3(0.004, 0.006, 0.007), texture2D(picture, clamp(uv + 0.5, 0.0, 1.0)).rgb * round, on), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, ink, mark(off) * on * round); }` }
    : { uniforms, vertexShader: VERT, fragmentShader: `${MARK} void main() { float m = mark(offset()); gl_FragColor = vec4(mix(vec3(0.55, 0.75, 0.8), ink, m), mix(0.05, 1.0, m)); }`, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  glass.renderOrder = 5; return { body, glass, sight: mid, lens, on };
}

/** The picture in the ACOG: the same place once more, small and narrow. Only while it is at the eye, so it costs nothing the rest of the time. */
export function makeScope(renderer: THREE.WebGLRenderer, scene: THREE.Scene, hide: THREE.Object3D) {
  const to = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType }); let drew = 0;
  return {
    picture: to.texture, get drew() { return drew; }, dispose: () => to.dispose(),
    shoot(lens: THREE.PerspectiveCamera) {
      const { xr, shadowMap } = renderer, was = renderer.getRenderTarget(), on = xr.enabled, auto = shadowMap.autoUpdate, seen = hide.visible; lens.updateWorldMatrix(true, false); hide.visible = false; xr.enabled = false; shadowMap.autoUpdate = false;
      renderer.setRenderTarget(to); renderer.clear(); renderer.render(scene, lens); drew = renderer.info.render.calls; renderer.setRenderTarget(was); xr.enabled = on; shadowMap.autoUpdate = auto; hide.visible = seen;
    },
  };
}
