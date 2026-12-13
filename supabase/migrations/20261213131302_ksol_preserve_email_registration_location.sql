create or replace function public.handle_new_student_profile()
returns trigger language plpgsql security definer set search_path='' as $$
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
begin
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
$$;
