-- Read-only inventory for existing authenticated admin Edge Function; not billing usage.
create function public.ksol_media_storage_inventory()
returns jsonb language sql stable security invoker set search_path=''
as $$
with counts as (
 select o.bucket_id,count(*) as objects,
 coalesce(sum(case when o.metadata->>'size' ~ '^[0-9]{1,15}$' then (o.metadata->>'size')::bigint else 0 end),0) as bytes,
 count(*) filter(where not coalesce(o.metadata->>'size' ~ '^[0-9]{1,15}$',false)) as unknown_sizes
 from storage.objects o group by o.bucket_id
), buckets as (
 select b.id as bucket, b.public as public_access,coalesce(c.objects,0) as objects,coalesce(c.bytes,0) as bytes,coalesce(c.unknown_sizes,0) as unknown_sizes
 from storage.buckets b left join counts c on c.bucket_id=b.id
)
select jsonb_build_object('observedAt',now(),'databaseBytes',pg_database_size(current_database()),
 'storageBytes',coalesce(sum(bytes),0),'objects',coalesce(sum(objects),0),'unknownSizes',coalesce(sum(unknown_sizes),0),
 'buckets',coalesce(jsonb_agg(to_jsonb(buckets) order by bytes desc,bucket),'[]'::jsonb)) from buckets;
$$;
revoke all on function public.ksol_media_storage_inventory() from public,anon,authenticated,service_role;
grant execute on function public.ksol_media_storage_inventory() to service_role;
