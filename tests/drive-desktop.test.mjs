import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {accountPin} from '../supabase/functions/ksol-drive-files/drive-files.mjs';
import {desktopSetup,backupFingerprint} from '../scripts/drive/setup-desktop.mjs';
import {checkIdentity,requireFirstFolder} from '../scripts/drive/connect-files.mjs';

const identity=JSON.stringify({user:{me:true,permissionId:'backup'}});
const backupPin=accountPin('backup');
const expectedEmail='files@example.test';
async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'ksol-drive-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const credentials=join(dir,'client.json'),output=join(dir,'private.env'),about=join(dir,'about.json');
 await writeFile(credentials,JSON.stringify({installed:{client_id:'fixture.apps.googleusercontent.com',client_secret:'fixture'}}));
 await writeFile(about,identity);
 return {credentials,output,about};
}

test('accept only a previously verified digest or minimal Drive identity metadata',()=>{
 assert.equal(backupFingerprint(backupPin),backupPin);
 assert.equal(backupFingerprint(identity),backupPin);
 for(const data of ['name@gmail.com','invalid','null','{}','{"user":{"me":false,"permissionId":"backup"}}',
   '{"user":{"me":true,"permissionId":"backup","emailAddress":"backup@example.test"}}',
   '{"user":{"me":true,"permissionId":"backup"},"token":"invalid"}']){
   assert.throws(()=>backupFingerprint(data),/BACKUP_IDENTITY_REQUIRED/);
 }
});
test('the signed-in Drive identity must match the chosen email and differ from backup',()=>{
 const user={me:true,permissionId:'files',emailAddress:expectedEmail};
 assert.equal(checkIdentity(user,backupPin,expectedEmail.toUpperCase()),accountPin('files'));
 assert.throws(()=>checkIdentity(user,backupPin,'different@example.test'),/WRONG_GOOGLE_ACCOUNT/);
 assert.throws(()=>checkIdentity({...user,permissionId:'backup'},backupPin,expectedEmail),/BACKUP_ACCOUNT_REJECTED/);
});
test('desktop cancellation prevents login and folder creation',async t=>{
 const {credentials,output,about}=await fixture(t);
 const input=[credentials,expectedEmail,about,'cancel'];
 await assert.rejects(desktopSetup({ask:()=>input.shift(),output,connect:assert.fail}),/CANCELLED/);
});
test('only the fingerprint, new account and private paths are used during setup',async t=>{
 const {credentials,output,about}=await fixture(t);
 const input=['"'+credentials+'"',expectedEmail,about,'CREATE'];
 let params;
 await desktopSetup({ask:()=>input.shift(),output,connect:args=>{params=args}});
 assert.deepEqual(params,{credentials,output,backupPin,expectedEmail,standardTier:'confirmed',confirm:'--create-private-files-folder'});
});
test('reopening setup cannot overwrite an existing key or invoke the new login',async t=>{
 const {output}=await fixture(t);
 const before='KSOL_FILES_DRIVE_JSON={"test":true}\n';
 await writeFile(output,before);
 const result=await desktopSetup({output,ask:assert.fail,notify:()=>{},connect:assert.fail,
   verify:async(load,flag)=>{assert.equal(flag,undefined);assert.equal(await load(),'{"test":true}');return {usableBytes:1}}});
 assert.equal(result.usableBytes,1);
 assert.equal(await readFile(output,'utf8'),before);
});
test('a prior folder or uncertain listing blocks creation before any Drive write',()=>{
 for(const listing of [{files:[{id:'known'}]},{files:[],nextPageToken:'more'},{files:[],incompleteSearch:true},{},null]){
   assert.throws(()=>requireFirstFolder(listing),/CHECK_EXISTING_FOLDER/);
 }
 requireFirstFolder({files:[]});
 requireFirstFolder({files:[],incompleteSearch:false});
});
test('a linked output cannot silently reopen credentials from another path',{skip:process.platform==='win32'},async t=>{
 const {credentials,output}=await fixture(t);
 await symlink(credentials,output);
 await assert.rejects(desktopSetup({output,ask:assert.fail,notify:assert.fail,verify:assert.fail,connect:assert.fail}),/CHECK_EXISTING_SETTINGS/);
});
