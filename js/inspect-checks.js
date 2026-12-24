// Inspect the final geometry, including instance matrices, independently of car physics.
export function checkBarriers(track, group) {
  const issues=[], sites=new Set();
  let boards=0;
  group.updateMatrixWorld(true);
  group.traverse(mesh=>{
    const bars=mesh.userData.barriers;
    if(!bars)return;
    const matrix=mesh.matrixWorld.clone();
    for(let i=0;i<mesh.count;i++){
      boards++;
      mesh.getMatrixAt(i,matrix);
      matrix.premultiply(mesh.matrixWorld);
      const bar=bars[Math.floor(i*bars.length/mesh.count)],r=bar.street;
      // Local X is the long axis of the unit box, scaled to span the street.
      const e=matrix.elements,a=e[0],b=e[2],x=e[12],z=e[14];
      const n=track.nearest(x,z);
      sites.add(bar);
      const offset=Math.abs((x-r.a[0])*r.dz-(z-r.a[1])*r.dx);
      let reason='';
      if(Math.abs(a*r.dx+b*r.dz)>.05)reason='Board points along street';
      else if(offset+r.w/2>Math.hypot(a,b)/2+.01)reason='Side street not covered';
      for(let j=-10;!reason&&j<=10;j++){
        const p=track.nearest(x+a*j/20,z+b*j/20);
        if(p.dist<track.limit(p)-.01)reason='Board in driving corridor';
      }
      if(reason)issues.push({s:Math.round(n.s),reason,street:r.name,x,z});
    }
  });
  if(!boards)throw Error('No barrier meshes found');
  return {sites:sites.size,boards,issues:[...new Map(issues.map(q=>[q.x+','+q.z,q])).values()]};
}

// Index just the mesh triangles near the route. Sample the actual triangle planes
// so even a distant scenery layer can fail a test when heightAt() is correct.
function indexMesh(mesh,cells,role){
  const g=mesh.geometry, pos=g.attributes.position, index=g.index?.array;
  const vert=mesh.position.clone(), xyz=[];
  for(let i=0;i<pos.count;i++){
    vert.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
    xyz.push([vert.x,vert.y,vert.z]);
  }
  for(let i=0;i<(index?.length??pos.count);i+=3){
    const [x,y,z]=xyz[index?index[i]:i], [u,v,w]=xyz[index?index[i+1]:i+1], [l,m,n]=xyz[index?index[i+2]:i+2];
    const det=(u-x)*(n-z)-(l-x)*(w-z);
    if(Math.abs(det)<1e-9)continue;
    const x0=Math.floor(Math.min(x,u,l)/12),x1=Math.floor(Math.max(x,u,l)/12);
    const z0=Math.floor(Math.min(z,w,n)/12),z1=Math.floor(Math.max(z,w,n)/12);
    const put=c=>c[role].push([x,y,z,(n-z)/det,(x-l)/det,(z-w)/det,(u-x)/det,v-y,m-y]);
    if((x1-x0)*(z1-z0)>cells.size){for(const c of cells.values())put(c);continue}
    for(let j=x0;j<=x1;j++)for(let k=z0;k<=z1;k++){
      const c=cells.get(j*65536+k);
      if(c)put(c);
    }
  }
}
function highest(tris,x,z){
  let top=-Infinity;
  for(const [u,y,w,a,b,c,d,h,k] of tris){
    const i=(x-u)*a+(z-w)*b,j=(x-u)*c+(z-w)*d;
    if(i>=-1e-4&&j>=-1e-4&&i+j<=1.0001)top=Math.max(top,y+i*h+j*k);
  }
  return top;
}
export function checkGround(track,scene){
  const cells=new Map(),samples=[],issues=[];
  for(const p of track.centerline)for(let i=-5;i<=5;i++){
    const off=(track.halfWidth-.08)*i/5,x=p.x+off*p.dirZ,z=p.z-off*p.dirX;
    const key=Math.floor(x/12)*65536+Math.floor(z/12);
    if(!cells.has(key))cells.set(key,{road:[],terrain:[]});
    samples.push({x,z,s:p.s,key});
  }
  scene.updateMatrixWorld(true);
  scene.traverseVisible(m=>{if(m.isMesh&&['terrain','road'].includes(m.name))indexMesh(m,cells,m.name)});
  let maxRise=-Infinity;
  for(const {x,z,s,key} of samples){
    const c=cells.get(key),r=highest(c.road,x,z),h=highest(c.terrain,x,z);
    const reason=!Number.isFinite(r)?'Missing road':!Number.isFinite(h)?'Missing ground':h>=r?'Terrain above road':'';
    if(Number.isFinite(h-r))maxRise=Math.max(maxRise,h-r);
    if(!reason)continue;
    const last=issues.at(-1);
    if(last&&last.reason===reason&&s-last.end<=2.1){
      last.end=s;
      if(h-r>last.rise)Object.assign(last,{rise:h-r,x,z,s});
    }else issues.push({reason,start:s,end:s,x,z,s,rise:h-r});
  }
  return {samples:samples.length,maxRise,issues};
}
