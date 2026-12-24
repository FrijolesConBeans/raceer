// Gus the Barber (Eller Wagon Works) and Cohn House on Commerce Street, drawn piece by piece. Moved over from the first game.
import { gus, cohn } from './commerce-layout.js';

// Painted materials share the city's existing mesh batching and distance culling.
export function commerceMaterials({canvas,texture,basic,add}){
  let seed=7401;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const g=canvas(512,512);
  g.fillStyle='#422d2b';g.fillRect(0,0,512,512);
  for(let y=0;y<32;y++)for(let x=-1;x<16;x++){
    g.fillStyle=['#7d5747','#6f4d40','#66483f','#785244','#6e4e43'][Math.floor(rand()*5)];
    g.fillRect(x*32+y%2*16,y*16,31,15);
  }
  for(let i=0;i<12000;i++){g.fillStyle=rand()>.5?'#1e152327':'#f7b28b19';g.fillRect(rand()*512,rand()*512,rand()*5,rand()*3)}
  add('masonry',basic(texture(g)));
  const f=canvas(128,128);
  f.strokeStyle='#8b8e95';f.lineWidth=1.3;
  for(let i=-128;i<=256;i+=16)for(const s of [-1,1]){f.beginPath();f.moveTo(i,0);f.lineTo(i+s*96,128);f.stroke()}
  add('links',Object.assign(basic(texture(f)),{transparent:true,forceSinglePass:true,depthWrite:false,opacity:.63}));
  const logo=canvas(512,384);
  logo.beginPath();for(const [x,y] of [[9,88],[256,10],[503,88],[503,296],[256,374],[9,296]])logo.lineTo(x,y);
  logo.closePath();logo.fillStyle='#15181c';logo.fill();logo.strokeStyle='#f3d7a9';logo.lineWidth=9;logo.stroke();
  logo.textAlign='center';logo.fillStyle='#fff0d2';
  logo.font='bold 33px Georgia';logo.fillText('CUT  &  PRIDE',256,95);
  logo.font='italic bold 163px Georgia';logo.fillText('GUS',255,243);
  logo.font='bold 43px Arial';logo.fillText('THE BARBER',256,301);
  add('gusLogo',Object.assign(basic(texture(logo)),{alphaTest:.5,side:0}));
  const bays=canvas(512,256);
  bays.textAlign='center';bays.fillStyle='#ddd4be';bays.font='bold 190px Arial';
  bays.fillText('4',128,200);bays.fillText('2',384,200);
  add('stall',Object.assign(basic(texture(bays)),{alphaTest:.5}));
}
export function commerceArt(api){
  const {box,wall,quad,sign,glow,pool,fill,strip}=api;
  function model({at:P,a}){
    const B=(x,z,y,w,d,h,c)=>box(...P(x,z),y,w,d,h,c,a);
    const V=(x,z,h)=>{const [X,Z]=P(x,z);return [X,h,Z]};
    const Q=(a,b,c,d,t,k='solid',...uv)=>quad(k,V(...a),V(...b),V(...c),V(...d),t,...uv);
    function shell(x,z,w,d,y,h,k,c){
      const p=[[x,z],[x+w,z],[x+w,z+d],[x,z+d]].map(q=>P(...q));
      for(let i=0;i<4;i++)wall(p[i],p[(i+1)%4],y,h,c,k,(i%2?d:w)/5,(h-y)/3);
      fill(p,h,0x332e35,'solid');
    }
    const diagonal=(x,z,y,X,Z,Y,r,c)=>Q([x,z,y-r],[X,Z,Y-r],[X,Z,Y+r],[x,z,y+r],c);
    return {B,V,Q,P,shell,diagonal};
  }
  // Recessed industrial windows, weathered brick and freight doors.
  {
    const {B,P,Q,shell,diagonal}=model(gus),iron=0x272932,trim=0x484752;
    shell(0,0,30.4,46,-.29,13.2,'masonry',0xc6d2d8);
    shell(-15.75,8.2,15.75,29,-.29,10,'masonry',0xb59880);
    for(const [v,h,c] of [[.1,.44,0x554541],[4.92,.13,0x60382f],[12.02,.19,0x9d7256],[13.15,.18,0xaa9181]]){
      B(15.2,0,v,30.65,.31,h,c); B(0,23,v,.28,46,h,c);
    }
    function sash(x,z,y,side,lit){
      const bar=(u,v,H,w,d,h,c)=>side?B(x+v,z+u,H,d,w,h,c):B(x+u,z+v,H,w,d,h,c);
      bar(0,-.034,y,1.29,.11,2.43,0x201b21);
      bar(0,-.101,y+.1,1.08,.04,2.2,lit?0xefbc81:0x29313f);
      bar(0,-.13,y+.13,.055,.04,2.18,iron);
      bar(0,-.13,y+1.54,1.18,.05,.079,iron);
      bar(0,-.11,y-.07,1.55,.23,.12,0x9c8371);
      for(const s of [-1,1]){const V=(u,h)=>side?[x-.17,z+u,h]:[x+u,z-.17,h];Q(V(s*.66,y+2.02),V(s*.66,y+2.46),V(0,y+2.46),V(s*.36,y+2.3),0x6b463a)}bar(0,-.06,y+2.43,1.5,.2,.12,0x74503f);
    }
    for(let j=0;j<3;j++){
      for(let i=0;i<15;i++)if(j||i>2)sash(1.18+i*2,0,1.24+j*3.85,false,(i*7+j*3)%11<2);
      for(let i=0;i<19;i++)sash(0,1.2+2.38*i,1.24+j*3.85,true,(i*3+4*j)%13===2);
    }
    for(let i=0;i<=5;i++)B(.17+i*6,-.08,0,.33,.27,12,0x664037);
    sign(P(.3,-.18),P(30.2,-.18),12.25,.83,'E L L E R     W A G O N     W O R K S','#333638','#d9cbb2');
    sign(P(-.18,.24),P(-.18,21),12.25,.83,'W A G O N    W O R K S','#333638','#d9cbb2');
    B(16,-1.43,-.2,28.8,2.85,.93,0x736860);
    B(16,-1.43,.73,28.8,2.9,.12,0xa49587);
    for(let i=0;i<5;i++)B(.24+i*.32,-1.48,0,.33,2.87,.17*(i+1),0x968a7c);
    for(const z of [-2.84,-.21]){
      for(const x of [.1,1.65])B(x,z,x<1?.17:.8,.06,.06,1.04,iron);
      diagonal(.1,z,1.19,1.65,z,1.84,.04,trim);
    }
    for(let x=1.65;x<30.3;x+=.22)B(x,-2.84,.85,.031,.031,1.02,iron);
    for(const y of [1.04,1.8])B(16,-2.84,y,28.7,.05,.05,trim);
    B(3.1,-.16,.85,5.5,.19,3.86,0x3a434e);for(let i=0;i<13;i++)B(1.36,-.262,.95+i*.23,1.66,.03,.025,0x2a323c);
    for(const x of [1.36,3.1,4.84]){
      B(x,-.28,.88,1.63,.09,3,x<2?0x434e5a:0x4b5663);
      B(x,-.28,4,1.63,.09,.52,0x6a7f94);
      diagonal(x-.76,-.34,3.79,x+.76,-.34,1,.054,iron);
    }
    B(1.38,-.37,.85,1.18,.11,2.33,0x13161c); B(1.8,-.45,1.9,.05,.06,.27,0xe8d5ac);
    // Projecting sign reads on both approaches.
    B(5.65,-1.63,4.7,.2,3.35,.22,iron);
    for(const z of [-1.15,-2.41])B(5.65,z,4.19,.05,.05,.59,iron);
    for(const s of [-1,1])wall(P(5.65+s*.018,-1.76-s*1.02),P(5.65+s*.018,-1.76+s*1.02),2.91,4.44,0xffffff,'gusLogo');
    sign(P(2.38,-.41),P(3.82,-.41),4.02,.46,'1 6 0 0','#26232b','#ecd7ba');
    B(5.66,-2.88,4.44,.39,.38,.18,0xffe3aa);glow(...P(5.65,-2.95),4.47,0xffd5a4,2.1);
    for(const x of [7,19,29]){
      B(x,-2.61,.82,.093,.093,2.33,iron);B(x,-2.61,3.13,.26,.26,.56,0xffeed1);
      B(x,-2.61,3.69,.38,.38,.1,iron);glow(...P(x,-2.61),3.3,0xffc381,2.1);pool(...P(x,-2.61),7,true,.45);
    }
    // Open four-bay canopy. Two utility poles sit just behind the kerb.
    fill([P(-15.8,-5.9),P(.02,-5.9),P(.02,8.24),P(-15.8,8.24)],.014,0x5a5352);
    B(-7.88,3.1,4.48,15.8,10.4,.28,0x4c5661);
    B(-7.88,-2.09,4.72,15.9,.21,.14,0x8a8889);
    for(let z=-2;z<8;z+=1.4)B(-7.88,z,4.23,15.7,.12,.25,0x242329);
    for(const x of [-15.5,-10.3,-5.1,-.16]){
      B(x,-1.97,0,.32,.36,4.5,0x4a5560);B(x,3.1,4.09,.36,10.4,.39,0x3f4852);
    }
    for(const x of [-10.96,-4.88]){
      B(x,-3.95,-.08,.25,.25,9.32,0x55443a);B(x,-3.95,7,.21,1.84,.18,0x544339);
    }
    for(const z of [-4.6,-4,-3.43])for(let i=0;i<12;i++){
      const y=j=>7.5-.24*Math.sin(j*Math.PI/12);
      diagonal(-10.96+i*.507,z,y(i),-10.96+(i+1)*.507,z,y(i+1),.018,0x1a1923);
    }
    for(const x of [-12.9,-2.4]){B(x,-2.4,3.7,.8,.5,1.75,0x9aa2a8);B(x,-2.4,5.45,.98,.68,.08,0x848c92)}
    for(const x of [-14.7,-.62]){B(x,-2.3,1.1,.42,.26,.85,0xa2a8ac)}
    for(const x of [-13.2,-10.85,-8.38,-5.1])strip(P(x,-5.42),P(x,7.98),.085,.038,0xafa89d);
    for(let i=0;i<5;i++)strip(P(-4.86+i*.85,-5.3),P(-.2,-.64-i*.85),.09,.047,0x993937);
    for(const [x,u] of [[-11.98,0],[-6.84,.5]])Q([x-.38,-5.1,.053],[x+.38,-5.1,.053],[x+.38,-4.34,.053],[x-.38,-4.34,.053],0xffffff,'stall',.5,1,u,0);
    for(const x of [-10.2,-6.2,-1.5]){B(x,8.1,.1,2.19,.2,2.87,iron);B(x,7.98,1.35,.53,.12,.058,0xaaa198)}
    for(const [x,c] of [[-8.14,0xc5e3ff],[-2,0xffb461]]){
      B(x,2.35,4.03,.54,.43,.13,c);glow(...P(x,2.35),3.94,c,3.2);pool(...P(x,2.35),7,x>-5,.86);
    }
    B(-13.94,5.37,-.1,2.06,2.8,1.52,0x22232b);B(-13.94,5.37,1.42,2.22,2.94,.15,trim);
    B(-5.1,-2.17,2.5,.35,.05,.52,0xf4ddbe); B(-5.1,-2.21,2.83,.34,.04,.09,0xb52b25);
    // Single low-poly white car silhouette with a dark glazed cap. No plate or external model.
    const cx=-9.68,cz=2.44;
    const ring=(i,w,d,h)=>[cx+w*Math.cos(i*Math.PI/8),cz+d*Math.sin(i*Math.PI/8),h];
    const layers=[[.77,1.82,.16],[.94,2.1,.45],[.93,2.02,.77],[.87,1.51,.95],[.72,1.04,1.43],[.56,.85,1.51],[0,0,1.54]];
    for(let i=0;i<16;i++)for(let j=1;j<layers.length;j++){
      const at=(k,l)=>ring(k,...layers[l]);
      Q(at(i,j-1),at(i+1,j-1),at(i+1,j),at(i,j),[0,0x60636d,0xcaced0,0xeaeaea,0x233042,0xc2cbd4,0xf4f4f3][j]);
    }
    for(const s of [-1,1]){
      for(const z of [-1.23,1.23])B(cx+s*.682,cz+z,.015,.255,.55,.465,0x191b22);
      B(cx+s*.56,cz-1.78,.62,.44,.22,.13,0xffffe5);
    }
    B(cx,cz-2.045,.46,.79,.09,.23,0x262733);
    fill(Array.from({length:20},(_,i)=>P(cx+1.07*Math.cos(i*Math.PI/10),cz+2.27*Math.sin(i*Math.PI/10))),.058,0x20202a);
  }
  // Cohn House: raised on cribbing, with a braced porch and projecting bays.
  {
    const {B,P,Q,shell,diagonal}=model(cohn);
    const white=0xb9b9b4,blue=0x6b8aa6,shade=0x547189,brown=0x4c3e36,roof=0x3b3b40,wood=0x655145;
    fill([P(-11,-8.3),P(10,-8.3),P(10,17),P(-11,17)],-.02,0x56555a);
    fill([P(-5.55,-3.14),P(5.55,-3.14),P(5.55,14),P(-5.55,14)],.014,0x212129,'solid');
    for(const x of [-4,0,4])for(const z of [-1,4,10,13]){
      for(let i=0;i<7;i++)B(x,z,i*.19,i%2?1.42:1,i%2?1:1.42,.17,i%2?0x473631:0x302c2c);
    }
    for(const x of [-4,-1,2,4])B(x,5.5,1.27,.34,17,.27,0x333843);
    B(0,5.5,1.5,10.8,17,.31,0x343436);
    shell(-5.15,0,10.3,10.5,1.8,8.86,'solid',blue);
    shell(-4.8,10.47,9.95,5.2,1.8,8.64,'solid',brown);
    for(let i=0;i<30;i++)for(const x of [-4.81,5.16])wall(P(x,10.5),P(x,15.67),1.95+i*.22,1.975+i*.22,0x372c26);
    for(let i=0;i<39;i++){
      const y=1.87+.178*i;
      wall(P(-5.16,-.01),P(5.16,-.01),y,y+.025,shade);
      for(const s of [-1,1])wall(P(s*5.16,0),P(s*5.16,10.5),y,y+.025,shade);
    }
    for(const x of [-5.16,5.16])for(const z of [.01,10.43])B(x,z,1.82,.165,.18,7.1,white);
    // Tall double-hung windows with white frames, muntins and lower boards.
    function windowAt(x,z,y,side=0,board=false){
      const bar=(u,v,h,w,d,H,c)=>side?B(x+side*v,z+u,h,d,w,H,c):B(x+u,z-v,h,w,d,H,c);
      bar(0,.045,y,1.14,.115,2.47,white);
      bar(0,.12,y+.09,.934,.072,2.26,board?0x8a8272:0x1b2330);
      bar(0,.165,y+1.22,1,.05,.076,white);
      if(!board)for(const u of [-.23,0,.23])bar(u,.17,y+.1,.023,.035,2.25,0x8a8c8c);
      bar(0,.12,y-.06,1.29,.28,.103,white);
    }
    for(const y of [2.24,5.92]){
      for(const x of [-4.3,-2.9,-1.2,.3])windowAt(x,0,y,0,y<3);
      for(const side of [-1,1])for(const z of side<0?[1.39,4.23,8.66]:[4,8.9])if(y>3||side<0||z<8)windowAt(side*5.16,z,y,side,y<3);
    }
    // A faceted bay the height of both floors turns the front right corner.
    for(const x of [3.65]){
      const path=[P(x-1.5,0),P(x-.91,-.93),P(x+.91,-.93),P(x+1.5,0)];
      for(let i=0;i<3;i++){
        const a=path[i],b=path[i+1];
        wall(a,b,1.84,8.89,i===1?blue:shade);
        for(const h of [2.13,5.54,8.56])wall(a,b,h,h+.15,white);
        if(i!==1)for(const y of [2.3,5.98]){const e=(q,t)=>[a[0]+(b[0]-a[0])*t+(P(x,-9)[0]-P(x,0)[0])*.006*q,a[1]+(b[1]-a[1])*t+(P(x,-9)[1]-P(x,0)[1])*.006*q];wall(e(1,.2),e(1,.8),y-.1,y+2.35,white);wall(e(2,.27),e(2,.73),y,y+2.22,y<3?0x8a8272:0x1b2330)}
        box(...a,1.83,.14,.14,7.08,white,cohn.a);
      }
      for(const y of [2.24,5.92])windowAt(x,-.94,y,0,y<3);
      fill(path,8.9,roof,'solid');
    }
    B(-1.8,-1.58,1.81,7.3,3.1,.2,0x786f61);
    B(-1.8,-1.58,5.18,7.55,3.4,.42,white);
    B(-1.8,-1.58,5.6,7.7,3.5,.1,roof);
    for(let i=0;i<=11;i++)B(-5.22+i*.625,-2.96,2,.096,.11,3.2,wood);
    for(const x of [-5.2,-1.5])diagonal(x,-3.04,2,x+3.21,-3.04,5.19,.094,0x908574);
    for(const z of [-2.93,-1.82,-.71])for(const x of [-5.19,1.7])B(x,z,2,.13,.13,3.32,wood);
    // Short corbels along the cornice and an inset attic gable.
    for(let i=0;i<15;i++)B(-5.18+.74*i,-.38,8.58,.15,.48,.25,white);
    B(0,5.2,8.8,11.22,11.6,.26,white);
    // Hipped roof, a gable over the left of the front, a small dormer, a cross gable on the right, a plain ridge over the brown back part.
    const top=11.7,E=[[-5.7,-.7],[5.7,-.7],[5.7,11],[-5.7,11]],R=[[0,4.4],[0,6.3]];
    Q([...E[0],9],[...E[1],9],[...R[0],top],[...R[0],top],roof);Q([...E[1],9],[...E[2],9],[...R[1],top],[...R[0],top],0x343439);
    Q([...E[2],9],[...E[3],9],[...R[1],top],[...R[1],top],roof);Q([...E[3],9],[...E[0],9],[...R[0],top],[...R[1],top],0x424247);
    const gable=(at,half,h,deep,face)=>{const p=(u,v,y)=>at(u,v).concat(y);
      Q(p(-half,0,9),p(half,0,9),p(0,0,9+h),p(0,0,9+h),face);
      for(const s of [-1,1]){Q(p(s*(half+.3),-.35,8.86),p(s*(half+.3),deep,8.86),p(0,deep,9.1+h),p(0,-.35,9.1+h),s>0?roof:0x424247);
        Q(p(s*(half+.32),-.38,8.68),p(s*(half+.32),-.38,8.98),p(0,-.38,9.2+h),p(0,-.38,8.86+h),white)}
      Q(p(-.55,-.03,9.25),p(.55,-.03,9.25),p(.55,-.03,9.95),p(-.55,-.03,9.95),white);Q(p(-.42,-.06,9.35),p(.42,-.06,9.35),p(.42,-.06,9.86),p(-.42,-.06,9.86),0x2b3440)};
    gable((u,v)=>[-3.05+u,-.72+v],2.45,2.3,5.2,shade);
    gable((u,v)=>[5.72-v,8.3+u],2.05,2,5,blue);
    B(1.15,.9,9.3,1.7,1.9,1.35,white);B(1.15,-.08,9.5,1.3,.08,.95,0x373f4b);for(const s of [-1,1])Q([1.15+s*1.1,-.3,10.6],[1.15+s*1.1,2.6,10.6],[1.15,2.6,11.35],[1.15,-.3,11.35],s>0?roof:0x424247);Q([.05,-.28,10.62],[2.25,-.28,10.62],[1.15,-.28,11.33],[1.15,-.28,11.33],white);
    for(const s of [-1,1])Q([s<0?-5.05:5.4,10.8,8.6],[s<0?-5.05:5.4,15.9,8.6],[.2,15.9,10.7],[.2,10.8,10.7],s>0?0x333338:0x424247);Q([-4.8,15.68,8.64],[5.15,15.68,8.64],[.2,15.68,10.6],[.2,15.68,10.6],brown);
    // The low bay under the cross gable, with its own dark roof.
    {const b=[[5.16,6.7],[6.15,7.25],[6.15,9.35],[5.16,9.9]].map(q=>P(...q));for(let i=0;i<3;i++){wall(b[i],b[i+1],1.9,5,white);const m=(t,o)=>[b[i][0]+(b[i+1][0]-b[i][0])*t+(P(9,0)[0]-P(0,0)[0])*.004*o,b[i][1]+(b[i+1][1]-b[i][1])*t+(P(9,0)[1]-P(0,0)[1])*.004*o];wall(m(.18,1),m(.82,1),2.5,4.6,0x8a8272)}
      Q([5.16,6.5,5.7],[5.16,10.1,5.7],[6.4,9.5,4.98],[6.4,7.1,4.98],0x232326);Q([5.16,6.5,5.7],[6.4,7.1,4.98],[5.16,6.5,4.98],[5.16,6.5,4.98],0x232326);Q([5.16,10.1,5.7],[6.4,9.5,4.98],[5.16,10.1,4.98],[5.16,10.1,4.98],0x232326)}
    B(3.3,5.4,9.3,.78,.82,3.3,0x6a4a42);B(3.3,5.4,12.6,1,1.04,.24,0x7d5a50);
    for(const z of [-2.2,14.2])sign(P(-5,z<0?z-.95:z+1.9),P(1.2,z<0?z-.95:z+1.9),1.12,.5,'HOUSE  MOVING  ·  HOUSTON','#24486a','#c2d0da');
    for(const [x,z,X,Z] of [[-11,-8.3,10,-8.3],[10,-8.3,10,17],[10,17,-11,17],[-11,17,-11,-8.3]]){
      const n=Math.ceil(Math.hypot(X-x,Z-z)/3);
      wall(P(x,z),P(X,Z),.03,2.08,0xffffff,'links',n*2,1.4);
      for(let i=0;i<n;i++)B(x+(X-x)*i/n,z+(Z-z)*i/n,0,.075,.075,2.19,0x848896);
      for(const h of [.09,2.03])wall(P(x,z),P(X,Z),h,h+.048,0x90919a);
    }
    B(-10,-9.1,0,.81,.57,1.33,0x74757c);
    B(-8.2,-9.2,.02,.25,.25,.68,0x345888);B(-8.2,-9.2,.68,.31,.31,.11,white);
    B(-8.2,-9.2,.49,.46,.17,.13,0x5281a7);
    pool(...P(-5,-5),14,true,.58);pool(...P(6,6),11,false,.32);
  }
}
