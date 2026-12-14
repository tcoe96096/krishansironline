// KSOL Universal Storage V1: pure routing policy, not a transport or authorization layer.
// External routing is fail-closed until verified server-side capabilities are supplied.
export type MediaKind='ppt'|'pdf'|'word'|'slide'|'video'|'public-image'|'private-record'|'backup';
export type Provider='supabase'|'r2'|'youtube'|'github-pages'|'encrypted-drive';
export type RoutingInput={kind:MediaKind;publicEducation:boolean;bytes:number;explicitPublicRelease?:boolean};
export type Capabilities={r2Ready:boolean;r2BudgetVerified:boolean;r2RemainingBytes:number;youtubeReady:boolean;staticPublishingReady:boolean;backupReady:boolean};
export const FREE_PLAN_TARGETS={supabaseDbMB:400,supabaseUncachedGB:4,supabaseCachedGB:4,r2StorageGB:8,r2ClassA:800000,r2ClassB:8000000,pagesBandwidthGB:80} as const;
export const UNCONNECTED:Capabilities={r2Ready:false,r2BudgetVerified:false,r2RemainingBytes:0,youtubeReady:false,staticPublishingReady:false,backupReady:false};
export type RoutingDecision={provider:Provider;state:'eligible'|'blocked';reason:string};
export function planMediaRoute(input:RoutingInput,cap:Capabilities=UNCONNECTED):RoutingDecision{
 const {kind,publicEducation,bytes,explicitPublicRelease}=input;
 const decision=(provider:Provider,ok:boolean,reason:string):RoutingDecision=>({provider,state:ok?'eligible':'blocked',reason});
 if(!Number.isSafeInteger(bytes)||bytes<=0)return decision('supabase',false,'Invalid file size');
 if(kind==='private-record')return decision('supabase',true,'Existing protected record workflow only');
 if(kind==='backup')return decision('encrypted-drive',cap.backupReady,'Encrypted backup workflow only');
 if(kind==='video')return decision('youtube',publicEducation&&cap.youtubeReady,'Public educational video only; no private video or Supabase fallback');
 if((kind==='public-image'||kind==='pdf')&&publicEducation&&explicitPublicRelease===true&&cap.staticPublishingReady)return decision('github-pages',true,'Explicitly approved independent public copy; permanent public access');
 if(['ppt','pdf','word','slide','public-image'].includes(kind)){
  return decision('r2',false,'Strict zero-cost lock; retain existing authorized storage without automatic migration');
 }
 return decision('supabase',false,'Unsupported material');
}
