import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { createFileStore } from './drive-files.mjs';

export const CHUNK = 4194304;
const day = 86400000;
function must(ok, msg) { if (!ok) throw Error(msg); }

export function transferBudget(raw,now=Date.now()) {
  const b=JSON.parse(raw||'{}');
  const since=Date.parse(b.checkedAt), start=Date.parse(b.window), end=Date.parse(b.ends);
  must(/^\d{4}-\d\d-\d\d$/.test(b.window) && start<=since && since<=now &&
    now-since<day && end>now && end-start<=32*day && Number.isSafeInteger(b.limitBytes)
    && b.limitBytes>0 && b.limitBytes<=4000000000,'DRIVE_BUDGET');
  return {window:b.window,budget:b.limitBytes};
}

export async function accessToken(c) {
  const form = new URLSearchParams({client_id:c.clientId, client_secret:c.clientSecret,
    refresh_token:c.refreshToken, grant_type:'refresh_token'});
  const result=await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',
    body:form,signal:AbortSignal.timeout(10000)});
  must(result.ok,'FILES_LOGIN_REQUIRED');
  const token = await result.json();
  must(typeof token.access_token==='string' && token.access_token.length>0,'FILES_LOGIN_REQUIRED');
  return token.access_token;
}

export function service(raw,write) {
  must(raw,'FILES_SETUP_REQUIRED');
  const c=JSON.parse(raw);
  for (const key of ['filesPin','backupPin','clientId','clientSecret','refreshToken','key','folderId'])
    must(typeof c[key]==='string' && c[key].length,'FILES_SETUP_REQUIRED');
  const key=Buffer.from(c.key,'base64');
  const binding=createHash('sha256').update(JSON.stringify([c.filesPin,c.folderId,c.key])).digest('hex');
  const actor=Object.freeze({});
  // No external actor passed through here. The caller must first pass the handler's
  // super-admin check (transfer) or an RLS-bound lookup (read).
  const store=createFileStore({filesPin:c.filesPin,backupPin:c.backupPin,folderId:c.folderId,
    key,filesToken:()=>accessToken(c),writesEnabled:write,standardTierConfirmed:c.standardTierConfirmed,
    authorize:(who,_ref,action)=>who===actor && (action==='read'||(write && action==='write'))});
  return {binding, preflight:n=>store.preflight(n),
    put:(job,data)=>store.put(actor,{objectId:job.objectId,version:1},data),
    get:part=>store.get(actor,{objectId:part.objectId,version:1},part)};
}

export async function fetchSource(url,serviceKey,job) {
  const path=[job.bucket,...job.path.split('/')];
  must(path.every(s=>s && s!=='.' && s!=='..' && !s.includes('\\')),'UNSAFE_PATH');
  const end=job.start+job.bytes-1;
  const response=await fetch(url+'/storage/v1/object/authenticated/'+path.map(encodeURIComponent).join('/'),
    {headers:{Authorization:'Bearer '+serviceKey,apikey:serviceKey,Range:'bytes='+job.start+'-'+end,
      'Accept-Encoding':'identity'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(25000)});
  const exact=response.status===206 && response.headers.get('content-range')===
    'bytes '+job.start+'-'+end+'/'+job.total;
  if(!exact && !(response.status===200 && job.start===0 && job.total===job.bytes)){
    await response.body?.cancel(); throw Error('SOURCE_RANGE');
  }
  const output=Buffer.alloc(job.bytes);
  let n=0;
  for await(const b of response.body){
    must(n+b.length<=job.bytes,'SOURCE_SIZE');
    output.set(b,n);n+=b.length;
  }
  must(n===job.bytes,'SOURCE_SIZE');
  return output;
}

// Only server-selected object versions may be copied. Never retry an ambiguous write.
export async function transferOne(call,store,download,budget) {
  await store.preflight(CHUNK);
  const job=await call('claim',budget);
  if (!job) return {copied:false};
  let receipt;
  try {
    must(job.bytes>0 && job.bytes<=CHUNK,'SOURCE_SIZE');
    const data=await download(job);
    must(data.byteLength===job.bytes,'SOURCE_SIZE');
    receipt=await store.put(job,data);
    await call('finish',{...job,...receipt});
    return {copied:true};
  } catch(e) {
    try { await call('review',{...job,...receipt}); } catch { /* expired claim also blocks retries */ }
    throw e;
  }
}

export async function readPart(lookup,call,store,index) {
  const before=await lookup();
  must(before && Number.isSafeInteger(index) && index>=0 && index<Math.ceil(before.bytes/CHUNK),'DENIED');
  const parts=await call('lookup',before);
  must(parts?.length===Math.ceil(before.bytes/CHUNK) && parts[index]?.index===index,'NO_COPY');
  const bytes=await store.get(parts[index]);
  const after=await lookup();
  must(after && before.id===after.id && before.version===after.version &&
    before.bytes===after.bytes && bytes.length===Math.min(CHUNK,before.bytes-index*CHUNK),'DENIED');
  return {bytes,version:before.version,size:before.bytes};
}
