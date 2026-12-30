// Everything in the building that belongs to a round: computers, loot, doors, generators, bullet marks.
import * as THREE from "three";
import type { World } from "../../shared/world.ts";
import type { Match } from "../../shared/state.ts";
import { AMMO, CARDS, PARTS, WEAPONS } from "../../shared/items.ts";
import type { Point } from "../../shared/world.ts";
import { lampAt } from "./building.ts";
import { gunCopy } from "./guns.ts";
import { effects } from "./effects.ts";

type Mats = { metal: THREE.Material };

export function props(scene: THREE.Scene, { metal }: Mats) {
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
  const paint = (c: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });

  // Computer screens: a word and a light for each state, so colour is never the only sign
  const screen = (word: string, ink: string, back: string) => {
    const c = document.createElement("canvas"); c.width = 256; c.height = 176; const g = c.getContext("2d")!;
    g.fillStyle = back; g.fillRect(0, 0, 256, 176); g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(14, 14, 228, 148);
    g.fillStyle = ink; g.font = "700 52px sans-serif"; g.textAlign = "center"; g.fillText(word, 128, 108);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t });
  };
  const screens: Record<string, THREE.Material> = { locked: screen("Locked", "#ff8d78", "#2a0f0b"), busy: screen("In use", "#ffc56b", "#2b1d07"), jammed: screen("Jammed", "#d9d4c6", "#24211c"), done: screen("Done", "#8be39a", "#0b2412") };
  const casing = paint(0x6b6a5c, 0.7), keysMat = paint(0x34342f), pc: { root: THREE.Group; face: THREE.Mesh }[] = [];

  const loot = new Map<string, THREE.Object3D>(), M = { gold: new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.7, roughness: 0.35 }), dark: paint(0x2a2c30, 0.4), paper: paint(0xcfc6ae), gem: new THREE.MeshStandardMaterial({ color: 0x7fd0e8, roughness: 0.1, metalness: 0.2 }), bone: paint(0xb9ae95), red: paint(0x8a2f25), green: paint(0x4c5b3c), linen: paint(0xd8d3c4), card: paint(0x8a6f4d), steel: new THREE.MeshStandardMaterial({ color: 0x8f9396, roughness: 0.35, metalness: 0.6 }), brass: new THREE.MeshStandardMaterial({ color: 0xb98b3e, roughness: 0.35, metalness: 0.6 }), glass: new THREE.MeshBasicMaterial({ color: 0xff5a44 }) };
  /** A gun lying on its side. */
  const laid = (k: string, parts = "") => { const o = new THREE.Group(), g = gunCopy(k, parts); g.rotation.z = Math.PI / 2; g.position.set(0, 0.02, WEAPONS[k].slot === "primary" ? 0.12 : 0.05); o.add(g); return o; };
  const shapes: Record<string, () => THREE.Object3D> = {
    watch: () => new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 18), M.gold), phone: () => box(0.08, 0.012, 0.16, M.dark), chain: () => new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.01, 6, 22), M.gold),
    ring: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 8, 18), M.gold)); const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.022), M.gem); s.position.y = 0.045; g.add(s); return g; },
    laptop: () => { const g = new THREE.Group(); g.add(box(0.34, 0.02, 0.24, M.dark)); const l = box(0.34, 0.22, 0.015, M.dark, 0, 0.1, -0.14); l.rotation.x = -0.3; g.add(l); return g; },
    bar: () => box(0.2, 0.06, 0.09, M.gold), papers: () => box(0.24, 0.035, 0.32, M.paper), artifact: () => { const g = new THREE.Group(); const a = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 5), M.bone); a.position.y = 0.15; g.add(a); return g; },
    gem: () => new THREE.Mesh(new THREE.OctahedronGeometry(0.09), M.gem), intel: () => box(0.36, 0.1, 0.26, M.green), tech: () => { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 10), M.dark), r = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), M.gem); c.position.y = 0.15; r.rotation.x = Math.PI / 2; r.position.y = 0.17; g.add(c, r); return g; },
    classified: () => { const g = new THREE.Group(); const a = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16), M.red); a.position.y = 0.16; g.add(a); return g; },
    bandage: () => { const g = new THREE.Group(), r = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 16), M.linen); r.position.y = 0.035; g.add(r, box(0.05, 0.02, 0.071, M.red, 0, 0.072, 0)); return g; },
    medkit: () => { const g = new THREE.Group(); g.add(box(0.3, 0.12, 0.2, M.linen, 0, 0.06), box(0.31, 0.012, 0.21, M.dark, 0, 0.075), box(0.11, 0.006, 0.035, M.red, 0, 0.123), box(0.035, 0.006, 0.11, M.red, 0, 0.123), box(0.09, 0.02, 0.02, M.dark, 0, 0.09, 0.11)); return g; },
    flash: () => { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.12, 12), M.steel); c.position.y = 0.06; g.add(c, box(0.012, 0.09, 0.02, M.dark, 0.034, 0.08, 0)); return g; },
    smoke: () => { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.14, 12), M.green), b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), M.linen); c.position.y = 0.07; b.position.y = 0.1; g.add(c, b, box(0.012, 0.09, 0.02, M.dark, 0.04, 0.1, 0)); return g; },
    lockpick: () => { const g = new THREE.Group(); g.add(box(0.16, 0.012, 0.05, M.dark, 0, 0.006), box(0.14, 0.004, 0.006, M.steel, 0, 0.016, -0.012), box(0.12, 0.004, 0.006, M.steel, 0.01, 0.016, 0.01)); return g; },
    sensor: () => { const g = new THREE.Group(), l = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M.glass); l.position.set(0, 0.09, 0.03); g.add(box(0.11, 0.1, 0.06, M.dark, 0, 0.05), l, box(0.01, 0.14, 0.01, M.steel, 0.04, 0.13, 0)); return g; },
    barricade: () => { const g = new THREE.Group(); for (const i of [0, 1, 2]) { const p = box(0.62, 0.035, 0.1, wood, (i - 1) * 0.02, 0.02 + i * 0.036, (i - 1) * 0.03); p.rotation.y = (i - 1) * 0.12; g.add(p); } g.add(box(0.05, 0.03, 0.16, M.steel, 0.1, 0.13, 0)); return g; },
    jammer: () => { const g = new THREE.Group(); g.add(box(0.34, 0.05, 0.06, M.steel, 0, 0.03), box(0.06, 0.07, 0.1, M.red, 0.15, 0.04), box(0.06, 0.07, 0.1, M.dark, -0.15, 0.04)); return g; },
    ...Object.fromEntries(Object.entries(PARTS).map(([k, { slot }]) => [`part:${k}`, () => { const g = new THREE.Group(), rod = (r: number, l: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 14), m); o.rotation.z = Math.PI / 2; o.position.y = r; return o; }; g.add(slot === "optic" ? (k === "scope" ? rod(0.02, 0.2, M.dark) : box(0.07, 0.05, 0.045, M.dark, 0, 0.026)) : slot === "grip" ? box(0.1, 0.03, 0.035, M.dark, 0, 0.016) : slot === "barrel" ? rod(k === "heavy" ? 0.016 : 0.011, k === "short" ? 0.16 : 0.3, M.steel) : rod(0.018, k === "quiet" ? 0.16 : 0.06, k === "brake" ? M.steel : M.dark)); return g; }])),
    ...Object.fromEntries(Object.keys(WEAPONS).map((k) => [k, () => laid(k)])),
    ...Object.fromEntries([["vest1", 0x3f4a3a], ["vest2", 0x2f3b4a], ["vest3", 0x26282b]].map(([k, c], i) => [k, () => { const g = new THREE.Group(), m = paint(c as number, 0.95); g.add(box(0.4, 0.09 + i * 0.02, 0.44, m, 0, 0.05), box(0.09, 0.06, 0.14, m, -0.13, 0.05, -0.27), box(0.09, 0.06, 0.14, m, 0.13, 0.05, -0.27)); for (const x of [-0.12, 0, 0.12]) g.add(box(0.1, 0.05, 0.13, m, x, 0.115 + i * 0.015, 0.1)); return g; }])),
    ...Object.fromEntries(Object.entries(CARDS).map(([k, c]) => [`card:${k}`, () => { const g = new THREE.Group(); g.add(box(0.12, 0.006, 0.18, new THREE.MeshStandardMaterial({ color: c.colour, roughness: 0.4 }), 0, 0.004), box(0.1, 0.002, 0.03, M.linen, 0, 0.008, 0.05), box(0.12, 0.002, 0.024, M.dark, 0, 0.008, -0.06)); return g; }])),
    ...Object.fromEntries(Object.keys(AMMO).map((k, i) => [`ammo:${k}`, () => { const g = new THREE.Group(), long = k === "rifle" || k === "long", d = long ? 0.18 : 0.13; g.add(box(0.13 + (i % 2) * 0.03, 0.08, d, k === "shell" ? M.red : i % 2 ? M.green : M.card, 0, 0.04), box(0.1, 0.004, d * 0.5, M.paper, 0, 0.082)); for (let n = 0; n < 3; n++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, long ? 0.07 : 0.035, 8), k === "shell" ? M.red : M.brass); c.rotation.z = Math.PI / 2; c.position.set(0.12, 0.008, (n - 1) * 0.03); g.add(c); } return g; }])),
  };
  // A small glint, so a phone on a desk can be found with a flashlight
  const dot = document.createElement("canvas"); dot.width = dot.height = 32; { const g = dot.getContext("2d")!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(0.25, "#fff9"); r.addColorStop(1, "#fff0"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }
  const glintMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(dot), color: 0xffe9bd, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  // Everything that depends on the map: big gates that slide up, ordinary doors that swing, signs and generators
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x74776f, roughness: 0.55, metalness: 0.4 }), wood = paint(0x5c4a38, 0.85), tint: Record<string, THREE.Material> = { green: paint(0x4fa35a), blue: paint(0x4a7fc4), yellow: paint(0xd2ad3c), red: paint(0xc0463a), black: paint(0x222226) };
  let w: World, fixed = new THREE.Group(), slabs: { o: THREE.Group; y: number; tall: number }[] = [], signs: ((open: boolean) => void)[] = [], gens: Record<string, THREE.MeshBasicMaterial> = {}, swings: { o: THREE.Group; k: number; strip: THREE.Mesh; bar: THREE.Group; jam: THREE.Object3D }[] = [];
  function load(next: World) {
    scene.remove(fixed); fixed = new THREE.Group(); scene.add(fixed); w = next; const d = w.def;
    fx.clear(); for (const p of pc) scene.remove(p.root); pc.length = 0; for (const o of loot.values()) scene.remove(o); loot.clear();
    slabs = [d.gates.vault, ...d.gates.exits].map((g) => {
      const o = new THREE.Group(); o.position.set(...g.c); o.add(box(...g.s, doorMat)); const wide = g.s[0] > g.s[2];
      for (const y of [-0.3, 0, 0.3]) o.add(wide ? box(g.s[0] * 0.94, 0.07, g.s[2] + 0.06, metal, 0, y * g.s[1], 0) : box(g.s[0] + 0.06, 0.07, g.s[2] * 0.94, metal, 0, y * g.s[1], 0));
      fixed.add(o); return { o, y: g.c[1], tall: g.s[1] };
    });
    // A lit sign over each way out: red while shut, green when open
    signs = [d.signs.vault, ...d.signs.exits].map(({ at, yaw }, i) => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 72; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const o = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.34), new THREE.MeshBasicMaterial({ map: t })); o.position.set(...at); o.rotation.y = yaw; fixed.add(o); let was = "";
      return (open: boolean) => { const word = `${i ? "Exit" : "Vault"} ${open ? "open" : "shut"}`; if (word === was) return; was = word; const g = c.getContext("2d")!; g.fillStyle = open ? "#0d3a1c" : "#3a0f0b"; g.fillRect(0, 0, 256, 72); g.fillStyle = open ? "#a9f0b6" : "#ffab9b"; g.font = "700 40px sans-serif"; g.textAlign = "center"; g.fillText(word, 128, 50); t.needsUpdate = true; };
    });
    gens = Object.fromEntries(Object.entries(d.generators).map(([k, { at: [x, y, z] }]) => {
      const lampMat = new THREE.MeshBasicMaterial({ color: 0x7be08a }), o = new THREE.Group(); o.position.set(x, y, z);
      o.add(box(2.3, 0.2, 1.12, metal, 0, 0.1), box(2, 1, 0.95, paint(k === "exits" ? 0x5b7a55 : 0x8a6a35), 0, 0.72), box(2.44, 0.34, 1.22, metal, 0, 1.36));
      for (const s of [-0.6, 0, 0.6]) o.add(box(0.36, 0.5, 1.05, metal, s, 0.75));
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), lampMat); l.position.set(0.9, 1.62, 0); o.add(l); fixed.add(o); return [k, lampMat];
    }));
    swings = d.doors.map((q) => {
      const o = new THREE.Group(), leaf = box(q.w - 0.06, q.h - 0.04, 0.06, q.lock ? doorMat : wood, q.w / 2, q.h / 2, 0), turn = q.along === "x" ? 0 : -Math.PI / 2;
      o.position.set(q.at[0] - (q.along === "x" ? q.w / 2 : 0), q.at[1], q.at[2] - (q.along === "x" ? 0 : q.w / 2)); o.rotation.y = turn;
      const strip = box(0.12, 0.2, 0.1, tint[q.lock ?? "black"], q.w - 0.2, 1.1, 0); o.add(leaf, strip, box(0.05, 0.05, 0.16, metal, q.w - 0.2, 0.95, 0)); strip.visible = !!q.lock; fixed.add(o);
      const bar = new THREE.Group(), jam = shapes.jammer(); for (const [y, r] of [[0.55, 0.09], [1.15, -0.13], [1.7, 0.06]]) for (const s of [-0.09, 0.09]) { const b = box(q.w + 0.3, 0.17, 0.035, wood, 0, y, s); b.rotation.z = r; bar.add(b); }
      for (const e of [bar, jam]) { e.position.set(...q.at); e.rotation.y = turn; e.visible = false; fixed.add(e); } jam.position.y += 1; return { o, k: 0, strip, bar, jam };
    });
  }

  const fx = effects(scene, shapes);

  return {
    load,
    fx,
    /** One pellet or bullet: a streak, then a mark on the wall or a spray off whoever it hit. */
    shot: (from: Point, to: Point, hit: boolean, loud = 1) => fx.shot(w, from, to, hit, loud),
    update(m: Match | null, dt: number, now: number, cam: THREE.Vector3) {
      const count = m?.phase !== "lobby" && m ? m.terminals.length : 0;
      while (pc.length < count) {
        const root = new THREE.Group(); root.add(box(0.72, 0.54, 0.3, casing, 0, 0, 0.12), box(0.62, 0.05, 0.24, keysMat, 0, -0.36, 0.26));
        for (const x of [-0.28, 0.28]) root.add(box(0.03, 1.6, 0.03, keysMat, x, 1.05, 0.03)); // cable runs to the ceiling
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.4), screens.locked); face.position.set(0, 0.02, 0.275); root.add(face); scene.add(root); pc.push({ root, face });
      }
      pc.forEach((p, i) => {
        p.root.visible = i < count; if (i >= count) return; const t = m!.terminals[i], s = w.def.terminals[t.spot];
        p.root.position.set(...s.at); p.root.rotation.y = s.yaw; p.face.material = screens[t.state] ?? screens.locked;
      });

      const seen = new Set<string>();
      if (m) m.items.forEach((it, id) => {
        seen.add(id); let o = loot.get(id);
        if (!o) { o = new THREE.Group(); const s = it.parts && WEAPONS[it.kind] ? laid(it.kind, it.parts) : (shapes[it.kind] ?? shapes.phone)(); if (["watch", "chain", "ring"].includes(it.kind)) { s.rotation.x = -Math.PI / 2 + 0.2; } o.add(s); const g = new THREE.Sprite(glintMat); g.scale.setScalar(0.3); g.position.y = 0.09; g.name = "glint"; o.add(g); o.position.set(it.x, it.y + 0.04, it.z); o.rotation.y = it.x * 7; loot.set(id, o); scene.add(o); const e = lampAt(w, it.x, it.y + 0.3, it.z); o.traverse((n) => { const k = (n as THREE.Mesh).material as THREE.MeshStandardMaterial; if (k?.emissive && e > 0) { k.emissive.copy(k.color); k.emissiveIntensity = 0.16; } }); }
        const g = o.getObjectByName("glint")!, d = cam.distanceTo(o.position); g.visible = d < 11; g.scale.setScalar(0.16 + 0.2 * Math.max(0, Math.sin(now / 420 + it.x * 3)) ** 6);
      });
      for (const [id, o] of loot) if (!seen.has(id)) { scene.remove(o); loot.delete(id); }

      const vault = m?.vault === "open" || m?.vault === "closing", out = m?.exits === "open";
      slabs.forEach((d, i) => {
        const closing = !i && m?.vault === "closing"; let up = (i ? out : vault) ? d.tall * 0.97 : 0; if (closing) up = d.tall * (m!.vaultLeft > 5 ? 0.97 : 0.62); // stays high enough to walk under until it slams
        d.o.position.y += Math.max(-dt * (closing ? 0.25 : 5), Math.min(dt * 1.6, d.y + up - d.o.position.y));
      });
      signs.forEach((s, i) => s(i ? !!out : !!vault));
      swings.forEach((s, i) => { const d = m?.doors[i], base = w.def.doors[i].along === "x" ? 0 : -Math.PI / 2; s.k += ((d?.open ? 1 : 0) - s.k) * Math.min(1, dt * 9); s.o.rotation.y = base + s.k * 1.62; s.strip.visible = !!d?.lock; s.bar.visible = !!d?.bar; s.jam.visible = !!d?.jam; s.o.visible = !d?.broken; });
      const wreck = (k: "exits" | "vault") => { let busy = false; m?.players.forEach((p) => { if (p.using === `g:${k}`) busy = true; }); return busy; };
      gens.exits.color.set(m?.exits === "sealed" ? 0x3a0d08 : wreck("exits") && now % 300 < 150 ? 0xff4a2e : 0x7be08a);
      gens.vault.color.set(m?.vault === "sealed" || m?.vault === "closing" ? 0x3a0d08 : wreck("vault") && now % 300 < 150 ? 0xff4a2e : 0x7be08a);
      fx.update(m, dt, now, cam);
    },
  };
}
