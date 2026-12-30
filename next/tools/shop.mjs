// node next/tools/shop.mjs [car=gt] [laptop|phone|upright] ["Hood color,Engine"] [steps to the right=2]
// Pictures of the shop's close-ups, one for each thing you can change, in next/tools/out/shop-*. Same setup as drive.mjs.
import { openGame } from './page.mjs';
const car=process.argv[2]||'gt', size=process.argv[3]||'laptop', want=(process.argv[4]||'').split(',').filter(Boolean);
const S={laptop:{width:1363,height:617},phone:{width:750,height:343,phone:true},upright:{width:390,height:844,phone:true}}[size];
const g=await openGame('/roam/',{...S,storage:{'dusk.save':{v:1,settings:{houstonTour:true,traffic:'off'},best:{},streets:{},drifts:{}},'dusk.street':{v:1,money:900000,rep:17800,car,cars:{[car]:{paid:0,looks:{spoiler:'street',splitter:'street',skirts:'street'},parts:{turbo:{fitted:1,owned:{1:0}}}}},events:{}}}}),{page}=g;
const click=t=>page.evaluate(t=>{const b=[...document.querySelectorAll('#menu .rows button')].find(b=>b.querySelector('span')?.textContent===t); if(!b)throw new Error('no '+t+' in '+document.querySelector('#menu').innerText); b.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));},t);
const rows=()=>page.evaluate(()=>[...document.querySelectorAll('#menu .rows button')].map(b=>b.querySelector('span').textContent));
const settle=()=>page.waitForTimeout(2200);
let n=0; const shot=async name=>{ if(want.length&&!want.some(w=>name.startsWith(w)))return; await settle(); console.log(name, await page.evaluate(()=>[document.querySelectorAll('#room canvas').length,document.querySelector('#room canvas')?.style.opacity].join())); await g.shot(`shop-${size}-${car}-${String(n++).padStart(2,'0')}-${name.replace(/\W+/g,'_')}`); };
await page.emulateMedia({reducedMotion:'reduce'}); await page.reload(); await page.waitForSelector('.rows button'); await page.waitForTimeout(800); await click('Career'); await page.waitForTimeout(2500);
for (const [room,groups] of [['Garage',['Paint and panels','Lights and glass','Wheels and smoke']],['Parts shop',['Ride height and aero','Wheels and stance','Body kit']]]) { await click(room); await page.waitForTimeout(600);
  if(room==='Parts shop') for (const p of ['Engine','Turbo','Supercharger','Camshaft','Gearbox','Brakes','Suspension grade','Weight','Nitrous']) { if(want.length&&!want.includes(p))continue; await click(p); await shot(p); await click('Back'); await page.waitForTimeout(100); }
  for (const s of groups) { await click(s); for (const r of (await rows()).slice(0,-1)) { if(want.length&&!want.includes(r))continue; await click(r); for(let i=0;i<+(process.argv[5]||2);i++) await page.keyboard.press('ArrowRight'); await shot(r); await click('Back'); await page.waitForTimeout(100);} await click('Back'); }
  await click('Back'); await page.waitForTimeout(300); }
console.log(g.errors.slice(0,4)); await g.close();
