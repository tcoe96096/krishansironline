// Opt-in diagnostic on the ephemeral live CI runner. Never use a personal profile.
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export async function verifyFreshPwa(chromium){
 const profile=mkdtempSync(join(tmpdir(),'ksol-pwa-'));
 let context;
 try{
  context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,timeout:20000});
  const page=await context.newPage();
  const id='https://krishansir.online/';
  await page.goto(id,{waitUntil:'domcontentloaded',timeout:30000});
  const cdp=context.browser()?await context.browser().newBrowserCDPSession():await context.newCDPSession(page);
  const run=async(method,params)=>{let timer;try{return await Promise.race([cdp.send(method,params),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(method+' timeout')),30000)})])}finally{clearTimeout(timer)}};
  const hash=b=>createHash('sha256').update(b).digest();
  const appId=[...hash(hash(id)).toString('hex').slice(0,32)].map(n=>String.fromCharCode(97+parseInt(n,16))).join('');
  console.log('PWA fresh profile',appId);
  await run('PWA.install',{manifestId:id,installUrlOrBundleUrl:id});
  await run('PWA.getOsAppState',{manifestId:id});
  console.log('PWA installed');
  const root=join(profile,'Default','Web Applications','Manifest Resources',appId,'Icons');
  const icons=readdirSync(root).filter(f=>f.endsWith('.png')).map(f=>[f,readFileSync(join(root,f)).toString('base64')]);
  const result=await page.evaluate(async files=>{
   const manifest=await (await fetch(document.querySelector('link[rel="manifest"]').href)).json();
   const pixels=async src=>{const img=new Image();img.src=src;await img.decode();const c=document.createElement('canvas');c.width=c.height=img.width;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,c.width,c.height).data};
   const out=[];
   for(const [name,data] of files){
    const size=parseInt(name,10),ref=manifest.icons.find(i=>i.sizes===size+'x'+size);
    if(!ref)continue;
    const a=await pixels('data:image/png;base64,'+data),b=await pixels(new URL(ref.src,location.href).href);
    out.push([size,ref.src,a.length===b.length&&a.every((v,i)=>v===b[i])]);
   }
   return out;
  },icons);
  console.log('PWA pixel comparison',JSON.stringify(result));
  assert.ok(result.some(([size,,match])=>size>=192&&match));
  await run('PWA.uninstall',{manifestId:id});
 }finally{await context?.close();rmSync(profile,{recursive:true,force:true});}
}
