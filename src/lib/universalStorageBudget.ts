// Advisory in the UI. The transfer worker makes the authoritative checks.
export const DRIVE_PART_BYTES=4*1024*1024;
export function canCopyDrivePart(status:{configured:boolean;enabled:boolean;budget:boolean;inventory:{remainingBytes:number}}|null,verified:boolean){
  return !!status && verified && status.configured===true && status.enabled===true && status.budget===true &&
    Number.isSafeInteger(status.inventory.remainingBytes) && status.inventory.remainingBytes>0;
}
