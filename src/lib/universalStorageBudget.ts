// Pure server-side planning helper. Not a provider hard cap; callers must
// serialize reservation and accounting in a transaction before issuing any URL.
export const R2_LIMITS={bytes:8_000_000_000,classA:800_000,classB:8_000_000} as const;
export type Usage={bytes:number;classA:number;classB:number};
export type Snapshot=Usage&{enabled:boolean;observedAt:number;windowStart:number;windowEnd:number};
export type BudgetResult={allowed:boolean;reason:string};
const valid=(v:number)=>Number.isSafeInteger(v)&&v>=0;
export function checkR2Budget(snapshot:Snapshot|null,outstanding:Usage,requested:Usage,now:number):BudgetResult{
 const deny=(reason:string):BudgetResult=>({allowed:false,reason});
 if(!snapshot?.enabled)return deny('Provider disabled');
 if(![now,snapshot.observedAt,snapshot.windowStart,snapshot.windowEnd].every(valid)
  ||snapshot.windowStart>=snapshot.windowEnd||now<snapshot.windowStart||now>=snapshot.windowEnd
  ||snapshot.observedAt<snapshot.windowStart||snapshot.observedAt>now||now-snapshot.observedAt>15*60*1000)return deny('Usage missing, stale or outside billing cycle');
 for(const k of ['bytes','classA','classB'] as const){
  if(![snapshot[k],outstanding[k],requested[k]].every(valid))return deny('Invalid usage');
  const total=snapshot[k]+outstanding[k]+requested[k];
  if(!Number.isSafeInteger(total)||total>R2_LIMITS[k])return deny('Internal limit reached: '+k);
 }
 if(requested.bytes===0&&requested.classA===0&&requested.classB===0)return deny('Empty reservation');
 return {allowed:true,reason:'Within internal planning targets; atomic reservation required'};
}
