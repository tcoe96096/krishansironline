CREATE OR REPLACE FUNCTION private.ksol_admin_student_identity_flags(p_ids uuid[])
 RETURNS TABLE(student_id uuid, google_verified boolean, same_name_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Admin permission required' using errcode='42501'; end if;
 if coalesce(cardinality(p_ids),0)>500 then raise exception 'Maximum 500 student IDs' using errcode='22023'; end if;
 return query
 with students as (
 select s.user_id, lower(regexp_replace(btrim(s.student_name),'[[:space:]]+',' ','g')) as name_key
 from public.student_profiles s join auth.users u on u.id=s.user_id
 where s.deleted_at is null and u.deleted_at is null
 and not exists(select 1 from public.user_roles r where r.user_id=s.user_id and lower(r.role)<>'student')
 ), name_counts as (
 select name_key,count(*) n from students where name_key<>'' group by name_key
 )
 select s.user_id,exists(select 1 from auth.identities i where i.user_id=s.user_id and i.provider='google' and i.identity_data->>'email_verified'='true'),coalesce(n.n,1::bigint)
 from students s left join name_counts n on n.name_key=s.name_key where s.user_id=any(p_ids);
end; $function$;

CREATE OR REPLACE FUNCTION public.ksol_admin_student_identity_flags(p_ids uuid[])
 RETURNS TABLE(student_id uuid, google_verified boolean, same_name_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select * from private.ksol_admin_student_identity_flags(p_ids);
$function$;

revoke all on function private.ksol_admin_student_identity_flags(uuid[]) from public,anon,authenticated,service_role;
revoke all on function public.ksol_admin_student_identity_flags(uuid[]) from public,anon,authenticated,service_role;
grant execute on function private.ksol_admin_student_identity_flags(uuid[]) to authenticated;
grant execute on function public.ksol_admin_student_identity_flags(uuid[]) to authenticated;
