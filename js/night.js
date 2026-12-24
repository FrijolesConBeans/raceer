import * as T from 'three';
import { clearFrontage } from './commerce.js';
import { commerceArt, commerceMaterials } from './commerce-art.js';
import { nightOffices, crown } from './skyline.js';
import { landmarks } from './houston-landmarks.js';

// Static geometry is combined by material. Walls share a repeating night atlas.
// Ground lighting uses a baked lamp field and a moving pair of headlight beams.
export function buildHouston(scene,renderer,track){
  const {data,roads,crossings,ends,nearest}=track;
  let seed=279;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Sodium-lit city haze: the sky's horizon and the road shader use the same colour and density.
  const HAZE=0x252530,DENSITY=.0038;
  scene.fog=new T.FogExp2(HAZE,DENSITY);
  scene.background=new T.Color(0x101b36);
  scene.add(new T.HemisphereLight(0xe6c9b5,0x7a5a4a,1.05));
  const moon=new T.DirectionalLight(0xc7e1ff,1.45);moon.position.set(30,60,-35);scene.add(moon);
  const sky=new T.Mesh(new T.SphereGeometry(2050,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 d; void main(){
      vec3 p=normalize(d);float y=max(0.,p.y);
      vec3 c=mix(vec3(.145,.145,.188),vec3(.009,.014,.029),pow(min(1.,y*2.2),.62));
      c+=vec3(.04,.025,.009)*pow(max(0.,-p.x),3.)*exp(-y*8.);
      float m=length(p-normalize(vec3(-.69,.32,-.63)));
      c+=vec3(.62,.8,1.)*(1.-smoothstep(.018,.019,m)+.21*exp(-13.*m));
      vec2 u=p.xz/max(.01,y)*188.;
      float star=fract(sin(dot(floor(u),vec2(31.43,63.345)))*45785.43);
      if(star>.996)c+=.42*smoothstep(.14,.45,y)*(1.-smoothstep(.03,.24,length(fract(u)-.5)));
      gl_FragColor=vec4(c,1.);
    }`}));
  scene.add(sky);
  function canvas(w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d');
  }
  function texture(ctx){
    const t=new T.CanvasTexture(ctx.canvas);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
  }
  function atlas(kind){
    const g=canvas(1024,1024),glass=kind==='glass',brick=kind==='brick',garage=kind==='garage',shop=kind==='shop';
    g.fillStyle=({brick:'#683f39',glass:'#1b2d49',stone:'#686472',garage:'#555260',shop:'#232536'})[kind];g.fillRect(0,0,1024,1024);
    if(brick)for(let y=0;y<1024;y+=4)for(let x=0;x<1024;x+=10){g.fillStyle='rgba(15,8,18,'+rnd()*.24+')';g.fillRect(x+(y%8?5:0),y,9,3)}
    for(let y=0;y<1024;y+=64){
      const cool=rnd()>.52,lit=rnd()>.25;
      g.fillStyle='#10182788';g.fillRect(0,y,1024,garage?11:5);
      for(let x=0;x<1024;x+=64){
        const w=shop?57:garage?61:glass?58:37,h=shop?44:garage?30:glass?50:39;
        const a=x+(64-w)/2,b=y+(64-h)/2;
        const on=shop?rnd()>.22:garage?rnd()>.35:lit&&rnd()>.63;
        const grad=g.createLinearGradient(a,b,a,b+h);
        const color=on?(cool?['#cdfaff','#73acd3','#9cd2ec']:['#ffddac','#ffe9c3','#ffb362'])[Math.floor(rnd()*3)]:glass?'#314869':'#1e2e49';
        grad.addColorStop(0,color);grad.addColorStop(.22,color);grad.addColorStop(1,on?(cool?'#385678':'#87533c'):'#101726');
        g.fillStyle=grad;g.fillRect(a,b,w,h);g.fillStyle='#10132192';g.fillRect(a+w/2,b,2,h);
        g.fillRect(a,b+h*.23,w,2);g.fillRect(a,b+h,w,3);
        if(on){g.fillStyle='#0e193552';g.fillRect(a,b,w,rnd()*h*.57);g.fillRect(a+rnd()*(w-14),b+h-12,13,12)}
        if(garage){g.fillStyle='#171727';g.fillRect(a,b+13,w,15);g.fillStyle='#ffffdf';g.fillRect(a+10,b+2,22,2)}
        if(shop){g.fillStyle='#151e32';g.fillRect(a,b+h-5,w,6);g.fillRect(a+w*.25,b,2,h);g.fillRect(a+w*.75,b,2,h)}
      }
    }
    return texture(g);
  }
  const field=canvas(2048,2048),head=new T.Vector4(),positions=[],colors=[],sizes=[],cones=[];
  function pool(x,z,r=24,warm=true,strength=.68){
    const u=x+1024,v=z+1024,grad=field.createRadialGradient(u,v,0,u,v,r);
    const col=warm?'255,146,58':'148,198,255';
    grad.addColorStop(0,'rgba('+col+','+strength+')');grad.addColorStop(.38,'rgba('+col+','+strength*.57+')');grad.addColorStop(1,'rgba('+col+',0)');
    field.fillStyle=grad;field.fillRect(u-r,v-r,r*2,r*2);
  }
  field.fillStyle='#000';field.fillRect(0,0,2048,2048);field.globalCompositeOperation='lighter';
  const lightTex=new T.CanvasTexture(field.canvas);
  const ground=new T.ShaderMaterial({vertexColors:true,side:T.DoubleSide,
    uniforms:{beam:{value:head},lamps:{value:lightTex}},
    vertexShader:`varying vec3 v;varying vec3 p; void main(){v=color;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec4 beam;uniform sampler2D lamps;varying vec3 v;varying vec3 p;
    float hash(vec2 a){vec3 b=fract(vec3(a.xyx)*.1031);b+=dot(b,b.yzx+33.33);return fract((b.x+b.y)*b.z);}
    void main(){
      vec2 off=p.xz-beam.xy;float f=dot(off,beam.zw),side=abs(dot(off,vec2(beam.w,-beam.z)));
      float dist=distance(p,cameraPosition);
      float hi=smoothstep(1.6,3.7,f)*(1.-smoothstep(7.,46.,f))*(1.-smoothstep(.55,1.,side/(1.3+max(f,0.)*.42)));
      vec3 l=texture2D(lamps,vec2(.5)+p.xz*vec2(1.,-1.)/2048.).rgb;
      float noise=(hash(floor(p.xz*18.))-.5)*.27*(1.-smoothstep(10.,68.,dist))+(hash(floor(p.xz*1.8))-.5)*.085;
      vec3 c=v*(vec3(.42,.38,.40)+1.45*l+hi*vec3(2.7,3.1,3.6))*(1.+noise);
      c+=l*l*.046;
      gl_FragColor=vec4(mix(c,vec3(.0185,.0185,.0296),1.-exp(-dist*dist*.00001444)),1.);
      #include <colorspace_fragment>
    }`});
  const batches=new Map();
  function basic(map){
    const mat=new T.MeshBasicMaterial({map,vertexColors:true,toneMapped:false,side:T.DoubleSide});
    // Keep the near-ground haze but let tower windows and crowns show above it.
    mat.onBeforeCompile=shader=>{
      const height='varying float cityHeight;\n';
      shader.vertexShader=height+shader.vertexShader.replace('#include <fog_vertex>',`
        #include <fog_vertex>
        cityHeight = position.y;
      `);
      shader.fragmentShader=height+shader.fragmentShader.replace('#include <fog_fragment>',`
        #ifdef USE_FOG
          float depth = vFogDepth * mix(1., .085, smoothstep(9., 70., cityHeight));
          float haze = 1. - exp(-fogDensity * fogDensity * depth * depth);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);
        #endif
      `);
    };
    return mat;
  }
  function add(k,mat){batches.set(k,{mat,p:[],uv:[],c:[],idx:[]})}
  add('solid',basic(null));add('street',ground);
  for(const k of ['glass','brick','garage','stone','shop'])add(k,basic(atlas(k)));
  commerceMaterials({canvas,texture,basic,add});
  add('office',basic(texture(nightOffices(canvas))));
  const cache=new Map();
  function rgb(c){if(!cache.has(c))cache.set(c,new T.Color(c).toArray());return cache.get(c)}
  function quad(k,a,b,c,d,color,w=1,h=1,u=0,v=0){
    const m=batches.get(k),i=m.p.length/3,cc=rgb(color);
    m.p.push(...a,...b,...c,...d);m.idx.push(i,i+1,i+2,i,i+2,i+3);m.c.push(...cc,...cc,...cc,...cc);
    m.uv.push(u,v,u+w,v,u+w,v+h,u,v+h);
  }
  function fill(p,y,color,k='street'){
    const pts=p.map(([x,z])=>new T.Vector2(x,z));
    const faces=T.ShapeUtils.triangulateShape(pts,[]),m=batches.get(k),base=m.p.length/3;
    for(const a of pts){m.p.push(a.x,y,a.y);m.c.push(...rgb(color));m.uv.push(0,0)}
    for(const f of faces)m.idx.push(f[0]+base,f[1]+base,f[2]+base);
  }
  function strip(a,b,w,y,c,offset=0,k='street',ext=0){
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    if(l<.001)return;
    const pt=(p,o,s)=>[p[0]+(dx*s-dz*o)/l,y,p[1]+(dz*s+dx*o)/l];
    quad(k,pt(a,offset-w/2,-ext),pt(b,offset-w/2,ext),pt(b,offset+w/2,ext),pt(a,offset+w/2,-ext),c);
  }
  function wall(a,b,lo,hi,c,k='solid',w=1,h=1,u=0,v=0){
    quad(k,[a[0],lo,a[1]],[b[0],lo,b[1]],[b[0],hi,b[1]],[a[0],hi,a[1]],c,w,h,u,v);
  }
  function box(x,z,y,w,d,h,c,ang=0,k='solid'){
    const ux=Math.cos(ang)*w/2,uz=Math.sin(ang)*w/2,vx=-Math.sin(ang)*d/2,vz=Math.cos(ang)*d/2;
    const p=[[x+ux+vx,z+uz+vz],[x-ux+vx,z-uz+vz],[x-ux-vx,z-uz-vz],[x+ux-vx,z+uz-vz]];
    for(let i=0;i<4;i++)wall(p[i],p[(i+1)%4],y,y+h,c,k);
    quad(k,...p.map(([a,b])=>[a,y+h,b]),c);
    if(y>1)quad(k,...p.map(([a,b])=>[a,y,b]),c);
  }
  function glow(x,z,y,c,s=4){positions.push(x,y,z);colors.push(...rgb(c));sizes.push(s)}
  const signs=canvas(2048,2048),slots=new Map();
  function sign(a,b,y,h,str,bg='#006659',fg='#ffffff'){
    const id=str+bg;
    if(!slots.has(id)){
      const i=slots.size,x=i%4*512,z=Math.floor(i/4)*64;
      signs.fillStyle=bg;signs.fillRect(x,z,512,64);signs.strokeStyle=fg;signs.lineWidth=1.8;signs.strokeRect(x+4,z+4,504,56);
      signs.fillStyle=fg;signs.font='bold 45px Arial';signs.textAlign='center';signs.fillText(str,x+256,z+48,478);slots.set(id,[x,z]);
    }
    const [x,z]=slots.get(id);
    // One face per side so the text reads correctly from both directions (a single double-sided quad shows it mirrored).
    for(const [p,q] of [[a,b],[b,a]])wall(p,q,y,y+h,0xffffff,'sign',508/2048,60/2048,(x+2)/2048,1-(z+62)/2048);
  }
  add('sign',Object.assign(basic(texture(signs)),{side:T.FrontSide}));
  strip([-1600,0],[1600,0],3200,-.3,0x4b5061);
  // Ground layers 3-8 cm apart so a 24-bit depth buffer keeps them separate out to the fog (mm gaps flickered).
  for(const p of data.parks)fill(p,-.16,0x245139);
  for(const p of data.lots)fill(p,-.22,0x383746);
  for(const p of data.water)fill(p,-.12,0x153d5b);
  const len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(const p of data.rail)for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i];for(const s of [-.73,.73])strip(a,b,.115,.026,0x8793a1,s);
  }
  function local(r){return (s,l=0)=>[r.a[0]+r.dx*s-r.dz*l,r.a[1]+r.dz*s+r.dx*l]}
  const nearJ=p=>track.junctions.get(p.join()).list.length>2;
  for(const r of roads){
    const {a,b,w,len:L,lanes,one,dx,dz}=r,P=local(r);
    strip(a,b,w+5.4,-.057,0x81818c,0,'street',2.1);
    strip(a,b,w,0,0x414351,0,'street',.55);
    const from=nearJ(a)?10:0,to=L-(nearJ(b)?10:0);
    if(to>from){
      for(const s of [-1,1]){
        strip(P(from),P(to),.17,.03,0xbbb6a8,s*(w/2-.29));
        strip(P(from),P(to),.26,.03,0xada99e,s*(w/2+.12));
      }
      for(let j=1;j<lanes;j++){
        const o=w*(j/lanes-.5);
        if(!one&&j===Math.floor(lanes/2)){for(const f of [-.13,.13])strip(P(from),P(to),.12,.03,0xffbf4d,o+f)}
        else for(let s=from+1;s<to;s+=9)strip(P(s),P(Math.min(s+3,to)),.16,.03,0xc6c9c7,o);
      }
    }
    if(L<21)continue;
    const n=Math.max(1,Math.round(L/34)),ang=Math.atan2(dz,dx);
    for(let j=0;j<n;j++){
      const s=L*(j+.5)/n,side=(j+r.i)%2?1:-1;
      const loc=P(s,side*(w/2+.87)),lit=P(s,side*(w/2-1.2));
      if(clearFrontage(...loc)||nearest(...loc).dist<w*.41)continue;
      box(...loc,0,.14,.14,8.1,0x667084);track.props?.push([loc[0],loc[1],.2]);
      box(...P(s,side*(w/2-.1)),7.96,.16,2.25,.14,0x8490a1,ang);
      box(...lit,7.83,1.18,.48,.19,0xfff0cf,ang);
      pool(...lit,24,true,.85);glow(...lit,7.8,0xffa246,9);cones.push(lit);
    }
  }
  // Bayou bridges: parapets on a dark deck edge, with piers where the deck meets the bank. Driving stays at grade.
  const wb=data.water.map(w=>w.reduce(([a,b,c,d],[x,z])=>[Math.min(a,x),Math.min(b,z),Math.max(c,x),Math.max(d,z)],[1e9,1e9,-1e9,-1e9]));
  const wet=(x,z)=>data.water.some((w,k)=>{
    const [a,b,c,d]=wb[k];if(x<a||x>c||z<b||z>d)return false;
    let o=false;for(let i=0,j=w.length-1;i<w.length;j=i++){const p=w[i],q=w[j];if((p[1]>z)!==(q[1]>z)&&x<(q[0]-p[0])*(z-p[1])/(q[1]-p[1])+p[0])o=!o}return o;
  });
  for(const r of roads){
    const P=local(r),L=r.len,ang=Math.atan2(r.dz,r.dx),spans=[];
    for(let s=0;s<=L;s++)if(wet(...P(s))){const t=spans[spans.length-1];if(t&&s-t[1]<9)t[1]=s;else spans.push([s,s])}
    for(const [s0,s1] of spans){
      const a=Math.max(0,s0-4),b=Math.min(L,s1+4);
      for(const side of [-1,1]){
        const o=side*(r.w/2+2.75);
        for(let s=a;s<b-.01;s+=4){
          const e=Math.min(b,s+4),m=P((s+e)/2,o),n=nearest(...m);
          if(n.r!==r&&n.dist<n.r.w/2+2.5)continue;
          box(...m,-.3,e-s+.02,.56,.55,0x34323f,ang);
          box(...m,.25,e-s+.02,.4,.72,0x7b7784,ang);
          box(...m,.97,e-s+.02,.5,.11,0xb3ada0,ang);
        }
        for(const s of [a,b]){
          const m=P(s,o),n=nearest(...m);
          if(!wet(...P(s))&&!(n.r!==r&&n.dist<n.r.w/2+2.5))box(...m,-.3,1.3,1.3,1.75,0x8f8a93,ang);
        }
      }
    }
  }
  // Painted stalls along mapped surface lots. Skip shapes too small for a row.
  for(const pts of data.lots){
    if(pts.length<4)continue;
    const mid=pts.slice(1).reduce(([a,b],[x,z])=>[a+x/(pts.length-1),b+z/(pts.length-1)],[0,0]);
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],L=len(a,b);
      if(L<23)continue;
      const dx=(b[0]-a[0])/L,dz=(b[1]-a[1])/L;
      const s=Math.sign((mid[1]-a[1])*dx-(mid[0]-a[0])*dz);
      for(let j=6;j<L-5;j+=2.8){
        const Q=d=>[a[0]+dx*j-s*dz*d,a[1]+dz*j+s*dx*d];
        if(nearest(...Q(5),true).edge>1)strip(Q(.7),Q(5.65),.105,-.19,0xb2ab94);
      }
    }
  }
  const installed=[];
  for(const {p,list,light} of crossings){
    if(installed.some(q=>len(q,p)<14))continue;
    installed.push(p);
    const r=list.reduce((a,b)=>a.len>b.len?a:b);
    const P=(u,v)=>[p[0]+u*r.dx-v*r.dz,p[1]+u*r.dz+v*r.dx];
    const ang=Math.atan2(r.dz,r.dx),s=r.w/2+1.35;
    pool(...p,22,false,.52);
    for(const e of list){
      const t=e.a===p?1:-1;
      if(e.len<15)continue;
      const Q=(u,v)=>[p[0]+u*e.dx*t-v*e.dz*t,p[1]+u*e.dz*t+v*e.dx*t];
      for(let j=-e.w/2+.55;j<e.w/2;j+=1.15)strip(Q(8.35,j),Q(10.6,j),.54,.05,0xccccbd);
      strip(Q(11.6,-e.w/2+.35),Q(11.6,e.w/2-.35),.32,.05,0xc6c3b4);
    }
    if(!light)continue;
    for(const t of [-1,1]){
      const pole=P(t*9,t*s);
      box(...pole,0,.21,.21,6.75,0x454658);track.props?.push([pole[0],pole[1],.25]);
      box(...P(t*9,t*(s-5)),6.42,.17,10,.18,0x616478,ang);
      for(const d of [-2.4,2.4]){
        const m=P(t*9,d);
        box(...m,5.72,.5,1.32,.59,0xd18730,ang);
        box(...m,5.77,.56,1.24,.48,0x131a26,ang);
        const color=Math.abs(r.dx)>.71?0x46ffb1:0xff4430;
        const l=P(t*9,d+(color===0x46ffb1?.41:-.41));
        box(...l,5.88,.59,.24,.24,color,ang);glow(...l,6,color,2.8);
      }
      const other=list.find(e=>e.name!==r.name);
      if(other){
        const corner=P(t*9,t*s);
        const here=(a,b)=>[corner[0]+a*r.dx-b*r.dz,corner[1]+a*r.dz+b*r.dx];
        const short=n=>n.replace(' Street',' St').replace(' Avenue',' Ave').replace(' Boulevard',' Blvd');
        sign(here(t*.12,-t*.17),here(-t*3.7,-t*.17),4.06,.61,short(r.name),'#006657');
        sign(here(-t*.17,-t*3.7),here(-t*.17,t*.12),3.4,.61,short(other.name),'#006657');
        // Stop the mast sign short of the signal head at 2.4 m so it is never cut through.
        const a=P(t*8.77,t*(s-.4)),b=P(t*8.77,t*Math.max(s-5.6,2.98));
        sign(b,a,5.59,.8,other.name.replace(' Street',' St').replace(' Avenue',' Ave'));
      }
    }
  }
  // Map edge: an orange and white barrier all the way round (streets themselves stay open).
  {const [x0,z0,x1,z1]=data.box,S=20;
    for(const [ax,az,bx,bz] of [[x0,z0,x1,z0],[x1,z0,x1,z1],[x1,z1,x0,z1],[x0,z1,x0,z0]]){
      const L=Math.hypot(bx-ax,bz-az),ang=Math.atan2(bz-az,bx-ax),n=Math.ceil(L/S),ux=(bx-ax)/L,uz=(bz-az)/L,ix=-uz,iz=ux;
      for(let i=0;i<n;i++){const c=[ax+ux*(i+.5)*L/n+ix*1.2,az+uz*(i+.5)*L/n+iz*1.2],w=L/n-.3;
        box(...c,0,w,.6,.9,i%2?0xff5a0a:0xff6a14,ang);box(...c,.6,w,.62,.12,0xfff1d3,ang);}
    }
  }
  for(const [pts,w,y] of data.freeways)for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],L=len(a,b);
    strip(a,b,w,y,0x364053,0,'solid',.4);strip(a,b,w,y-1.18,0x252537,0,'solid',.45);
    for(const s of [-1,1]){
      const Q=([x,z])=>[x-s*w*(b[1]-a[1])/(2*L),z+s*w*(b[0]-a[0])/(2*L)];
      wall(Q(a),Q(b),y-1.18,y+.88,0x656277);
      wall(Q(a),Q(b),y+.44,y+.55,0xb8d9fc);
    }
    for(let j=15;j<L;j+=32){
      const x=a[0]+(b[0]-a[0])*j/L,z=a[1]+(b[1]-a[1])*j/L;
      if(nearest(x,z,true).edge>3)box(x,z,-.2,2.6,2.6,y,0x58566b);
    }
  }
  // Extrude surveyed footprints. Windows are scaled in storeys, independently of wall width.
  const inside=(p,x,z)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[e,f]=p[j];if((b>z)!==(f>z)&&x<(e-a)*(z-b)/(f-b)+a)c=!c}return c};
  let bi=0;
  for(const [pts,height,kind,name] of data.buildings){
    if(kind==='custom')continue;
    const park=kind==='129025430',shell=kind==='261098257',grb=kind==='44129959',union=kind==='44129794';
    const h=park?26:shell?19:height,k=park||union?'brick':shell?'garage':grb?'glass':kind==='44130644'?'glass':kind==='25312761'?'stone':kind;
    // Shell Energy Stadium is open (bowl in landmarks). Other roofs get one of three tints by index, not rnd, so window patterns stay put.
    if(!shell)fill(pts,h,grb?0x2e3242:[0x373749,0x3e3a44,0x33394a][bi%3],'solid');
    const cx=pts.reduce((t,q)=>t+q[0],0)/pts.length,cz=pts.reduce((t,q)=>t+q[1],0)/pts.length;
    if(!shell&&!park&&!grb&&h>12&&bi%3===0&&inside(pts,cx,cz))box(cx,cz,h,4+bi%5,3+bi%4,1.6+bi%3*.7,0x4b4a57);
    // GRB skylights on the downtown grid angle (.601), the same frame the landmarks use.
    if(grb)for(let u=-260;u<260;u+=26)for(let v=-260;v<260;v+=30){const x=cx+Math.cos(.601)*u+Math.sin(.601)*v,z=cz+Math.sin(.601)*u-Math.cos(.601)*v;
      if(inside(pts,x,z)&&inside(pts,x+8,z+8)&&inside(pts,x-8,z-8))box(x,z,h,5,14,1.1,0x7fb6dc,.601);}
    bi++;
    const tone=[0xe9d7d0,0xbcd0f2,0xffe7d8,0xb7bbcc][Math.floor(rnd()*4)];
    for(let i=0;i<pts.length;i++){
      const a=pts[i],b=pts[(i+1)%pts.length],L=len(a,b);
      const w=Math.max(1,Math.round(L/(k==='glass'?2.9:3.9)))/16;
      const u=Math.floor(rnd()*16)/16,v=Math.floor(rnd()*16)/16;
      const shop=h>7&&L>9&&k!=='garage'&&!park&&!union;
      const base=shop?4.55:-.25;
      if(shop)wall(a,b,-.25,base,0xb1a6ae,'shop',w,1/16,u,v);
      wall(a,b,base,h,h>100?0xffffff:tone,h>100?'office':k,w,Math.max(1,Math.round((h-base)/3.8))/16,u,v);
      if(L>5){
        wall(a,b,h,h+.52,park?0xa66c50:0x525264);
        if(shop)strip(a,b,1.3,base+.04,0x242033,0,'solid');
        if((h>76&&h<=100)||grb||park)wall(a,b,h+.52,h+.91,grb?0x40aeff:park?0xffbb73:0x7ddaf6);
      }
    }
    if(h>100)crown(pts,h,name,{wall,box,glow});
    if(h>73){const [x,z]=pts[0];box(x,z,h+.6,.4,.4,.8,0xff4040);glow(x,z,h+1.4,0xff3f37,6)}
  }
  landmarks({box,wall,quad,strip,sign,glow,pool,fill});
  commerceArt({box,wall,quad,strip,sign,glow,pool,fill});
  const treeLoc=[];
  function tree(x,z){
    if(clearFrontage(x,z)||nearest(x,z,true).edge<1.25||Math.abs(x)>950||Math.abs(z)>940)return;
    if(x>-229&&x<-199&&z>424&&z<437)return; // keep the Discovery Green gate sign visible from McKinney St
    const s=2.1+rnd()*2.35;
    treeLoc.push([x,z,s]);box(x,z,-.15,.41,.41,s+1,0x433636);track.props?.push([x,z,.4]);
  }
  for(const p of data.trees)tree(...p);
  for(const p of data.parks)for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i],L=len(a,b);
    for(let j=3;j<L;j+=10)tree(a[0]+(b[0]-a[0])*j/L,a[1]+(b[1]-a[1])*j/L);
  }
  for(const r of roads)if(r.len>55&&rnd()<.56){
    const P=local(r);for(let j=17;j<r.len-12;j+=14)tree(...P(j,r.w/2+2.24));
  }
  // Lighter leaves and a warm emissive: at night canopies catch the sodium light from below instead of turning black.
  const crowns=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({flatShading:true,emissive:0x2c1a0c}),treeLoc.length*2);
  const obj=new T.Object3D();
  treeLoc.forEach(([x,z,s],i)=>{for(let j=0;j<2;j++){
    obj.position.set(x+j*s*.33,s*1.32+j*s*.51,z+j*.52);obj.scale.set(s,s*.79,s*.83);obj.rotation.y=rnd()*6;obj.updateMatrix();
    crowns.setMatrixAt(i*2+j,obj.matrix);crowns.setColorAt(i*2+j,new T.Color(j?0x5b8a62:0x2f6148));
  }});scene.add(crowns);
  // Each batch is cut into 250 m cells by triangle centre so off-screen blocks are frustum-culled.
  // Sparse cells and triangles wider than a cell go to 1 km cells; triangles wider than that share one mesh.
  const cellOf=(s,x,z)=>s+':'+Math.floor(x/s)+','+Math.floor(z/s);
  for(const {mat,p,c,idx,uv} of batches.values()){
    const cells=new Map(),put=(k,t)=>{if(!cells.has(k))cells.set(k,[]);cells.get(k).push(t)};
    for(let t=0;t<idx.length;t+=3){
      const a=idx[t]*3,b=idx[t+1]*3,d=idx[t+2]*3;
      const x0=Math.min(p[a],p[b],p[d]),x1=Math.max(p[a],p[b],p[d]),z0=Math.min(p[a+2],p[b+2],p[d+2]),z1=Math.max(p[a+2],p[b+2],p[d+2]);
      const e=Math.max(x1-x0,z1-z0);
      put(e>1000?'all':cellOf(e>250?1000:250,(x0+x1)/2,(z0+z1)/2),t);
    }
    for(const [k,list] of cells){
      if(!k.startsWith('250:')||list.length>=1500)continue;
      const [i,j]=k.slice(4).split(',').map(Number);
      for(const t of list)put('1000:'+Math.floor(i/4)+','+Math.floor(j/4),t);
      cells.delete(k);
    }
    for(const list of cells.values()){
      const map=new Map(),P=[],C=[],U=[],I=[];
      for(const t of list)for(let j=0;j<3;j++){
        const v=idx[t+j];let n=map.get(v);
        if(n===undefined){n=P.length/3;map.set(v,n);P.push(p[v*3],p[v*3+1],p[v*3+2]);C.push(c[v*3],c[v*3+1],c[v*3+2]);U.push(uv[v*2],uv[v*2+1])}
        I.push(n);
      }
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(P,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(C,3));geo.setAttribute('uv',new T.Float32BufferAttribute(U,2));geo.setIndex(I);
      scene.add(new T.Mesh(geo,mat));
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('tint',new T.Float32BufferAttribute(colors,3));geo.setAttribute('size',new T.Float32BufferAttribute(sizes,1));
  const halos=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 tint;attribute float size;varying vec3 c;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_Position.z-=.0005;gl_PointSize=clamp(size*700./max(1.,-p.z),1.,170.);c=tint*(1.-smoothstep(185.,560.,-p.z));}`,
    fragmentShader:`varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,(.43*exp(-4.*r)+.74*exp(-22.*r))*(1.-smoothstep(.78,1.,r)));}`});
  scene.add(new T.Points(geo,halos));
  const beams=new T.InstancedMesh(new T.ConeGeometry(3.4,7.6,18,1,true).translate(0,3.97,0),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying float h,face,fade;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);float d=distance(w.xyz,cameraPosition);
      h=uv.y;fade=smoothstep(3.,9.,d)*(1.-smoothstep(70.,140.,d));vec3 n=normalize(mat3(modelMatrix*instanceMatrix)*normal);
      face=abs(dot(n,normalize(cameraPosition-w.xyz)));gl_Position=fade>0.?projectionMatrix*viewMatrix*w:vec4(2.,2.,2.,1.);}`,
    fragmentShader:`varying float h,face,fade;void main(){gl_FragColor=vec4(vec3(1.,.5,.17)*.85*fade*face*face*pow(h,1.6),1.);}`}),cones.length);
  cones.forEach(([x,z],i)=>{obj.position.set(x,0,z);obj.scale.set(1,1,1);obj.rotation.set(0,0,0);obj.updateMatrix();beams.setMatrixAt(i,obj.matrix);});
  beams.frustumCulled=false;scene.add(beams);
  // Tree crowns and light cones: one instanced mesh per 500 m cell, so they cull like the city.
  for(const m of [crowns,beams]){
    const groups=new Map(),e=m.instanceMatrix.array;
    for(let i=0;i<m.count;i++){const k=cellOf(500,e[i*16+12],e[i*16+14]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i)}
    for(const list of groups.values()){
      const g=new T.InstancedMesh(m.geometry,m.material,list.length);
      list.forEach((i,j)=>{g.instanceMatrix.array.set(e.subarray(i*16,i*16+16),j*16);if(m.instanceColor)g.setColorAt(j,new T.Color().fromArray(m.instanceColor.array,i*3))});
      scene.add(g);
    }
    scene.remove(m);
  }
  const key=new T.PointLight(0xffe3bc,41,11,2);scene.add(key);
  return {update(dt,p,q){
    sky.position.copy(p);key.position.set(p.x-2,p.y+4.7,p.z+1.2);
    head.set(p.x,p.z,2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y));
  }};
}

