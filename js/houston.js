// Local tangent plane. The map is north-up. +x east, +z south. 1 unit = 1 m.
import source from './houston-data.js';
import { commerceData, driveway, solids } from './commerce.js';
const data=commerceData(source);
export function createHouston(){
  const junctions=new Map(),grid=new Map(),key=(x,z)=>Math.floor(x/40)*4096+Math.floor(z/40);
  const roads=data.roads.map(([a,b,name,w,lanes,one],i)=>{
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
    const r={a,b,name,w,lanes,one,i,len,dx,dz};
    for(const p of [a,b]){
      const k=p.join();
      if(!junctions.has(k))junctions.set(k,{p,list:[]});
      junctions.get(k).list.push(r);
    }
    for(let x=Math.min(a[0],b[0])-24;x<=Math.max(a[0],b[0])+64;x+=40)
      for(let z=Math.min(a[1],b[1])-24;z<=Math.max(a[1],b[1])+64;z+=40){
        const k=key(x,z); if(!grid.has(k))grid.set(k,[]);grid.get(k).push(r);
      }
    return r;
  });
  const ends=[],crossings=[];
  for(const {p,list} of junctions.values()){
    if(list.length===1){
      const r=list[0],s=p===r.a?-1:1;
      ends.push({p,dx:s*r.dx,dz:s*r.dz,r});
    }
    if(list.length>=3)crossings.push({p,list,light:data.signals.some(([x,z])=>Math.hypot(x-p[0],z-p[1])<10)});
  }
  const centerline=roads.map(r=>({x:r.a[0],z:r.a[1],y:0,dirX:r.dx,dirZ:r.dz,s:0}));
  function nearest(x,z,edge=false){
    let best=Infinity,r,sx,sz,d;
    for(const t of grid.get(key(x,z))||roads){
      const u=Math.min(t.len,Math.max(0,(x-t.a[0])*t.dx+(z-t.a[1])*t.dz));
      const X=t.a[0]+t.dx*u,Z=t.a[1]+t.dz*u,dist=Math.sqrt((x-X)**2+(z-Z)**2);
      const score=dist-(edge?t.w/2:0);
      if(score<best){best=score;r=t;sx=X;sz=Z;d=dist}
    }
    return {i:r.i,r,sx,sz,dist:d,edge:d-r.w/2,s:0};
  }
  function push(car,x,z,depth){
    car.pos.x-=depth*x;car.pos.z-=depth*z;
    const v=car.vel.x*x+car.vel.z*z;
    if(v>0){car.vel.x-=1.15*v*x;car.vel.z-=1.15*v*z;car.angVel.y*=.63}
  }
  // Free roam: drive anywhere on the ground. Solid: building footprints, water off the bridges, trees and poles
  // (props, registered by the night builder as it places them) and a wall at the map edge.
  const R=.95,CELL=24,ck=(x,z)=>Math.floor(x/CELL)*65536+Math.floor(z/CELL),polyGrid=new Map(),props=[],propGrid=new Map();
  const polys=data.buildings.map(b=>({pts:b[0]})).concat(solids.map(pts=>({pts}))).concat(data.water.map(pts=>({pts,water:true})));
  for(const P of polys){
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const [x,z] of P.pts){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
    if(x1-x0>3000)continue; // the far-scenery water sheet is not a wall
    for(let x=Math.floor((x0-R)/CELL);x<=Math.floor((x1+R)/CELL);x++)for(let z=Math.floor((z0-R)/CELL);z<=Math.floor((z1+R)/CELL);z++){
      const k=x*65536+z;if(!polyGrid.has(k))polyGrid.set(k,[]);polyGrid.get(k).push(P);
    }
  }
  const inside=(p,x,z)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[e,f]=p[j];if((b>z)!==(f>z)&&x<(e-a)*(z-b)/(f-b)+a)c=!c}return c};
  function closest(p,x,z){
    let best=Infinity,qx=0,qz=0;
    for(let i=0,j=p.length-1;i<p.length;j=i++){
      const [ax,az]=p[j],[bx,bz]=p[i],ex=bx-ax,ez=bz-az,l2=ex*ex+ez*ez||1,t=Math.max(0,Math.min(1,((x-ax)*ex+(z-az)*ez)/l2));
      const X=ax+ex*t,Z=az+ez*t,d=(x-X)**2+(z-Z)**2;if(d<best){best=d;qx=X;qz=Z}
    }
    return [qx,qz,Math.sqrt(best)];
  }
  function contain(car){
    const p=car.pos,q=car.quat||{x:0,y:0,z:0,w:1},fx=2*(q.x*q.z+q.w*q.y),fz=1-2*(q.x*q.x+q.y*q.y),fl=Math.hypot(fx,fz)||1;
    if(props.length!==propGrid.n){propGrid.clear();propGrid.n=props.length;for(const o of props){const k=ck(o[0],o[1]);if(!propGrid.has(k))propGrid.set(k,[]);propGrid.get(k).push(o)}}
    for(const off of [1.05,-1.05]){
      const cx=p.x+fx/fl*off,cz=p.z+fz/fl*off;
      for(const P of polyGrid.get(ck(cx,cz))||[]){
        const [qx,qz,d]=closest(P.pts,cx,cz),inn=inside(P.pts,cx,cz);
        if(!inn&&d>=R)continue;
        if(P.water){const n=nearest(cx,cz,true);if(n.edge<.64)continue; // bridges and roads cross the water
          if(n.edge<6){push(car,(cx-n.sx)/n.dist,(cz-n.sz)/n.dist,n.edge-.64);continue}}
        if(d<1e-6)continue;
        // Deep inside (a reset or a respawn, never normal driving): put the car on the nearest street.
        if(inn&&d>2*R){const n=nearest(p.x,p.z);p.x=n.sx;p.z=n.sz;car.vel.x=car.vel.z=0;return}
        if(inn)push(car,(cx-qx)/d,(cz-qz)/d,d+R);else push(car,(qx-cx)/d,(qz-cz)/d,R-d);
      }
      for(let gx=-1;gx<=1;gx++)for(let gz=-1;gz<=1;gz++)for(const o of propGrid.get(ck(cx+gx*CELL,cz+gz*CELL))||[]){
        const dx=cx-o[0],dz=cz-o[1],rr=o[2]+R,d2=dx*dx+dz*dz;if(d2>=rr*rr||d2<1e-9)continue;
        const d=Math.sqrt(d2);push(car,-dx/d,-dz/d,rr-d);
      }
    }
    const [x0,z0,x1,z1]=data.box;
    if(p.x<x0+2)push(car,-1,0,x0+2-p.x);if(p.x>x1-2)push(car,1,0,p.x-x1+2);
    if(p.z<z0+2)push(car,0,-1,z0+2-p.z);if(p.z>z1-2)push(car,0,1,p.z-z1+2);
  }
  const start={pos:{x:-24.3,z:105.63,y:.63},heading:Math.atan2(.825,.565)};
  function recovery(car){
    const p=car.pos,q=car.quat;
    if(!Number.isFinite(p.x+p.z+q.y+q.w))return {...start.pos,y:0,dirX:Math.sin(start.heading),dirZ:Math.cos(start.heading)};
    const n=nearest(p.x,p.z),r=n.r;
    let dir=2*(q.x*q.z+q.w*q.y)*r.dx+(1-2*(q.x*q.x+q.y*q.y))*r.dz<0?-1:1;
    let x=n.sx,z=n.sz;
    for(const b of ends){
      if(Math.hypot(x-b.p[0],z-b.p[1])<13 && Math.abs(r.dx*b.dx+r.dz*b.dz)>.8){
        const s=b.dx*r.dx+b.dz*r.dz>0?-1:1;
        dir=s;
        const t=nearest(b.p[0]-b.dx*10,b.p[1]-b.dz*10);
        x=t.sx;z=t.sz;break;
      }
    }
    return {x,z,y:0,dirX:r.dx*dir,dirZ:r.dz*dir};
  }
  return {id:'houston',name:'Downtown Houston',roam:true,data,start,roads,ends,crossings,junctions,centerline,nearest,contain,recovery,props,
    surfaceAt:(x,z)=>nearest(x,z,true).edge<.2||driveway(x,z)?'tarmac':'verge',heightAt:()=>0,progressAt:()=>0,finishS:1,checkpoints:[],obstacles:[]};
}
