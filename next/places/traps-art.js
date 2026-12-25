// What a speed trap looks like: a camera on a pole each side of the street, a lit line across it, and a flash when it catches you.
// Only the ones near the car are drawn.
import * as T from 'three';

export function buildTraps(traps, heightAt, halo) {
  const all = new T.Group(), box = new T.BoxGeometry(1, 1, 1), steel = new T.MeshBasicMaterial({ color: 0x2b323a }), pale = new T.MeshBasicMaterial({ color: 0x8b95a0 }), lens = new T.MeshBasicMaterial({ color: 0x7fe3ff });
  const line = new T.MeshBasicMaterial({ color: 0x3fb8dd, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false });
  const list = traps.map(t => {
    const g = new T.Group(), half = t.w / 2 + 1.5, put = (material, w, h, d, x, y, z) => { const m = new T.Mesh(box, material); m.scale.set(w, h, d); m.position.set(x, y, z); g.add(m); return m; };
    g.position.set(t.x, heightAt(t.x, t.z), t.z); g.rotation.y = Math.atan2(t.dx, t.dz); // local z runs along the street
    for (const side of [-1, 1]) { put(steel, .14, 3.4, .14, side * half, 1.7, 0); put(pale, .5, .42, .7, side * (half - .12), 3.45, 0); for (const z of [-.37, .37]) put(lens, .26, .2, .03, side * (half - .12), 3.47, z); }
    put(line, t.w - .6, .02, .5, 0, .07, 0).renderOrder = 4;
    const flash = new T.Sprite(new T.SpriteMaterial({ map: halo, color: 0xe8f6ff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); flash.position.set(half - .2, 3.4, 0); flash.scale.setScalar(9); g.add(flash);
    all.add(g); return { t, g, flash };
  });
  return {
    group: all,
    flash(id) { const hit = list.find(o => o.t.id === id); if (hit) hit.flash.material.opacity = 1; },
    update(dt, p) { for (const o of list) { o.g.visible = !o.t.hidden && Math.hypot(o.t.x - p.x, o.t.z - p.z) < 280; const m = o.flash.material; if (m.opacity) m.opacity = Math.max(0, m.opacity - dt * 3); } },
  };
}
