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
 assert(Math.hypot(x-car.pos.x,z-car.pos.z)<.02||Math.abs(x)>700||Math.abs(z)>700,'street points are never pushed (except at the map edge)');
}
for(const id of ['c5','gt']){
 const car=createCar(CARS[id],t.start);
 for(let i=0;i<360;i++){
   stepCar(car,{mode:'houston',throttle:1,brake:0,steer:0,handbrake:false},t,1/60);t.contain(car);
   assert(Number.isFinite(car.pos.x+car.pos.z+car.vel.x));
 }
 console.log(id,car.pos,car.speedKmh,t.nearest(car.pos.x,car.pos.z).r.name);
 assert(car.pos.x>15);assert(car.pos.y>.15);
 // Streets are open; buildings are solid: a car dropped inside a footprint ends up outside it.
 const inside=(p,x,z)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[e,f]=p[j];if((b>z)!==(f>z)&&x<(e-a)*(z-b)/(f-b)+a)c=!c}return c};
 let tested=0;
 for(const [pts] of t.data.buildings){
   const cx=pts.reduce((s,q)=>s+q[0],0)/pts.length,cz=pts.reduce((s,q)=>s+q[1],0)/pts.length,[x0,z0,x1,z1]=t.data.box;
   if(!inside(pts,cx,cz)||cx<x0+30||cx>x1-30||cz<z0+30||cz>z1-30)continue;
   car.pos.x=cx;car.pos.z=cz;car.vel.x=10;car.vel.z=0;
   for(let k=0;k<6;k++)t.contain(car);
   assert(!t.data.buildings.some(([q])=>inside(q,car.pos.x,car.pos.z)),'pushed out of the building');
   if(++tested>=60)break;
 }
 assert(tested>=60);
 // The map edge holds, and a reset puts the car back on a street.
 car.pos.x=t.data.box[2]+30;car.pos.z=0;car.vel.x=40;t.contain(car);
 assert(car.pos.x<=t.data.box[2]-2+1e-9&&car.vel.x<=0);
 resetCar(car,t);assert(t.nearest(car.pos.x,car.pos.z).dist<.1);
}
console.log(count.size,'nodes',t.crossings.length,'junctions, streets open, buildings and map edge solid, both cars pass');

