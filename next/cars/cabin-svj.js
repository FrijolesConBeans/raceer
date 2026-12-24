// The SVJ's dash, from Gus's Blender file, with the driver's screen drawn live: revs, gear and speed.
import * as T from 'three';

export function buildSvjCabin(source) {
  const group = new T.Group(), shell = source.clone(true), wheel = shell.getObjectByName('Steering'), tilt = wheel.rotation.x, cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = 640; cv.height = 320;
  const screen = new T.CanvasTexture(cv); screen.colorSpace = T.SRGBColorSpace; screen.flipY = false; screen.anisotropy = 4; group.visible = false; group.add(shell);
  shell.traverse(o => { if (!o.isMesh) return; o.material = o.material.clone(); o.material.side = T.FrontSide; o.castShadow = o.receiveShadow = false; if (/TFT.*Instruments/.test(o.material.name)) { o.material.map = o.material.emissiveMap = screen; o.material.emissive.set(0xffffff); } });
  let wait = 0;
  function draw(car, mph) {
    const red = car.spec.redline || 8500, share = Math.min(1, car.rpm / red), a0 = Math.PI * .8, a1 = Math.PI * 2.2, at = k => a0 + (a1 - a0) * k; c.fillStyle = '#05070a'; c.fillRect(0, 0, 640, 320); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 20; c.strokeStyle = '#1a2230'; c.beginPath(); c.arc(320, 176, 132, a0, a1); c.stroke(); c.strokeStyle = '#8e1a14'; c.beginPath(); c.arc(320, 176, 132, at(.92), a1); c.stroke(); c.strokeStyle = share > .92 ? '#ff3a22' : '#f2ede2'; c.beginPath(); c.arc(320, 176, 132, a0, at(share)); c.stroke();
    c.fillStyle = '#aab4c2'; c.font = '600 20px system-ui'; for (let k = 0; k <= red; k += 1000) { const a = at(k / red); c.fillText(k / 1000, 320 + Math.cos(a) * 104, 176 + Math.sin(a) * 104); }
    c.fillStyle = share > .94 ? '#ff5a3a' : '#ffffff'; c.font = 'italic 800 116px system-ui'; c.fillText(car.gear < 0 ? 'R' : car.gear, 320, 168); c.fillStyle = '#f2ede2'; c.font = '700 34px system-ui'; c.fillText(Math.round(Math.abs(car.speedKmh) * (mph ? .62137 : 1)) + (mph ? ' mph' : ' km/h'), 320, 262);
    screen.needsUpdate = true;
  }
  return { group, update(dt, car, info) { if (!group.visible) return; wheel.rotation.set(tilt, 0, info.wheel); if ((wait -= dt) <= 0) { wait = .05; draw(car, info.units !== 'km/h'); } } };
}
