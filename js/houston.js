// Local tangent plane. The map is north-up. +x east, +z south. 1 unit = 1 m.
import data from './houston-data.js';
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
  function contain(car){
    const p=car.pos;
    const n=nearest(p.x,p.z,true);
    if(n.edge>.64)push(car,(p.x-n.sx)/n.dist,(p.z-n.sz)/n.dist,n.edge-.64);
    for(const b of ends){
      const x=p.x-b.p[0],z=p.z-b.p[1];
      if(x*x+z*z>360)continue;
      const along=x*b.dx+z*b.dz,side=Math.abs(z*b.dx-x*b.dz);
      if(along> -2.35&&along<2.5&&side<b.r.w/2+1.7)push(car,b.dx,b.dz,along+2.35);
    }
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
  return {id:'houston',name:'Downtown Houston',roam:true,data,start,roads,ends,crossings,junctions,centerline,nearest,contain,recovery,
    surfaceAt:(x,z)=>nearest(x,z,true).edge<.2?'tarmac':'verge',heightAt:()=>0,progressAt:()=>0,finishS:1,checkpoints:[],obstacles:[]};
}


