create function public.ksol_finalize_verified_email_student(p_student_id uuid,p_email text,p_mobile text,p_guardian_authorized boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_profile public.student_profiles%rowtype;
begin
 if p_student_id is null or p_email is null or p_mobile is null or p_mobile !~ '^[+]91[6-9][0-9]{9}$' or p_guardian_authorized is distinct from true then
   raise exception 'Verified email and authorized guardian contact required' using errcode='22023';
 end if;
 if not exists(select 1 from auth.users u where u.id=p_student_id
   and lower(u.email)=lower(btrim(p_email)) and u.email_confirmed_at is not null
   and u.raw_app_meta_data->>'ksol_signup_source'='email_otp_v1'
   and u.raw_user_meta_data->>'mobile_number'=p_mobile
   and u.raw_user_meta_data->>'guardian_authorized'='true'
   and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
   and not exists(select 1 from public.user_roles r where r.user_id=u.id and lower(r.role)<>'student')) then
   raise exception 'Verified student account required' using errcode='42501';
 end if;
 select * into v_profile from public.student_profiles s where s.user_id=p_student_id for update;
 if not found or v_profile.learner_type<>'school' or v_profile.account_status<>'active' or v_profile.deleted_at is not null
   or v_profile.approval_status<> 'pending' or v_profile.state is null or v_profile.district is null then
   raise exception 'Eligible school profile required' using errcode='42501';
 end if;
 insert into private.ksol_registration_contacts(student_id,mobile,contact_kind)
 values(p_student_id,p_mobile,'guardian') on conflict(student_id) do nothing;
 if not exists(select 1 from private.ksol_registration_contacts c where c.student_id=p_student_id and c.mobile=p_mobile and c.contact_kind='guardian') then
   raise exception 'Contact does not match registration' using errcode='22023';
 end if;
 if v_profile.approval_status='pending' then
   update public.student_profiles set approval_status='approved',approved_at=now(),approval_note='Verified email OTP registration'
   where user_id=p_student_id and approval_status='pending';
 end if;
 return true;
end;
$$;
revoke all on function public.ksol_finalize_verified_email_student(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.ksol_finalize_verified_email_student(uuid,text,text,boolean) to service_role;
