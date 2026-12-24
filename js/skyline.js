// Night offices: lit floors share a colour temperature, with dark banks of
// windows and irregular blinds. Independent seed leaves street trees unchanged.
export function nightOffices(canvas){
  const g=canvas(1024,1024);
  let seed=328;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  g.fillStyle='#101521';g.fillRect(0,0,1024,1024);
  for(let y=0;y<1024;y+=64){
    const dark=rand()<.24,cool=rand()<.18;
    let lit=false;
    for(let x=0;x<1024;x+=32){
      if(rand()<.37)lit=rand()>(dark?.86:.38);
      const on=lit&&rand()>.13;
      const tint=cool?['#d1e3eb','#a5c3d1']:['#fff4d4','#f7dfa7','#ffecc6','#f7f0de'];
      const a=g.createLinearGradient(x,y,x,y+56);
      a.addColorStop(0,on?'#fffff4':'#263041');
      a.addColorStop(.18,on?tint[Math.floor(rand()*tint.length)]:'#171f2b');
      a.addColorStop(1,on?'#886752':'#0f1520');
      g.fillStyle=a;g.fillRect(x+1,y+2,29,54);
      if(on){
        g.fillStyle='#22213189';g.fillRect(x+1,y+2,29,rand()*35);
        g.fillStyle='#221c23b5';g.fillRect(x+rand()*16,y+38,15,18);
        g.fillStyle='#fffbe7';g.fillRect(x+4,y+7,19,2);
      }
    }
  }
  return g;
}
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
