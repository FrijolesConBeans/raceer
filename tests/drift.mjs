import {strict as assert} from 'node:assert';
import * as fresh from '../js/physics.js';
function run(sim,id,throttle,steer,v,road,seconds=1.25){
 const track={heightAt:()=>0,surfaceAt:()=>road,obstacles:[]},spec=sim.CARS[id],c=sim.createCar(spec,{pos:{x:0,y:.6,z:0},heading:0});
 const step=(inp)=>sim.stepCar(c,inp,track,1/60);
 for(let i=0;i<90;i++)step({});
 c.vel.z=v;for(let w of c.wheels)w.omega=v/spec.wheelRadius;
 c._g=spec.gears.findIndex(g=>g*spec.final*v/spec.wheelRadius*30/Math.PI<spec.redline-600)+1||6;
 let yaw=0,max=0;
 for(let i=0;i<seconds*60;i++){
  step({throttle,steer:steer*Math.min(1,(i+1)/10)});
  yaw+=c.angVel.y/60;max=Math.max(max,Math.abs(yaw-Math.atan2(c.vel.x,c.vel.z)));
 }
 const format=()=>[Math.round(-yaw*57.296),Math.round(max*57.296),Math.round(c.speedKmh)];
 let end=format();
 for(let i=0;i<90;i++)step({});
 return end.concat(Math.abs(c.angVel.y).toFixed(2));
}
// Compare the same 72 km/h corner with no, half and full throttle.
for(const id of ['gt','c5']){
  for(const road of ['tarmac','gravel']){
    const steer=road==='tarmac' ? .55 : .65;
    const [lift,half,full]=[0,.5,1].map(t=>run(fresh,id,t,steer,20,road));
    assert(lift[0]<half[0] && half[0]<full[0]);
    assert(full[1]<25 && full[3]<.05);
    assert(Math.abs(full[0]+run(fresh,id,1,-steer,20,road)[0])<=1);
    assert(Math.abs(run(fresh,id,1,0,20,road)[0])===0);
  }
}
