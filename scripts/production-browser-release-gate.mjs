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
}finally{await browser.close();}
