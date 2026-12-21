// Actual Blender cockpit exported at metre scale, just like the 350Z cabin.
// Blender +Y faces forward. Its glTF -Z is rotated into the game's +Z.
import * as T from 'three';
export const C5_EYE = [.349,.982,-.587];
export const C5_SIDE = [.748,1.061,-.710];
const RAD=Math.PI/180;
export function buildC5Cabin(source,envMap) {
  const group=new T.Group(),steeringWheel=new T.Group();
  group.visible=false;
  const shell=source.clone(true);
  shell.rotation.y=Math.PI;group.add(shell);
  const part=name=>{
    const mesh=shell.getObjectByName(name);
    if(!mesh)throw new Error('C5 assembly missing '+name);
    return mesh;
  };
  const dials=['Tach','Speed','Oil','Temp','Volt','Fuel'].map(part);
  const wheel=part('Steering');
  const mats=new Map();
  shell.traverse(obj=>{
    if(!obj.isMesh)return;
    const original=obj.material;
    if(!mats.has(original)){
      const m=original.clone();
      m.envMap=envMap;
      m.envMapIntensity=(/acrylic|ABS|dial|key|fluorescent/i.test(m.name)?.085:.39)*1.4;
      // Every face points at the driver, so back faces are never seen: FrontSide halves the fill cost.
      m.side=T.FrontSide;
      // Warm self-light stands in for cabin point lights, which would shade every material in the city.
      if(m.emissive)m.emissive.add(m.color.clone().multiply(new T.Color(1,.93,.87)).multiplyScalar(/carpet|Red leather/i.test(m.name)?.1:.28));
      // Very fine scattering on the hides. No external texture or UV seam needed.
      if(/leather|Padded horn|Carbon dash|carpet/i.test(m.name)){
        m.onBeforeCompile=shader=>{
          shader.vertexShader='varying vec3 c5Local;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nc5Local=position;');
          shader.fragmentShader='varying vec3 c5Local;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            vec3 grain=fract(floor(c5Local*1120.)*vec3(.1031,.11369,.13787));
            grain+=dot(grain,grain.yzx+19.19);
            float pores=fract((grain.x+grain.y)*grain.z)-.5;
            diffuseColor.rgb *= 1.+.17*pores;
          `);
        };
      }
      mats.set(original,m);
    }
    obj.material=mats.get(original);
    obj.castShadow=false;obj.receiveShadow=false;
  });
  function readout(x,y,z,w,h,px){
    const cv=document.createElement('canvas');cv.width=px;cv.height=88;
    const ctx=cv.getContext('2d'),map=new T.CanvasTexture(cv);
    map.colorSpace=T.SRGBColorSpace;map.userData.c5Dial=true;map.anisotropy=4;
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}));
    part('Instruments').add(plane);plane.position.set(x,y,z);
    let before;
    return (text,color='#a2f1d2')=>{
      if(before===text+color)return;
      before=text+color;
      ctx.fillStyle='#071511';ctx.fillRect(0,0,px,88);
      ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold 64px monospace';ctx.fillText(text,px/2,47,px-14);map.needsUpdate=true;
    };
  }
  const gear=readout(-.074,.006,.0135,.049,.013,320);
  const mph=readout(.074,.006,.0135,.049,.013,320);
  const dic=readout(0,-.058,.0189,.2,.023,756);
  // Set absolute angles each frame to avoid cumulative drift on resuming.
  const point=(i,f)=>{dials[i].rotation.z=(.5-T.MathUtils.clamp(f,0,1))*(i<2?251:149)*RAD;};
  function update(dt,car,info={}){
    if(!group.visible)return;
    const speed=Math.abs(car.speedKmh)*.621371;
    const g=car.gear<0?'R':car.gear===0?'N':'D '+car.gear;
    const distance=(info.dist||0)/1609.344;
    wheel.rotation.z=-steeringWheel.rotation.z;
    point(0,car.rpm/7000);point(1,speed/200);
    point(2,(22+.006*car.rpm)/80);
    point(3,.403+.000004*car.rpm);point(4,.58+.006*Math.sin((info.time||0)*2));point(5,.88);
    gear(g);mph(Math.round(speed)+' MPH');
    dic(info.handbrake?'PARKING BRAKE':g+'   '+distance.toFixed(2)+' MI',info.handbrake?'#ff8b65':'#97e5ce');
  }
  return {group,steeringWheel,update};
}

