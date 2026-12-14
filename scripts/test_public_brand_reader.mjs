import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { createHash } from 'node:crypto';

// Test actual reader in Node with synthetic fetch responses, never live network.
const source=readFileSync(new URL('../src/services/publicBrandSnapshot.ts',import.meta.url),'utf8');
async function reader(enabled=true){
 const text=stripTypeScriptTypes(source.replaceAll('import.meta.env.VITE_PUBLIC_BRAND_SNAPSHOT_ENABLED',JSON.stringify(enabled?'true':'false')).replaceAll('import.meta.env.BASE_URL','"/"'));
 return import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'));
}
const marker={id:'12345678-1234-1234-1234-123456789abc',version_number:1,published_at:'2026-12-14T10:00:00+00:00'};
const blob=Buffer.from([255,216,255,1,2,3,255,217]);
const digest=createHash('sha256').update(blob).digest('hex');
const file=digest+'.jpg';
const manifest=()=>({schemaVersion:2,releaseApproval:'OWNER_APPROVED_PERMANENT_PUBLIC_COPY',source:{id:marker.id,version:1,publishedAt:marker.published_at},items:[{slot:'logo',file,bytes:blob.length,sha256:digest},{slot:'home-slide-1',file,bytes:blob.length,sha256:digest}],config:{hero:{sliderConfig:JSON.stringify({slides:[{id:'a',enabled:true,image:'ksol-brand:home-slide-1'}]})},header:{logoImage:'ksol-brand:logo'},sections:{},palette:'navy'}});
async function mocked(fn,m=manifest(),bytes=blob){
 const orig=globalThis.fetch,calls=[];
 globalThis.fetch=async url=>{calls.push(url);if(url==='/public-brand/index.json')return m?new Response(JSON.stringify(m)):new Response('',{status:404});if(url==='/public-brand/'+file)return new Response(bytes);throw Error('Unexpected URL');};
 try{await fn(calls);}finally{globalThis.fetch=orig;}
}
test('disabled route performs no static requests',async()=>mocked(async calls=>{const r=await reader(false);assert.equal(await r.readPublicBrandSnapshot(marker),null);assert.equal(calls.length,0);}));
test('matching snapshot restores exact bytes and deduplicates JPEG read',async()=>mocked(async calls=>{const r=await reader();const c=await r.readPublicBrandSnapshot(marker);assert.equal(c.header.logoImage,'data:image/jpeg;base64,'+blob.toString('base64'));assert.equal(JSON.parse(c.hero.sliderConfig).slides[0].image,c.header.logoImage);assert.equal(calls.length,2);}));
test('manual readiness reads manifest only',async()=>mocked(async calls=>{const r=await reader();assert.deepEqual(await r.inspectPublicBrandSnapshot(marker),{slots:2,files:1,bytes:blob.length});assert.equal(calls.length,1);}));
test('stale version falls back before image read',async()=>mocked(async calls=>{const r=await reader();assert.equal(await r.readPublicBrandSnapshot({...marker,version_number:2}),null);assert.equal(calls.length,1);}));
test('missing package falls back',async()=>mocked(async calls=>{const r=await reader();assert.equal(await r.readPublicBrandSnapshot(marker),null);assert.equal(calls.length,1);},null));
test('corrupt image rejected',async()=>mocked(async calls=>{const r=await reader();assert.equal(await r.readPublicBrandSnapshot(marker),null);assert.equal(calls.length,2);},manifest(),Buffer.from([255,216,255,9,2,3,255,217])));
test('bad slot rejected before image reads',async()=>{const m=manifest();m.config.header.logoImage='ksol-brand:htet-poster';await mocked(async calls=>{const r=await reader();assert.equal(await r.readPublicBrandSnapshot(marker),null);assert.equal(calls.length,1);},m);});
