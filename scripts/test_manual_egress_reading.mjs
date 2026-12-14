import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const source=readFileSync(new URL('../src/lib/manualEgressReading.ts',import.meta.url),'utf8');
const {assessManualEgress}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const now=Date.parse('2026-12-14T16:00:00Z');
const reading={uncached:'8.915',cached:'3.041',cycleStart:'2026-12-04',cycleEnd:'2027-01-04',observedAt:'2026-12-14T11:15:09Z'};
test('over-quota example shows no uncached headroom and separate cached allowance',()=>assert.deepEqual(assessManualEgress(reading,now),{status:'hold',uncachedHeadroomMb:0,cachedHeadroomMb:959}));
test('fresh low usage requires review, not authorization',()=>assert.deepEqual(assessManualEgress({...reading,uncached:'2.5',cached:'3.5'},now),{status:'review',uncachedHeadroomMb:1500,cachedHeadroomMb:500}));
test('old, unsaved, future and prior-cycle readings cannot show current headroom',()=>{
 for(const observedAt of ['', '2026-12-12T12:00:00Z','2026-12-15T12:00:00Z','2026-12-03T12:00:00Z']){
  assert.equal(assessManualEgress({...reading,observedAt},now).status,'unconfirmed');
 }
 assert.equal(assessManualEgress(reading,Date.parse('2027-01-04T00:00:00Z')).status,'unconfirmed');
});
test('invalid reading is unconfirmed and reserve enforced separately',()=>{
 assert.equal(assessManualEgress({...reading,cached:'NaN'},now).status,'unconfirmed');
 assert.equal(assessManualEgress({...reading,uncached:'2.5',cached:'3.901'},now).status,'hold');
});
