// Run locally with the owner's browser. No Supabase access and no sample upload.
import {createInterface} from 'node:readline/promises';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {isAbsolute,join,resolve} from 'node:path';
import {mkdir,readFile,lstat} from 'node:fs/promises';
import {accountPin} from '../../supabase/functions/ksol-drive-files/drive-files.mjs';
import {connectFiles} from './connect-files.mjs';
import {readConnection,verifyFiles} from './verify-files.mjs';

const inputPath=value=>value.trim().replace(/^"([^"]+)"$/,'$1');
const ensure=(condition,code)=>{if(!condition)throw Error(code);};
export function backupFingerprint(value){
  if(/^[a-f0-9]{64}$/.test(value))return value;
  // A minimal About response from the separately verified backup context.
  let info;
  try{info=JSON.parse(value);}catch{throw Error('BACKUP_IDENTITY_REQUIRED');}
  ensure(info&&Object.keys(info).join(',')==='user'&&info.user?.me===true&&
    Object.keys(info.user).sort().join(',')==='me,permissionId'&&
    typeof info.user.permissionId==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(info.user.permissionId),'BACKUP_IDENTITY_REQUIRED');
  return accountPin(info.user.permissionId);
}
export async function desktopSetup({ask,output,notify,connect=connectFiles,verify=verifyFiles}){
  const existing=await lstat(output).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
  if(existing){
    ensure(existing.isFile()&&existing.size<65536,'CHECK_EXISTING_SETTINGS');
    notify('Existing settings found. Performing a read-only check.');
    return verify(async()=>readConnection(await readFile(output,'utf8')));
  }
  const credentials=inputPath(await ask('Path to the new Google Desktop OAuth JSON (drag the file here): '));
  ensure(isAbsolute(credentials),'DESKTOP_CLIENT_REQUIRED');
  const expectedEmail=(await ask('New working-files Google email (never the backup account): ')).trim();
  ensure(/^[^@\s]+@[^@\s]+$/.test(expectedEmail),'INVALID_EMAIL');
  const identity=inputPath(await ask('Verified backup fingerprint or path to backup-about.json: '));
  let backupPin;
  if(isAbsolute(identity)){
    const meta=await lstat(identity);
    ensure(meta.isFile()&&meta.size<1024,'BACKUP_IDENTITY_REQUIRED');
    backupPin=backupFingerprint((await readFile(identity,'utf8')).trim());
  }else backupPin=backupFingerprint(identity);
  const consent=await ask('Confirm Standard tier, verified backup identity and first setup. Type CREATE to make the private folder: ');
  ensure(consent==='CREATE','CANCELLED');
  await connect({credentials,output,expectedEmail,backupPin,standardTier:'confirmed',confirm:'--create-private-files-folder'});
  return {sampleVerified:false};
}
async function run(){
  ensure(!process.env.CI&&process.stdin.isTTY&&process.stdout.isTTY,'DESKTOP_ONLY');
  const root=process.platform==='win32'?process.env.LOCALAPPDATA:homedir();
  ensure(root&&isAbsolute(root),'LOCAL_FOLDER_REQUIRED');
  const dir=join(root,'.ksol-working-files');
  await mkdir(dir,{recursive:true,mode:0o700});
  ensure((await lstat(dir)).isDirectory(),'LOCAL_FOLDER_REQUIRED');
  const output=join(dir,'connection.env');
  const io=createInterface({input:process.stdin,output:process.stdout});
  try{
    console.log('KSOL | Google Drive setup. Use only file paths and the requested account details. Never paste a password or token.');
    const result=await desktopSetup({ask:question=>io.question(question),output,notify:console.log});
    if(result.usableBytes!==undefined)console.log('Verified. Usable bytes after reserve:',result.usableBytes);
    console.log('Keep this file private and back it up securely:',output);
    console.log('No Supabase transfers or Drive reads have been enabled.');
  }finally{io.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  run().catch(e=>{
    const known=['BACKUP_IDENTITY_REQUIRED','CHECK_EXISTING_SETTINGS','INVALID_EMAIL','CANCELLED','DESKTOP_ONLY',
      'LOCAL_FOLDER_REQUIRED','FILES_LOGIN_REQUIRED','DESKTOP_CLIENT_REQUIRED','BACKUP_ACCOUNT_REJECTED',
      'WRONG_GOOGLE_ACCOUNT','CHECK_EXISTING_FOLDER','KEEP_SECRETS_OUTSIDE_REPO','PRIVATE_ITEM_REQUIRED',
      'LOW_DRIVE_SPACE','LOGIN_EXPIRED','LOGIN_CANCELLED','QUOTA_UNKNOWN','OUTPUT_EXISTS','OFFLINE_AUTH_REQUIRED'];
    console.error(known.includes(e?.message)?e.message:'SETUP_FAILED');
    console.error('No automatic retry. Check the account and folder before repeating setup.');
    process.exitCode=1;
  });
}
