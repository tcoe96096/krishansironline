-- REVIEW ONLY; run only on a disposable local database after candidate DDL.
begin;
select plan(12);
select has_table('ksol_private','universal_signup_proofs','proof ledger exists');
select has_table('ksol_private','universal_signup_jobs','retry ledger exists');
select ok(not has_schema_privilege('anon','ksol_private','usage'),'anon has no schema usage');
select ok(not has_schema_privilege('authenticated','ksol_private','usage'),'authenticated has no schema usage');
select ok(not has_table_privilege('anon','ksol_private.universal_signup_proofs','select'),'anon cannot read proofs');
select ok(not has_table_privilege('authenticated','ksol_private.universal_signup_proofs','insert'),'authenticated cannot issue proofs');
select ok(not has_table_privilege('anon','ksol_private.universal_signup_jobs','update'),'anon cannot update jobs');
select ok(not has_table_privilege('authenticated','ksol_private.universal_signup_jobs','select'),'authenticated cannot read jobs');
select ok((select relrowsecurity from pg_class where oid='ksol_private.universal_signup_proofs'::regclass),'proof RLS enabled');
select ok((select relrowsecurity from pg_class where oid='ksol_private.universal_signup_jobs'::regclass),'job RLS enabled');
select throws_ok($$insert into ksol_private.universal_signup_proofs(email_key,purpose,otp_mac,key_version,request_key,expires_at) values ('test@example.invalid','recovery',decode(repeat('00',32),'hex'),1,gen_random_uuid(),now()+interval '5 minutes')$$,'23514',null,'recovery purpose rejected');
select throws_ok($$insert into ksol_private.universal_signup_proofs(email_key,purpose,otp_mac,key_version,request_key,expires_at) values ('test@example.invalid','universal_signup_v2',decode(repeat('00',31),'hex'),1,gen_random_uuid(),now()+interval '5 minutes')$$,'23514',null,'wrong MAC length rejected');
select * from finish();
rollback;
