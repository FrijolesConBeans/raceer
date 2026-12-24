import { buildAkagiRain } from './akagi-rain.js';
import * as T from 'three';
import { createTrack } from './track.js';
import { createCircuit } from './circuit.js';
import { createHouston } from './houston.js';
import { createCityRace, buildRaceDecor } from './race.js';
import { buildWorld } from './world.js';
import { buildHouston } from './night.js';
import { buildPark } from './park.js';
import { gus, cohn } from './commerce.js';
import { checkBarriers, checkGround } from './inspect-checks.js';

const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,Number(x)||0));
const select=(id,fallback)=>{const el=$(id);el.value=params.get(id);if(!el.value)el.value=fallback;return el.value};
const course=select('course','hsprint');
select('camera','driver');
$('lines').checked=params.get('lines')==='1';
$('course').onchange=()=>location.search=new URLSearchParams({course:$('course').value});
const city=course.startsWith('h'),rain=course==='akagi2',park=rain||course==='akagi',roam=course==='houston';
const venue=city?createHouston():park?createCircuit():createTrack(course);
const track=city&&!roam?createCityRace(venue,course.slice(1)):venue;
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.1,3000);
const world=(city?buildHouston:rain?buildAkagiRain:park?buildPark:buildWorld)(scene,renderer,venue);
const jump=$('jump'),seek=$('seek'),camMode=$('camera');
const targets=[];
function option(name,s,yaw=0){
  targets.push({name,s,yaw});
}
jump.add(new Option('Jump to a location…',''));
let report={issues:[]},path=track.centerline;
let length=path.at(-1).s;
if(track.race){
  const decor=buildRaceDecor(T,track).group;
  scene.add(decor);decor.visible=true;
  report=checkBarriers(track,decor);
  $('status').textContent=report.sites+' barriers · '+report.boards+' boards checked';
  option('Starting grid',track.nearest(track.start.pos.x,track.start.pos.z).s);
  for(const j of track.corners){
    const s=track.nearest(...j.p).s;
    option([...new Set(j.list.map(r=>r.name))].join(' × '),Math.max(0,s-18));
  }
  const bars=decor.children.find(m=>m.userData.barriers).userData.barriers;
  for(const b of bars){
    const s=Math.round(track.nearest(b.x,b.z).s);
    option(s+' m · '+b.street.name,Math.max(0,s-15));
  }
}else if(roam){
  // A free-roam location is a road segment and a distance along it.
  let start=0;
  path=track.roads.map(r=>{
    const p={...r,s:start,x:r.a[0],y:0,z:r.a[1],dirX:r.dx,dirZ:r.dz};start+=r.len;return p;
  });
  length=start;
  function landmark(name,frame,u,v){
    const [x,z]=frame.at(u,v), n=track.nearest(x,z), p=path[n.r.i];
    const s=p.s+(n.sx-p.x)*p.dx+(n.sz-p.z)*p.dz;
    option(name,s,Math.atan2(x-n.sx,z-n.sz)-Math.atan2(p.dx,p.dz));
  }
  landmark('Gus the Barber',gus,4,0);
  landmark('Covered parking · Bay 2',gus,-6.84,2.8);
  landmark('Cohn House',cohn,0,1);
  for(const p of [...path].sort((a,b)=>String(a.name).localeCompare(String(b.name))))option(p.name+' · #'+p.i,p.s+p.len/2);
  $('status').textContent='Free roam · visual review only';
  $('legend').style.display='none';
}else{
  report=checkGround(track,scene);
  $('status').textContent=report.samples.toLocaleString()+' road samples · terrain checked';
  if(course==='momiji')option('Mountain crossing · 1,068 m',1068);
  for(const [i,p] of track.checkpoints.entries())option(p.finish?'Finish':'Checkpoint '+(i+1),p.s-15);
}
if(report.issues.length){
  $('status').textContent=report.issues.length+' issues · jump to review';
  $('status').className='bad';
  for(const q of report.issues)option('⚠ '+q.reason+' · '+Math.round(q.s)+' m',Math.max(0,q.s-12));
}
if(!roam)targets.sort((a,b)=>a.s-b.s);

targets.sort((a,b)=>Number(b.name.startsWith('⚠'))-Number(a.name.startsWith('⚠')));
targets.forEach((t,i)=>jump.add(new Option(t.name,String(i))));
$('key').textContent=track.race?'Race limits':park?'Car limits':'Road edges';
const overlay=new T.Group();
if(!roam)for(const side of [-1,1]){
  const points=path.map(p=>{
    const d=side*(track.race?track.limit(p):park?15:track.halfWidth);
    return new T.Vector3(p.x+p.dirZ*d,p.y+.09,p.z-p.dirX*d);
  });
  const line=new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:0x58ffcf,depthTest:false,depthWrite:false,toneMapped:false}));
  line.renderOrder=100;overlay.add(line);
}
scene.add(overlay);
seek.max=Math.ceil(length);
let s=clamp(params.get('s')??(roam?targets.find(t=>t.name==='Gus the Barber').s:0),0,length);
let yaw=clamp(params.get('yaw'),-360,360)*Math.PI/180;
if(roam&&!params.has('s'))yaw=targets.find(t=>t.name==='Gus the Barber').yaw;
let pin=null;
if(params.has('x')&&params.has('z')){
  const x=clamp(params.get('x'),-2500,2500),z=clamp(params.get('z'),-2500,2500);
  const near=track.nearest(x,z),p=path[near.i];
  s=clamp(roam?p.s+(near.sx-p.x)*p.dirX+(near.sz-p.z)*p.dirZ:near.s,0,length);
  if(params.has('heading'))yaw=clamp(params.get('heading'),-Math.PI,Math.PI)-Math.atan2(p.dirX,p.dirZ);
  pin={x,z,y:track.heightAt(x,z)};
}
function position(d){
  let lo=0,hi=path.length;
  while(lo+1<hi){const mid=(lo+hi)>>1;if(path[mid].s>d)hi=mid;else lo=mid}
  const p=path[lo],q=path[hi]||p;
  if(roam)return {...p,x:p.x+p.dx*(d-p.s),z:p.z+p.dz*(d-p.s)};
  const t=(d-p.s)/(q.s-p.s||1);
  return {x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t,dirX:p.dirX,dirZ:p.dirZ};
}
function render(){
  const p={...position(s),...pin},a=Math.atan2(p.dirX,p.dirZ)+yaw;
  const dx=Math.sin(a),dz=Math.cos(a),top=camMode.value==='top',chase=camMode.value==='chase';
  const focus=new T.Vector3(p.x,p.y+.53,p.z);
  cam.up.set(0,1,0);
  cam.fov=top?54:chase?62:74;
  if(top){
    cam.up.set(dx,0,dz);
    cam.position.set(p.x,p.y+58,p.z);cam.lookAt(focus);
  }else{
    const pitch=roam||pin?0:(position(Math.min(length,s+5)).y-p.y)/5;
    cam.position.set(p.x-(chase?6:0)*dx,p.y+(chase?2.73:1.15),p.z-(chase?6:0)*dz);
    cam.lookAt(p.x+4*dx,p.y+(chase?1.43:1.04)+pitch*4,p.z+4*dz);
  }
  cam.updateProjectionMatrix();
  overlay.visible=$('lines').checked;
  world.update(0,focus,new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a));
  renderer.render(scene,cam);
  seek.value=Math.round(s);
  $('distance').textContent=roam?'#'+p.i:Math.round(s)+' m';
  $('details').textContent='X '+p.x.toFixed(1)+'   Z '+p.z.toFixed(1);
  if(roam)$('status').textContent=(p.name||'Street')+' · visual only';
  const query=new URLSearchParams({course,s:s.toFixed(2),camera:camMode.value,yaw:(yaw*180/Math.PI).toFixed(2),lines:+overlay.visible});
  if(pin){query.set('x',pin.x);query.set('z',pin.z)}
  const next='?'+query;
  if(location.search!==next)history.replaceState(null,'',next);
  $('wait').hidden=true;
  return {course,s,x:p.x,y:p.y,z:p.z,camera:camMode.value,url:location.href};
}
function go(distance,camera=camMode.value,degrees=0){
  if(!['chase','driver','top'].includes(camera))throw Error('Unknown camera');
  pin=null;camMode.value=camera;s=clamp(distance,0,length);yaw=clamp(degrees,-360,360)*Math.PI/180;
  return render();
}
function resize(){
  renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;
  return render();
}
let queued=false;
function update(){
  if(queued)return;
  queued=true;requestAnimationFrame(()=>{queued=false;render()});
}
function move(d){pin=null;s=clamp(d,0,length);jump.value='';update()}
seek.oninput=()=>move(seek.value);
$('prev').onclick=()=>move(s-10);
$('next').onclick=()=>move(s+10);
jump.onchange=()=>{
  if(!jump.value)return;
  pin=null;const t=targets[jump.value];s=clamp(t.s,0,length);yaw=t.yaw;update();
};
camMode.onchange=$('lines').onchange=update;
let drag;
$('view').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);drag=[e.clientX,yaw]};
$('view').onpointermove=e=>{
  if(!drag)return;
  yaw=(drag[1]+(e.clientX-drag[0])*4/innerWidth)%(Math.PI*2);update();
};
$('view').onlostpointercapture=()=>{drag=null};
addEventListener('keydown',e=>{
  if(e.target.matches('select,input'))return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(s+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:10))}
  if(e.key==='Home'){yaw=0;update()}
});
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);$('copy').textContent='Copied';setTimeout(()=>$('copy').textContent='Copy link',1500)}
  catch{prompt('Copy this inspection link',location.href)}
};
addEventListener('resize',resize);
resize();
window.trackInspector={course,report,targets,length,go,render};
