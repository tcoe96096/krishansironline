import test from 'node:test';
import assert from 'node:assert/strict';
import {extractAuthCopy,restoreQuarantinedAuth} from './hosted-auth-restore.mjs';
const fixture=Buffer.from('SET x = y;\nCOPY auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at, id) FROM stdin;\nfixture\tfixture\t{}\temail\t\\N\t\\N\t\\N\tfixture\n\\.\nSELECT 99;\n');
test('extracts only COPY rows, not surrounding SQL or psql commands',()=>{
 const b=extractAuthCopy(fixture,'identities').toString();
 assert.ok(b.startsWith('COPY pg_temp.ksol_auth_identities '));
 assert.ok(b.endsWith('\n\\.\n'));
 assert.ok(!b.includes('SELECT 99'));
});
test('rejects unexpected or missing COPY columns',()=>{
 assert.throws(()=>extractAuthCopy(Buffer.from(fixture.toString().replace('provider_id, ','other, ')),'identities'));
 assert.throws(()=>extractAuthCopy(fixture,'users'));
 assert.throws(()=>extractAuthCopy(Buffer.from(fixture.toString().replace('\n\\.\n','\n')),'identities'));
});
test('rejects production or missing approval before subprocess',()=>{
 let calls=0;assert.throws(()=>restoreQuarantinedAuth({bytes:Buffer.from('PGDMPfixture'),env:{KSOL_RESTORE_TARGET_PROJECT_REF:'vsqwlkqqsxcehvdsdbna'},execute:()=>{calls++}}));assert.equal(calls,0);
});
