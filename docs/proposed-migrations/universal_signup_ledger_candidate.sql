-- REVIEW ONLY. Do not execute against a hosted project.
-- Proposed private ledger for universal signup proofs. No raw OTP or password.
begin;
create schema if not exists ksol_private;
revoke all on schema ksol_private from public, anon, authenticated;
create table ksol_private.universal_signup_proofs (
  id uuid primary key default gen_random_uuid(),
  email_key text not null check (length(email_key) between 3 and 254),
  purpose text not null check (purpose = 'universal_signup_v2'),
  otp_mac bytea not null check (octet_length(otp_mac) = 32),
  key_version smallint not null check (key_version > 0),
  state text not null default 'issued' check (state in ('issued','verified','claimed','completed','expired','revoked')),
  attempts smallint not null default 0 check (attempts between 0 and 5),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  verified_at timestamptz,
  claimed_at timestamptz,
  completed_at timestamptz,
  owner_uid uuid references auth.users(id) on delete restrict,
  request_key uuid not null unique,
  check (expires_at > issued_at and expires_at <= issued_at + interval '15 minutes'),
  check (state not in ('verified','claimed','completed') or verified_at is not null),
  check (state not in ('claimed','completed') or (owner_uid is not null and claimed_at is not null)),
  check (state <> 'completed' or completed_at is not null),
  unique (id, owner_uid)
);
alter table ksol_private.universal_signup_proofs enable row level security;
revoke all on table ksol_private.universal_signup_proofs from public, anon, authenticated;
create unique index universal_signup_one_open_proof
 on ksol_private.universal_signup_proofs(email_key,purpose)
 where state in ('issued','verified');
create index universal_signup_expiry
 on ksol_private.universal_signup_proofs(expires_at)
 where state in ('issued','verified');
create table ksol_private.universal_signup_jobs (
  proof_id uuid primary key,
  owner_uid uuid not null,
  profile_digest bytea not null check (octet_length(profile_digest)=32),
  state text not null check (state in ('pending','completed','conflict')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (proof_id,owner_uid)
    references ksol_private.universal_signup_proofs(id,owner_uid) on delete restrict
);
alter table ksol_private.universal_signup_jobs enable row level security;
revoke all on table ksol_private.universal_signup_jobs from public, anon, authenticated;
-- No client grants, no public RPC, no service grants in this candidate.
-- Adapter must use a dedicated trusted role with explicit grants after review.
commit;
