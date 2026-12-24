// Akagi's layout: a fictional Japanese club circuit. Coordinates in metres, +X left.
const UP={x:0,y:1,z:0};
const route = [[0,0,0],[0,412,103],[185,412,83],[185,258,69],[318,218,65],
  [346,395,80],[555,461,112],[654,264,88],[496,135,45],[393,108,47],
  [414,8,49],[626,-37,75],[606,-171,57],[440,-182,76],
  [280,-15,91],[153,-191,62],[0,-191,79]];
function layout(){
  const raw=[];
  function push(x,z){
    const p=raw.at(-1),s=p?p.s+Math.hypot(x-p.x,z-p.z):0;
    if(!p||s>p.s+.0001)raw.push({x,z,s});
  }
  function inset(x,z,[a,b],r){
    const k=r/Math.hypot(a-x,b-z);
    return [x+k*(a-x),z+k*(b-z)];
  }
  route.forEach(([x,z,r],i)=>{
    const [ax,az]=inset(x,z,route.at(i-1),r),[bx,bz]=inset(x,z,route[(i+1)%route.length],r);
    for(let j=0;j<=100;j++){
      const t=j/100,u=1-t;
      push(u*u*ax+2*u*t*x+t*t*bx,u*u*az+2*u*t*z+t*t*bz);
    }
  });
  push(0,0);
  const L=raw.at(-1).s,n=Math.ceil(L/2),pts=[];
  let j=1;
  for(let i=0;i<n;i++){
    const s=L*i/n;while(raw[j].s<s)j++;
    const a=raw[j-1],b=raw[j],k=(s-a.s)/(b.s-a.s);
    pts.push({x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,y:0,s});
  }
  pts.forEach((p,i)=>{
    const a=pts.at(i-1),b=pts[(i+1)%n],d=Math.hypot(b.x-a.x,b.z-a.z);
    p.dirX=(b.x-a.x)/d;p.dirZ=(b.z-a.z)/d;
  });
  pts.push({...pts[0],s:L});
  return pts;
}
export function createAkagiLayout(){
  const centerline=layout(), N=centerline.length-1, finishS=centerline[N].s;
  const cells=new Map(), key=(x,z)=>Math.floor(x/40)*8192+Math.floor(z/40);
  for(let i=0;i<N;i++){
    const p=centerline[i];
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const k=key(p.x+a*40,p.z+b*40);
      if(!cells.has(k))cells.set(k,[]);cells.get(k).push(i);
    }
  }
  const all=Array.from({length:N},(_,i)=>i);
  function nearest(x,z){
    let best=Infinity,i=0,t=0;
    for(const j of cells.get(key(x,z))||all){
      const a=centerline[j],b=centerline[j+1],dx=b.x-a.x,dz=b.z-a.z;
      const u=Math.min(1,Math.max(0,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
      const d=(x-a.x-u*dx)**2+(z-a.z-u*dz)**2;
      if(d<best){best=d;i=j;t=u}
    }
    const a=centerline[i],b=centerline[i+1],sx=a.x+(b.x-a.x)*t,sz=a.z+(b.z-a.z)*t;
    return {i,s:a.s+t*(b.s-a.s),dist:Math.sqrt(best),sx,sz};
  }
  // Keep the entire lap connected, including reverse motion across the stripe.
  function advance(previous,n){
    const delta=n.s-previous;
    const unwrapped=delta < -finishS/2?n.s+finishS:delta>finishS/2?n.s-finishS:n.s;
    return Math.abs(unwrapped-previous)<12?Math.max(-35,unwrapped):previous;
  }
  function contain(car){
    const n=nearest(car.pos.x,car.pos.z);
    if(n.dist>15){
      const nx=(car.pos.x-n.sx)/n.dist,nz=(car.pos.z-n.sz)/n.dist;
      car.pos.x=n.sx+nx*15;car.pos.z=n.sz+nz*15;
      const out=car.vel.x*nx+car.vel.z*nz;
      if(out>0){
        car.vel.x-=1.16*out*nx;car.vel.z-=1.16*out*nz;
        car.angVel.y*=.65;
        return out;
      }
    }
    return 0; // how hard it hit, m/s
  }
  return {centerline,finishS,halfWidth:7,
    start:{pos:{x:0,y:.63,z:0},heading:0},nearest,advance,contain,heightAt:()=>0,normalAt:()=>UP,
    progressAt:(x,z)=>nearest(x,z).s,
    surfaceAt(x,z){const d=nearest(x,z).dist;return d<8?'tarmac':d<10?'verge':'gravel'},
    checkpoints:[.31,.67,1].map(t=>({...centerline[Math.round(t*N)],finish:t===1}))};
}
