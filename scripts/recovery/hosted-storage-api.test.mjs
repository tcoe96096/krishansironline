import test from 'node:test';
import assert from 'node:assert/strict';
import {RECOVERY_REF} from './hosted-target-preflight.mjs';
import {createHostedStorageApi} from './hosted-storage-api.mjs';
const key='sb_secret_synthetic_fixture_only';
const bytes=Buffer.from('fixture');
function fixture(overrides={}){
 const calls=[];let absent=true;
 const args={projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,secretKey:key,
 inspectTarget:async()=>({projectRef:RECOVERY_REF,quarantineVerified:true,privateBucket:true,objectAbsent:absent}),
 request:async(url,opts)=>{calls.push({url,opts});if(opts.method==='POST'){absent=false;return new Response(null,{status:200});}return new Response(bytes);},...overrides};
 return {args,calls};
}
test('pinned HTTPS private object upload and readback, no redirect or overwrite',async()=>{
 const f=fixture(),api=createHostedStorageApi(f.args);
 await api.upload({bucket:'fixture',key:'nested/a b.txt',bytes,upsert:false});
 assert.deepEqual(await api.download('fixture','nested/a b.txt',bytes.length),bytes);
 assert.equal(f.calls.length,2);assert.equal(f.calls[0].url,'https://'+RECOVERY_REF+'.supabase.co/storage/v1/object/fixture/nested/a%20b.txt');
 assert.equal(f.calls[0].opts.redirect,'error');assert.equal(f.calls[0].opts.headers['x-upsert'],'false');
 assert.equal(f.calls[0].opts.headers.apikey,key);assert.equal(f.calls[0].opts.headers.Authorization,undefined);
 assert.match(f.calls[1].url,/\/object\/authenticated\//);
});
test('reject foreign project, missing key and wrong confirmation',()=>{
 for(const override of [{projectRef:'production'},{confirmationRef:'preview'},{secretKey:'sb_publishable_test'}])
  assert.throws(()=>createHostedStorageApi({...fixture().args,...override}));
});
test('reject traversal, encoded separators, overwrites, public buckets and missing quarantine',async()=>{
 const f=fixture(),api=createHostedStorageApi(f.args);
 for(const k of ['../a','a/%2f','a//b','a/..','a\\b'])await assert.rejects(api.upload({bucket:'fixture',key:k,bytes,upsert:false}));
 await assert.rejects(api.upload({bucket:'fixture',key:'a',bytes,upsert:true}));assert.equal(f.calls.length,0);
 for(const field of ['quarantineVerified','privateBucket','objectAbsent']){
  const g=fixture({inspectTarget:async()=>({projectRef:RECOVERY_REF,quarantineVerified:true,privateBucket:true,objectAbsent:true,[field]:false})});
  await assert.rejects(createHostedStorageApi(g.args).upload({bucket:'fixture',key:'a',bytes,upsert:false}));assert.equal(g.calls.length,0);
 }
});
test('reject excessive or truncated readback',async()=>{
 const f=fixture(),api=createHostedStorageApi(f.args);await api.upload({bucket:'fixture',key:'a',bytes,upsert:false});
 await assert.rejects(api.download('fixture','a',bytes.length-1));await assert.rejects(api.download('fixture','a',bytes.length+1));
});
test('request failures do not forward raw provider error',async()=>{
 const api=createHostedStorageApi(fixture({request:async()=>{throw Error('private diagnostic');}}).args);
 await assert.rejects(api.upload({bucket:'fixture',key:'a',bytes,upsert:false}),{message:'Recovery Storage request failed'});
});
