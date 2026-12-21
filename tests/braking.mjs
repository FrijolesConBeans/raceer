import assert from 'node:assert/strict';
import { CARS, createCar, stepCar, resetCar, C5_BRAKE_DEFAULT } from '../js/physics.js';

function braking({surface='tarmac',id='c5',device='gamepad',speed=25,brake=1,sensitivity,frames=60,steer=0}={}) {
  const track={heightAt:()=>0,surfaceAt:()=>surface,obstacles:[]};
  const spec=CARS[id], car=createCar(spec,{pos:{x:0,y:.6,z:0},heading:0});
  const step=inp=>stepCar(car,inp,track,1/60);
  for(let i=0;i<90;i++)step({});
  car.vel.z=speed;
  for(const w of car.wheels) w.omega=speed/spec.wheelRadius;
  car._g=speed>20?3:1;
  let maxSlip=0, stopped=-1, reverse=-1;
  for(let i=0;i<frames;i++){
    step({[device]:true,brake,brakeSensitivity:sensitivity,steer});
    if (car.speedKmh>15 && car.gear>0)
      maxSlip=Math.max(maxSlip,...car.wheels.map(w=>Math.abs(w.slipRatio)));
    if (stopped<0 && car.speedKmh<1) stopped=i;
    if (car.gear<0) { reverse=i;break; }
  }
  return {car,step,maxSlip,stopped,reverse};
}

const speeds=[0,.25,.5,.75,1].map(brake=>braking({brake}).car.speedKmh);
assert(speeds.every((v,i)=>i===0||v<speeds[i-1]-3));
assert(speeds[1]>80 && speeds[4]<60);
console.log('Speed after 1 second from 90 km/h',speeds.map(Math.round));
for(const device of ['keyboard','gamepad']){
  const response=[0,C5_BRAKE_DEFAULT,100].map(sensitivity=>braking({
    device,brake:device==='keyboard'?1:.5,frames:12,sensitivity
  }).car.speedKmh);
  assert(response[0]>response[1] && response[1]>response[2]);
  for(const surface of ['tarmac','gravel','packed','sand']){
    const {stopped,reverse,maxSlip}=braking({device,surface,frames:360});
    assert(stopped>0 && stopped<300 && reverse-stopped>=20);
    assert(maxSlip<.4, surface+' '+maxSlip);
  }
}
assert.equal(braking({speed:0}).reverse,0);
assert.deepEqual(braking({id:'gt',sensitivity:0}).car,braking({id:'gt',sensitivity:100}).car);
const {car,step}=braking({brake:.5});
for(let i=0;i<6;i++)step({brake:0});
assert.equal(car._brakePressure,0);
step({brake:1});
resetCar(car,{nearest:()=>({i:0}),centerline:[{x:0,y:0,z:0,dirX:0,dirZ:1}]});
assert.equal(car._brakePressure,0);
assert.equal(car._reverseWait,0);
