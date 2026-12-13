-- REVIEW ONLY: coordinated release candidate. Do not apply until the OTP server and consent withdrawal have passed review.
BEGIN;
-- Service-only read-only preflight. The Auth trigger independently repeats validation.
CREATE FUNCTION public.ksol_validate_email_signup_v2(v_data jsonb)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $preflight$
DECLARE v_class text; v_name text; v_roll text; v_school text; v_state text; v_district text; v_area text; v_locality text; v_category text; v_mobile text; v_kind text; v_exams text[];
BEGIN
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
       or v_district is null or char_length(v_district)>80 or v_district ~ '[[:cntrl:]@/]'
       or v_area is null or v_area not in ('village','town','city')
       or v_locality is null or char_length(v_locality)>160 or v_locality ~ '[[:cntrl:]@/]'
       or v_mobile is null or v_mobile !~ '^[+]91[6-9][0-9]{9}$'
       or v_kind is null or v_kind not in ('adult_self','guardian') or (v_category='school' and v_kind<>'guardian')
       or v_data->'terms_accepted' is distinct from 'true'::jsonb
       or (v_kind='guardian' and v_data->'guardian_authorized' is distinct from 'true'::jsonb)
       or (v_kind='adult_self' and v_data->'guardian_authorized' is not null and v_data->'guardian_authorized' is distinct from 'false'::jsonb)
       or (v_data ? 'whatsapp_consent' and jsonb_typeof(v_data->'whatsapp_consent') is distinct from 'boolean')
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
      if exists(select 1 from public.student_profiles s where lower(btrim(s.school_name))=lower(v_school) and s.class_level=v_class and lower(btrim(s.roll_no))=lower(v_roll)) then
        raise exception 'Registration cannot be completed; contact support';
      end if;
    end if;

    RETURN true;
END;
$preflight$;
REVOKE ALL ON FUNCTION public.ksol_validate_email_signup_v2(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_validate_email_signup_v2(jsonb) TO service_role;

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
       or v_district is null or char_length(v_district)>80 or v_district ~ '[[:cntrl:]@/]'
       or v_area is null or v_area not in ('village','town','city')
       or v_locality is null or char_length(v_locality)>160 or v_locality ~ '[[:cntrl:]@/]'
       or v_mobile is null or v_mobile !~ '^[+]91[6-9][0-9]{9}$'
       or v_kind is null or v_kind not in ('adult_self','guardian') or (v_category='school' and v_kind<>'guardian')
       or v_data->'terms_accepted' is distinct from 'true'::jsonb
       or (v_kind='guardian' and v_data->'guardian_authorized' is distinct from 'true'::jsonb)
       or (v_kind='adult_self' and v_data->'guardian_authorized' is not null and v_data->'guardian_authorized' is distinct from 'false'::jsonb)
       or (v_data ? 'whatsapp_consent' and jsonb_typeof(v_data->'whatsapp_consent') is distinct from 'boolean')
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
    -- Only a trusted server-side OTP signup may enter this branch. Legacy signup remains unchanged.
    insert into public.student_profiles(user_id,student_name,learner_type,class_level,roll_no,school_name,education_board,course,institution_name,learning_interest,target_exam,additional_target_exams,country,state,district,area_type,locality_name,approval_status,account_status,approved_at,approval_note)
      values(new.id,v_name,v_category,v_class,case when v_category='school' then v_roll end,case when v_category='school' then v_school end,case when v_category='school' then nullif(btrim(v_data->>'education_board'),'') end,case when v_category='higher' then nullif(btrim(v_data->>'course'),'') end,case when v_category='higher' then nullif(btrim(v_data->>'institution_name'),'') end,case when v_category='general' then nullif(btrim(v_data->>'learning_interest'),'') end,v_exams[1],coalesce(v_exams[2:cardinality(v_exams)],array[]::text[]),'India',v_state,v_district,v_area,v_locality,'approved','active',now(),'Email OTP verified; required contact and terms acknowledged');
    insert into private.ksol_registration_contacts(student_id,mobile,contact_kind) values(new.id,v_mobile,v_kind);
    if v_data->'whatsapp_consent' = 'true'::jsonb then
      insert into private.ksol_whatsapp_contacts(student_id,mobile,contact_kind) values(new.id,v_mobile,v_kind);
    end if;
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
$function$;

-- Permit only the account owner to revoke their explicitly stored consent, including verified email accounts.
CREATE OR REPLACE FUNCTION private.ksol_set_my_whatsapp_contact(p_mobile text, p_kind text, p_consent boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid:=auth.uid(); p public.student_profiles%rowtype;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 IF p_consent IS NULL THEN RAISE EXCEPTION 'Explicit choice required' USING ERRCODE='22023'; END IF;
 IF p_consent IS FALSE THEN
  IF p_mobile IS NOT NULL OR p_kind IS NOT NULL THEN RAISE EXCEPTION 'Withdrawal requires empty contact details' USING ERRCODE='22023'; END IF;
  DELETE FROM private.ksol_whatsapp_contacts WHERE student_id=u;
  RETURN;
 END IF;
 SELECT * INTO p FROM public.student_profiles WHERE user_id=u FOR SHARE;
 IF NOT FOUND OR p.deleted_at IS NOT NULL OR p.account_status IS DISTINCT FROM 'active' OR p.approval_status IS DISTINCT FROM 'approved' OR NOT (coalesce(private.ksol_my_google_verification(),false) OR EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u AND a.email_confirmed_at IS NOT NULL AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<now()))) OR EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=u AND lower(role)<>'student') OR EXISTS(SELECT 1 FROM public.teacher_profiles WHERE user_id=u) THEN RAISE EXCEPTION 'Verified active student account required' USING ERRCODE='42501'; END IF;
 IF p_mobile IS NULL OR p_mobile !~ '^\+91[6-9][0-9]{9}$' OR p_kind IS NULL OR p_kind NOT IN ('adult_self','guardian') OR (p.learner_type='school' AND p_kind<>'guardian') THEN RAISE EXCEPTION 'Adult or guardian contact required' USING ERRCODE='22023'; END IF;
 INSERT INTO private.ksol_whatsapp_contacts(student_id,mobile,contact_kind) VALUES(u,p_mobile,p_kind)
 ON CONFLICT(student_id) DO UPDATE SET mobile=excluded.mobile,contact_kind=excluded.contact_kind,consent_at=now();
END; $function$;

REVOKE ALL ON FUNCTION private.ksol_set_my_whatsapp_contact(text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.ksol_set_my_whatsapp_contact(text,text,boolean) TO authenticated;

-- Owner-controlled release gate. Default disabled; separate reviewed release required.
CREATE TABLE private.ksol_email_signup_v2_release(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), enabled boolean NOT NULL DEFAULT false);
ALTER TABLE private.ksol_email_signup_v2_release ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ksol_email_signup_v2_release FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO private.ksol_email_signup_v2_release(singleton,enabled) VALUES(true,false);
CREATE FUNCTION public.ksol_email_signup_v2_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $ready$ SELECT coalesce((SELECT enabled FROM private.ksol_email_signup_v2_release WHERE singleton),false); $ready$;
REVOKE ALL ON FUNCTION public.ksol_email_signup_v2_ready() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_email_signup_v2_ready() TO service_role;

-- Legacy mirror accepts NULL for higher/general; authoritative category stays in student_profiles.
-- Preserve the existing behavior for every account without the trusted OTP marker.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (
    id,
    full_name,
    role,
    mobile_number,
    class_level,
    school_name,
    audience_type
  )
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      'Student'
    ),
    'student',
    new.raw_user_meta_data ->> 'mobile_number',
    nullif(new.raw_user_meta_data ->> 'class_level', '')::integer,
    new.raw_user_meta_data ->> 'school_name',
    CASE WHEN new.raw_app_meta_data->>'ksol_otp_signup_v2'='true'
      THEN CASE new.raw_user_meta_data->>'learner_type'
        WHEN 'school' THEN 'school'
        WHEN 'competitive' THEN 'competitive'
        ELSE NULL
      END
      ELSE coalesce(new.raw_user_meta_data->>'audience_type','school')
    END
  );

  return new;
end;
$function$;
COMMIT;
