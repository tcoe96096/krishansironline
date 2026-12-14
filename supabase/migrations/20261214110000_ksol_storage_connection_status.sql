-- KSOL Universal Storage V1: safe provider connection status for the admin manager.
-- Credentials remain in server secrets; this stores verification metadata only.
alter table ksol_media_private.provider_budget
  add column connection_state text not null default 'not_configured'
    check (connection_state in ('not_configured', 'pending', 'verified', 'error')),
  add column connection_verified_at timestamptz,
  add column usage_source text
    check (usage_source is null or usage_source in ('manual', 'provider_api')),
  add constraint provider_budget_verified_state_check
    check (connection_state <> 'verified' or connection_verified_at is not null),
  add constraint provider_budget_enablement_guard
    check (not enabled or (
      connection_state = 'verified'
      and connection_verified_at is not null
      and usage_source = 'provider_api'
    ));

create or replace function public.ksol_media_get_connection_status()
returns table (
  provider text,
  connection_state text,
  connection_verified_at timestamptz,
  route_enabled boolean,
  usage_source text,
  observed_at timestamptz,
  billing_window_start timestamptz,
  billing_window_end timestamptz,
  storage_bytes bigint,
  class_a_ops bigint,
  class_b_ops bigint,
  registered_objects bigint,
  registered_bytes numeric,
  active_reservations bigint,
  reserved_bytes numeric
)
language sql
stable
security definer
set search_path = ''
as $function$
  select b.provider,
         b.connection_state,
         b.connection_verified_at,
         b.enabled,
         b.usage_source,
         b.observed_at,
         b.billing_window_start,
         b.billing_window_end,
         b.storage_bytes,
         b.class_a_ops,
         b.class_b_ops,
         b.registered_objects,
         b.registered_bytes,
         b.active_reservations,
         b.reserved_bytes
    from (
      select p.provider,
             p.connection_state,
             p.connection_verified_at,
             p.enabled,
             p.usage_source,
             p.observed_at,
             p.billing_window_start,
             p.billing_window_end,
             p.storage_bytes,
             p.class_a_ops,
             p.class_b_ops,
             (select count(*)::bigint
                from ksol_media_private.media_registry as m
               where m.provider = p.provider) as registered_objects,
             (select coalesce(sum(m.byte_size), 0)::numeric
                from ksol_media_private.media_registry as m
               where m.provider = p.provider) as registered_bytes,
             (select count(*)::bigint
                from ksol_media_private.upload_reservation as r
               where r.provider = p.provider
                 and r.state = 'reserved'
                 and r.expires_at > statement_timestamp()) as active_reservations,
             (select coalesce(sum(r.reserved_bytes), 0)::numeric
                from ksol_media_private.upload_reservation as r
               where r.provider = p.provider
                 and r.state = 'reserved'
                 and r.expires_at > statement_timestamp()) as reserved_bytes
        from ksol_media_private.provider_budget as p
    ) as b
   order by b.provider;
$function$;

revoke all on function public.ksol_media_get_connection_status() from public, anon, authenticated;
grant execute on function public.ksol_media_get_connection_status() to service_role;
