import * as T from 'three';
import {ridgeY} from './track.js';

// Autumn cedar forest. Batch by hillside so distant groves can be culled.
export function addForest(scene,track) {
  let seed=9784;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pick=colors=>colors[Math.floor(random()*colors.length)];
  const geo=[new T.BoxGeometry(),new T.ConeGeometry(1,1,7),new T.IcosahedronGeometry(1,0)];
  const batches=new Map(),dummy=new T.Object3D(),color=new T.Color();
  const mat=new T.MeshLambertMaterial({flatShading:true});
  function add(k,x,y,z,w,h,d,tint,yaw=0,roll=0){
    const key=[Math.floor(x/220),Math.floor(z/220),k].join();
    if(!batches.has(key)) batches.set(key,{k,items:[]});
    batches.get(key).items.push([x,y,z,w,h,d,tint,yaw,roll]);
  }
  const box=(...args)=>add(0,...args);
  const wood=0x513129, black=0x221d24, vermilion=0xce321d;
  function tree(x,y,z,h,maple,near){
    const a=random()*6.28;
    if(maple){
      const r=h*.19;
      box(x,y+h*.19,z,.48,h*.55,.48,wood,a);
      const leaves=pick([[0x9c291f,0xe7431f,0xff8133],[0xb84711,0xf08b18,0xffcc3a],[0x802430,0xbb2325,0xf4421e]]);
      for(let j=0;j<5;j++){
        const b=a+j*2.4,dx=Math.sin(b)*r*.64,dz=Math.cos(b)*r*.64;
        if(j<3)box(x+dx*.6,y+h*.36,z+dz*.6,.23,r*1.8,.22,wood,b-Math.PI/2,.49);
        add(2,x+dx,y+h*(.43+.045*j),z+dz,r*1.12,r*.78,r,leaves[j>>1],b);
      }
    }else{
      const r=h*(.118+.052*random());
      box(x,y+h*.23,z,.45,h*.68,.45,wood,a);
      const green=pick([[0x14342e,0x24523e,0x417255],[0x122f30,0x19463e,0x2f6154],[0x233a29,0x39532e,0x61803c]]);
      if(near)add(1,x,y+h*.43,z,r*1.2,h*.4,r*1.2,green[0],a);
      add(1,x,y+h*.59,z,r,h*.52,r,green[1],a+1);
      add(1,x,y+h*.81,z,r*.67,h*.4,r*.67,green[2],a);
    }
  }
  for(const t of track.trees) tree(t.x,track.heightAt(t.x,t.z),t.z,t.h,t.maple,true);
  for(let i=0;i<8500;i++){
    const x=random()*1240-395,z=random()*1140-130;
    const n=track.nearest(x,z);
    if(n.dist<16 || n.dist>190)continue;
    tree(x,n.dist>40?ridgeY(x,z):track.heightAt(x,z),z,13+random()*19,random()<.085,false);
  }
  // Mossy boulders, ferns and leaf litter along the line of the road.
  const cl=track.centerline;
  for(const c of cl)for(const side of [-1,1]){
    const off=side*(6.1+random()*5),x=c.x+c.dirZ*off,z=c.z-c.dirX*off;
    const y=track.heightAt(x,z),r=.24+random()*.55;
    add(2,x,y,z,r*1.6,r*.95,r,pick([0x53612e,0x7e8630,0x515243,0x677628]),random()*6);
    if(random()<.44){
      const o=side*(4+random()*.94);
      box(c.x+c.dirZ*o,c.y+.046,c.z-c.dirX*o,.12,.01,.23,pick([0xa55523,0xffab21,0xc94816]),random()*6);
    }
  }
  // Low stands of bamboo grass under the canopy.
  for(let i=0;i<3600;i++){
    const p=cl[Math.floor(random()*cl.length)],off=(random()<.5?-1:1)*(5.9+random()*9);
    const x=p.x+p.dirZ*off,z=p.z-p.dirX*off,y=track.heightAt(x,z);
    const tint=pick([0x7f873d,0x57652a,0x879342,0xa9832d]);
    for(let j=0;j<3;j++){
      const a=random()*6.28;
      add(1,x+Math.cos(a)*.45,y+.15,z+Math.sin(a)*.45,.28,.45+random()*.85,.21,tint,a,.35);
    }
  }
  for(const {x,y,z,i,side} of track.rails){
    const c=cl[i],a=Math.atan2(c.dirX,c.dirZ);
    box(x,y+.33,z,.13,.92,.13,0x4c5250,a);
    box(x,y+.68,z,.16,.28,2.66,0xbdc4bf,a);
    if(i%4===0){
      box(x,y+.93,z,.17,.35,.17,0xf8ede1,a);
      box(x,y+1.12,z,.18,.1,.18,0xff5a13,a);
    }
    if(i%9===0){
      // High contrast chevrons face approaching drivers.
      box(x,y+1.42,z,.1,1.4,.1,black,a);
      box(x,y+1.94,z,1.14,1.03,.12,0xffb21a,a);
      for(const sign of [-1,1])
        box(x-.09*c.dirX,y+1.94+.19*sign,z-.09*c.dirZ,.21,.64,.06,black,a,-side*sign*.87);
    }
  }
  // Lacquered gateway and lanterns on the starting straight.
  const z0=37,ground=track.heightAt(0,z0),x0=cl[18].x;
  for(const sign of [-1,1]){
    const x=x0+sign*6.2;
    box(x,ground+3.7,z0,.65,7.8,.65,vermilion);
    box(x,ground+.55,z0,.82,1.35,.84,black);
    box(x,ground+7.51,z0,1.05,.24,1.02,black);
    for(const i of [12,24,36]){
      const p=cl[i],lx=p.x+sign*6.35*p.dirZ,lz=p.z-sign*6.35*p.dirX;
      box(lx,p.y+1.1,lz,.15,2.3,.15,black);
      box(lx,p.y+2.14,lz,.49,.74,.49,0xff982b);
      box(lx,p.y+2.57,lz,.7,.14,.7,black);
      box(lx,p.y+1.76,lz,.6,.1,.6,black);
    }
  }
  box(x0,ground+6,z0,14.5,.42,.38,vermilion);
  box(x0,ground+6.85,z0,.6,1.35,.42,vermilion);
  box(x0,ground+7.86,z0,16,.49,.89,vermilion);
  box(x0,ground+8.23,z0,13,.32,1.25,black);
  for(const sign of [-1,1]) box(x0+sign*7.43,ground+8.36,z0,2.35,.32,1.25,black,0,sign*.13);
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=200;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#291e23';ctx.fillRect(0,0,1024,200);ctx.strokeStyle='#ffba52';ctx.lineWidth=6;ctx.strokeRect(10,10,1004,180);
  ctx.fillStyle='#ffcc74';ctx.font='bold 112px sans-serif';ctx.textAlign='center';ctx.fillText('MOMIJI  PASS',512,141);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(6,1.17),new T.MeshBasicMaterial({map}));
  sign.rotation.y=Math.PI;sign.position.set(x0,ground+6.82,z0-.32);scene.add(sign);

  const hills=[];
  for(const {k,items} of batches.values()){
    const mesh=new T.InstancedMesh(geo[k],mat,items.length);
    items.forEach(([x,y,z,w,h,d,tint,a,b],i)=>{
      dummy.position.set(x,y,z);dummy.rotation.set(0,a,b,'YXZ');dummy.scale.set(w,h,d);dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,color.set(tint));
    });
    mesh.computeBoundingSphere();mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);hills.push(mesh);
  }
  return focus=>{
    for(const m of hills){
      const s=m.boundingSphere;
      m.visible=s.center.distanceTo(focus)<s.radius+340;
    }
  };
}
