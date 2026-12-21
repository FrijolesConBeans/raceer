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

// Both cars' pad handling is tested in tests/rally-pad.mjs.
console.log('gamepad input mapping passed');
