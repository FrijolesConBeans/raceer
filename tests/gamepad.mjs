import assert from 'node:assert/strict';
import * as sim from '../js/physics.js';
import {createInput} from '../js/input.js';

// Exercise the same standard mapping, trigger curves and input sampling as the browser.
const gp = {mapping:'standard', axes:[0,0], buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
let connected = true;
Object.defineProperty(globalThis, 'navigator', {
  configurable:true, value:{getGamepads:()=>connected ? [null,gp] : []}
});
const pad=createInput(new EventTarget());
const stick = (x,sensitivity=50) => {
  pad.sensitivity=sensitivity;
  gp.axes[0]=x;
  let state;
  for(let i=0;i<40;i++) state=pad.read(1/60);
  return state.steer;
};
assert.equal(stick(.07),0);
assert(stick(.09)>0);
assert(stick(.5,0)<stick(.5,50) && stick(.5,50)<stick(.5,100));
assert.equal(stick(1,0),1);
assert.equal(stick(-1,100),-1);
gp.buttons[7].value=.5;
const partial=pad.read(1/60).throttle;
assert(partial>0 && partial<.5);
connected=false;
assert.equal(pad.read(1/60).throttle,0);
assert.equal(pad.device,'keyboard');
pad.dispose();
connected=true;

function drive(id,pattern,v=20,road='tarmac',fps=60) {
 const input=createInput(new EventTarget());
 const track={heightAt:()=>0,surfaceAt:()=>road,obstacles:[]},spec=sim.CARS[id],c=sim.createCar(spec,{pos:{x:0,y:.6,z:0},heading:0});
 const step=inp=>sim.stepCar(c,inp,track,1/60);
 for(let i=0;i<90;i++)step({});
 c.vel.z=v;for(let w of c.wheels)w.omega=v/spec.wheelRadius;
 c._g=spec.gears.findIndex(g=>g*spec.final*v/spec.wheelRadius*30/Math.PI<spec.redline-600)+1||6;
 let result=[],frame=0,keys;
 for(const [frames,stick,gas,brake=0,hb=false] of pattern){
   gp.axes[0]=stick;gp.buttons[7].value=gas;gp.buttons[6].value=brake;gp.buttons[0].pressed=hb;
   for(let i=0;i<frames;i++,frame++){
     const reads=Math.ceil((frame+1)*fps/60)-Math.ceil(frame*fps/60);
     for(let n=0;n<reads;n++) keys=input.read(1/fps);
     step(keys);
     const q=c.quat,h=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
     const course=Math.atan2(c.vel.x,c.vel.z),d=course-h;
     result.push([Math.atan2(Math.sin(d),Math.cos(d))*57.3,-c.angVel.y*57.3]);
   }
 }
 input.dispose();return result;
}

// Hold an entry, make four partial corrections, lift, then try a full transition.
let runs=0;
// The 350Z pad has no scripted slide hold any more: see tests/rally-pad.mjs.
for(const id of ['c5']) for(const v of [15,20,25,30]) {
  const slips=[.25,.5,.75,1].map(gas=>drive(id,[[100,.75,gas]],v).at(-1)[0]);
  assert(slips.every((s,i)=>i===0 || s>slips[i-1]),JSON.stringify({id,v,slips}));
  for(const road of ['tarmac','gravel']) for(const fps of [30,60,120]) {
    for(const dir of [-1,1]) {
      const entry=[72,dir*.8,1];
      for(const x of [.25,.4,.5]) {
        const sequence=Array(4).fill([[18,-dir*x,1],[24,dir*.8,1]]).flat();
        const trace=drive(id,[entry,...sequence],v,road,fps).slice(72);
        assert(trace.every(([slip,yaw])=>dir*slip>3 && dir*yaw>-10),
          JSON.stringify({id,v,road,dir,fps,x}));
        runs++;
      }
      const lift=drive(id,[entry,[120,0,0]],v,road,fps).at(-1);
      assert(lift.every(value=>Math.abs(value)<.1));
      const centre=drive(id,[entry,[180,0,1]],v,road,fps).at(-1);
      assert(centre.every(value=>Math.abs(value)<1));
      const reverse=drive(id,[entry,[72,-dir,1]],v,road,fps).at(-1);
      assert(dir*reverse[0]<-5);
    }
  }
}
console.log(runs,'linked gamepad corrections passed');
