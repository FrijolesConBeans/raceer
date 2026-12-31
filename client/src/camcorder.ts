// The found-footage look: the round is watched through a handheld camcorder.
// Sharp in the middle, softer and slightly colour-split at the edges, with grain that sits on top of the detail instead of hiding it.
import * as THREE from "three";

const SHADER = {
  vertexShader: `varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    varying vec2 at; uniform sampler2D shot; uniform vec2 size; uniform float time, amount, glitch, low, night, white, scope, slats;
    float rnd(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main() {
      float shape = size.x / size.y; vec2 c = at - 0.5; float r = dot(c * vec2(min(shape, 1.8), 1.0), c * vec2(min(shape, 1.8), 1.0));
      // Lens bulge, scaled so the corners stay inside the picture
      float wide = min(shape, 1.8), edge = 0.25 * (wide * wide + 1.0), bend = 0.10 * amount; vec2 p = c * (1.0 + bend * (r - edge)) + 0.5;
      // Tape trouble: a few bands jump sideways when you are hurt
      float band = floor(at.y * 26.0 + time * 9.0), jump = step(1.0 - glitch * 0.75, rnd(vec2(band, floor(time * 24.0)))) * glitch;
      p.x += jump * (rnd(vec2(band, 3.1)) - 0.5) * 0.09;
      float split = (0.0002 + r * 0.0021) * amount + jump * 0.012; vec2 out1 = normalize(c + 1e-5) * split;
      vec3 col = vec3(texture2D(shot, p + out1).r, texture2D(shot, p).g, texture2D(shot, p - out1).b);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      col = gl_FragColor.rgb;
      float grey = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(col, vec3(grey), 0.16 * amount + low * 0.45);
      col = mix(col, vec3(grey) * vec3(1.02, 0.98, 0.94), night * 0.55);
      col = col * vec3(1.0, 0.985, 0.955) + vec3(0.0045, 0.006, 0.0075) * amount; // blacks on tape are never quite black
      float dark = 1.0 - smoothstep(0.0, 0.5, grey), grain = rnd(at * size * 0.5 + fract(time * 7.13) * 91.7) - 0.5;
      col += grain * (0.010 + 0.021 * dark * sqrt(grey + 0.004)) * amount * 0.8; // half of what it was: it was hiding the walls it was meant to sit on
      col *= 1.0 - 0.025 * amount * (0.5 + 0.5 * sin(at.y * size.y * 1.5707));
      col *= 1.0 - smoothstep(0.18, 0.95, r) * (0.55 * amount + low * 0.3);
      // Looking through a rifle scope: a round window with a thin cross
      vec2 q = c * vec2(shape, 1.0); float ring = length(q), rad = 0.44 * min(1.0, shape), px = 1.1 / size.y;
      float cross = max(step(abs(q.x), px) * step(0.012, abs(q.y)), step(abs(q.y), px) * step(0.012, abs(q.x)));
      cross = max(cross, max(step(abs(q.x), px * 4.0) * step(rad * 0.55, abs(q.y)), step(abs(q.y), px * 4.0) * step(rad * 0.55, abs(q.x))));
      col *= mix(1.0, (1.0 - cross * 0.92) * (1.0 - smoothstep(rad * 0.82, rad, ring)), scope);
      // Peering out through the slots of a locker door
      float row = abs(fract((c.y + 0.02) * 9.0) - 0.5) * 2.0, inside = step(abs(c.y), 0.34) * step(abs(c.x) * shape, 0.46);
      col *= mix(1.0, 0.015 + inside * smoothstep(0.42, 0.62, row), slats);
      col = mix(col, vec3(0.9, 0.93, 0.95), white);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
      #include <colorspace_fragment>
    }`,
};

export function camcorder(renderer: THREE.WebGLRenderer) {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const uniforms = { shot: { value: target.texture }, size: { value: new THREE.Vector2(4, 4) }, time: { value: 0 }, amount: { value: 1 }, glitch: { value: 0 }, low: { value: 0 }, night: { value: 0 }, white: { value: 0 }, scope: { value: 0 }, slats: { value: 0 } };
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...SHADER, uniforms, depthTest: false, depthWrite: false })); pane.frustumCulled = false;
  const stage = new THREE.Scene(), lens = new THREE.Camera(); stage.add(pane);
  return {
    /** glitch: tape trouble 0 to 1. low: badly hurt. night: the monster's eyes. white: blinded by a flash. scope: through a rifle scope. slats: hiding. */
    uniforms,
    size(w: number, h: number, ratio: number) { target.setSize(Math.round(w * ratio), Math.round(h * ratio)); uniforms.size.value.set(w * ratio, h * ratio); },
    /** Fewer edge samples on slow machines. Has to rebuild the target, so it happens once, not every frame. */
    edges(n: number) { if (target.samples !== n) { target.samples = n; target.dispose(); } },
    /** Runs `paint` into the camera, then shows what the tape recorded. */
    film(paint: () => void) {
      uniforms.time.value = (performance.now() / 1000) % 97;
      renderer.setRenderTarget(target); paint(); renderer.setRenderTarget(null);
      renderer.autoClear = true; renderer.render(stage, lens);
    },
  };
}

/** The marks a camcorder burns into the picture. Real clock and real time since the round began, never decoration that lies. */
export function tapeMarks() {
  const box = document.createElement("div"); box.id = "tape"; box.setAttribute("aria-hidden", "true"); box.hidden = true;
  box.innerHTML = `<span id="tape-rec"><i></i>Rec</span><span id="tape-time"></span>`;
  document.getElementById("hud")!.before(box);
  const time = box.querySelector("#tape-time")!; let was = "";
  return (seconds: number | null) => {
    if (box.hidden !== (seconds === null)) box.hidden = seconds === null;
    if (seconds === null) return;
    const s = Math.floor(seconds), t = [s / 3600, (s / 60) % 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
    if (t !== was) time.textContent = was = t;
  };
}
