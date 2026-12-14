/** Manual organization-level reading only. Never a provider billing or upload authorization. */
export type EgressReading = {uncached:string;cached:string;cycleStart:string;cycleEnd:string;observedAt:string};
export const validEgressGB=(v:string)=>typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1000000;
export const validEgressDay=(v:string)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function assessManualEgress(reading:EgressReading,now=Date.now()){
 const {uncached,cached,cycleStart,cycleEnd,observedAt}=reading;
 const validCycle=validEgressDay(cycleStart)&&validEgressDay(cycleEnd)&&cycleStart<cycleEnd;
 const start=validCycle?Date.parse(cycleStart+'T00:00:00Z'):NaN;
 const end=validCycle?Date.parse(cycleEnd+'T00:00:00Z'):NaN;
 const observed=Date.parse(observedAt);
 const fresh=validCycle&&Number.isFinite(now)&&now>=start&&now<end&&Number.isFinite(observed)&&observed>=start&&observed<end&&observed<=now&&now-observed<=86_400_000;
 const valid=validEgressGB(uncached)&&validEgressGB(cached);
 if(!valid||!fresh)return {status:'unconfirmed' as const,uncachedHeadroomMb:null,cachedHeadroomMb:null};
 // Round down and never represent an internal planning target as a provider cap.
 const headroom=(value:string)=>Math.max(0,Math.floor((4000-Number(value)*1000)+1e-9));
 const u=headroom(uncached),c=headroom(cached);
 return {status:u<100||c<100?'hold' as const:'review' as const,uncachedHeadroomMb:u,cachedHeadroomMb:c};
}
