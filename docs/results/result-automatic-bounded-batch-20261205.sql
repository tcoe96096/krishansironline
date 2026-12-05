-- One signed run can process up to seven independent PDF jobs sequentially.
-- Each HTTP request still renders at most one PDF, with the original private lease.
ALTER TABLE private.ksol_result_github_dispatch ADD COLUMN slot integer NOT NULL DEFAULT 1 CHECK(slot BETWEEN 1 AND 7);
ALTER TABLE private.ksol_result_github_dispatch DROP CONSTRAINT ksol_result_github_dispatch_pkey;
ALTER TABLE private.ksol_result_github_dispatch ADD PRIMARY KEY(run_id,run_attempt,slot);
CREATE FUNCTION public.ksol_dispatch_automatic_result_slot(p_run_id text,p_run_attempt text,p_slot integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE n integer;
BEGIN
 IF p_run_id IS NULL OR p_run_id !~ '^[0-9]{1,24}$' OR p_run_attempt IS NULL OR p_run_attempt !~ '^[0-9]{1,8}$'
 OR p_slot IS NULL OR p_slot NOT BETWEEN 1 AND 7
 OR NOT EXISTS(SELECT 1 FROM private.ksol_result_auto_config WHERE id=1 AND enabled) THEN RETURN false; END IF;
 DELETE FROM private.ksol_result_github_dispatch WHERE dispatched_at<clock_timestamp()-interval '1 day';
 INSERT INTO private.ksol_result_github_dispatch(run_id,run_attempt,slot) VALUES(p_run_id,p_run_attempt,p_slot) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RETURN false; END IF;
 PERFORM private.ksol_enqueue_latest_result_cards();
 RETURN true;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_dispatch_automatic_result_slot(text,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_dispatch_automatic_result_slot(text,text,integer) TO service_role;
