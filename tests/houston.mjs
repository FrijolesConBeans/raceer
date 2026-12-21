import assert from 'node:assert/strict';
import {createHouston} from '../js/houston.js';
import {createCar,CARS,stepCar,resetCar} from '../js/physics.js';
const t=createHouston();
assert.equal(t.ends.length,53);
const count=new Set(),pending=[t.roads[0].a];
for(const a of pending){
  const j=t.junctions.get(a.join());
  if(count.has(j))continue;
  count.add(j);
  for(const e of j.list)pending.push(e.a,e.b);
}
assert.equal(count.size,t.junctions.size);
for(const e of t.roads)for(let i=0;i<=10;i++){
 const x=e.a[0]+e.dx*e.len*i/10,z=e.a[1]+e.dz*e.len*i/10;
 assert(t.nearest(x,z).dist<.01);
 assert.equal(t.surfaceAt(x,z),'tarmac');
 const car={pos:{x,z},vel:{x:0,z:0},angVel:{y:0}};
 t.contain(car);
 if(Math.hypot(x-car.pos.x,z-car.pos.z)>.02&&!t.ends.some(b=>Math.hypot(b.p[0]-x,b.p[1]-z)<3))console.log('barrier near adjacent lane',e.name,x,z);
}
for(const id of ['c5','gt']){
 const car=createCar(CARS[id],t.start);
 for(let i=0;i<360;i++){
   stepCar(car,{throttle:1,brake:0,steer:0,handbrake:false},t,1/60);t.contain(car);
   assert(Number.isFinite(car.pos.x+car.pos.z+car.vel.x));
 }
 console.log(id,car.pos,car.speedKmh,t.nearest(car.pos.x,car.pos.z).r.name);
 assert(car.pos.x>15);assert(car.pos.y>.15);
 for(const {p,dx,dz} of t.ends){
   car.pos.x=p[0]+dx*.5;car.pos.z=p[1]+dz*.5;car.vel.x=dx*37;car.vel.z=dz*37;
   t.contain(car);
   assert((car.pos.x-p[0])*dx+(car.pos.z-p[1])*dz< -2.25);
   assert(car.vel.x*dx+car.vel.z*dz<=0);
   resetCar(car,t);
   assert(t.nearest(car.pos.x,car.pos.z).dist<.1);
 }
}
console.log(count.size,'nodes',t.crossings.length,'junctions',t.ends.length,'closures, both cars pass');

