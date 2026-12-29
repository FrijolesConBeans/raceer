// First-person cabin: Gus's own cockpit model (models/cabin.glb, from Dusk_350Z_Cockpit_1.glb) plus a few lived-in extras.
// Fits the 350Z model: roof 1.40 m, windshield z 0.25..0.95, driver on the left (+X), eye about (0.36, 1.18, -0.38).
// buildCabin(modelScene, envMap) -> { group, steeringWheel, update(dt, car, info) }
// The model's needles ("14 | Needle 0n") turn about their local Y; the wheel ("16 | ...wheel") about its local Y too.
import * as THREE from 'three';
import { weld } from './kit.js';

const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

// leather with stitching, wear and dust
function leatherTex() {
  return canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#231d22'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 20 + rnd() * 30; x.fillStyle = `rgba(${v + 10},${v},${v + 6},0.35)`; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } // grain
    const wear = x.createRadialGradient(w * 0.3, h * 0.4, 5, w * 0.3, h * 0.4, 120); wear.addColorStop(0, 'rgba(120,100,90,0.18)'); wear.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = wear; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(210,170,130,${0.05 + rnd() * 0.08})`; x.fillRect(rnd() * w, rnd() * h * 0.6, 1, 1); } // desert dust
    x.strokeStyle = '#c9a36a'; x.lineWidth = 2; x.setLineDash([7, 6]);
    for (const y of [26, h - 26]) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } // stitching
  });
}

function notesTex() {
  return canvasTex(256, 192, (x, w, h) => {
    x.fillStyle = '#efe6cf'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(70,110,170,0.35)'; x.lineWidth = 1; for (let y = 30; y < h; y += 22) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
    x.fillStyle = '#2b2a55'; x.font = 'italic 17px "Comic Sans MS", cursive';
    ['100 L4 into R3 tightens', 'crest! don\'t cut', '50 hairpin L — handbrake', 'tarmac 2k — brake early', 'R5 over jump, keep flat'].forEach((t, i) => x.fillText(t, 10, 26 + i * 22));
    x.fillStyle = 'rgba(120,70,40,0.18)'; x.beginPath(); x.arc(200, 150, 26, 0, 7); x.fill(); // coffee ring
  });
}

function polaroidTex() {
  return canvasTex(128, 150, (x, w, h) => {
    x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 10, 0, 110); g.addColorStop(0, '#5a3a8c'); g.addColorStop(0.6, '#ff9c6a'); g.addColorStop(1, '#f2c27e');
    x.fillStyle = g; x.fillRect(10, 10, 108, 100);
    x.fillStyle = '#ffe2a0'; x.beginPath(); x.arc(64, 78, 14, 0, 7); x.fill();
    x.fillStyle = '#7a3f3a'; x.beginPath(); x.moveTo(10, 110); x.lineTo(40, 82); x.lineTo(70, 96); x.lineTo(118, 74); x.lineTo(118, 110); x.fill();
    x.fillStyle = '#333'; x.font = 'italic 13px cursive'; x.fillText('first stage ♥', 18, 132);
  });
}

export const EYE = [0.382, 1.17, -0.26];      // driver's eye, lined up with the model's wheel and seat
const OFFSET_Z = 0.2;                           // the model sits 20 cm further forward in this car's body
// needle sweeps read off the dial numerals: degrees from the modeled pose at value 0 and at value max
const DIALS = { '00': ['rpm', 0, 9000, -98, 164], '01': ['speed', 0, 260, -44, 208], '02': ['temp', 50, 130, 61, -163],
  '03': ['boost', 0, 1, -134, 92], '04': ['oil', 0, 1, -117, 109], '05': ['volt', 0, 1, -152, 74] };

export function buildCabin(model, envMap) {
  const g = new THREE.Group(); g.visible = false;
  const shell = model.clone(true); shell.position.z = OFFSET_Z; g.add(shell);
  const needles = {}, Y = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion(); let wheel = null;
  const mine = new Map(); shell.traverse((o) => {
    if (o.isMesh) { const from = o.material; o.material = mine.get(from) || mine.set(from, from.clone()).get(from); o.material.envMap = envMap; o.material.envMapIntensity = 0.8; }
    const m = /^14[ _]\|[ _]Needle[ _](\d\d)/.exec(o.name);
    if (m && DIALS[m[1]] && !needles[DIALS[m[1]][0]]) needles[DIALS[m[1]][0]] = { o, q0: o.quaternion.clone(), d: DIALS[m[1]] };
    if (/^16[ _]\|/.test(o.name) && !wheel) wheel = { o, q0: o.quaternion.clone() };
  });
  const turn = (t, deg) => t.o.quaternion.copy(t.q0).multiply(tmpQ.setFromAxisAngle(Y, deg));
  const setDial = (k, v) => { const n = needles[k]; if (!n) return; const [, lo, hi, a0, a1] = n.d, f = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    turn(n, -(a0 + (a1 - a0) * f) * Math.PI / 180); };   // + angle on the dial = negative turn about local Y
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };
  const box = (m, w, h, l, x, y, z, rx = 0, ry = 0, rz = 0) => add(new THREE.BoxGeometry(w, h, l), m, x, y, z, rx, ry, rz);
  const bar = (m, r, a, b) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 12), m);
    c.position.copy(A).add(B).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(c); };
  const trim = std({ color: '#1c1d22', roughness: 0.6 }), cloth = std({ color: '#26272c', roughness: 0.95 }), metal = std({ color: '#8d9098', metalness: 0.85, roughness: 0.3 });
  // things the cockpit model leaves to the car: headliner, door cards, mirror, cage
  const named = (name, o) => { const m = std(o); m.name = name; return m; }, vinyl = named('Door vinyl', { color: '#1d1d22', roughness: 0.62 }), hide = named('Door leather', { color: '#2a2529', roughness: 0.6 }), thread = named('Red thread', { color: '#8d1c18', roughness: 0.6 }), alloy = named('Satin alloy', { color: '#9a9ea6', metalness: 0.75, roughness: 0.32 }), dark = named('Vent recess', { color: '#0c0c0f', roughness: 0.8 });
  cloth.name = 'Headliner cloth'; trim.name = 'Trim plastic';
  box(cloth, 1.45, 0.03, 1.25, 0, 1.385, -0.36);
  for (const sx of [1, -1]) {
    box(vinyl, 0.05, 0.55, 1.5, sx * 0.76, 0.78, -0.05); box(vinyl, 0.08, 0.035, 1.34, sx * 0.725, 1.035, -0.05, 0, 0, sx * -0.18); // the card and its shoulder
    box(hide, 0.028, 0.17, 0.92, sx * 0.728, 0.925, 0.0); for (const y of [0.848, 1.002]) for (let i = 0; i < 22; i++) box(thread, 0.002, 0.0026, 0.022, sx * 0.7128, y, -0.44 + i * 0.041); // a leather panel with its seams
    box(hide, 0.095, 0.045, 0.60, sx * 0.690, 0.800, 0.02); box(alloy, 0.018, 0.022, 0.24, sx * 0.700, 0.905, 0.22); for (const z of [0.11, 0.33]) box(alloy, 0.03, 0.022, 0.02, sx * 0.712, 0.905, z); // armrest and pull
    box(dark, 0.05, 0.012, 0.17, sx * 0.690, 0.826, 0.22); for (let i = 0; i < 3; i++) box(trim, 0.02, 0.012, 0.03, sx * 0.690, 0.834, 0.165 + i * 0.05); // window switches
    { const ring = add(new THREE.TorusGeometry(0.075, 0.006, 6, 24), alloy, sx * 0.733, 0.665, 0.33, 0, Math.PI / 2, 0); ring.scale.set(1, 1, 1.4); add(new THREE.CircleGeometry(0.073, 24), dark, sx * 0.732, 0.665, 0.33, 0, -sx * Math.PI / 2, 0); for (let i = -4; i < 5; i++) box(trim, 0.004, 0.004, 2 * Math.sqrt(0.0053 - (i * 0.015) ** 2), sx * 0.729, 0.665 + i * 0.015, 0.33); } // speaker
    box(cloth, 0.40, 0.014, 0.165, sx * 0.38, 1.352, 0.225, 0.13); box(trim, 0.014, 0.012, 0.165, sx * 0.18, 1.350, 0.225, 0.13); // sun visor
  }
  box(trim, 0.13, 0.03, 0.10, 0, 1.362, 0.20); for (const sx of [1, -1]) add(new THREE.CylinderGeometry(0.017, 0.017, 0.006, 14), named('Lamp lens', { color: '#d8d2c0', roughness: 0.3 }), sx * 0.035, 1.345, 0.20); // map lights
  { const glass = named('Silvered mirror', { color: '#aab4bf', metalness: 1, roughness: 0.04 }); box(trim, 0.235, 0.07, 0.022, 0, 1.285, 0.338); const m = add(new THREE.PlaneGeometry(0.22, 0.056), glass, 0, 1.285, 0.3255, 0, Math.PI, 0); m.rotation.x = 0.06; } add(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 10), trim, 0, 1.33, 0.345);
  for (const sx of [1, -1]) bar(metal, 0.022, [sx * 0.58, 0.6, -0.85], [sx * 0.58, 1.35, -0.85]);
  bar(metal, 0.022, [-0.58, 1.35, -0.85], [0.58, 1.35, -0.85]);
  // lived-in extras laid on the real dash surface (found with a downward ray)
  const ray = new THREE.Raycaster(); shell.updateMatrixWorld(true);
  const onDash = (x, z) => { ray.set(new THREE.Vector3(x, 1.6, z), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObject(shell, true)[0]; return h ? h.point.y : 0.92; };
  { const y = onDash(-0.42, 0.62); add(new THREE.PlaneGeometry(0.2, 0.15), std({ map: notesTex(), roughness: 0.9 }), -0.42, y + 0.004, 0.62, -Math.PI / 2 + 0.06, 0, 0.25); }
  { const y = onDash(0.62, 0.5), pol = add(new THREE.PlaneGeometry(0.06, 0.072), std({ map: polaroidTex(), roughness: 0.7 }), 0.62, y + 0.04, 0.5); pol.lookAt(...EYE); pol.rotateZ(-0.18); }
  // pine air freshener on the mirror
  const fr = new THREE.Group(); fr.position.set(0, 1.252, 0.33); g.add(fr);
  add(new THREE.BoxGeometry(0.002, 0.07, 0.002), std({ color: '#ddd' }), 0, -0.035, 0, 0, 0, 0, fr);
  const tree = new THREE.Shape([[0, 0.06], [0.025, 0.03], [0.012, 0.03], [0.03, 0], [0.012, 0], [0.03, -0.03], [-0.03, -0.03], [-0.012, 0], [-0.03, 0], [-0.012, 0.03], [-0.025, 0.03]].map(([a, b]) => new THREE.Vector2(a, b)));
  add(new THREE.ShapeGeometry(tree), std({ color: '#2e8a3c', side: THREE.DoubleSide, roughness: 0.9 }), 0, -0.1, 0, 0, 0, 0, fr);
  const lamp = new THREE.PointLight('#ffd9b0', 1.4, 2.2, 1.5); lamp.position.set(0, 1.15, -0.3); g.add(lamp);
  const fill = new THREE.PointLight('#ff9a70', 0.7, 2.5, 1.5); fill.position.set(0.3, 1.05, 0.5); g.add(fill);
  weld(g, new Set([fr, lamp, fill, wheel?.o, ...Object.values(needles).map(n => n.o)].filter(Boolean)));
  let swing = 0, swingV = 0;
  function update(dt, car, info = {}) {
    if (!g.visible) return;
    const spd = Math.abs(car.speedKmh), thr = car._thr ?? (car.rpm / car.spec.redline);
    setDial('rpm', car.rpm); setDial('speed', spd); setDial('temp', 88); setDial('volt', 0.62 + Math.sin(performance.now() / 900) * 0.01);
    setDial('oil', Math.min(1, 0.2 + car.rpm / 9000)); setDial('boost', Math.min(1, 0.1 + 0.8 * Math.max(0, thr) * car.rpm / car.spec.redline));
    if (wheel) turn(wheel, -(info.wheel ?? 0));
    const lat = (car.angVel?.y || 0) * spd / 3.6;
    swingV += (-9.81 / 0.08 * Math.sin(swing) + lat * 0.35 / 0.08 * Math.cos(swing)) * dt - swingV * 1.5 * dt; swing += swingV * dt; swing = Math.max(-1, Math.min(1, swing));
    fr.rotation.z = swing; fr.rotation.x = Math.sin(performance.now() / 700) * 0.05;
  }
  return { group: g, update };
}
