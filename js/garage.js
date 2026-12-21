import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const finishes = [
  ['Factory', 'linear-gradient(135deg,#211e61 40%,#fff 40% 66%,#ca0627 66%)'], ['Cherry', '#ba1433'], ['Lagoon', '#148b99'],
  ['Pearl', '#e4e2db'], ['Violet', '#6642af']
];
// The atlas includes windows and lamps. Match the navy panel ink in
// linear RGB, keeping the factory graphics, trim and glass unchanged.
const paintUniforms = new WeakMap();
export function paint(group, choice) {
  group.traverse(o => {
    const m = o.material;
    if (!m || !/rally.paint/i.test(m.name)) return;
    if (!paintUniforms.has(m)) {
      const tint = { value: new T.Color() };
      paintUniforms.set(m,tint);
      m.onBeforeCompile = shader => {
        shader.uniforms.panelColor = tint;
        shader.fragmentShader = 'uniform vec3 panelColor;\\n' + shader.fragmentShader.replace(
          '#include <map_fragment>', `#include <map_fragment>
          vec3 navy = vec3(0.01096,0.00972,0.09306);
          float ink = 1.0 - smoothstep(0.008,0.047,distance(diffuseColor.rgb, navy));
          diffuseColor.rgb += (panelColor - navy) * ink;`);
      };
      m.needsUpdate = true;
    }
    paintUniforms.get(m).value.set(choice && finishes[choice] ? finishes[choice][1] : '#1b1956');
  });
}

// A separate showroom camera keeps the stage rig and physics untouched.
export function createGarage(car, screen) {
  const room = new T.Scene(), cam = new T.PerspectiveCamera(32,1,.05,80);
  room.background = new T.Color(0x371f45);
  const lit = [], flat = [];
  function add(g, color, x,y,z, unlit=false, ry=0, rz=0) {
    g.rotateZ(rz); g.rotateY(ry); g.translate(x,y,z);
    const c = new T.Color(color), a = new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3) c.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    (unlit?flat:lit).push(g.index ? g.toNonIndexed() : g);
  }
  function box(x,y,z,w,h,d,c,glow=false,ry=0,rz=0){
    add(new T.BoxGeometry(w,h,d),c,x,y,z,glow,ry,rz);
  }
  function panel(w,h,x,y,z,rot,draw,tw=1024,th=512,ground=false){
    const canvas=document.createElement('canvas'); canvas.width=tw;canvas.height=th;
    draw(canvas.getContext('2d'),tw,th);
    const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:ground,depthWrite:!ground}));
    mesh.position.set(x,y,z);mesh.rotation.y=rot;if(ground)mesh.rotation.x=-Math.PI/2;
    room.add(mesh);
  }
  // Desert through the open shutter
  panel(34,15,-12,3,-15,0,(p,w,h)=>{
    const g=p.createLinearGradient(0,0,0,h*.72);
    ['#532f78','#a34c85','#f27672','#ffb05e','#ffdb90'].forEach((v,i)=>g.addColorStop(i/4,v));
    p.fillStyle=g;p.fillRect(0,0,w,h);
    p.fillStyle='#fff3bf';p.beginPath();p.arc(1400,502,79,0,7);p.fill();
    for(let i=0;i<24;i++){
      p.fillStyle='rgba(255,200,154,.34)';p.fillRect((i*397)%w,305+(i*67)%260,40+i*6,2+i%5);
    }
    ['#cf5962','#953d60','#50294c','#30233d'].forEach((color,j)=>{
      p.fillStyle=color;p.beginPath();p.moveTo(0,h);
      for(let i=0;i<=75;i++){
        const y=595+j*48-36*Math.cos(i*.7+j*4)-20*Math.sin(i*3+j)-((i+6*j)%13<3?62:0);
        p.lineTo(i*w/75,y);
      }
      p.lineTo(w,h);p.fill();
    });
  },2048,904);
  const steel=0x292437, dark=0x151522, trim=0x655768, red=0xb53733, orange=0xff7136;
  box(0,-.12,0,28,.23,29,0x382d42);
  // Baked pools of reflected light, seams and painted parking guides
  panel(17,17,0,0,0,0,(p,w,h)=>{
    p.fillStyle='#231e30';p.fillRect(0,0,w,h);
    function pool(x,y,r,c){const g=p.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'transparent');p.fillStyle=g;p.fillRect(0,0,w,h)}
    pool(920,1000,780,'#776880');pool(1240,540,770,'#fa8457');pool(1520,1400,590,'#615d89');
    for(let i=0;i<92000;i++){p.fillStyle=i%2?'#fff1':'#0001';p.fillRect(Math.random()*w,Math.random()*h,Math.random()*6,1.6)}
    for(let i=64;i<w;i+=192){p.fillStyle='#110e1e66';p.fillRect(i,0,2,h);p.fillRect(0,i,w,2)}
    p.fillStyle='#ffab54';
    for(const x of [798,1242]){
      p.fillRect(x,676,7,695);
      for(let i=0;i<22;i++)p.fillRect(x===798?x-18:x+10,680+i*32,15,5);
    }
    for(const x of [798,1170])for(const y of [676,1364])p.fillRect(x,y,79,7);
    p.save();p.translate(1024,1024);p.scale(.57,1);
    const shadow=p.createRadialGradient(0,0,150,0,0,350);
    shadow.addColorStop(0,'#090615ef');shadow.addColorStop(1,'#09061500');p.fillStyle=shadow;p.fillRect(-360,-360,720,720);p.restore();
  },2048,2048,true);
  // West wall, corrugated steel and continuous racing stripe
  box(-5,2.6,0,.2,5.2,17,0x41334b);
  for(let i=-32;i<=32;i++)box(-4.87,3,i*.25,.05,4,.04,steel);
  for(const [y,h,c] of [[.66,1.32,steel],[1.44,.21,red],[1.63,.06,orange],[.1,.19,dark]])
    box(-4.8,y,0,.1,h,17,c);
  for(const z of [-4.9,-1.5,2,5.5]){
    box(-4.68,2.5,z,.32,5,.26,dark);
    box(-4.5,2.48,z,.035,4.95,.32,trim);
    box(-4.46,2.92,z,.045,1.86,.08,0xffdbaf,true);
  }
  box(0,5.18,0,18,.3,15,dark);
  for(const z of [-5,-2.2,.6,3.4,6.2]){
    box(0,4.83,z,10,.37,.2,steel);box(0,4.61,z,10,.08,.32,trim);
    for(const x of [-2.9,.6]){
      box(x,4.47,z,2.9,.12,.34,dark);
      box(x,4.395,z,2.74,.04,.25,0xffe6cb,true);
    }
  }
  // Shutter frame and bollards
  for(const x of [-3.85,6.75]){
    box(x,2.5,-5.2,2.25,5.1,.36,steel);
    const edge=x<0?-2.74:5.65;
    box(edge,2,-4.96,.26,4,.42,dark);
    for(let i=0;i<8;i++) box(edge,.15+i*.24,-4.73,.23,.115,.035,orange,false,0,.35);
    box(edge,2.92,-4.72,.08,1.8,.03,0xffbd76,true);
  }
  for(let i=0;i<11;i++)box(1.5,3.57+i*.15,-5,8.6,.138,.22,trim);
  box(1.5,3.47,-5,8.7,.1,.33,dark);
  box(1.5,3.4,-4.8,8.3,.035,.04,0xff9955,true);
  for(let i=0;i<4;i++)box(1.6,.012,-5+i*.072,8.5,.022,.036,dark);
  // Tool drawers, pegboard, tools, cans and tire rack
  function chest(z,w,h){
    box(-4.09,h/2,z,.85,h,w,red);
    box(-4.09,h+.04,z,.96,.09,w+.06,trim);
    for(let i=0;i<5;i++){
      box(-3.65,h-.12-i*.18,z,.035,.16,w-.14,0x882337);
      box(-3.61,h-.07-i*.18,z,.04,.022,w-.24,0xbbb2b5);
    }
    for(const k of [-1,1])box(-3.88,.08,z+k*w*.38,.33,.16,.14,dark);
  }
  chest(.23,2.86,1.08);chest(-3.3,1.28,1.08);
  box(-4.63,1.94,.25,.16,1.47,2.9,dark);
  for(let i=0;i<12;i++){
    const z=-1+i*.217;
    box(-4.5,2.06,z,.06,.27+i%5*.084,.045,i<7?0xaaa1ab:red);
    box(-4.5,2.24+i%5*.042,z,.07,.09,.105,trim);
  }
  box(-4.36,2.72,.25,.56,.08,3,steel);box(-4.06,2.68,.25,.04,.064,2.87,0xffe7c2,true);
  for(let i=0;i<6;i++)box(-4.06,1.31,-.91+i*.16,.14,.34,.13,[orange,steel,trim][i%3]);
  for(const z of [2.38,4.99])box(-3.76,1.32,z,.11,2.64,.1,red);
  for(let j=0;j<3;j++){
    box(-4.14,.12+j*.88,3.68,.97,.1,2.78,steel);
    for(let i=0;i<7;i++){
      const z=2.64+i*.345;
      add(new T.TorusGeometry(.275,.13,10,28),dark,-4.1,.55+j*.88,z);
      for(const d of [-.07,.07])add(new T.TorusGeometry(.32,.084,8,28),0x211e2b,-4.1,.55+j*.88,z+d);
    }
  }
  panel(2.36,1.2,-4.49,2.5,-3.17,Math.PI/2,(p,w,h)=>{
    p.fillStyle='#211c32';p.fillRect(0,0,w,h);
    p.fillStyle='#ff7137';p.fillRect(0,0,23,h);
    p.font='italic 900 320px Arial';p.fillStyle='#ffe5be';p.fillText('01',480,377);
    p.font='bold 120px Arial';p.fillText('BAY',88,340);
    p.transform(1,0,-.32,1,0,0);p.fillStyle='#ff7137';
    for(let i=0;i<5;i++)p.fillRect(146+i*62,128,45,73);
  });
  for(const [set,Mat] of [[lit,T.MeshStandardMaterial],[flat,T.MeshBasicMaterial]]){
    const g=mergeGeometries(set);
    room.add(new T.Mesh(g,new Mat({vertexColors:true})));
    set.forEach(s=>s.dispose());set.length=0;
  }
  room.add(new T.HemisphereLight(0xffe4ef,0xac7794,1.25));
  for(const [x,y,z,c,n] of [[2,4,3,0xffeee6,57],[-2,3,-3,0xff7852,74],[4,2,-1,0x958bff,24],[-2.9,2.6,0,0xffad73,7]]){
    const l=new T.PointLight(c,n,11,2);l.position.set(x,y,z);room.add(l);
  }
  room.add(car);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let drag=null,yaw=-.27,elapsed=0;
  screen.addEventListener('pointerdown',e=>{
    if(!e.target.closest('.turntable')||e.button!==0)return;
    drag={x:e.clientX,start:yaw,id:e.pointerId};screen.setPointerCapture(e.pointerId);
  });
  screen.addEventListener('pointermove',e=>{
    if(drag?.id===e.pointerId)yaw=drag.start+(e.clientX-drag.x)*.009;
  });
  screen.addEventListener('lostpointercapture',()=>drag=null);
  return (renderer,dt)=>{
    if(!reduced.matches && !drag)elapsed+=dt;
    car.rotation.y=yaw;
    const aspect=innerWidth/innerHeight, narrow=aspect<1.06;
    const span=narrow?5.65:7.65, distance=Math.max(6,span/(.5735*aspect));
    const theta=.65+Math.sin(elapsed*.24)*.065;
    cam.position.set(distance*Math.sin(theta),.64+distance*.19,distance*Math.cos(theta));
    cam.lookAt(0,.64,0);
    cam.setViewOffset(innerWidth,innerHeight,-innerWidth*(narrow?0:.147),innerHeight*(narrow?.2:-.022),innerWidth,innerHeight);
    renderer.render(room,cam);
  };
}
