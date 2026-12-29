// Run on the owner's trusted desktop, outside CI. This process never loads backup tokens.
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {readFile,writeFile,stat,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,relative,isAbsolute,sep,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {accountPin} from '../../supabase/functions/ksol-drive-files/drive-files.mjs';
import {service} from '../../supabase/functions/ksol-drive-files/worker.mjs';

function ensure(condition,message) { if(!condition)throw new Error(message); }
export function checkIdentity(user,backupPin,expectedEmail) {
  ensure(/^[0-9a-f]{64}$/.test(backupPin),'BACKUP_PIN_REQUIRED');
  ensure(user?.me===true,'LOGIN_REQUIRED');
  const filesPin=accountPin(user.permissionId);
  ensure(filesPin!==backupPin,'BACKUP_ACCOUNT_REJECTED');
  if(expectedEmail!==undefined)ensure(typeof user.emailAddress==='string'&&
    user.emailAddress.toLowerCase()===expectedEmail.trim().toLowerCase(),'WRONG_GOOGLE_ACCOUNT');
  return filesPin;
}
export function challenge(verifier) {
  return createHash('sha256').update(verifier).digest('base64url');
}
async function json(url,init) {
  const response=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(25000)});
  ensure(response.ok,'GOOGLE_REQUEST_FAILED');
  return await response.json();
}

async function signIn(app) {
  const verifier=randomBytes(48).toString('base64url');
  const state=randomBytes(32).toString('base64url');
  const server=createServer();
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  const host='127.0.0.1:'+server.address().port;
  const redirect='http://'+host+'/';
  const auth=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  auth.search=new URLSearchParams({client_id:app.client_id,redirect_uri:redirect,response_type:'code',
    scope:'https://www.googleapis.com/auth/drive.file',access_type:'offline',prompt:'select_account consent',
    state,code_challenge:challenge(verifier),code_challenge_method:'S256'}).toString();
  let timeout;
  try{
    const code=await new Promise((ok,fail)=>{
      timeout=setTimeout(()=>fail(Error('LOGIN_EXPIRED')),180000);
      server.on('request',(req,res)=>{
        res.setHeader('Cache-Control','no-store');
        res.setHeader('Referrer-Policy','no-referrer');
        res.setHeader('Content-Type','text/plain; charset=utf-8');
        if(req.headers.host!==host||req.method!=='GET'){res.writeHead(403);res.end();return;}
        const u=new URL(req.url,redirect);
        if(u.pathname!=='/'||u.searchParams.get('state')!==state){
          res.writeHead(400);res.end('Invalid callback.');return;
        }
        const code=u.searchParams.get('code');
        res.end('Close this tab and check the local setup window.');
        if(code)ok(code);else fail(Error('LOGIN_CANCELLED'));
      });
      console.log('Open this one-time URL in your local browser. Select the new files account only.\n'+auth.href);
    });
    return await json('https://oauth2.googleapis.com/token',{method:'POST',
      body:new URLSearchParams({code,client_id:app.client_id,client_secret:app.client_secret,
        redirect_uri:redirect,grant_type:'authorization_code',code_verifier:verifier})});
  }finally{clearTimeout(timeout);server.close();}
}
function outside(root,path){
  const part=relative(root,path);
  return isAbsolute(part)||part==='..'||part.startsWith('..'+sep);
}
export function requireFirstFolder(listing) {
  ensure(Array.isArray(listing?.files)&&!listing.files.length&&!listing.nextPageToken&&
    (listing.incompleteSearch===undefined||listing.incompleteSearch===false),'CHECK_EXISTING_FOLDER');
}
export async function connectFiles({credentials,output,confirm,backupPin,standardTier,expectedEmail}) {
  ensure(credentials&&output&&isAbsolute(credentials)&&isAbsolute(output)&&confirm==='--create-private-files-folder'&&
    standardTier==='confirmed'&&/^[0-9a-f]{64}$/.test(backupPin||''),'SETUP_INPUTS_REQUIRED');
  ensure(!process.env.CI,'DESKTOP_ONLY');
  const root=await realpath(resolve(dirname(fileURLToPath(import.meta.url)),'../..'));
  const source=await realpath(credentials);
  const target=resolve(await realpath(dirname(output)),basename(output));
  ensure([resolve(credentials),resolve(output),source,target].every(path=>outside(root,path)),'KEEP_SECRETS_OUTSIDE_REPO');
  ensure(!await lstat(target).catch(e=>{if(e.code==='ENOENT')return null;throw e;}),'OUTPUT_EXISTS');
  const meta=await stat(source);
  ensure(meta.isFile()&&meta.size<=65536,'DESKTOP_CLIENT_REQUIRED');
  const app=JSON.parse(await readFile(source,'utf8')).installed;
  ensure(typeof app?.client_id==='string'&&app.client_id.endsWith('.apps.googleusercontent.com')&&app.client_secret,'DESKTOP_CLIENT_REQUIRED');
  const tokens=await signIn(app);
  ensure(tokens.refresh_token&&tokens.access_token,'OFFLINE_AUTH_REQUIRED');
  const headers={Authorization:'Bearer '+tokens.access_token};
  const about=await json('https://www.googleapis.com/drive/v3/about?fields=user(me,permissionId,emailAddress)',{headers});
  const filesPin=checkIdentity(about.user,backupPin,expectedEmail);
  // Only app-visible folders can be listed under drive.file. Never silently rebind an existing key.
  const params=new URLSearchParams({q:"name='KSOL Working Files' and trashed=false and mimeType='application/vnd.google-apps.folder'",
    fields:'nextPageToken,incompleteSearch,files(id)',spaces:'drive',pageSize:'1'});
  const earlier=await json('https://www.googleapis.com/drive/v3/files?'+params,{headers});
  requireFirstFolder(earlier);
  const folder=await json('https://www.googleapis.com/drive/v3/files?fields=id,ownedByMe,shared,driveId,trashed',
    {method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({name:'KSOL Working Files',mimeType:'application/vnd.google-apps.folder'})});
  ensure(folder.ownedByMe===true && folder.shared===false && !folder.driveId && folder.trashed===false,'FOLDER_CHECK_FAILED');
  const config=JSON.stringify({filesPin,backupPin,folderId:folder.id,clientId:app.client_id,clientSecret:app.client_secret,
    refreshToken:tokens.refresh_token,key:randomBytes(32).toString('base64'),standardTierConfirmed:true});
  await service(config,false).preflight(4194304);
  await writeFile(target,'KSOL_FILES_DRIVE_JSON='+config+'\n',{flag:'wx',mode:0o600});
  console.log('Files account verified. Protect the new settings file. No source data copied.');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [credentials,output,confirm]=process.argv.slice(2);
  connectFiles({credentials,output,confirm,backupPin:process.env.KSOL_BACKUP_ACCOUNT_PIN,
    standardTier:process.env.KSOL_FILES_STANDARD_TIER}).catch(e=>{
    const reason=String(e.message);
    console.error(/^[A-Z_]{3,60}$/.test(reason)?reason:'SETUP_FAILED');
    process.exitCode=1;
  });
}
