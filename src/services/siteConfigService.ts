import { requireSupabase } from '../lib/supabase';
import { readPublicBrandSnapshot } from './publicBrandSnapshot';

export type WebsiteConfig = {
  hero: Record<string, string>;
  header: Record<string, string>;
  sections: Record<string, boolean>;
  palette: string;
  /** Safe, versioned Visual Editor data; unknown keys are preserved by existing editors. */
  visualEditor?: Record<string, unknown>;
};


// Single public website-brand source. The repository-approved image is only the
// initial logo before a custom logo has been published. Never fall back to the
// retired SVG when a published image cannot load.
export const INITIAL_SITE_LOGO=import.meta.env.BASE_URL+(import.meta.env.PROD?'images/ksol-logo-optimized.webp':'images/file_0000000037ec8208af2a0ed280e2faf8.png');
export const isSiteLogo=(value:unknown):value is string=>typeof value==='string'&&value.length<=120000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value);
export const resolveSiteLogo=(config:WebsiteConfig|null):string=>isSiteLogo(config?.header?.logoImage)?config!.header.logoImage:INITIAL_SITE_LOGO;

// Only the dedicated logo editor may replace the current logo. Normal content
// saves carry forward the newest existing logo instead of a stale UI snapshot.
type LogoConfig=Pick<WebsiteConfig,'header'>;
const logoRevision=(config:LogoConfig|null|undefined)=>Number(config?.header?.logoRevision)||0;
function latestLogoConfig(published?:LogoConfig,draft?:LogoConfig):LogoConfig|undefined {
  const candidates=[published,draft].filter((v):v is LogoConfig=>!!v&&isSiteLogo(v.header?.logoImage));
  return candidates.sort((a,b)=>logoRevision(b)-logoRevision(a))[0];
}
function preserveLogo(config:WebsiteConfig,published?:LogoConfig,draft?:LogoConfig):WebsiteConfig{
  const latest=latestLogoConfig(published,draft);
  if(!latest)return config;
  return {...config,header:{...config.header,logoImage:latest.header.logoImage,logoRevision:latest.header.logoRevision||'0'}};
}
const SITE_LOGO_CACHE='ksol-published-site-logo-v1';
export function readCachedSiteLogo():string|null{
  try{const value=localStorage.getItem(SITE_LOGO_CACHE);return isSiteLogo(value)?value:null;}catch{return null;}
}
export function rememberPublishedSiteLogo(config:WebsiteConfig|null):string{
  const value=config?.header?.logoImage;
  if(isSiteLogo(value)){try{localStorage.setItem(SITE_LOGO_CACHE,value);}catch{/* storage is optional */}return value;}
  return readCachedSiteLogo()||INITIAL_SITE_LOGO;
}
export async function prepareSiteLogo(file:File):Promise<string>{
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size||file.size>5*1024*1024)throw new Error('Choose PNG, JPG or WebP up to 5 MB.');
  const image=await createImageBitmap(file);
  try{
    if(!image.width||!image.height||image.width*image.height>20000000)throw new Error('Image dimensions exceed the limit.');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=400;
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image processing unavailable.');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,400,400);
    const scale=400/Math.max(image.width,image.height),w=image.width*scale,h=image.height*scale;
    ctx.drawImage(image,(400-w)/2,(400-h)/2,w,h);
    for(const quality of [.9,.75,.6,.45]){const value=canvas.toDataURL('image/jpeg',quality);if(isSiteLogo(value))return value;}
    throw new Error('Logo is too large after compression.');
  }finally{image.close();}
}

export type WebsiteConfigVersion = {
  id: string;
  version_number: number;
  config: WebsiteConfig;
  status: 'draft' | 'published' | 'archived';
  created_at: string;
  published_at: string | null;
};

export async function getWebsiteConfigVersions(): Promise<WebsiteConfigVersion[]> {
  const { data, error } = await requireSupabase()
    .from('site_config_versions')
    .select('id,version_number,config,status,created_at,published_at')
    .order('version_number', { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as WebsiteConfigVersion[];
}

// Status screens do not need the embedded images or editor JSON.
export type WebsiteConfigVersionSummary = Omit<WebsiteConfigVersion,'config'>;
export async function getWebsiteConfigVersionSummaries(): Promise<WebsiteConfigVersionSummary[]> {
  const {data,error}=await requireSupabase().from('site_config_versions')
    .select('id,version_number,status,created_at,published_at')
    .order('version_number',{ascending:false}).limit(20);
  if(error)throw error;
  return (data??[]) as WebsiteConfigVersionSummary[];
}

// History displays visual metadata, not archived posters or brand images.
export type WebsiteVisualVersion = WebsiteConfigVersionSummary & {visualEditor:WebsiteConfig['visualEditor']|null};
export async function getWebsiteVisualVersions():Promise<WebsiteVisualVersion[]> {
  const {data,error}=await requireSupabase().from('site_config_versions')
    .select('id,version_number,status,created_at,published_at,visualEditor:config->visualEditor')
    .order('version_number',{ascending:false}).limit(20);
  if(error)throw error;
  return (data??[]) as WebsiteVisualVersion[];
}

// Resolve the current editable destination from fresh active rows.
export async function getCurrentWebsiteConfigVersion():Promise<WebsiteConfigVersion|null> {
  const rows=await getActiveWebsiteConfigVersions();
  return rows.find(v=>v.status==='draft')??rows.find(v=>v.status==='published')??null;
}

// Editors that only need the shared draft and live configuration must not
// download archived versions. Preserve fresh reads and the existing RLS.
export async function getActiveWebsiteConfigVersions(): Promise<WebsiteConfigVersion[]> {
  const {data,error}=await requireSupabase().from('site_config_versions')
    .select('id,version_number,config,status,created_at,published_at')
    .in('status',['draft','published'])
    .order('version_number',{ascending:false}).limit(20);
  if(error)throw error;
  return (data??[]) as WebsiteConfigVersion[];
}

// Only published configuration is cached, never drafts or private records.
// Each background refresh checks the small version marker instead of downloading
// the entire configuration (which can contain embedded images).
let publishedConfigRequest:Promise<WebsiteConfig|null>|null=null;
type PublishedConfigCache={id:string;version_number:number;published_at:string|null;config:WebsiteConfig|null};
let publishedConfigCache:PublishedConfigCache|null=null;
let publishedConfigCheckedAt=0;
const PUBLIC_CONFIG_CHECK_TTL=15000;
// Reuse only previously published public configuration after checking its
// version against the live, RLS-protected database. No student/auth data here.
const PUBLIC_CONFIG_STORAGE_KEY='ksol-public-config-v2:'+String(import.meta.env.VITE_SUPABASE_URL??'');
const PUBLIC_CONFIG_MAX_CHARS=2_000_000;
function readPublicConfigCache():PublishedConfigCache|null{
  try{
    const raw=localStorage.getItem(PUBLIC_CONFIG_STORAGE_KEY);
    if(!raw||raw.length>PUBLIC_CONFIG_MAX_CHARS)return null;
    const value=JSON.parse(raw) as PublishedConfigCache;
    if(!value||typeof value.id!=='string'||!Number.isSafeInteger(value.version_number)||
       (value.published_at!==null&&typeof value.published_at!=='string')||
       !value.config||typeof value.config!=='object'||Array.isArray(value.config))return null;
    return value;
  }catch{return null;}
}
function storePublicConfigCache(value:PublishedConfigCache|null){
  try{
    if(!value){localStorage.removeItem(PUBLIC_CONFIG_STORAGE_KEY);return;}
    const raw=JSON.stringify(value);
    if(raw.length<=PUBLIC_CONFIG_MAX_CHARS)localStorage.setItem(PUBLIC_CONFIG_STORAGE_KEY,raw);
    else localStorage.removeItem(PUBLIC_CONFIG_STORAGE_KEY);
  }catch{/* optional storage; normal network flow remains available */}
}

// Pages outside Home and Exams use the header, theme and Studio layout only.
// A projected result must never replace the complete, image-bearing cache.
let layoutRequest:Promise<WebsiteConfig|null>|null=null;
let layoutCache:PublishedConfigCache|null=null;
let layoutCheckedAt=0;
function clearPublishedCaches(){
  publishedConfigCache=null;publishedConfigCheckedAt=0;storePublicConfigCache(null);
  layoutCache=null;layoutCheckedAt=0;
}
function samePublication(a:Omit<PublishedConfigCache,'config'>,b:PublishedConfigCache){
  return a.id===b.id&&a.version_number===b.version_number&&a.published_at===b.published_at;
}
function layoutObject(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
function layoutFields<T extends string|boolean>(value:unknown,accept:(field:unknown)=>field is T):Record<string,T>{
  if(!layoutObject(value))return {};
  return Object.fromEntries(Object.entries(value).filter((entry):entry is [string,T]=>accept(entry[1])));
}
async function loadPublishedLayout():Promise<WebsiteConfig|null>{
  const client=requireSupabase();
  const cached=publishedConfigCache??readPublicConfigCache();
  if(cached||layoutCache){
    const {data:marker,error}=await client.from('site_config_versions')
      .select('id,version_number,published_at').eq('status','published').maybeSingle();
    if(error)throw error;
    if(!marker){clearPublishedCaches();return null;}
    if(cached&&samePublication(marker,cached)){
      publishedConfigCache=cached;
      publishedConfigCheckedAt=Date.now();
      return cached.config;
    }
    if(layoutCache&&samePublication(marker,layoutCache)){
      layoutCheckedAt=Date.now();
      return layoutCache.config;
    }
  }
  const {data,error}=await client.from('site_config_versions')
    .select('id,version_number,published_at,header:config->header,sections:config->sections,palette:config->palette,visualEditor:config->visualEditor')
    .eq('status','published').maybeSingle();
  if(error)throw error;
  if(!data){clearPublishedCaches();return null;}
  const {id,version_number,published_at,header,sections,palette,visualEditor}=data;
  const config:WebsiteConfig={
    hero:{},
    header:layoutFields(header,(field):field is string=>typeof field==='string'),
    sections:layoutFields(sections,(field):field is boolean=>typeof field==='boolean'),
    palette:typeof palette==='string'?palette:'',
    visualEditor:layoutObject(visualEditor)?visualEditor:undefined,
  };
  layoutCache={id,version_number,published_at,config};
  layoutCheckedAt=Date.now();
  return config;
}

export function getPublishedWebsiteConfig(scope:'full'|'layout'='full'): Promise<WebsiteConfig | null> {
  if(publishedConfigRequest)return publishedConfigRequest;
  if(publishedConfigCache&&Date.now()-publishedConfigCheckedAt<PUBLIC_CONFIG_CHECK_TTL)
    return Promise.resolve(publishedConfigCache.config);
  if(scope==='layout'){
    if(layoutRequest)return layoutRequest;
    if(layoutCache&&Date.now()-layoutCheckedAt<PUBLIC_CONFIG_CHECK_TTL)return Promise.resolve(layoutCache.config);
    layoutRequest=loadPublishedLayout().finally(()=>{layoutRequest=null;});
    return layoutRequest;
  }
  publishedConfigRequest=(async()=>{
    const client=requireSupabase();
    publishedConfigCache=publishedConfigCache??readPublicConfigCache();
    if(publishedConfigCache||import.meta.env.VITE_PUBLIC_BRAND_SNAPSHOT_ENABLED==='true'){
      const {data:marker,error:markerError}=await client.from('site_config_versions')
        .select('id,version_number,published_at').eq('status','published').maybeSingle();
      if(markerError)throw markerError;
      if(!marker){clearPublishedCaches();return null;}
      if(publishedConfigCache&&samePublication(marker,publishedConfigCache)){
        publishedConfigCheckedAt=Date.now();
        return publishedConfigCache.config;
      }
      const snapshot=await readPublicBrandSnapshot(marker);
      if(snapshot){
        // Recheck the live marker after static reads, in case publishing raced this load.
        const {data:latest,error:latestError}=await client.from('site_config_versions')
          .select('id,version_number,published_at').eq('status','published').maybeSingle();
        if(latestError)throw latestError;
        if(latest&&latest.id===marker.id&&latest.version_number===marker.version_number&&latest.published_at===marker.published_at){
          publishedConfigCache={...marker,config:snapshot};
          publishedConfigCheckedAt=Date.now();
          storePublicConfigCache(publishedConfigCache);
          return snapshot;
        }
      }
    }
    const { data, error } = await client
      .from('site_config_versions')
      .select('id,version_number,published_at,config')
      .eq('status', 'published')
      .maybeSingle();
    if (error) throw error;
    if(!data){clearPublishedCaches();return null;}
    publishedConfigCache={id:data.id,version_number:data.version_number,published_at:data.published_at,config:(data.config??null) as WebsiteConfig|null};
    layoutCache=null;layoutCheckedAt=0;
    publishedConfigCheckedAt=Date.now();
    storePublicConfigCache(publishedConfigCache);
    return publishedConfigCache?.config??null;
  })().finally(()=>{publishedConfigRequest=null;});
  return publishedConfigRequest;
}

export function subscribeToWebsiteConfigChanges(onChange: () => void): () => void {
  const client = requireSupabase();
  const channel = client
    .channel('published-website-config-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'site_config_versions' }, () => { clearPublishedCaches(); onChange(); })
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}

// Save only needs the latest logo/header, not archived or active poster JSON.
async function getActiveWebsiteLogoHeaders():Promise<{id:string;status:WebsiteConfigVersion['status'];header:WebsiteConfig['header']}[]> {
  const {data,error}=await requireSupabase().from('site_config_versions')
    .select('id,status,header:config->header')
    .in('status',['draft','published'])
    .order('version_number',{ascending:false}).limit(20);
  if(error)throw error;
  return (data??[]) as {id:string;status:WebsiteConfigVersion['status'];header:WebsiteConfig['header']}[];
}

export async function saveWebsiteConfigDraft(config: WebsiteConfig, replaceLogo=false): Promise<string> {
  const versions=await getActiveWebsiteLogoHeaders();
  const published=versions.find(v=>v.status==='published');
  const draft=versions.find(v=>v.status==='draft');
  if(replaceLogo){
    if(!isSiteLogo(config.header?.logoImage))throw new Error('Invalid website logo.');
    config={...config,header:{...config.header,logoRevision:String(Math.max(Date.now(),logoRevision(published)+1,logoRevision(draft)+1))}};
  }else{
    config=preserveLogo(config,published,draft);
  }
  const { data, error } = await requireSupabase().rpc('admin_save_site_config', { p_config: config });
  if (error) throw error;
  return data as string;
}

async function refreshDraftLogo(versionId:string):Promise<string>{
  // The normal publish/schedule check needs no poster payload.
  const versions=await getActiveWebsiteLogoHeaders();
  const draft=versions.find(v=>v.id===versionId&&v.status==='draft');
  if(!draft)throw new Error('Draft version not found.');
  const published=versions.find(v=>v.status==='published');
  const latest=latestLogoConfig(published,draft);
  if(!latest||(latest.header.logoImage===draft.header?.logoImage&&
    (latest.header.logoRevision||'0')===draft.header?.logoRevision))return versionId;
  // Only a logo reconciliation needs full content, and only for this draft.
  const {data,error}=await requireSupabase().from('site_config_versions')
    .select('id,config').eq('id',versionId).eq('status','draft').maybeSingle();
  if(error)throw error;
  if(!data||data.id!==versionId||!data.config)throw new Error('Draft version not found.');
  const current=data.config as WebsiteConfig;
  const config=preserveLogo(current,published,current);
  if(config.header?.logoImage===current.header?.logoImage&&config.header?.logoRevision===current.header?.logoRevision)return versionId;
  return saveWebsiteConfigDraft(config);
}

export async function publishWebsiteConfig(versionId: string): Promise<number> {
  versionId=await refreshDraftLogo(versionId);
  const { data, error } = await requireSupabase().rpc('admin_publish_site_config', { p_version_id: versionId });
  if (error) throw error;
  clearPublishedCaches();
  return Number(data);
}

/** Browser-local input is converted to ISO UTC before calling the admin-only scheduler RPC. */
export type StudioPublishSchedule = {
  id: string;
  source_version_id: string | null;
  scheduled_for: string;
  status: 'pending' | 'completed' | 'cancelled';
  created_at: string;
  completed_at: string | null;
  published_version_number: number | null;
};

export async function getStudioPublishSchedules(): Promise<StudioPublishSchedule[]> {
  const { data, error } = await requireSupabase()
    .from('studio_publish_schedules')
    .select('id,source_version_id,scheduled_for,status,created_at,completed_at,published_version_number')
    .order('created_at', { ascending: false }).limit(15);
  if (error) throw error;
  return (data || []) as StudioPublishSchedule[];
}

export async function scheduleStudioPublish(draftId: string, isoTime: string): Promise<string> {
  draftId=await refreshDraftLogo(draftId);
  const { data, error } = await requireSupabase().rpc('admin_schedule_studio_publish', {
    p_draft_id: draftId, p_publish_at: isoTime,
  });
  if (error) throw error;
  return data as string;
}

export async function cancelStudioPublish(scheduleId: string): Promise<boolean> {
  const { data, error } = await requireSupabase().rpc('admin_cancel_studio_publish', {
    p_schedule_id: scheduleId,
  });
  if (error) throw error;
  return Boolean(data);
}
