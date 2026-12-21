import {strict as assert} from 'node:assert';
import {createCircuit} from '../js/circuit.js';
import {stepCar,CARS,createCar,steerLock} from '../js/physics.js';
const course=createCircuit(), points=course.centerline,L=course.finishS;
assert.equal(course.advance(0,{s:L-4}),-4);
assert.equal(course.advance(-4,{s:1}),1);
assert.equal(course.advance(0,{s:150}),0);
assert.equal(course.advance(L-1,{s:1}),L+1);
const clamp=(a,l,h)=>Math.min(h,Math.max(l,a));
for(const id of ['gt','c5']){
 const c=createCar(CARS[id],course.start);
 let last=0,sector=0,maxError=0;
 for(let frame=0;frame<16000;frame++){
  const v=c.speedKmh/3.6;
  const n=course.nearest(c.pos.x,c.pos.z);
  maxError=Math.max(maxError,n.dist);
  const dist=9+v*.53;
  const target=points[(n.i+Math.round(dist/2))%(points.length-1)];
  const q=c.quat,ang=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
  const diff=Math.atan2(target.x-c.pos.x,target.z-c.pos.z)-ang;
  const steer=clamp(-Math.atan(2*c.spec.wheelbase*Math.sin(diff)/dist)/steerLock(v),-1,1);
  const err=17-v;
  stepCar(c,{steer,throttle:clamp(err*.4+.085,0,1),brake:clamp(-err*.22,0,1)},course,1/60);
  course.contain(c);
  last=course.advance(last,n);
  if(last>=course.checkpoints[sector].s){
    sector++;
    if(sector===3){console.log(id,'lap seconds',frame/60,'max center offset',maxError);break}
  }
 }
 assert.equal(sector,3);assert(maxError<7);
}
