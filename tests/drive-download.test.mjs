import test from 'node:test';
import assert from 'node:assert/strict';
import {readDriveCopy} from '../src/lib/driveDownload.ts';
import {privateTeacherPhotoPath} from '../src/lib/teacherPhotoStoragePolicy.ts';
import {CHUNK,readPart} from '../supabase/functions/ksol-drive-files/worker.mjs';

const photoType='image/webp';
const noPause=()=>assert.fail('Unexpected fallback');
const part=(bytes,total,version='v1',mime='application/octet-stream')=>
  new Response(bytes,{headers:{'X-KSOL-Size':String(total),'X-KSOL-Version':version,'Content-Type':mime}});
const error=(status,code)=>Response.json({error:code},{status});

test('review path is fixed to the selected teacher profile',()=>{
  const id='BEEF0000-0000-4000-A000-000000000000';
  assert.equal(privateTeacherPhotoPath(id),id.toLowerCase()+'/profile.webp');
  for(const other of ['',id+'/other.webp','../'+id])assert.throws(()=>privateTeacherPhotoPath(other));
});
test('absent or disabled copy may use original, only outages and off mode pause checks',async()=>{
  for (const [reply,ms] of [[error(409,'NO_COPY'),0],[error(409,'DRIVE_OFF'),300000],
      [null,60000],[error(503,'UNAVAILABLE'),60000],[error(404,'MISSING'),60000]]) {
    const pauses=[];
    assert.equal(await readDriveCopy(async()=>reply,photoType,x=>pauses.push(x)),null);
    assert.deepEqual(pauses,ms?[ms]:[]);
  }
});
test('an invalid login, denial or unknown response never requests Storage fallback',async()=>{
  for(const reply of [error(401,'LOGIN'),error(403,'NO_COPY'),error(409,'DENIED'),
      error(409,'VERIFY_FAILED'),new Response('invalid',{status:409}),error(429,'LIMIT')])
    await assert.rejects(readDriveCopy(async()=>reply,photoType,noPause),/not available/);
});
test('verified parts are assembled in order under one version',async()=>{
  const indices=[];
  const file=await readDriveCopy(async index=>{
    indices.push(index);
    return part(index===0?new Uint8Array(CHUNK):'end',CHUNK+3);
  },'application/pdf',noPause);
  assert.deepEqual(indices,[0,1]);
  assert.equal(file.type,'application/pdf');
  assert.equal(file.size,CHUNK+3);
  assert.equal(await file.slice(CHUNK).text(),'end');
});
test('reject malformed headers, invalid type and incomplete bytes',async()=>{
  for(const reply of [part('a',0),part('a',CHUNK*16+1),part('a',1,''),part('a',1,'v1','text/html'),
      part('a',2),part('ab',1),new Response('abc')])
    await assert.rejects(readDriveCopy(async()=>reply,photoType,noPause));
});
test('no partial data or fallback after interruption, revocation or version change',async()=>{
  for(const second of [null,error(409,'NO_COPY'),error(403,'DENIED'),part('a',CHUNK+1,'v2'),part('ab',CHUNK+2)]) {
    await assert.rejects(readDriveCopy(async i=>i===0?part(new Uint8Array(CHUNK),CHUNK+1):second,photoType,noPause));
  }
});
test('worker discards private photo bytes if the reader loses access or the source changes',async()=>{
  const original={id:'photo',version:'v1',bytes:3};
  for (const after of [null,{...original,id:'other'},{...original,version:'v2'},{...original,bytes:4}]) {
    let lookups=0;
    await assert.rejects(readPart(async()=>++lookups===1?original:after,async()=>[{index:0}],
      {get:async()=>Buffer.from('abc')},0),/DENIED/);
    assert.equal(lookups,2);
  }
});
