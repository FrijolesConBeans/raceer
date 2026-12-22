addEventListener('keydown',e=>{
  if(e.code==='KeyM'&&!e.repeat&&!e.target?.closest?.('input,textarea')){
    const el=document.querySelector('.dr-race.free:not(.hide):not([inert]) .route');
    if(el)el.click();
  }
});
export function cityMap(track,map,button){
  const ctx=map.getContext('2d'),{roads,ends,data}=track;
  map.height=272;button.title='Downtown map (M)';button.setAttribute('aria-label',button.title);
  let last=-1,full=false;
  button.onclick=()=>{
    full=!full;last=-1;button.classList.toggle('full',full);button.setAttribute('aria-pressed',String(full));
    map.width=full?1360:500;map.height=full?1360:272;button.blur();
  };
  const marks=[[213,84,'Daikin Park'],[-204,532,'Discovery Green'],[-467,-508,'Market Square'],[-150,-668,"Allen’s Landing"],[505,653,'Shell Energy'],[-22,674,'Convention Center'],[-627,-269,'Chase Tower'],[470,199,'I-69']];
  return car=>{
    const now=performance.now();if(now-last<65&&last>=0)return;last=now;
    const q=car.quat,angle=Math.atan2(2*(q.x*q.z+q.w*q.y),-(1-2*(q.x*q.x+q.y*q.y)));
    const w=map.width/2,h=map.height/2;
    ctx.setTransform(2,0,0,2,0,0);ctx.fillStyle='#0c1424';ctx.fillRect(0,0,w,h);
    const s=full?.376:.54,A=full?0:angle,cos=Math.cos(A),sin=Math.sin(A);
    const pt=([x,z])=>{
      x-=full?15:car.pos.x;z-=full?-5:car.pos.z;
      return [w/2+s*(x*cos+z*sin),h*(full?.5:.67)+s*(z*cos-x*sin)];
    };
    function trace(p){ctx.beginPath();for(const a of p)ctx.lineTo(...pt(a))}
    for(const [list,color] of [[data.parks,'#205146'],[data.water,'#1c4871']]){
      ctx.fillStyle=color;for(const p of list){trace(p);ctx.fill()}
    }
    ctx.lineCap='round';
    for(const [p] of data.freeways){trace(p);ctx.strokeStyle='#616486';ctx.lineWidth=4;ctx.stroke()}
    ctx.beginPath();
    for(const r of roads){ctx.moveTo(...pt(r.a));ctx.lineTo(...pt(r.b))}
    ctx.strokeStyle='#a8bac9';ctx.lineWidth=full?2.2:4;ctx.stroke();
    ctx.fillStyle='#ff762f';for(const e of ends){const [x,y]=pt(e.p);ctx.fillRect(x-3,y-3,6,6)}
    ctx.textAlign='center';ctx.font='bold '+(full?13:10)+'px Arial';
    for(const [a,b,name] of marks){
      const [x,y]=pt([a,b]);ctx.fillStyle='#ffd187';ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.fill();
      ctx.lineWidth=4;ctx.strokeStyle='#0b1221';ctx.strokeText(name,x,y-8);ctx.fillText(name,x,y-8);
    }
    if(full){
      ctx.fillStyle='#e2efff';ctx.textAlign='left';ctx.font='bold 15px Arial';ctx.fillText('DOWNTOWN HOUSTON    /    TX',14,22);
      ctx.font='12px Arial';ctx.fillText('© OpenStreetMap contributors    •    Orange squares mark road closures    •    Flags start races',14,h-9);
      ctx.fillText('↑  N',w-66,21);
    }
    // Race start markers: a chequered flag in an orange disc, with the race name.
    for(const r of track.raceSpots||[]){
      const [x,y]=pt([r.x,r.z]),k=full?9:7;ctx.fillStyle='#ff6a1a';ctx.beginPath();ctx.arc(x,y,k,0,7);ctx.fill();ctx.strokeStyle='#fff3e0';ctx.lineWidth=2;ctx.stroke();
      for(let i=0;i<3;i++)for(let j=0;j<2;j++){ctx.fillStyle=(i+j)%2?'#111':'#fff';ctx.fillRect(x-4.5+i*3,y-3+j*3,3,3)}
      ctx.font='bold '+(full?14:11)+'px Arial';ctx.lineWidth=4;ctx.strokeStyle='#0b1221';ctx.strokeText(r.name,x,y-k-5);ctx.fillStyle='#ffb27a';ctx.fillText(r.name,x,y-k-5);
    }
    ctx.save();ctx.translate(...pt([car.pos.x,car.pos.z]));ctx.rotate(full?angle:0);
    ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(8,8);ctx.lineTo(0,5);ctx.lineTo(-8,8);ctx.closePath();
    ctx.strokeStyle='#09121c';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#44ffda';ctx.fill();ctx.restore();
  };
}

