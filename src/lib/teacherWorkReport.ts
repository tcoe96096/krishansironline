export type WorkReport={kind:'materials'|'tests';drafts:number;approved:number;returned:number;pending:number};
export function workReport(kind:WorkReport['kind'],drafts:number,approved:number,returned:number,pending:number):WorkReport{
 if(![drafts,approved,returned,pending].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Incomplete teacher report');
 return {kind,drafts,approved,returned,pending};
}
export function workCsv(reports:WorkReport[]){
 return ['Work,Drafts,Submitted,Pending,Approved,Returned',...reports.map(r=>{
  const {kind,drafts,approved,returned,pending}=workReport(r.kind,r.drafts,r.approved,r.returned,r.pending);
  return [kind==='tests'?'Tests':'Study materials',drafts,approved+returned+pending,pending,approved,returned].join(',');
 })].join('\r\n');
}
