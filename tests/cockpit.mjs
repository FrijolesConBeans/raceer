// Asset and telemetry checks with a minimal stand-in for the renderer.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const buf=read('models/c5-interior.glb');
assert.equal(buf.toString('ascii',0,4),'glTF');
assert.equal(buf.readUInt32LE(8),buf.length);
const glb=JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)));
const count=g=>g.meshes.reduce((n,m)=>n+m.primitives.reduce((sum,p)=>sum+g.accessors[p.indices].count/3,0),0);
const cab=read('models/cabin.glb'),z=JSON.parse(cab.toString('utf8',20,20+cab.readUInt32LE(12)));
console.log('C5',count(glb),'triangles / 350Z',count(z));
const pivots=new Map(glb.nodes.map(n=>[n.name,{...n,rotation:{z:0},add(){}}]));
for(const n of ['Steering','Tach','Temp','Fuel','Volt','Speed','Oil']){
 assert.ok(pivots.get(n)?.children.length,n);
}
const display=[];
class Dummy {rotation={};position={set(){}};add(){}}
globalThis.T={Group:Dummy,PlaneGeometry:Dummy,MeshBasicMaterial:Dummy,Mesh:Dummy,PointLight:Dummy,CanvasTexture:class{userData={}},MathUtils:{clamp:(f,a,b)=>Math.min(b,Math.max(a,f))}};
globalThis.document={createElement(){return {getContext(){return {fillRect(){},fillText(s){display.push(s)}}}}}};
const src=read('js/c5-cabin.js').toString().replace("import * as T from 'three';","const T=globalThis.T;");
const {buildC5Cabin}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const view=buildC5Cabin({clone:()=>({rotation:{},traverse(){},getObjectByName:n=>pivots.get(n)})},null);
view.group.visible=true;
const angle=n=>pivots.get(n).rotation.z;
view.update(.016,{gear:1,rpm:0,speedKmh:0});
assert(angle('Speed')>2&&angle('Tach')>2);
view.steeringWheel.rotation.z=.63;
view.update(.016,{gear:4,rpm:3500,speedKmh:160.9344},{dist:1609.344});
assert(Math.abs(angle('Speed'))<.0001&&angle('Tach')===0);
assert.equal(angle('Steering'),-.63);
assert(display.includes('100 MPH')&&display.includes('D 4   1.00 MI'));
view.update(.016,{gear:-1,rpm:1800,speedKmh:-12},{handbrake:true});
assert(display.includes('R')&&display.includes('PARKING BRAKE'));
console.log('C5 cockpit wheel, gauge sweeps and digital readouts passed.');

