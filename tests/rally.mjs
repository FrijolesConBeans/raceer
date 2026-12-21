import assert from 'node:assert/strict';
import {createTrack} from '../js/track.js';
import {stepCar,CARS,createCar,steerLock} from '../js/physics.js';

const forest=createTrack('momiji'), dunes=createTrack();
assert.equal(dunes.surfaceAt(0,10),'packed');
assert.equal(dunes.surfaceAt(9,10),'sand');
const asphalt=dunes.centerline[750];
assert.equal(dunes.surfaceAt(asphalt.x,asphalt.z),'tarmac');
assert(forest.checkpoints.at(-1).y-forest.start.pos.y>170);
assert(forest.centerline.every(p=>forest.surfaceAt(p.x,p.z)==='gravel'));
assert(forest.obstacles.every(o=>forest.nearest(o.x,o.z).dist-o.r>forest.halfWidth));

const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
// Simulate a conservative run including every checkpoint and hairpin.
for(const track of [forest,dunes])for(const spec of [CARS.gt,CARS.c5]){
  const car=createCar(spec,track.start),points=track.centerline;
  let sector=0,error=0,last=0;
  for(let frame=0;frame<25000;frame++){
    const v=car.speedKmh/3.6,n=track.nearest(car.pos.x,car.pos.z);
    assert(Math.abs(n.s-last)<15);
    last=n.s;
    error=Math.max(error,n.dist);
    if(n.s>=track.checkpoints[sector].s && ++sector===track.checkpoints.length)break;
    const dist=7+v*.45,goal=points[Math.min(n.i+Math.round(dist/2),points.length-1)];
    const q=car.quat,heading=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
    const delta=Math.atan2(goal.x-car.pos.x,goal.z-car.pos.z)-heading;
    const steer=clamp(-Math.atan(2*spec.wheelbase*Math.sin(delta)/dist)/steerLock(v),-1,1);
    const err=12-v;
    stepCar(car,{steer,throttle:clamp(err*.4+.17,0,1),brake:clamp(-err*.22,0,1)},track,1/60);
  }
  console.log(track.id||'desert',spec.id,sector,'sectors, max deviation',error);
  assert.equal(sector,4);assert(error<track.halfWidth);
}

// Compare the same right turn at 72 km/h on all three loose surfaces.
for(const spec of [CARS.gt,CARS.c5])for(const device of ['gamepad','keyboard']){
  const slides=['gravel','packed','sand'].map(surface=>{
    const track={heightAt:()=>0,surfaceAt:()=>surface,obstacles:[]};
    const c=createCar(spec,{pos:{x:0,y:.6,z:0},heading:0});
    const tick=(throttle,steer)=>stepCar(c,{[device]:true,throttle,steer},track,1/60);
    for(let i=0;i<90;i++)tick(0,0);
    c.vel.z=20;c._g=3;
    for(const w of c.wheels)w.omega=20/spec.wheelRadius;
    for(let i=0;i<90;i++)tick(1,device==='gamepad' ? .66 : 1);
    const q=c.quat,h=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
    const angle=(Math.atan2(c.vel.x,c.vel.z)-h)*180/Math.PI;
    // The rear-drive 350Z pad fishtails once with hands off before settling.
    const rwd=spec.id==='gt'&&device==='gamepad';
    for(let i=0;i<(rwd?240:120);i++)tick(0,0);
    assert(Math.abs(c.angVel.y)<.1);
    return angle;
  });
  console.log(spec.id,device,'slide angles',slides.map(Math.round));
  if(spec.id==='gt'&&device==='gamepad') assert(slides.every(s=>s>20&&s<45));
  else assert(slides[1]>slides[0]+3 && slides[2]>slides[1]+1 && slides[2]<35);
}
