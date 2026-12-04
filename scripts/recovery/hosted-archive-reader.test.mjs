import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {PROJECT_REFS} from './cloud-stream-backup.mjs';
import {archiveEnvironment,createHostedArchiveReader} from './hosted-archive-reader.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=Buffer.from('fixture');
const obj={bucket:'fixture',key:'a',size:bytes.length,sha256:hash(bytes),id:hash(JSON.stringify(['fixture','a']))};
const manifest={version:1,project:PROJECT_REFS.production,scope:'STORAGE_OBJECT_BYTES_ONLY',buckets:['fixture'],objects:[obj],bytes:bytes.length};
const archiveRun='2026-12-01T00-00-00-000Z-12345678-1234-1234-1234-123456789abc/';
function fixture(){
 let changed=false,corrupt=false;
 const args={manifest,archiveRun,env:{PATH:'/bin',RCLONE_CONFIG:'/private/config',KSOL_RECOVERY_DB_PASSWORD:'not passed'},execute:(cmd,argv,opts)=>{
  assert.equal(cmd,'rclone');assert.equal(opts.env.KSOL_RECOVERY_DB_PASSWORD,undefined);
  const out=argv[0]==='config'?'[ksolcrypt]\ntype = crypt\nremote = drive:private\n':argv[0]==='lsf'?archiveRun+'\n':argv[1].endsWith('manifest.json')?JSON.stringify(manifest)+(changed?' ':''):corrupt?'invalid':bytes;
  return {status:0,stdout:Buffer.from(out)};
 }};
 return {args,change:()=>changed=true,corrupt:()=>corrupt=true};
}
test('bounded reader returns only pinned valid bytes',async()=>{const f=fixture();const read=createHostedArchiveReader(f.args);assert.deepEqual(await read(obj.id,obj.size),bytes);await assert.rejects(read('../secret',7));});
test('manifest change and byte corruption fail closed',async()=>{let f=fixture();let read=createHostedArchiveReader(f.args);f.change();await assert.rejects(read(obj.id,obj.size));f=fixture();read=createHostedArchiveReader(f.args);f.corrupt();await assert.rejects(read(obj.id,obj.size));});
test('no implicit latest or foreign archive',()=>{for(const archiveRun of [undefined,'AUTO_LATEST','../private'])assert.throws(()=>createHostedArchiveReader({...fixture().args,archiveRun}));});
test('archive subprocess environment excludes other credentials',()=>assert.deepEqual(archiveEnvironment({PATH:'/bin',RCLONE_CONFIG:'x',RCLONE_CONFIG_PASS:'y',PGPASSWORD:'z',KSOL_RECOVERY_DB_PASSWORD:'z',GITHUB_TOKEN:'z'}),{PATH:'/bin',RCLONE_CONFIG:'x',RCLONE_CONFIG_PASS:'y'}));
