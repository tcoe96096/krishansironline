// Advisory in the UI. The transfer worker makes the authoritative checks.
export const DRIVE_PART_BYTES=4*1024*1024;
// Allow space for a full part and its 12-byte IV and 16-byte authentication tag.
// Older workers only attest to a single part, never a full batch.
export function driveBatchCapacity(check:{separateAccount?:unknown;privateFolder?:unknown;fits?:unknown;usableBytes?:unknown}|null){
  if(check?.separateAccount!==true||check.privateFolder!==true||check.fits!==true)return 0;
  if(check.usableBytes===undefined)return 1;
  if(typeof check.usableBytes!=='number'||!Number.isSafeInteger(check.usableBytes)||check.usableBytes<0)return 0;
  return Math.min(8,Math.floor(check.usableBytes/(DRIVE_PART_BYTES+28)));
}
export function canCopyDrivePart(status:{configured:boolean;enabled:boolean;budget:boolean;inventory:{remainingBytes:number}}|null,verified:boolean,egressStatus:'hold'|'review'|'unconfirmed'){
  return egressStatus==='review' && !!status && verified && status.configured===true && status.enabled===true && status.budget===true &&
    Number.isSafeInteger(status.inventory.remainingBytes) && status.inventory.remainingBytes>0;
}
