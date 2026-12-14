// Required release gate: run the already-built production artifact in Chromium.
// The artifact check uses synthetic read responses; the live check uses a fresh guest.
// Never sign in, submit forms, start exams or write production data.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require(join(process.env.KSOL_PLAYWRIGHT_DIR,'node_modules','playwright'));
const base=new URL(process.argv[2]);
const artifact=process.argv[3]==='--artifact';
if(!artifact&&process.argv[3]!=='--live')throw Error('Unknown release-check mode');
const routes=[
 {path:'/',id:'home'},
 {path:'/teacher/',id:'teacher',selector:'[aria-label="Teacher portal"]'},
 {path:'/teacher-registration/',id:'teacherRegistration',selector:'[aria-label="Teacher authentication"]'},
 {path:'/teacher-login/',id:'teacherLogin',selector:'[aria-label="Teacher authentication"]'},
 {path:'/teacher-dashboard/',id:'teacherDashboard',selector:'[aria-label="Teacher authentication"]'},
 {path:'/online-tests/',id:'tests',selector:'#tests'},
 {path:'/all-exams/?exam=htet',id:'exams',selector:'main[data-ksol-page="exams"] h1'}
];
// Keep all desktop/mobile assertions. Only reuse identical, successful public
// configuration reads within this disposable guest smoke run. The first read
// still reaches Production; never cache account, exam, admin or mutation data.
const livePublicConfigReads=new Map();
let reusedPublicConfigReads=0;
async function reuseLivePublicConfig(route,u,req){
 if(u.origin!=='https://vsqwlkqqsxcehvdsdbna.supabase.co'||req.method()!=='GET'||
    u.pathname!=='/rest/v1/site_config_versions'||u.searchParams.get('status')!=='eq.published'||
    !['config','id,version_number,published_at','id,version_number,published_at,config'].includes(u.searchParams.get('select'))||
    [...u.searchParams.keys()].some(k=>k!=='status'&&k!=='select'))return false;
 const headers=req.headers(),key=headers.apikey;
 if(!key||(headers.authorization&&headers.authorization!=='Bearer '+key))return false;
 const cacheKey=JSON.stringify([u.href,headers.accept||'',key,headers.authorization||'']);
 let entry=livePublicConfigReads.get(cacheKey);
 if(entry){reusedPublicConfigReads++;await route.fulfill(entry);return true;}
 const response=await route.fetch({maxRedirects:0});
 if(response.status()!==200){await route.fulfill({response});return true;}
 const body=await response.body();
 const safeHeaders={...response.headers()};
 delete safeHeaders['content-encoding'];delete safeHeaders['content-length'];delete safeHeaders['transfer-encoding'];
 entry={status:200,headers:safeHeaders,body};
 if(body.length<=2*1024*1024&&String(safeHeaders['content-type']||'').includes('json'))livePublicConfigReads.set(cacheKey,entry);
 await route.fulfill(entry);return true;
}
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1366,390]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  await context.addInitScript(()=>{try{localStorage.setItem('krishan_portal_lang','en');}catch{}});
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===base.origin)return route.continue();
   if(!artifact){
    // Block mutations and authentication from a guest check. PostgREST public read
    // RPCs may be POST, but they are not required for the shell/render check.
    if(await reuseLivePublicConfig(route,u,req))return;
    return ['GET','HEAD','OPTIONS'].includes(req.method())?route.continue():route.abort();
   }
   if(!u.pathname.startsWith('/rest/v1/')&&!u.pathname.startsWith('/auth/v1/'))return route.abort();
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   let body=req.headers().accept?.includes('vnd.pgrst.object')?null:[];
   if(u.pathname.endsWith('/teacher_exam_master'))body=[{scope_key:'exam:htet',label:'HTET',active:true},{scope_key:'exam:ssc',label:'SSC',active:true}];
   if(u.pathname.endsWith('/rpc/is_super_admin'))body=false;
   return route.fulfill({status:200,headers,body:JSON.stringify(body)});
  });
  for(const r of routes){
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.name+': '+String(e.message).slice(0,350)));
   page.on('console',m=>{if(m.type()==='error'&&m.text().includes('[KSOL] Website rendering failed'))errors.push('React recovery boundary triggered');});
   try{
    const url=new URL(r.path,base);
    if(!artifact)url.searchParams.set('_ksol_check',process.env.GITHUB_SHA?.slice(0,12)||'release');
    const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
    assert.ok(response?.ok(),'HTML response failed: '+response?.status());
    const faculty=['teacher','teacherRegistration','teacherLogin','teacherDashboard'].includes(r.id);
    if(!faculty)await page.locator('header a[aria-label="Krishan Sir home"]').waitFor({state:'visible',timeout:20000});
    const main=page.locator('main[data-ksol-page="'+r.id+'"]');
    await main.waitFor({state:'visible',timeout:15000});
    if(r.selector)await page.locator(r.selector).first().waitFor({state:'visible',timeout:20000});
    if(faculty){assert.equal(await page.locator('[aria-label="Teacher management navigation"], [aria-label="Faculty workspace"]').count(),0,'Guest faculty sidebar is not allowed');assert.equal(await page.locator('[aria-label="Faculty facilities showcase"]').count(),1,'Faculty facilities showcase missing');assert.equal(await page.locator('#ksol-main-navigation').count(),0,'Public navigation leaked into faculty workspace');assert.equal(await page.locator('header a[aria-label="Krishan Sir home"]').count(),0,'Public header leaked into faculty workspace');assert.equal(await page.locator('footer').count(),0,'Public footer leaked into faculty workspace');}
    if(r.id==='home'){const entry=page.locator('a[target="_blank"][href$="teacher-login/"]').first();if(width>=1024)await entry.waitFor({state:'visible',timeout:10000});assert.ok(await entry.count(),'Teacher login new-tab link missing');}
    if(artifact&&r.id==='home')await page.locator('#home-competitive-heading').waitFor({state:'visible',timeout:15000});
    // Allow asynchronous render/effects to surface errors before accepting.
    await page.waitForTimeout(1400);
    if(r.id==='home'){
     const logo=page.locator('header a[aria-label="Krishan Sir home"] img').first();
     assert.equal(await logo.evaluate(async img=>{await img.decode();return new URL(img.currentSrc).pathname.endsWith('/images/ksol-round.png') && img.naturalWidth===256;}),true,'Round purple header logo missing');
    }
    if(r.id==='home' && width>=1024){
     await page.evaluate(async()=>{
      const manifestURL=document.querySelector('link[rel="manifest"]').href;
      const manifest=await (await fetch(manifestURL)).json();
      const icons=[...document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]')].map(link=>link.href);
      const installs=manifest.icons.map(icon=>new URL(icon.src,manifestURL).href);
      if(!icons.some(url=>url.includes('/ksol-round-32.png')) || !icons.some(url=>url.includes('/favicon.ico')) ||
         ![192,512].every(n=>installs.some(url=>url.includes('/ksol-purple-'+n+'.png'))))throw Error('Missing purple app icons');
      await Promise.all([...new Set([...icons,...installs])].map(async url=>{
       const image=new Image();image.src=url;await image.decode();
       if(!image.naturalWidth)throw Error('Invalid icon '+url);
      }));
     });
    }
    assert.equal(await page.locator('#ksol-boot-fallback').count(),0,'Static boot fallback still present');
    assert.equal(await page.getByRole('heading',{name:'Website recovery',exact:true}).count(),0,'Recovery page shown');
    assert.ok((await main.innerText()).trim().length>20,'Page has no rendered content');
    assert.deepEqual(errors,[],'Uncaught browser errors');
    console.log('PASS '+width+'px '+r.path);
   }catch(e){console.error('FAIL '+width+'px '+r.path+' | '+errors.join(' | '));throw e;}
   finally{await page.close();}
  }
  await context.close();
 }

 if(artifact){
  // Render a synthetic 90-question review without connecting to a student account.
  const {build}=await import('esbuild');
  const bundle=await build({entryPoints:['src/lib/completeTestReviewPdf.ts'],bundle:true,write:false,format:'iife',globalName:'KSOLPdfSmoke',platform:'browser',define:{'import.meta.env.BASE_URL':JSON.stringify('/')},plugins:[{
   name:'mock-published-branding',setup(b){
    b.onResolve({filter:/siteConfigService$/},()=>({path:'branding',namespace:'pdf-smoke'}));
    b.onLoad({filter:/.*/,namespace:'pdf-smoke'},()=>({loader:'js',contents:"export async function getPublishedWebsiteConfig(){return {header:{contactAddressEn:'Fatehabad, Haryana - 125050',contactAddressHi:'फतेहाबाद, हरियाणा - 125050',contactEmail:'test@example.invalid'}};} export function resolveSiteLogo(){return 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2296%22 height=%2296%22%3E%3Ccircle cx=%2248%22 cy=%2248%22 r=%2244%22 fill=%22%234338ca%22/%3E%3C/svg%3E';}"}));
   }
  }]});
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  try{
   await context.route('**/*',route=>route.request().url()==='https://pdf-smoke.invalid/'?route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html lang="hi"><meta charset="utf-8"><body>PDF smoke test</body></html>'}):route.abort());
   const page=await context.newPage();await page.goto('https://pdf-smoke.invalid/');await page.addScriptTag({content:bundle.outputFiles[0].text});
   const result=await page.evaluate(async()=>{
    const {generateCompleteTestPdf,validateCompleteReview}=window.KSOLPdfSmoke;
    const questions=Array.from({length:90},(_,i)=>({question:{en:'Synthetic question '+(i+1),hi:'परीक्षण प्रश्न '+(i+1)},options:{en:['First','Second','Third','Fourth'],hi:['पहला','दूसरा','तीसरा','चौथा']},correct:1,selected:i%3===0?1:i%3===1?0:null,explanation:{en:i===41?'Long explanation '.repeat(1100):'Explanation '+(i+1),hi:'व्याख्या '+(i+1)}}));
    // Mixed-language test slots sometimes carry identical source text.
    questions[30].question.hi=questions[30].question.en;
    questions[30].explanation={en:'Unique shared explanation for question 31',hi:'Unique shared explanation for question 31'};
    const fixture={attempt_id:'fixture-attempt',student_id:'fixture-student',student_name:'Synthetic Student',title:{en:'Synthetic test',hi:'नमूना टेस्ट'},subject:'History',class_level:'10',target_exam:null,attempt_number:1,submitted_at:'2026-12-12T12:00:00Z',score:30,total_marks:90,questions};
    let rejectedForeign=false,rejectedMalformed=false,cancelled=false;
    try{validateCompleteReview(fixture,'fixture-attempt','foreign-student');}catch{rejectedForeign=true;}
    try{validateCompleteReview({...fixture,questions:[{...questions[0],correct:50}]},fixture.attempt_id,fixture.student_id);}catch{rejectedMalformed=true;}
    try{await generateCompleteTestPdf(fixture,'hi',undefined,()=>false);}catch{cancelled=true;}
    const texts=[],progress=[],original=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(value,x,y,...rest){texts.push({value:String(value),x,y});return original.call(this,value,x,y,...rest);};
    let blob;try{blob=await generateCompleteTestPdf(validateCompleteReview(fixture,fixture.attempt_id,fixture.student_id),'hi',(done,total)=>progress.push([done,total]));}finally{CanvasRenderingContext2D.prototype.fillText=original;}
    const ascii=new TextDecoder('latin1').decode(await blob.arrayBuffer()),pages=Number(ascii.match(/\/Type \/Pages \/Count (\d+)/)?.[1]),xref=Number(ascii.match(/startxref\n(\d+)\n%%EOF/)?.[1]);
    const headings=texts.map(t=>t.value).filter(v=>/^Q\d+\s+·\s+(सही|गलत|अनुत्तरित)$/.test(v));
    const xrefLines=ascii.slice(xref).split('\n'),entries=Number(xrefLines[1]?.split(' ')[1]);let xrefValid=xrefLines[0]==='xref'&&entries===3+pages*3;
    for(let id=1;xrefValid&&id<entries;id++){const offset=Number(xrefLines[id+2]?.slice(0,10));xrefValid=ascii.slice(offset,offset+String(id).length+6)===id+' 0 obj';}
    return {mime:blob.type,header:ascii.startsWith('%PDF-1.4'),pages,xrefValid,headings:headings.length,uniqueHeadings:new Set(headings.map(v=>v.match(/^Q\d+/)?.[0])).size,questionTexts:texts.filter(t=>/^Synthetic question \d+$/.test(t.value)).length,sharedQuestion:texts.filter(t=>t.value==='Synthetic question 31').length,sharedExplanation:texts.filter(t=>t.value.includes('Unique shared explanation for question 31')).length,distinctHindiQuestion:texts.filter(t=>t.value==='परीक्षण प्रश्न 32').length,correct:headings.filter(v=>v.endsWith('सही')).length,wrong:headings.filter(v=>v.endsWith('गलत')).length,skipped:headings.filter(v=>v.endsWith('अनुत्तरित')).length,footers:texts.filter(t=>t.value==='KRISHANSIR.ONLINE  •  FREE ONLINE EDUCATION').length,continuations:texts.filter(t=>/^Q42 · जारी$/.test(t.value)).length,coordinates:texts.every(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&t.x>=0&&t.x<=1240&&t.y>=0&&t.y<=1754),lastProgress:progress.at(-1),rejectedForeign,rejectedMalformed,cancelled};
   });
   assert.equal(result.mime,'application/pdf');assert.ok(result.header&&result.xrefValid);assert.ok(result.pages>1);
   assert.equal(result.headings,90);assert.equal(result.uniqueHeadings,90);assert.equal(result.questionTexts,90);assert.equal(result.sharedQuestion,1);assert.equal(result.sharedExplanation,1);assert.equal(result.distinctHindiQuestion,1);assert.equal(result.correct,30);assert.equal(result.wrong,30);assert.equal(result.skipped,30);assert.equal(result.footers,result.pages);assert.ok(result.continuations>0&&result.coordinates);assert.deepEqual(result.lastProgress,[90,90]);assert.ok(result.rejectedForeign&&result.rejectedMalformed&&result.cancelled);
   console.log('PASS synthetic 90-question PDF, '+result.pages+' A4 pages and repeated footer');
  }finally{await context.close();}
 }
}finally{await browser.close();if(!artifact)console.log('PUBLIC_CONFIG_SMOKE_REUSED_READS='+reusedPublicConfigReads);}

// Request a separate, disposable PWA installation only on explicit diagnostic pushes.
if(!artifact && process.env.GITHUB_ACTIONS==='true' && process.env.GITHUB_EVENT_PATH){
 const {readFileSync}=await import('node:fs');
 const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
 if(event.head_commit?.message?.includes('[check-pwa]')){
  const {verifyFreshPwa}=await import('./verify-fresh-pwa.mjs');
  await verifyFreshPwa(chromium).catch(error=>console.warn('PWA diagnostic:',error.message));
 }
}
