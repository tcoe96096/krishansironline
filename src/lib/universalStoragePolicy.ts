export type MediaKind='ppt'|'pdf'|'word'|'slide'|'cover'|'video'|'public-image'|'private-record'|'backup';
export type Provider='google-drive'|'encrypted-drive';
export type RoutingInput={kind:MediaKind;bytes:number;publicEducation?:boolean;explicitPublicRelease?:boolean};
export type Capabilities={filesAccountVerified:boolean;privateFolderVerified:boolean;budgetVerified:boolean;backupReady:boolean};
export const UNCONNECTED:Capabilities={filesAccountVerified:false,privateFolderVerified:false,budgetVerified:false,backupReady:false};
export const FREE_PLAN_TARGETS={supabaseDbMB:400,supabaseUncachedGB:4,supabaseCachedGB:4,pagesBandwidthGB:80} as const;
export type RoutingDecision={provider:Provider;state:'eligible'|'blocked';reason:string};
// This plans binary storage only. Publication via a website or video link is a separate decision.
export function planMediaRoute(input:RoutingInput,cap:Capabilities=UNCONNECTED):RoutingDecision{
  const backup=input.kind==='backup';
  const provider=backup?'encrypted-drive':'google-drive';
  const valid=Number.isSafeInteger(input.bytes)&&input.bytes>0&&
    ['ppt','pdf','word','slide','cover','video','public-image','private-record','backup'].includes(input.kind);
  const ready=backup?cap.backupReady===true:
    cap.filesAccountVerified===true && cap.privateFolderVerified===true && cap.budgetVerified===true;
  return {provider,state:valid&&ready?'eligible':'blocked',reason:!valid?'Invalid object':
    !ready?'Storage checks pending':backup?'Backup account only':'Separate private files account'};
}
