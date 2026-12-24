import assert from 'node:assert/strict';
import { createHouston } from '../js/houston.js';
import { gus, cohn } from '../js/commerce.js';
import { CARS, createCar, stepCar } from '../js/physics.js';

const city=createHouston();
const heading=Math.PI-gus.a;
const pose=(x,z)=>{const [X,Z]=gus.at(x,z);return {pos:{x:X,y:.6,z:Z},heading}};
const local=car=>gus.local(car.pos.x,car.pos.z);
assert.equal(city.data.buildings.filter(b=>b[2]==='custom').length,3);
assert.equal(city.nearest(...gus.at(0,-8)).r.name,'Commerce Street');
assert.equal(city.nearest(...cohn.at(0,-6)).r.name,'Hamilton Street');
// Drive from Commerce through the canopy, stop in bay 2, then reverse out.
for(const id of ['svj','gt','c5','m4']){
  const car=createCar(CARS[id],pose(-6.88,-11.5));
  const step=input=>{
    stepCar(car,{mode:'houston',...input},city,1/60);
    const before=local(car);
    city.contain(car);
    const [x,z]=local(car);
    assert(Math.hypot(x-before[0],z-before[1])<.001,id+' hit a hidden obstacle');
    assert.equal(city.surfaceAt(car.pos.x,car.pos.z),'tarmac');
    return z;
  };
  for(let i=0;i<90;i++)step({});
  let z=-11.5;
  for(let i=0;i<720&&z<2.5;i++)z=step({gamepad:true,throttle:car.speedKmh<9?.24:0});
  for(let i=0;i<180;i++)z=step({handbrake:true});
  console.log(id,'parked',local(car),car.speedKmh);
  assert(z>2&&z<5.6&&car.speedKmh<.5);
  for(let i=0;i<600&&z>-11;i++)z=step({gamepad:true,brake:.4});
  assert(z<=-11,id+' can reverse onto Commerce');
}
// The parked white car, rear wall and fenced house are solid.
for(const [frame,x,z] of [[gus,-9.68,.5],[gus,-6.88,7.1],[cohn,0,-5.2]]){
  const car=createCar(CARS.svj,pose(x,z));
  [car.pos.x,car.pos.z]=frame.at(x,z);
  const p={...car.pos};city.contain(car);
  assert(Math.hypot(p.x-car.pos.x,p.z-car.pos.z)>.05);
}
