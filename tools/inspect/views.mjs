// Usage: node tools/inspect/views.mjs [course] [metres] [driver|chase|top]
// Uses the repository's inspector on a temporary loopback origin, no game login.
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const three=resolve(dirname(createRequire(import.meta.url).resolve('three')),'three.module.js');
const out=resolve(root,'tools/inspect/out/views');
const cases={hsprint:300,hmarket:300,hcircuit:300,hdallas:300,heado:300,momiji:1054,rally:800,akagi:340,akagi2:340,houston:null};
const [course,metres,view]=process.argv.slice(2);
const cameras=view?[view]:['driver','top'];
if((course&&!Object.hasOwn(cases,course))||(metres&&!Number.isFinite(+metres))||
   cameras.some(v=>!['driver','top','chase'].includes(v)))throw Error('Expected course, metres, camera');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:1100,height:680}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    const html=url.pathname==='/inspect.html';
    const module=url.href==='https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
    if(!module&&(url.origin!=='http://127.0.0.1'||(!html&&!/^\/js\/[\w-]+\.js$/.test(url.pathname))))return route.abort();
    const file=module?three:resolve(root,url.pathname.slice(1));
    await route.fulfill({body:await readFile(file),contentType:html?'text/html':'text/javascript'});
  });
  for(const key of course?[course]:Object.keys(cases)){
    const s=metres??cases[key],query=new URLSearchParams({course:key,camera:cameras[0]});
    if(s!=null)query.set('s',s);
    await page.goto('http://127.0.0.1/inspect.html?'+query);
    await page.waitForFunction(()=>window.trackInspector,null,{timeout:60000});
    const result=await page.evaluate(()=>window.trackInspector.report);
    const views=[];
    for(const camera of cameras){
      const state=await page.evaluate(mode=>{
        document.querySelector('#camera').value=mode;
        document.querySelector('#lines').checked=mode==='top';
        return window.trackInspector.render();
      },camera);
      const file=key+'-'+Math.round(state.s)+'-'+camera+'.jpg';
      await page.screenshot({path:resolve(out,file),quality:90});
      views.push({file,link:state.url.replace('http://127.0.0.1','')});
    }
    const record={course:key,...result,views,errors:errors.splice(0)};
    console.log(JSON.stringify(record));
    await writeFile(resolve(out,key+'.json'),JSON.stringify(record,null,2));
    if(result.issues.length||record.errors.length)process.exitCode=1;
  }
}finally{await browser.close()}
