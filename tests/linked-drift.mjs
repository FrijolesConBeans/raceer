import assert from 'node:assert/strict';
import { createCircuit } from '../js/circuit.js';
import { createInput } from '../js/input.js';
import { CARS, createCar, stepCar } from '../js/physics.js';

// Reproduce repeated keyboard corrections without teleporting or changing
// velocity during the corner. Simulate the 60 Hz physics loop at several
// keyboard sampling rates, including two steps per rendered frame.
function drive(track, entry, speed, direction, hold, tap, resume, fps) {
  const spec = CARS.gt;
  const car = createCar(spec, {pos:{x:0,y:.63,z:entry}, heading:0});
  const step = input => stepCar(car, input, track, 1/60);
  const events = {};
  const input = createInput({addEventListener(k,fn){events[k]=fn},removeEventListener(){}});
  const [turn, counter] = direction === 1 ? ['D','A'] : ['A','D'];
  for (let i=0;i<90;i++) step({});
  car.vel.z = speed;
  for (const w of car.wheels) w.omega = speed/spec.wheelRadius;
  car._g = spec.gears.findIndex(g=>g*spec.final*speed/spec.wheelRadius*30/Math.PI < spec.redline-600)+1 || 6;
  let maxOffset=0, minSlip=Infinity, minYaw=Infinity, frame=0, keys;
  function segment(frames, pressed) {
    for (const key of 'WAD') events[pressed.includes(key)?'keydown':'keyup']({code:'Key'+key});
    for (let i=0;i<frames;i++,frame++) {
      const reads = Math.ceil((frame+1)*fps/60)-Math.ceil(frame*fps/60);
      for (let n=0;n<reads;n++) keys=input.read(1/fps);
      step(keys);
      if (track.nearest) maxOffset=Math.max(maxOffset,track.nearest(car.pos.x,car.pos.z).dist);
      if (frame<hold) continue;
      const q=car.quat;
      const heading=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
      const delta=Math.atan2(car.vel.x,car.vel.z)-heading;
      minSlip=Math.min(minSlip,Math.atan2(Math.sin(delta),Math.cos(delta))*direction*180/Math.PI);
      minYaw=Math.min(minYaw,-car.angVel.y*direction*180/Math.PI);
    }
  }
  segment(hold,'W'+turn);
  for (let i=0;i<4;i++) {
    segment(tap,'W'+counter);
    segment(6,'W');
    segment(resume,'W'+turn);
  }
  input.dispose();
  return {maxOffset,minSlip,minYaw};
}

for (const surface of ['tarmac','gravel']) {
  const track={heightAt:()=>0,surfaceAt:()=>surface,obstacles:[]};
  for (const dir of [-1,1]) for (const speed of [15,20,25,30]) {
    for (const fps of [30,60,120]) for (const tap of [6,12,18,24]) {
      const result=drive(track,0,speed,dir,60,tap,24,fps);
      assert(result.minSlip>1 && result.minYaw>-10,
        JSON.stringify({surface,dir,speed,fps,tap,result}));
    }
  }
}
// Akagi Park's first left bend, entering at 104.4 km/h.
const track=createCircuit();
const bend=drive(track,314,29,-1,60,15,21,60);
console.log('Akagi first bend',bend);
assert(bend.maxOffset<track.halfWidth && bend.minSlip>4 && bend.minYaw>-10);
