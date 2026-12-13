-- REVIEW ONLY: do not execute or deploy this candidate.
-- Requires reviewed OTP endpoint, auto-approval decision verification, and WhatsApp opt-in/withdrawal compatibility.
CREATE OR REPLACE FUNCTION public.handle_new_student_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_class text;
  v_name text;
  v_roll text;
  v_school text;
  v_country text;
  v_state text;
  v_district text;
  v_area text;
  v_locality text;
  v_pin text;
  v_data jsonb;
  v_category text;
  v_mobile text;
  v_kind text;
  v_exams text[];
begin
  -- Trusted marker reserved for the reviewed server-side OTP signup endpoint.
  -- Self-editable user metadata must never grant approval.
  if new.raw_app_meta_data->>'ksol_otp_signup_v2' = 'true' then
    if new.email_confirmed_at is null or nullif(btrim(new.email),'') is null then
      raise exception 'Verified email required';
    end if;
    v_data := new.raw_user_meta_data;
    v_category := v_data->>'learner_type';
    v_class := nullif(btrim(v_data->>'student_class'),'');
    v_name := nullif(btrim(v_data->>'full_name'),'');
    v_school := nullif(btrim(v_data->>'school_name'),'');
    v_roll := nullif(btrim(v_data->>'roll_no'),'');
    v_state := nullif(btrim(v_data->>'state'),'');
    v_district := nullif(btrim(v_data->>'district'),'');
    v_area := v_data->>'area_type';
    v_locality := nullif(btrim(v_data->>'locality_name'),'');
    v_mobile := v_data->>'mobile_number';
    v_kind := v_data->>'contact_kind';
    if jsonb_typeof(v_data->'target_exams') is distinct from 'array' then raise exception 'Invalid exams'; end if;
    select coalesce(array_agg(x order by ord),array[]::text[]) into v_exams
      from jsonb_array_elements_text(v_data->'target_exams') with ordinality a(x,ord);
    if v_name is null or char_length(v_name)>120 or v_category is null or v_category not in ('school','competitive','higher','general')
       or not exists(select 1 from private.ksol_registration_categories() c where c.category=v_category and c.enabled)
       or v_state is null or v_state not in ('Andaman and Nicobar Islands','Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu and Kashmir','Jharkhand','Karnataka','Kerala','Ladakh','Lakshadweep','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Puducherry','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal')
       or v_district is null or char_length(v_district)>80 or v_district ~ '[[:cntrl:]0-9@/]'
       or v_area is null or v_area not in ('village','town','city')
       or v_locality is null or char_length(v_locality)>160 or v_locality ~ '[[:cntrl:]@/]'
       or v_mobile is null or v_mobile !~ '^[+]91[6-9][0-9]{9}(new.raw_user_meta_data ->> 'account_type', '') <> 'student' then
    return new;
  end if;
  v_class := btrim(coalesce(new.raw_user_meta_data ->> 'student_class', ''));
  v_name := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_roll := btrim(coalesce(new.raw_user_meta_data ->> 'roll_no', ''));
  v_school := btrim(coalesce(new.raw_user_meta_data ->> 'school_name', ''));
  if v_class not in ('6','7','8','9','10','11','12') or v_name = '' or v_roll = '' or v_school = '' then
    raise exception 'Student registration details are incomplete or invalid';
  end if;
  v_country := coalesce(nullif(left(btrim(new.raw_user_meta_data->>'country'),80),''),'India');
  v_state := nullif(left(btrim(new.raw_user_meta_data->>'state'),80),'');
  v_district := nullif(left(btrim(new.raw_user_meta_data->>'district'),80),'');
  v_area := nullif(btrim(new.raw_user_meta_data->>'area_type'),'');
  v_locality := nullif(left(btrim(new.raw_user_meta_data->>'locality_name'),160),'');
  v_pin := nullif(btrim(new.raw_user_meta_data->>'pin_code'),'');
  if v_area not in ('village','city','town','other') then v_area := null; end if;
  if v_pin !~ '^[0-9]{6}$' then v_pin := null; end if;
  -- Self-declared metadata supplies profile details only, never an approval or role.
  insert into public.student_profiles
    (user_id,student_name,class_level,roll_no,school_name,country,state,district,area_type,locality_name,pin_code)
  values
    (new.id,left(v_name,200),v_class,left(v_roll,200),left(v_school,200),v_country,v_state,v_district,v_area,v_locality,v_pin);
  return new;
end;
$function$

       or v_kind is null or v_kind not in ('adult_self','guardian') or (v_category='school' and v_kind<>'guardian')
       or v_data->'terms_accepted' is distinct from 'true'::jsonb or v_data->'guardian_authorized' is distinct from 'true'::jsonb
       or (v_category='school' and (v_class is null or v_class not in ('6','7','8','9','10','11','12')))
       or (v_category<>'school' and v_class is not null)
       or coalesce(char_length(v_school),0)>160 or coalesce(char_length(v_roll),0)>40
       or (v_category='higher' and nullif(btrim(v_data->>'course'),'') is null)
       or (v_category='competitive' and cardinality(v_exams)=0)
       or cardinality(v_exams)>11
       or exists(select 1 from unnest(v_exams) x where x is null or not private.ksol_active_exam_target(x))
       or (select count(distinct x) from unnest(v_exams) x)<>cardinality(v_exams)
       or (cardinality(v_exams)>0 and not exists(select 1 from private.ksol_registration_categories() c where c.category='competitive' and c.enabled))
    then raise exception 'Invalid unified registration details'; end if;
    if v_category='school' and v_school is not null and v_roll is not null then
      perform pg_advisory_xact_lock(hashtextextended(lower(v_school)||':'||v_class||':'||lower(v_roll),0));
      if exists(select 1 from public.student_profiles s where lower(btrim(s.school_name))=lower(v_school) and s.class_level=v_class and lower(btrim(s.roll_no))=lower(v_roll)) then
        raise exception 'Registration cannot be completed; contact support';
      end if;
    end if;
    -- Pending by default in this review-only candidate; auto-approval policy requires separate verification.
    insert into public.student_profiles(user_id,student_name,learner_type,class_level,roll_no,school_name,education_board,course,institution_name,learning_interest,target_exam,additional_target_exams,country,state,district,area_type,locality_name)
      values(new.id,v_name,v_category,v_class,case when v_category='school' then v_roll end,case when v_category='school' then v_school end,case when v_category='school' then nullif(btrim(v_data->>'education_board'),'') end,case when v_category='higher' then nullif(btrim(v_data->>'course'),'') end,case when v_category='higher' then nullif(btrim(v_data->>'institution_name'),'') end,case when v_category='general' then nullif(btrim(v_data->>'learning_interest'),'') end,v_exams[1],coalesce(v_exams[2:cardinality(v_exams)],array[]::text[]),'India',v_state,v_district,v_area,v_locality);
    insert into private.ksol_registration_contacts(student_id,mobile,contact_kind) values(new.id,v_mobile,v_kind);
    -- Optional consent cannot be silently ignored; release remains blocked until withdrawal works.
    if v_data->'whatsapp_consent' = 'true'::jsonb then raise exception 'WhatsApp consent rollout not ready'; end if;
    return new;
  end if;
  if coalesce(new.raw_user_meta_data ->> 'account_type', '') <> 'student' then
    return new;
  end if;
  v_class := btrim(coalesce(new.raw_user_meta_data ->> 'student_class', ''));
  v_name := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_roll := btrim(coalesce(new.raw_user_meta_data ->> 'roll_no', ''));
  v_school := btrim(coalesce(new.raw_user_meta_data ->> 'school_name', ''));
  if v_class not in ('6','7','8','9','10','11','12') or v_name = '' or v_roll = '' or v_school = '' then
    raise exception 'Student registration details are incomplete or invalid';
  end if;
  v_country := coalesce(nullif(left(btrim(new.raw_user_meta_data->>'country'),80),''),'India');
  v_state := nullif(left(btrim(new.raw_user_meta_data->>'state'),80),'');
  v_district := nullif(left(btrim(new.raw_user_meta_data->>'district'),80),'');
  v_area := nullif(btrim(new.raw_user_meta_data->>'area_type'),'');
  v_locality := nullif(left(btrim(new.raw_user_meta_data->>'locality_name'),160),'');
  v_pin := nullif(btrim(new.raw_user_meta_data->>'pin_code'),'');
  if v_area not in ('village','city','town','other') then v_area := null; end if;
  if v_pin !~ '^[0-9]{6}$' then v_pin := null; end if;
  -- Self-declared metadata supplies profile details only, never an approval or role.
  insert into public.student_profiles
    (user_id,student_name,class_level,roll_no,school_name,country,state,district,area_type,locality_name,pin_code)
  values
    (new.id,left(v_name,200),v_class,left(v_roll,200),left(v_school,200),v_country,v_state,v_district,v_area,v_locality,v_pin);
  return new;
end;
$function$
;
