import {strict as assert} from 'node:assert';
import * as sim from '../js/physics.js';
import {createInput} from '../js/input.js';

// Enter a powered slide, correct with the opposite key, then resume steering.
function simulate(v=20,tap=12,dir=1,road='tarmac',duration=60,overlap=false,neutral=false){
 const track={heightAt:()=>0,surfaceAt:()=>road,obstacles:[]},spec=sim.CARS.gt,c=sim.createCar(spec,{pos:{x:0,y:.6,z:0},heading:0});
 const step=inp=>sim.stepCar(c,inp,track,1/60);
 const events={},keys=createInput({addEventListener(k,f){events[k]=f},removeEventListener(){}});
 const turn=dir===1?'KeyD':'KeyA',counter=dir===1?'KeyA':'KeyD';
 for(let i=0;i<90;i++)step({});
 c.vel.z=v;for(let w of c.wheels)w.omega=v/spec.wheelRadius;
 c._g=spec.gears.findIndex(g=>g*spec.final*v/spec.wheelRadius*30/Math.PI<spec.redline-600)+1||6;
 events.keydown({code:'KeyW'});events.keydown({code:turn});
 let result=[];
 for(let i=-duration;i<=60;i++){
   if(i===0){if(!overlap)events.keyup({code:turn}); events.keydown({code:counter})}
   if(i===tap){events.keyup({code:counter});if(!neutral)events.keydown({code:turn})}
   step(keys.read(1/60));
   const q=c.quat,h=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
   const d=Math.atan2(c.vel.x,c.vel.z)-h;
   if(i>=0)result.push([Math.atan2(Math.sin(d),Math.cos(d))*57.3*dir,-c.angVel.y*57.3*dir]);
 }
 return result;
}
for(const dir of [-1,1]){
  for(const v of [15,20,25,30]){
    for(const overlap of [true,false]){
      const trace=simulate(v,18,dir,'tarmac',60,overlap);
      // Preserve sideslip and avoid a sharp reversal after a 300 ms tap.
      assert(trace.every(([slip,yaw])=>slip>3 && yaw>-10));
      assert(trace[60][1]>10);
    }
  }
  assert(simulate(20,12,dir,'tarmac',60,false,true)[30][0]>7);
  assert(simulate(20,18,dir,'gravel')[25][0]>6);
  // Holding opposite lock still initiates a transition.
  assert(simulate(20,60,dir)[55][0]<-5);
}
