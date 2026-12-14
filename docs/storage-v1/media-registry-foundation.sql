-- Additive, isolated foundation; no existing tables or objects modified.
create schema ksol_media_private;
revoke all on schema ksol_media_private from public, anon, authenticated, service_role;
create table ksol_media_private.media_registry (
 id uuid primary key default gen_random_uuid(),
 material_id uuid not null,
 provider text not null check(provider in ('supabase','r2','youtube','github-pages','encrypted-drive')),
 object_key text not null check(length(object_key) between 1 and 1024),
 kind text not null check(kind in ('ppt','pdf','word','slide','cover','video','public-image','private-record','backup')),
 visibility text not null default 'private' check(visibility in ('private','public-education')),
 allow_original_download boolean not null default false,
 byte_size bigint not null check(byte_size>0),
 sha256 text check(sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
 content_version integer not null default 1 check(content_version>0),
 migration_state text not null default 'planned' check(migration_state in ('planned','copied','verified','active','rolled-back')),
 verified_at timestamptz,
 created_at timestamptz not null default now(),
 unique(provider,object_key,content_version),
 check(migration_state not in ('verified','active') or (verified_at is not null and (provider='youtube' or sha256 is not null))),
 check(provider not in ('youtube','github-pages') or visibility='public-education'),
 check(kind not in ('private-record','backup') or (visibility='private' and provider in ('supabase','encrypted-drive'))),
 check(kind<>'video' or provider='youtube')
);
create table ksol_media_private.provider_budget (
 provider text primary key check(provider in ('r2','youtube','github-pages')),
 enabled boolean not null default false,
 billing_window_start timestamptz,
 billing_window_end timestamptz,
 observed_at timestamptz,
 storage_bytes bigint check(storage_bytes>=0),
 class_a_ops bigint check(class_a_ops>=0),
 class_b_ops bigint check(class_b_ops>=0),
 check(billing_window_end is null or billing_window_start is not null and billing_window_end>billing_window_start)
);
insert into ksol_media_private.provider_budget(provider) values ('r2'),('youtube'),('github-pages');
create table ksol_media_private.upload_reservation (
 id uuid primary key default gen_random_uuid(),
 provider text not null references ksol_media_private.provider_budget(provider),
 idempotency_key uuid not null unique,
 reserved_bytes bigint not null check(reserved_bytes>0),
 reserved_class_a bigint not null default 0 check(reserved_class_a>=0),
 reserved_class_b bigint not null default 0 check(reserved_class_b>=0),
 state text not null default 'reserved' check(state in ('reserved','consumed','released','reconciled')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 check(expires_at>created_at)
);
alter table ksol_media_private.media_registry enable row level security;
alter table ksol_media_private.provider_budget enable row level security;
alter table ksol_media_private.upload_reservation enable row level security;
revoke all on all tables in schema ksol_media_private from public, anon, authenticated, service_role;
-- No client policies, public RPC, external credentials, or active routes in V1 foundation.
