-- KSOL Universal Storage V1: atomic, fail-closed R2 reservation backend.
-- This migration adds server-only RPCs; it does not enable R2 or change existing records.
create or replace function public.ksol_media_reserve_r2_upload(
  p_idempotency_key uuid,
  p_reserved_bytes bigint
)
returns table (
  reservation_id uuid,
  reservation_state text,
  reservation_expires_at timestamptz,
  reused boolean
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_budget ksol_media_private.provider_budget%rowtype;
  v_existing ksol_media_private.upload_reservation%rowtype;
  v_now timestamptz := clock_timestamp();
  v_outstanding_bytes numeric;
  v_outstanding_class_a numeric;
  v_outstanding_class_b numeric;
begin
  if p_idempotency_key is null or p_reserved_bytes is null
     or p_reserved_bytes <= 0 or p_reserved_bytes > 8000000000 then
    raise exception 'Invalid reservation request' using errcode = '22023';
  end if;

  -- Serialize reservations for this provider before reading outstanding usage.
  select b.*
    into v_budget
    from ksol_media_private.provider_budget as b
   where b.provider = 'r2'
   for update;

  if not found then
    raise exception 'R2 budget record unavailable' using errcode = '55000';
  end if;

  -- Idempotent retry: never create a second reservation for the same key.
  select r.*
    into v_existing
    from ksol_media_private.upload_reservation as r
   where r.idempotency_key = p_idempotency_key
   for update;

  if found then
    if v_existing.provider <> 'r2'
       or v_existing.reserved_bytes <> p_reserved_bytes
       or v_existing.reserved_class_a <> 1
       or v_existing.reserved_class_b <> 0 then
      raise exception 'Idempotency key payload mismatch' using errcode = '22023';
    end if;

    return query
      select v_existing.id,
             case
               when v_existing.state = 'reserved' and v_existing.expires_at <= v_now then 'expired'
               else v_existing.state
             end,
             v_existing.expires_at,
             true;
    return;
  end if;

  -- Unknown, disabled, stale, future-dated or out-of-window usage fails closed.
  if v_budget.enabled is distinct from true
     or v_budget.observed_at is null
     or v_budget.billing_window_start is null
     or v_budget.billing_window_end is null
     or v_budget.storage_bytes is null
     or v_budget.class_a_ops is null
     or v_budget.class_b_ops is null
     or v_budget.billing_window_start >= v_budget.billing_window_end
     or v_now < v_budget.billing_window_start
     or v_now >= v_budget.billing_window_end
     or v_budget.observed_at < v_budget.billing_window_start
     or v_budget.observed_at > v_now
     or v_now - v_budget.observed_at > interval '15 minutes' then
    raise exception 'R2 usage snapshot unavailable or stale' using errcode = '55000';
  end if;

  select coalesce(sum(r.reserved_bytes), 0),
         coalesce(sum(r.reserved_class_a), 0),
         coalesce(sum(r.reserved_class_b), 0)
    into v_outstanding_bytes, v_outstanding_class_a, v_outstanding_class_b
    from ksol_media_private.upload_reservation as r
   where r.provider = 'r2'
     and r.state = 'reserved'
     and r.expires_at > v_now;

  if v_budget.storage_bytes::numeric + v_outstanding_bytes + p_reserved_bytes::numeric > 8000000000
     or v_budget.class_a_ops::numeric + v_outstanding_class_a + 1 > 800000
     or v_budget.class_b_ops::numeric + v_outstanding_class_b > 8000000 then
    raise exception 'R2 internal planning threshold reached' using errcode = 'P0001';
  end if;

  insert into ksol_media_private.upload_reservation (
    provider,
    idempotency_key,
    reserved_bytes,
    reserved_class_a,
    reserved_class_b,
    state,
    expires_at
  )
  values (
    'r2',
    p_idempotency_key,
    p_reserved_bytes,
    1,
    0,
    'reserved',
    v_now + interval '15 minutes'
  )
  returning ksol_media_private.upload_reservation.id,
            ksol_media_private.upload_reservation.state,
            ksol_media_private.upload_reservation.expires_at
       into reservation_id, reservation_state, reservation_expires_at;

  reused := false;
  return next;
end;
$function$;

create or replace function public.ksol_media_release_upload_reservation(
  p_reservation_id uuid
)
returns table (
  reservation_state text,
  reservation_expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_reservation ksol_media_private.upload_reservation%rowtype;
begin
  if p_reservation_id is null then
    raise exception 'Invalid reservation id' using errcode = '22023';
  end if;

  select r.*
    into v_reservation
    from ksol_media_private.upload_reservation as r
   where r.id = p_reservation_id
   for update;

  if not found or v_reservation.provider <> 'r2' then
    raise exception 'Reservation not found' using errcode = '22023';
  end if;

  if v_reservation.state = 'reserved' then
    update ksol_media_private.upload_reservation as r
       set state = 'released'
     where r.id = v_reservation.id
     returning r.state, r.expires_at
          into reservation_state, reservation_expires_at;
  else
    reservation_state := v_reservation.state;
    reservation_expires_at := v_reservation.expires_at;
  end if;

  return next;
end;
$function$;

revoke all on function public.ksol_media_reserve_r2_upload(uuid, bigint) from public, anon, authenticated;
revoke all on function public.ksol_media_release_upload_reservation(uuid) from public, anon, authenticated;
grant execute on function public.ksol_media_reserve_r2_upload(uuid, bigint) to service_role;
grant execute on function public.ksol_media_release_upload_reservation(uuid) to service_role;
