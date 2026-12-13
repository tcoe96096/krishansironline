create function private.ksol_complete_my_registration_contact(p_mobile text,p_kind text,p_authorized boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_category text;
begin
 if v_uid is null or p_authorized is distinct from true or p_mobile is null or p_mobile !~ '^[+]91[6-9][0-9]{9}$' or p_kind is null or p_kind not in ('guardian','adult_self') then
  raise exception 'Valid authorized adult contact required' using errcode='22023';
 end if;
 select s.learner_type into v_category from public.student_profiles s
 where s.user_id=v_uid and s.approval_status='approved' and s.account_status='active' and s.deleted_at is null
 and not exists(select 1 from public.user_roles r where r.user_id=v_uid and lower(r.role)<>'student');
 if not found or (v_category='school' and p_kind<>'guardian') then
  raise exception 'Contact completion is not available' using errcode='42501';
 end if;
 insert into private.ksol_registration_contacts(student_id,mobile,contact_kind) values(v_uid,p_mobile,p_kind)
 on conflict(student_id) do nothing;
 return found;
end;
$$;
revoke all on function private.ksol_complete_my_registration_contact(text,text,boolean) from public,anon,authenticated;
grant execute on function private.ksol_complete_my_registration_contact(text,text,boolean) to authenticated;
create function public.ksol_complete_my_registration_contact(p_mobile text,p_kind text,p_authorized boolean)
returns boolean language sql security invoker set search_path='' as $$
 select private.ksol_complete_my_registration_contact(p_mobile,p_kind,p_authorized);
$$;
revoke all on function public.ksol_complete_my_registration_contact(text,text,boolean) from public,anon,authenticated;
grant execute on function public.ksol_complete_my_registration_contact(text,text,boolean) to authenticated;
