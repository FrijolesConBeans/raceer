// Build the actual Three.js meshes without a GPU. Canvas painting is skipped.
// Run with Node 24 and three@0.170.0. See README.md for the browser checks.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createHouston } from '../../js/houston.js';
import { createCityRace, buildRaceDecor, RACES } from '../../js/race.js';
import { createTrack } from '../../js/track.js';
import { createCircuit } from '../../js/circuit.js';
import { checkBarriers, checkGround } from '../../js/inspect-checks.js';

const threeURL=process.env.THREE_FILE?pathToFileURL(process.env.THREE_FILE).href:import.meta.resolve('three');
registerHooks({resolve(id,ctx,next){
  return id==='three'?{url:threeURL,shortCircuit:true}:next(id,ctx);
}});
const T=await import('three');
const {buildWorld}=await import('../../js/world.js'),{buildPark}=await import('../../js/park.js'),{buildAkagiRain}=await import('../../js/akagi-rain.js');
const paint=new Proxy({},{get:()=>()=>paint});
globalThis.document={createElement:()=>({getContext:()=>paint})};
const renderer={shadowMap:{},capabilities:{getMaxAnisotropy:()=>1}};
const base=createHouston();
// Barrier sites per race, so losing a barrier can't make the scan pass with fewer checks.
const EXPECTED={hsprint:43,hmarket:43,hcircuit:52,hdallas:31,heado:34};
for(const course of [...Object.keys(RACES).map(k=>'h'+k),'momiji','rally','akagi','akagi2']){
  let result;
  if(course.startsWith('h')){
    const t=createCityRace(base,course.slice(1));
    result=checkBarriers(t,buildRaceDecor(T,t).group);
    // Losing a barrier must not make the scan pass with fewer checks.
    const expected=EXPECTED[course];
    if(expected!=null&&(result.sites!==expected||result.boards!==expected*3))
      result.issues.push({reason:'Unexpected barrier count',expected});
  }else{
    const park=course.startsWith('akagi'),t=park?createCircuit():createTrack(course),scene=new T.Scene();
    (course==='akagi2'?buildAkagiRain:park?buildPark:buildWorld)(scene,renderer,t);
    result=checkGround(t,scene);
  }
  console.log(JSON.stringify({course,...result}));
  if(result.issues.length)process.exitCode=1;
}
