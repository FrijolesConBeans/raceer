// The last two minutes of driving, 30 times a second: what the hands did and what the car did. Pause > Save my drive writes it to a file on
// the player's own computer. Nothing is sent anywhere. Read one with next/tools/read-drive.mjs.
const KEEP = 3600, n = (x, d = 2) => +(+x || 0).toFixed(d);
export function createRecorder() {
  let rows = [], skip = 0, frames = 0, time = 0, fps = 0, note = null;
  return {
    get length() { return rows.length; }, clear() { rows = []; },
    frame(dt) { frames++; time += dt; if (time > .5) { fps = Math.round(frames / time); frames = time = 0; } },
    step(car, inp, raw) {
      if (skip++ % 2) return; const q = car.quat, h = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), v = Math.hypot(car.vel.x, car.vel.z), b = v > 1 ? Math.atan2(car.vel.x, car.vel.z) - h : 0;
      rows.push([n(inp.steer), n(inp.throttle), n(inp.brake), inp.handbrake ? 1 : 0, inp.gamepad ? 1 : 0, n(raw.x), n(raw.gas), n(raw.brake), n(car.pos.x, 1), n(car.pos.z, 1), n(h, 3), n(v * 3.6, 1), n(Math.atan2(Math.sin(b), Math.cos(b)) * 57.3, 1), n(car.steerAngle * 57.3, 1), n((car.wheels[2].slipRatio + car.wheels[3].slipRatio) / 2), car.gear, car.wheels[2].surface[0], fps, note || 0]); note = null; if (rows.length > KEEP) rows.shift();
    },
    mark(text) { note = text; }, // something happened: a reset, a hit
    save(about) { const name = 'my-drive.json', a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, about, columns: 'steer gas brake hand pad rawStick rawGas rawBrake x z heading kmh angle wheel spin gear ground fps note'.split(' '), rows })], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return name; },
  };
}
