// Hand-built architectural details in the local street axes. Dimensions are approximate.
export function landmarks({box,wall,quad,strip,sign,glow,pool,fill}){
  const angle=.601,ux=Math.cos(angle),uz=Math.sin(angle);
  const local=(x,z)=>(u,v)=>[x+ux*u+uz*v,z+uz*u-ux*v];
  const P=local(12.28,128.61);
  // Ballpark roof. Three sliding steel sections, upper rails and illuminated ribs.
  // Roof starts behind Union Station (its front building reaches u=47.9) instead of covering it.
  const rise=u=>38+15*Math.sin(Math.PI*(u-48)/209);
  for(let j=0;j<3;j++){
    const v=31+j*80,lift=j===1?3:0;
    for(let i=0;i<26;i++){
      const a=48+209*i/26,b=48+209*(i+1)/26;
      const at=(u,v,h=0)=>[P(u,v)[0],rise(u)+h+lift,P(u,v)[1]];
      quad('solid',at(a,v),at(b,v),at(b,v+80),at(a,v+80),i%2?0x68758a:0x566675);
      for(const d of [v,v+79]){
        quad('solid',at(a,d,-2),at(b,d,-2),at(b,d,1),at(a,d,1),0x374655);
        quad('solid',at(a,d,1),at(b,d,1),at(b,d,1.5),at(a,d,1.5),0xcde7ed);
      }
      for(const d of [31])if(j===0){
        quad('solid',at(a,d,-1),at(b,d,-1),[P(b,d)[0],24,P(b,d)[1]],[P(a,d)[0],24,P(a,d)[1]],0x28435a);
        wall(P(a,d),P(a+.75,d),24,rise(a),0x859296);
      }
    }
    for(const u of [48,257])wall(P(u,v),P(u,v+80),24,38,0x93a4ac,'glass',1.3,.38);
  }
  // The Congress Street end: a white steel arch over a dark opening, green lattice legs at both sides.
  {
    const N=272,low=u=>rise(u)-8-4*Math.sin(Math.PI*(u-48)/209),mid=u=>(rise(u)+low(u))/2,STEEL=0x4f7278,WHITE=0xdde2e4,F=(u,y,v=N)=>[P(u,v)[0],y,P(u,v)[1]];
    const bar=(u,y,U,Y,w=.5,c=STEEL)=>{const l=Math.hypot(U-u,Y-y),nx=-(Y-y)/l*w/2,ny=(U-u)/l*w/2;for(const v of [N+.5])quad('solid',F(u+nx,y+ny,v),F(U+nx,Y+ny,v),F(U-nx,Y-ny,v),F(u-nx,y-ny,v),c)};
    for(let i=0;i<24;i++){
      const a=48+209*i/24,b=48+209*(i+1)/24,m=(a+b)/2;
      quad('solid',F(a,low(a)),F(b,low(b)),F(b,rise(b)),F(a,rise(a)),i%2?WHITE:0xd4dadd);
      quad('solid',F(a,low(a)),F(b,low(b)),F(b,low(b),N-14),F(a,low(a),N-14),0x3c4448);
      quad('solid',F(a,20,N-14),F(b,20,N-14),F(b,low(b),N-14),F(a,low(a),N-14),i%2?0x565e64:0x61696f);
      bar(a,low(a),a,rise(a),.6);
      for(const [f,g] of [[low,mid],[mid,rise]]){bar(a,f(a),m,g(m),.4);bar(m,g(m),b,f(b),.4)}
      for(const [f,w] of [[low,.95],[mid,.45],[rise,.95]])bar(a,f(a),b,f(b),w,0x688a8e);
      if(i%3===1)glow(...P(m,N+1),low(m)-.5,0xe8f4ff,6);
    }
    for(const [u,k] of [[48,-1],[257,1]]){
      for(const o of [0,k*5])for(const v of [N-1,N-9])box(...P(u+o,v),0,.9,.9,36-Math.abs(o)*.6,STEEL,angle);
      for(let y=2;y<30;y+=6)for(const [a,b] of [[u,u+k*5],[u+k*5,u]])bar(a,y,b,y+6,.45);
    }
    sign(P(130,N+1),P(175,N+1),rise(152)-8.6,5,'DAIKIN PARK','#cdd3d6','#1d5fae');
  }
  for(let u=55;u<255;u+=11){
    box(...P(u,30),24,.77,1,rise(u)-24,0x6c8a99,angle);
    if(u%2===0)glow(...P(u,29),27,0xfec775,5);
  }
  for(let u=42;u<240;u+=10.5){
    const v=14.8;
    box(...P(u,v),0,1.25,2.4,26,0xa45f43,angle);
    box(...P(u,v),24,1.75,3,1.2,0xffd893,angle);
    box(...P(u,v-1.3),6,.55,.44,1.5,0xffdfa2,angle);
    glow(...P(u,v-1.68),7,0xffb74a,6);
    pool(...P(u,v-2),14,true);
    wall(P(u+.68,v),P(u+9.8,v),.1,15,0x192e38);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
      const arc=(t,r)=>[P(u+5.25+r*Math.cos(t),v-.22)[0],11+r*Math.sin(t),P(u+5.25+r*Math.cos(t),v-.22)[1]];
      quad('solid',arc(a,4.5),arc(b,4.5),arc(b,5.1),arc(a,5.1),0xe9bc8d);
    }
    for(let k=1;k<5;k++)box(...P(u+2*k,v-.21),0,.13,.23,11,0x607e80,angle);
    box(...P(u+5,v-1),4,9.6,3,.35,0x244954,angle);
  }
  for(const u of [90,186]){
    sign(P(u-22,12.8),P(u+22,12.8),16.2,6.7,'DAIKIN PARK','#093d65','#e0f8ff');
    sign(P(u-12,12.5),P(u+12,12.5),4.6,2.72,'HOUSTON  ASTROS','#182c45','#ffa143');
  }
  sign(P(94,29.2),P(192,29.2),31,14,'DAIKIN PARK','#102f4a','#95edff');
  // Chamfered marquee at the Texas / Crawford entrance.
  const GA=P(14,33),GB=P(35,12);
  wall(GA,GB,0,19,0x97624d,'brick',.5,.30);
  wall(P(13.8,32.8),P(34.8,11.8),.05,5.9,0xbbc3d4,'shop',.54,.0625);
  sign(P(12.8,31.8),P(33.8,10.8),8.8,5.3,'DAIKIN PARK','#073960','#bfefff');
  sign(P(16,27.7),P(29.7,14),6.1,2.0,'HOUSTON  ASTROS','#122c45','#ffae47');
  for(const h of [5.6,8.4,14.55,18.9]){
    strip(GA,GB,4.4,h,0x25464c,0,'solid');
    wall(P(12.42,31.42),P(33.42,10.42),h-.2,h+.14,0xffce8b);
  }
  for(let i=0;i<=10;i++){
    const a=12.37+i*2.1,b=31.37-i*2.1;
    box(...P(a,b),14.54,.22,.22,.21,0xfff4be);
    glow(...P(a,b),14.65,0xffbf64,3.7);
    if(i%2===0)box(...P(a+.55,b+.55),0,.57,.57,5.6,0xbf7849,angle);
  }
  pool(...P(15,15),24,true);
  // Original Union Station along Crawford.
  sign(P(13.0,69),P(13.0,21),20,5,'UNION   STATION','#703b32','#ffe1ad');
  for(let v=15;v<=85;v+=7)box(...P(14,v),.1,1.64,1.23,18,0xcca67d,angle);
  sign(P(12.9,82),P(12.9,44),7,4.8,'DAIKIN PARK','#103c5d','#dcfaff');
  box(...P(13,50),6.5,6,74,.5,0x334c57,angle);
  for(const v of [32,51,73])pool(...P(9,v),18,true);
  // George R. Brown. Blue glass behind a white frame, paired stacks and portholes.
  const B=local(42.57,415.06);
  for(let i=0;i<16;i++){
    const v=-i*29.1;
    box(...B(-1,v-14.5),0,1.1,1.45,29.8,0xe2e3f2,angle);
    for(const h of [6,17,26.5]){
      box(...B(-1.4,v-14.55),h,1.3,29.2,1.35,0xbbc8d8,angle);
      box(...B(-2.1,v-14.55),h,.24,29.2,.19,0x23b6ff,angle);
    }
    if(i%3===1){
      for(const j of [0,1]){
        const cv=v-9-j*11;
        for(let k=0;k<18;k++){
          const a=k*Math.PI/9,b=(k+1)*Math.PI/9;
          const point=t=>B(11+4*Math.sin(t),cv+4*Math.cos(t));
          wall(point(a),point(b),28,47,k%3===0?0xe83338:0xb82230);
          wall(point(a),point(b),46,47,0xfe5b4b);
        }
        glow(...B(7,cv),45,0xff3434,7);
      }
    }
    pool(...B(-7,v-12),28,false,.92);
  }
  for(const v of [-50,-190,-334])sign(B(-2.5,v-92),B(-2.5,v),19,6.5,'GEORGE R. BROWN   CONVENTION CENTER','#213559','#e8fcff');
  for(const v of [-61,-120,-236,-360]){
    box(...B(-5,v),5.8,10,35,.48,0x39a7d2,angle);
    for(const d of [-14,0,14])box(...B(-9,v+d),0,.57,.57,5.8,0xe7edff);
  }
  const shell=local(502,656);
  for(let i=0;i<72;i++){
    const a=i*Math.PI/36,b=(i+1)*Math.PI/36,Q=(t,f)=>shell(83*f*Math.cos(t),116*f*Math.sin(t));
    const at=(t,f,h)=>[Q(t,f)[0],h,Q(t,f)[1]];
    quad('solid',at(a,.9,4),at(b,.9,4),at(b,1,22),at(a,1,22),i%2?0xff671e:0x93341b);
    wall(Q(a,1),Q(b,1),22,22.62,0xffb363);
    if(i%4===0)glow(...Q(a,1),22,0xff7726,6);
  }
  sign(shell(-85,32),shell(-85,-32),12,6,'SHELL ENERGY STADIUM','#d95315');
  // Open bowl: striped pitch, stepped stands up to the rim, a canopy over the seats and floodlights.
  const ring=(f,h)=>t=>[shell(83*f*Math.cos(t),116*f*Math.sin(t))[0],h,shell(83*f*Math.cos(t),116*f*Math.sin(t))[1]];
  fill([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23].map(i=>shell(83*.66*Math.cos(i*Math.PI/12),116*.66*Math.sin(i*Math.PI/12))),.8,0x1d4a2c,'solid');
  for(let k=0;k<10;k++)fill([shell(-34,-52.5+k*10.5),shell(34,-52.5+k*10.5),shell(34,-42+k*10.5),shell(-34,-42+k*10.5)],.9,k%2?0x2f7a3d:0x286b35,'solid');
  for(let i=0;i<72;i++){
    const a=i*Math.PI/36,b=(i+1)*Math.PI/36;
    for(let r=0;r<6;r++){
      const f0=.66+r*.04,f1=f0+.04,h0=1+r*3,h1=h0+3,lo=ring(f0,h0),hi=ring(f1,h1);
      quad('solid',lo(a),lo(b),hi(b),hi(a),i%9===0?0x8a8d99:r%2?0x3b2a31:0x4a3037);
    }
    const c0=ring(.86,25),c1=ring(1.02,23.2);
    quad('solid',c0(a),c0(b),c1(b),c1(a),0x2c2d36);
    if(i%6===0){const p=ring(.95,25.4)(a);glow(p[0],p[2],p[1],0xfff3dc,7)}
  }
  // Discovery Green gateway and park lights beside Kinder Lake.
  const D=local(-191,421);
  // Gate sign inside the park, parallel to McKinney St and clear of the sidewalk (it used to cross the corner).
  sign([-204.2,431.8],[-224.2,433.2],1.2,3.3,'discovery green','#146849');
  for(const [x,z] of [[-205,431.9],[-223.4,433.1]])box(x,z,0,.3,.3,1.2,0x40534c);
  for(let i=0;i<13;i++){
    const p=D(13+i*5.6,-8-6*Math.sin(.3*i));
    box(...p,0,.34,.34,4,0x567381);
    box(...p,4,.52,.52,.55,0xbbffff);
    glow(...p,4,0x64ffdd,4);pool(...p,10,false);
  }
  // Chase Tower stepped crown and antenna.
  const C=local(-626,-265);
  box(...C(0,0),304,30,36,3,0x566276,angle);
  for(let i=-1;i<=1;i++){
    box(...C(i*8,2),307,.64,.64,13,0x99a7c1);glow(...C(i*8,2),320,0xff4745,9);
  }
}


// Lit crowns on the tall towers.
export function crown(pts,h,name,{wall,box,glow}){
  const chase=name==='JPMorgan Chase Tower',red=name==='811 Main',blue=name==='1 Houston Center';
  const tint=chase?0xf8fbff:red?0xff3024:blue?0x8edbff:0xffdeb0;
  const band=chase?3.4:red||blue?2.4:.62;
  const center=pts.reduce(([x,z],[u,v])=>[x+u/pts.length,z+v/pts.length],[0,0]);
  const outset=([x,z])=>[x+.008*(x-center[0]),z+.008*(z-center[1])];
  for(let i=0;i<pts.length;i++){
    const a=pts[i],b=pts[(i+1)%pts.length];
    wall(a,b,h+.52,h+.52+band,tint);
    if(chase||red||blue)glow(...a,h+1,tint,5);
    if(red)wall(outset(a),outset(b),h-29,h-17,0x215bec);
    if(name==='Market Square Tower'&&i%2===0)box(...a,17,.8,.8,h-16,0xffd6a2);
  }
  // A smaller illuminated setback rises behind the red parapet.
  if(red){
    box(...center,h,19,14,5,0x30313b,.601);
    box(...center,h+5,.42,.42,5,0x88838a);glow(...center,h+10,0xff3935,7);
  }
}
