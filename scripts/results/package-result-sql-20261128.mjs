// Review only: assemble the exact three Result modules into one atomic SQL file.
// No connection, deployment, secrets, or automatic execution.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const [out,mode]=process.argv.slice(2);
if(mode!==undefined&&mode!=='latest-five')throw Error('Unknown SQL package mode');
if(!out)throw new Error('Specify new staging output file');
const baseNames=[
 'result-template-production-CANDIDATE-DO-NOT-APPLY.sql',
 'result-generation-snapshot-20261127-CANDIDATE-DO-NOT-APPLY.sql',
 'result-private-publication-20261127-CANDIDATE-DO-NOT-APPLY.sql'
];
const names=mode==='latest-five'?[
 'result-latest-five-snapshot-20261204-CANDIDATE-DO-NOT-APPLY.sql',
 'result-latest-five-approval-20261204-CANDIDATE-DO-NOT-APPLY.sql',
 'result-barcode-verification-20261204-CANDIDATE-DO-NOT-APPLY.sql'
]:baseNames;
const guard=mode==='latest-five'?`DO $cumulative_guard$
BEGIN
 IF pg_catalog.to_regclass('private.ksol_result_release') IS NULL
 OR pg_catalog.to_regclass('public.result_card_templates') IS NULL
 OR pg_catalog.to_regclass('public.result_card_brand_logo') IS NULL
 OR pg_catalog.to_regclass('public.result_card_brand_assets') IS NULL
 OR pg_catalog.to_regprocedure('public.ksol_can_view_released_result(uuid,integer)') IS NULL
 OR pg_catalog.to_regprocedure('public.student_account_is_eligible(uuid)') IS NULL
 THEN RAISE EXCEPTION 'Required result catalog missing; stop'; END IF;
 IF pg_catalog.to_regprocedure('public.ksol_result_latest_five_snapshot(uuid,uuid)') IS NOT NULL
 OR pg_catalog.to_regprocedure('public.ksol_result_approve_latest_five_pdf(uuid,uuid,integer,text,uuid,jsonb)') IS NOT NULL
 OR pg_catalog.to_regprocedure('public.ksol_verify_my_result_barcode(text,integer,text)') IS NOT NULL
 THEN RAISE EXCEPTION 'Existing cumulative RPC detected; reconcile without overwrite'; END IF;
END;
$cumulative_guard$;
`:'';
const modules=names.map(name=>{
 const sql=readFileSync(join('docs/results',name),'utf8');
 const begins=[...sql.matchAll(/^BEGIN;[ \t]*$/gm)];
 const commits=[...sql.matchAll(/^COMMIT;[ \t]*$/gm)];
 if(begins.length!==1||commits.length!==1||begins[0].index>=commits[0].index)throw new Error('Transaction envelope changed: '+name);
 return '-- Source: '+name+'\n-- SHA256: '+createHash('sha256').update(sql).digest('hex')+'\n'+sql.replace(/^BEGIN;[ \t]*$/m,'').replace(/^COMMIT;[ \t]*$/m,'');
});
const body='-- REVIEW ONLY: DO NOT APPLY without verified recovery and authorization.\nBEGIN;\nSET LOCAL lock_timeout = \'5s\';\nSET LOCAL statement_timeout = \'60s\';\n' +guard+modules.join('\n')+'\nCOMMIT;\n';
writeFileSync(out,body,{flag:'wx',mode:0o600});
console.log('ATOMIC_RESULT_SQL_PACKAGE_STAGED');
