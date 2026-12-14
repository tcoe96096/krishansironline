import type {WebsiteConfig} from './siteConfigService';

type Marker={id:string;version_number:number;published_at:string|null};
type Item={slot:string;file:string;bytes:number;sha256:string};
const SLOT=/^(logo|htet-poster|home-slide-[1-9])$/;
const HASH=/^[a-f0-9]{64}$/;
const APPROVAL='OWNER_APPROVED_PERMANENT_PUBLIC_COPY';
const ref=(slot:string)=>'ksol-brand:'+slot;
const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,any>,keys:string[])=>Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
async function bounded(url:string,limit:number,signal:AbortSignal):Promise<Uint8Array>{
  const response=await fetch(url,{credentials:'omit',redirect:'error',signal});
  if(!response.ok||!response.body)throw Error('Public brand unavailable');
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];
  let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>limit){await reader.cancel();throw Error('Public brand size exceeded');}chunks.push(value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return bytes;
}
function validateConfig(config:unknown,items:Map<string,Item>):WebsiteConfig{
  if(!object(config)||!object(config.header)||!object(config.hero)||!object(config.sections)||typeof config.palette!=='string')throw Error('Invalid public config');
  const expected=new Set<string>();
  const check=(value:unknown,slot:string)=>{if(value!==undefined&&value!==''){if(value!==ref(slot))throw Error('Invalid brand reference');expected.add(slot);}};
  check(config.header.logoImage,'logo');check(config.hero.htetMissionPoster,'htet-poster');
  const raw=config.hero.sliderConfig;
  if(raw!==undefined&&raw!==''){
    if(typeof raw!=='string')throw Error('Invalid slider');
    const slider=JSON.parse(raw);
    if(!object(slider)||!Array.isArray(slider.slides)||slider.slides.length>9)throw Error('Invalid slider');
    slider.slides.forEach((slide:unknown,index:number)=>{
      if(!object(slide))throw Error('Invalid slide');
      if(slide.enabled===false){if(slide.image!=='')throw Error('Disabled slide image');}
      else {check(slide.image,'home-slide-'+(index+1));if(!slide.image)throw Error('Missing enabled image');}
    });
  }
  if(expected.size!==items.size||[...expected].some(slot=>!items.has(slot)))throw Error('Brand slots mismatch');
  return config as WebsiteConfig;
}
export const publicBrandSnapshotEnabled=import.meta.env.VITE_PUBLIC_BRAND_SNAPSHOT_ENABLED==='true';
function canReadBrand(marker:Marker):boolean {
  return publicBrandSnapshotEnabled&&!!marker.published_at&&!!globalThis.crypto?.subtle&&typeof AbortSignal.timeout==='function';
}
async function readManifest(marker:Marker,base:string,signal:AbortSignal){
    const raw=await bounded(base+'index.json',128_000,signal);
    const m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
    if(!object(m)||!exact(m,['schemaVersion','source','items','releaseApproval','config'])||m.schemaVersion!==2||m.releaseApproval!==APPROVAL||
      !object(m.source)||!exact(m.source,['id','version','publishedAt'])||m.source.id!==marker.id||m.source.version!==marker.version_number||
      m.source.publishedAt!==marker.published_at||!Array.isArray(m.items)||m.items.length<1||m.items.length>11)return null;
    const items=new Map<string,Item>(),files=new Map<string,Item>();
    let total=0;
    for(const row of m.items){
      if(!object(row)||!exact(row,['slot','file','bytes','sha256'])||typeof row.slot!=='string'||!SLOT.test(row.slot)||items.has(row.slot)||
        typeof row.sha256!=='string'||!HASH.test(row.sha256)||row.file!==row.sha256+'.jpg'||!Number.isSafeInteger(row.bytes)||row.bytes<4||
        row.bytes>(row.slot==='logo'?90000:135000))return null;
      const item=row as Item;
      const previous=files.get(item.file);if(previous&&previous.bytes!==item.bytes)return null;
      if(!previous){total+=item.bytes;files.set(item.file,item);}
      items.set(item.slot,item);
    }
    if(total>1_500_000)return null;
    const config=validateConfig(m.config,items);
    return {config,items,files};

}
/** Metadata-only, manually invoked readiness; never downloads image bytes. */
export async function inspectPublicBrandSnapshot(marker:Marker):Promise<{slots:number;files:number;bytes:number}|null>{
  if(!canReadBrand(marker))return null;
  try{
    const m=await readManifest(marker,import.meta.env.BASE_URL+'public-brand/',AbortSignal.timeout(8000));
    if(!m)return null;
    return {slots:m.items.size,files:m.files.size,bytes:[...m.files.values()].reduce((n,f)=>n+f.bytes,0)};
  }catch{return null;}
}
/** Optional reviewed package; exact live marker and verified JPEGs required. */
export async function readPublicBrandSnapshot(marker:Marker):Promise<WebsiteConfig|null>{
  if(!canReadBrand(marker))return null;
  try{
    const base=import.meta.env.BASE_URL+'public-brand/';
    const signal=AbortSignal.timeout(8000);
    const manifest=await readManifest(marker,base,signal);
    if(!manifest)return null;
    const {config,items,files}=manifest;
    const images=new Map<string,string>();
    // Sequential bounded reads; deduplicate identical file hashes.
    for(const item of files.values()){
      const bytes=await bounded(base+item.file,item.bytes,signal);
      if(bytes.length!==item.bytes||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return null;
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.slice().buffer))).map(b=>b.toString(16).padStart(2,'0')).join('');
      if(digest!==item.sha256)return null;
      let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      images.set(item.file,'data:image/jpeg;base64,'+btoa(binary));
    }
    const image=(slot:string)=>images.get(items.get(slot)!.file)!;
    if(items.has('logo'))config.header.logoImage=image('logo');
    if(items.has('htet-poster'))config.hero.htetMissionPoster=image('htet-poster');
    if(config.hero.sliderConfig){
      const slider=JSON.parse(config.hero.sliderConfig);
      slider.slides.forEach((slide:Record<string,unknown>,i:number)=>{const slot='home-slide-'+(i+1);if(items.has(slot))slide.image=image(slot);});
      config.hero.sliderConfig=JSON.stringify(slider);
    }
    return config;
  }catch{return null;}
}
