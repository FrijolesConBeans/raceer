// C5 driver station. Local +X points left, +Z points down the road.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const C5_EYE = [.36,1.047,-.405];

export function buildC5Cabin(){
  const group=new T.Group(), steeringWheel=new T.Group();
  group.visible=false;
  const leather=0x23202a, trim=0x454351, rubber=0x101019, steel=0x85858d;
  const materials=new Map();
  function mat(color){
    if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.77,metalness:color===steel ? .58 : .04}));
    return materials.get(color);
  }
  function add(geo,m,x,y,z,parent=group){
    const obj=new T.Mesh(geo,typeof m==='number'?mat(m):m);
    obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  function box(x,y,z,w,h,d,c,r=.006,parent=group){
    return add(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z,parent);
  }
  function ring(x,y,z,r,t,c,parent=group){
    return add(new T.TorusGeometry(r,t,12,64),c,x,y,z,parent);
  }
  function surface(w,h,draw){
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    draw(cv.getContext('2d'),w,h);
    const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.userData.c5Dial=true;
    return new T.MeshBasicMaterial({map});
  }
  function panel(m,x,y,z,w,h,parent=group){
    const o=add(new T.PlaneGeometry(w,h),m,x,y,z,parent);o.rotation.y=Math.PI;return o;
  }
  function dialFace(label,max,steps,minor,big){
    return surface(big?512:256,big?512:256,(p,w)=>{
      p.scale(w/512,w/512);p.translate(256,256);
      const b=p.createRadialGradient(0,12,5,0,0,255);
      b.addColorStop(0,'#20232c');b.addColorStop(.82,'#090b12');b.addColorStop(1,'#363640');
      p.fillStyle=b;p.fillRect(-256,-256,512,512);
      p.textAlign='center';p.textBaseline='middle';
      for(let i=0;i<=steps*minor;i++){
        const f=i/(steps*minor),a=(big?-.74+1.48*f:-.36+.72*f)*Math.PI;
        const x=Math.sin(a),y=-Math.cos(a),major=i%minor===0;
        p.strokeStyle=p.fillStyle=label==='RPM × 1000'&&f>=.87?'#ff493c':'#fff5dd';
        p.beginPath();p.moveTo(228*x,228*y);p.lineTo((major?191:211)*x,(major?191:211)*y);
        p.lineWidth=major?7:3;p.stroke();
        if(major){
          p.font='italic 700 '+(big?38:49)+'px Arial';
          p.fillText(max===1?['E','½','F'][i/minor]:Math.round(f*max),157*x,157*y);
        }
      }
      p.fillStyle='#d7dee7';p.font='bold '+(big?24:48)+'px Arial';p.fillText(label,0,big?100:98);
      if(big){p.fillStyle='#ff592f';p.fillRect(-44,130,88,4)}
    });
  }
  const needleMat=new T.MeshBasicMaterial({color:0xff492e});
  function dial(x,y,r,label,max,steps,minor=4){
    const big=r>.06,z=.212;
    ring(x,y,z,r+.003,.005,trim);
    const face=add(new T.CircleGeometry(r,72),dialFace(label,max,steps,minor,big),x,y,z);
    face.rotation.y=Math.PI;
    const pivot=new T.Group();pivot.position.set(x,y,z-.004);group.add(pivot);
    box(0,r*.36,0,.0035,r*1.06,.002,needleMat,0,pivot);
    add(new T.CircleGeometry(r*.115,20),mat(trim),0,0,-.002,pivot).rotation.y=Math.PI;
    return v=>pivot.rotation.z=(Math.min(1,Math.max(0,v/max))-.5)*Math.PI*(big?1.48:.72);
  }
  // Wraparound dash, instrument binnacle and windshield posts
  box(0,.54,.535,1.81,.445,.54,leather,.085);
  box(.36,.709,.36,.717,.345,.252,leather,.071);
  box(.36,.731,.251,.697,.277,.069,rubber,.032);
  box(.36,.882,.325,.594,.024,.21,leather,.021);
  box(-.45,.733,.24,.68,.024,.046,trim);
  box(-.46,.62,.234,.56,.158,.023,rubber,.01);
  box(-.46,.615,.223,.548,.142,.022,leather);
  for(const s of [-1,1]){
    const a=box(s*.728,.992,.27,.076,.107,1.02,leather,.03);a.rotation.x=.48;a.rotation.y=s*.16;
    box(s*.824,.536,-.14,.124,.39,1.37,leather,.045);
    box(s*.777,.664,-.11,.053,.031,.86,trim);
    box(s*.77,.738,-.125,.064,.042,1.19,rubber);
  }
  box(0,1.229,-.43,1.64,.072,.46,rubber,.032);
  const tach=dial(.46,.762,.091,'RPM × 1000',7,7,5);
  const mph=dial(.26,.762,.091,'MPH',200,10);
  const oil=dial(.634,.791,.044,'PSI',80,2);
  const temp=dial(.656,.697,.038,'°F',260,2);
  const volt=dial(.086,.791,.044,'VOLTS',18,2);
  const fuel=dial(.064,.697,.038,'FUEL',1,2);
  const dic=surface(512,72,()=>{});
  dic.map.generateMipmaps=false;dic.map.minFilter=T.LinearFilter;
  panel(dic,.36,.651,.208,.238,.034);
  const display=dic.map.image.getContext('2d');
  // Center stack angled toward the driver
  const stack=new T.Group();stack.position.set(-.084,.605,.193);stack.rotation.y=-.24;group.add(stack);
  box(0,0,0,.271,.419,.134,trim,.034,stack);
  box(0,.01,-.062,.246,.38,.026,rubber,.012,stack);
  for(const side of [-1,1]){
    for(let i=0;i<6;i++)box(side*.058,.115+i*.011,-.082,.101,.004,.015,trim,0,stack);
    for(const y of [.026,-.104]){
      ring(side*.089,y,-.086,.022,.004,steel,stack);
      add(new T.CylinderGeometry(.02,.02,.028,24),leather,side*.089,y,-.086,stack).rotation.x=Math.PI/2;
    }
  }
  const stereo=surface(384,112,(p,w,h)=>{
    p.fillStyle='#071516';p.fillRect(0,0,w,h);p.fillStyle='#8affa8';p.font='bold 58px monospace';
    p.fillText('FM  98.7',45,76);
  });
  panel(stereo,0,.034,-.08,.12,.035,stack);
  for(let i=0;i<6;i++)box((i-2.5)*.034,-.025,-.08,.029,.018,.014,trim,.003,stack);
  for(let i=0;i<4;i++)box(0,.078-i*.031,-.082,.086,.005,.008,i===0?leather:rubber,0,stack);
  // Four-spoke leather wheel with a recessed hub
  const column=new T.Group();column.position.set(.36,.714,.052);column.rotation.x=.21;group.add(column);column.add(steeringWheel);
  ring(0,0,0,.211,.0165,rubber,steeringWheel);
  for(const side of [-1,1]){
    for(const low of [false,true]){
      const spoke=box(side*(low?.104:.14),low?-.119:-.032,0,.149,.039,.027,leather,.012,steeringWheel);
      spoke.rotation.z=side*(low?-.86:.13);
    }
    box(side*.181,.003,-.01,.034,.068,.023,leather,.011,steeringWheel);
    box(.36+side*.169,.684,.155,.128,.014,.017,rubber);
  }
  box(0,-.045,-.015,.224,.102,.061,leather,.03,steeringWheel);
  const logo=surface(512,90,(p,w,h)=>{
    p.fillStyle='#26232d';p.fillRect(0,0,w,h);p.fillStyle='#c3bfc3';p.font='italic bold 54px Arial';p.textAlign='center';p.fillText('C O R V E T T E',256,64);
  });
  panel(logo,0,-.017,-.047,.134,.024,steeringWheel);
  const fill=new T.PointLight(0xffdecf,.51,1.7);fill.position.set(.28,1,-.18);group.add(fill);
  let previous='';
  function update(dt,car,info={}){
    const speed=Math.abs(car.speedKmh);
    tach(car.rpm/1000);mph(speed*.621371);
    oil(24+car.rpm*.006);temp(187+car.rpm*.001);volt(13.8);fuel(.88);
    const msg=(car.gear<0?'R':car.gear)+'   '+Math.round(speed)+' KM/H   '+((info.dist||0)/1000).toFixed(2)+' KM';
    if(msg!==previous){
      display.fillStyle='#061713';display.fillRect(0,0,512,72);
      display.fillStyle='#91ffd8';display.textAlign='center';display.font='bold 39px monospace';
      display.fillText(msg,256,51);dic.map.needsUpdate=true;previous=msg;
    }
  }
  return {group,steeringWheel,update};
}
