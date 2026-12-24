// Local metres relative to the two Commerce Street intersections.
// In each frame x runs to the viewer's right and z goes into the building.
function frame(x,z,a) {
  const c=Math.cos(a),s=Math.sin(a);
  const at=(u,v)=>[x+c*u+s*v,z+s*u-c*v];
  const local=(X,Z)=>[(X-x)*c+(Z-z)*s,(X-x)*s-(Z-z)*c];
  return {at,local,a};
}
const block=(x,z,u,v,a)=>frame(...frame(x,z,.601).at(u,-v),a);
export const gus=block(301.7,-293.09,42.55,12.7,.601+Math.PI);
export const cohn=block(549.08,-121.38,20.3,23.2,.601+Math.PI/2+.34);
export const places=[[...gus.at(5,0),'Gus the Barber'],[...cohn.at(0,4),'Cohn House']];
const rect=({at},x,z,w,d)=>[at(x,z),at(x+w,z),at(x+w,z+d),at(x,z+d)];
// The game normally extrudes an entire surveyed footprint, including roofs
// over open parking. Trim those volumes for both rendering and collision.
export function commerceData(source){
  const buildings=source.buildings.filter(([p])=>!p.some(([x,z])=>
    (x===321.27&&z===-218.53)||(x===304.43&&z===-275.65)||(x===556.22&&z===-96.03)));
  buildings.push([rect(gus,0,0,30.4,46),13,'custom','Eller Wagon Works'],
    [rect(gus,-15.75,8.2,15.75,29),10,'custom','Covered parking rear wall'],
    [rect(cohn,-8,-5,16,21),11,'custom','Cohn House']);
  return {...source,buildings};
}
export const solids=[
  rect(gus,.05,-2.9,30.35,2.9),
  rect(gus,-10.6,.35,1.85,4.18),rect(gus,-15,4,2.05,2.8),
  ...[-15.5,-10.3,-5.1,-.16].map(x=>rect(gus,x-.16,-2.15,.32,.36)),
  ...[-10.96,-4.88].map(x=>rect(gus,x-.15,-4.1,.3,.3))
];
export function driveway(x,z){
  if(Math.abs(x-places[0][0])>32)return false;
  const [u,v]=gus.local(x,z);
  return u>=-15.8&&u<=.05&&v>=-8&&v<=8.2;
}
export function clearFrontage(x,z){
  const [u,v]=gus.local(x,z),[i,j]=cohn.local(x,z);
  return (u>-17&&u<31&&v>-9&&v<6)||(i>-13&&i<12&&j>-12&&j<17);
}
