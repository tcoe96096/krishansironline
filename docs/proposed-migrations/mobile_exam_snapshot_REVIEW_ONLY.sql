-- REVIEW ONLY. Do not apply to production or expose the private draft schema.
-- Read the exact question order frozen at attempt initialization; no mutation.
-- A narrowly scoped SECURITY DEFINER bridge is required to read the private table.
begin;
create or replace function public.ksol_read_mobile_exam_snapshot(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $fn$
declare
  a public.test_attempts%rowtype;
  d ksol_exam_private.attempt_drafts%rowtype;
  q jsonb; projected jsonb:='[]'::jsonb;
  en jsonb; hi jsonb; p_en text; p_hi text; qid text;
  now_at timestamptz; ids text[]:=array[]::text[];
begin
  if auth.uid() is null or not public.student_account_is_eligible(auth.uid()) then
    raise exception 'Not eligible' using errcode='42501';
  end if;
  select * into a from public.test_attempts
    where id=p_attempt_id and student_id=auth.uid();
  if not found or a.status<>'in_progress' or a.expires_at<=clock_timestamp() then
    raise exception 'No active attempt' using errcode='42501';
  end if;
  select * into d from ksol_exam_private.attempt_drafts where attempt_id=a.id;
  if not found or d.revision<1 or jsonb_typeof(d.questions)<>'array'
    or jsonb_array_length(d.questions) not between 1 and 500 then
    raise exception 'Snapshot unavailable';
  end if;
  for q in select value from jsonb_array_elements(d.questions) loop
    if coalesce(q->>'type','mcq')<>'mcq' then raise exception 'Unsupported question type'; end if;
    qid:=q->>'id'; p_en:=q->'question'->>'en'; p_hi:=q->'question'->>'hi';
    en:=q->'options'->'en'; hi:=q->'options'->'hi';
    if qid is null or length(qid) not between 1 and 200
      or p_en is null or length(p_en) not between 1 and 12000
      or jsonb_typeof(en) is distinct from 'array' then raise exception 'Invalid question'; end if;
    if jsonb_array_length(en) not between 2 and 8 or exists(
      select 1 from jsonb_array_elements(en) x where jsonb_typeof(x)<>'string' or length(btrim(x#>>'{}')) not between 1 and 4000
    ) then raise exception 'Invalid options'; end if;
    if btrim(qid)='' or btrim(p_en)='' or qid=any(ids) then raise exception 'Invalid or duplicate question'; end if;
    ids:=array_append(ids,qid);
    -- Separate passages require an explicit verified schema before mobile start.
    if q ? 'passage' or q ? 'passageText' or q ? 'passage_id' then raise exception 'Unsupported separate passage'; end if;
    -- Rebuild each field, never return the original question object.
    -- Hindi is optional, but its option positions must align.
    if jsonb_typeof(hi) is distinct from 'array' then hi:=null;
    elsif jsonb_array_length(hi)<>jsonb_array_length(en) or exists(
      select 1 from jsonb_array_elements(hi) x where jsonb_typeof(x)<>'string' or length(x#>>'{}') not between 1 and 4000
    ) then hi:=null;
    end if;
    if p_hi is null or length(p_hi) not between 1 and 12000 then p_hi:=null; end if;
    projected:=projected||jsonb_build_array(jsonb_build_object(
      'id',qid,'prompt_en',p_en,'prompt_hi',p_hi,'options_en',en,'options_hi',hi
    ));
  end loop;
  if octet_length(projected::text)>750000 then raise exception 'Snapshot too large'; end if;
  now_at:=clock_timestamp();
  if now_at>=a.expires_at then raise exception 'No active attempt' using errcode='42501'; end if;
  return jsonb_build_object('attempt_id',a.id,'test_id',a.test_id,'expires_at',a.expires_at,
    'server_now',now_at,'revision',d.revision,'answers',d.answers,'questions',projected);
end;
$fn$;
revoke all on function public.ksol_read_mobile_exam_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.ksol_read_mobile_exam_snapshot(uuid) to authenticated;
commit;
-- Before activation: isolated synthetic ownership/expiry/role/anonymous checks,
-- allowlist shape and question order checks, no key/explanation fields, advisors,
-- verify reading is non-mutating, no real attempts or production changes.
