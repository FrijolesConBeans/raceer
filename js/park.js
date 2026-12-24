import * as T from 'three';

// One batch per repeated shape. Only the nearby car casts a dynamic shadow.
export function buildPark(scene,renderer,track){
  let seed=281;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pts=track.centerline, blue=0x19334a,white=0xeee6d8,red=0xeb3736,ink=0x242737;
  const batches=new Map(), cube=new T.BoxGeometry(),pine=new T.ConeGeometry(1,1,7),crown=new T.IcosahedronGeometry(1,0);
  function item(geo,x,y,z,w,h,d,c,yaw=0,roll=0){
    if(!batches.has(geo))batches.set(geo,[]);
    batches.get(geo).push([x,y,z,w,h,d,c,yaw,roll]);
  }
  const box=(...args)=>item(cube,...args);
  const at=(p,o)=>[p.x+p.dirZ*o,p.z-p.dirX*o];
  scene.background=new T.Color(0xffc49b);
  scene.fog=new T.FogExp2(0xffc89e,.00168);
  const sky=new T.Mesh(new T.SphereGeometry(1,36,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 v;void main(){v=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}',
    fragmentShader:`varying vec3 v;
    void main(){vec3 d=normalize(v);float h=max(0.,d.y);
    vec3 c=mix(vec3(1.,.58,.34),vec3(.94,.33,.38),smoothstep(.01,.22,h));
    c=mix(c,vec3(.105,.17,.41),smoothstep(.14,.58,h));
    float a=max(0.,dot(d,normalize(vec3(-.36,.21,1.))));
    c+=vec3(1.,.59,.24)*pow(a,52.)*.54;
    gl_FragColor=vec4(mix(c,vec3(1.,.94,.71),smoothstep(.9987,.99899,a)),1.);
    #include <colorspace_fragment>
    }`
  }));
  sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);
  scene.add(new T.HemisphereLight(0xffefeb,0xa0999e,1.85));
  const sun=new T.DirectionalLight(0xffcf99,2.85);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:1,far:210});
  sun.shadow.normalBias=.042;sun.shadow.bias=-.0004;scene.add(sun,sun.target);
  const grass=new T.Mesh(new T.PlaneGeometry(3200,3200),new T.MeshLambertMaterial({color:0x668454}));
  grass.name='terrain';grass.rotation.x=-Math.PI/2;grass.position.y=-.055;scene.add(grass);
  // Continuous ribbons keep edge paint and curbs flush around the hairpins.
  function strip(a,b,ya,yb,color,noise=false){
    const pos=[],rgb=[],uv=[],col=new T.Color();
    for(let i=1;i<pts.length;i++){
      const p=pts[i-1],q=pts[i];
      col.set(typeof color==='function'?color(i):color);
      for(const [v,o,y] of [[p,a,ya],[q,a,ya],[q,b,yb],[p,a,ya],[q,b,yb],[p,b,yb]]){
        const [x,z]=at(v,o);pos.push(x,y,z);rgb.push(col.r,col.g,col.b);uv.push(o/7,v.s/7);
      }
    }
    const geo=new T.BufferGeometry();
    for(const [k,data,n] of [['position',pos,3],['color',rgb,3],['uv',uv,2]])geo.setAttribute(k,new T.Float32BufferAttribute(data,n));
    geo.computeVertexNormals();
    let map=null;
    if(noise){
      const data=new Uint8Array(256*256*4);
      for(let i=0;i<data.length;i+=4){const v=175+random()*80;data.set([v,v,v,255],i)}
      map=new T.DataTexture(data,256,256);map.wrapS=map.wrapT=T.RepeatWrapping;
      map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
    }
    const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map}));
    if(noise)mesh.name='road';
    mesh.receiveShadow=true;scene.add(mesh);
  }
  strip(-7,7,0,0,0x424552,true);
  for(const s of [-1,1]){
    const band=(a,b,y,z,c)=>strip(s*a,s*b,y,z,c);
    band(6.62,6.82,.016,.016,white);
    band(7,8,0,.048,i=>Math.floor(i/2)%2?red:white);
    band(8,10,.048,0,0x318e83);band(10,16.3,0,0,0xb39776);
    band(16,16,0,.84,i=>Math.floor(i/6)%2?white:blue);
    band(16,16.5,.84,.84,0xc7cbd0);
    for(let i=0;i<pts.length-1;i+=4){
      const p=pts[i],[x,z]=at(p,s*16.21);
      box(x,1,z,.13,2.75,.13,ink);
      if(i%12===0){
        const [u,v]=at(p,s*13.7);box(u,.43,v,.16,.86,.15,white);box(u,.74,v,.18,.16,.17,red);
      }
    }
    for(let k=0;k<2;k++)band(2.1+k*1.65,2.32+k*1.65,.007,.007,i=>i%7?0x383b47:0x3d404c);
  }
  function sign(text,x,y,z,w,h,angle=0,bg='#142138',fg='#fff3de'){
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=Math.max(96,Math.round(1024*h/w));
    const c=canvas.getContext('2d'),H=canvas.height;
    c.fillStyle=bg;c.fillRect(0,0,1024,H);c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
    c.font='italic 900 '+Math.round(H*.68)+'px Arial';c.fillText(text,512,H*.54,970);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    panel.rotation.y=Math.PI+angle;panel.position.set(x,y,z);scene.add(panel);
  }
  // Finish line and alternating grid boxes.
  for(let i=0;i<32;i++)for(let j=0;j<3;j++)box((i-15.5)*.411,.026,j*.41-.41,.413,.012,.414,(i+j)%2?white:ink);
  for(let i=0;i<16;i++){
    const x=i%2?3:-3,z=-6-6*i;
    box(x,.022,z,3,.014,.16,white);
    for(const s of [-1,1])box(x+1.44*s,.022,z-.54,.13,.014,1.1,white);
  }
  for(const x of [-11,11])box(x,3.35,0,.65,6.7,.8,ink);
  box(0,6.57,0,23,1.94,.77,ink);box(0,5.55,0,23,.12,.8,red);
  sign('AKAGI   /   MOTOR PARK',0,6.6,-.4,17,1.8);
  for(const x of [-9.75,9.75])box(x,6.6,-.43,1.5,1.8,.07,red);
  for(const k of [1,2]){
    const p=track.checkpoints[k-1],ang=Math.atan2(p.dirX,p.dirZ);
    for(const s of [-1,1]){
      const [x,z]=at(p,s*10);box(x,1.75,z,.22,3.5,.2,blue,ang);
      sign('S'+(k+1),x,3.1,z-.01,2,1.12,ang,'#bd302e');
    }
    box(p.x,.026,p.z,14,.01,.28,white,ang);
  }
  // Pit complex, glass timing tower, red seating and grandstand canopy.
  for(let i=0;i<22;i++){
    const z=-77+i*10;
    box(26,4,z,14,8,9.99,white);box(18.86,2.2,z,.35,4.35,8.8,blue);
    box(18.8,6.3,z,.6,2.3,9.5,0x344861);box(18.4,4.9,z,.85,.38,10,red);
    box(24,8.2,z,19,.4,10,ink);
    box(18.5,2.1,z,.19,3.8,7.6,0x656776);
    for(let j=0;j<10;j++)box(-19-j,1+j*.63,z,1.1,.75,10,(i+j)%5?0xb0303a:white);
    box(-29,6.7,z,.4,13.4,.44,blue);box(-23,12.7,z,16,.44,10,white,0,.09);
    box(-15.1,13.36,z,.21,.6,10,red);
  }
  for(let j=0;j<4;j++){
    box(27,10+j*3,85,17,2.8,20,blue);box(27,11.35+j*3,85,19,.42,22,white);
  }
  sign('AKAGI',27,16.15,74.92,15,2.25,0,'#bf292c');
  for(let j=0;j<3;j++)sign(String(150-50*j),-10,1.65,160+50*j,3.1,1.65,0,'#fff3db','#192336');
  // Forested foothills, snow cone and flowering cherry trees around the infield.
  for(let i=0;i<58;i++){
    const a=i*2.4,r=760+random()*190,h=48+random()*135;
    item(pine,320+r*Math.cos(a),h*.38,135+r*Math.sin(a),130+random()*150,h,200,0x49536c,a);
  }
  item(pine,186,118,1060,488,300,480,0x474d72);
  item(pine,186,233,1060,116,71,115,0xffede7);
  for(let i=0;i<1150;i++){
    const x=random()*1050-210,z=random()*944-340;
    if((Math.abs(x)<43&&z>-100&&z<160)||track.nearest(x,z).dist<23)continue;
    const h=6+random()*11;
    box(x,h*.23,z,.6,h*.48,.6,0x473530);
    if(i%6){
      item(pine,x,h*.65,z,h*.24,h*.92,h*.24,[0x204443,0x2b584a,0x41604d][i%3]);
    }else for(let j=0;j<4;j++)item(crown,x+Math.cos(j*2)*2,h*.49+random()*2,z+Math.sin(j*2)*2,3.6,3,3.6,j%2?0xe98697:0xffc0bd,j);
  }
  const dummy=new T.Object3D(),color=new T.Color();
  for(const [geometry,rows] of batches){
    const batch=new T.InstancedMesh(geometry,new T.MeshLambertMaterial({flatShading:true}),rows.length);
    rows.forEach(([x,y,z,w,h,d,c,a,r],i)=>{
      dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,a,r);dummy.updateMatrix();
      batch.setMatrixAt(i,dummy.matrix);batch.setColorAt(i,color.set(c));
    });scene.add(batch);
  }
  return {update(dt,p){sun.target.position.copy(p);sun.position.set(p.x-48,73,p.z+39);sun.target.updateMatrixWorld()}};
}
