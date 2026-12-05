-- Only a server-verified GitHub Actions identity can call this service-only RPC.
-- One dispatch per signed run/attempt. No caller-provided student identity.
CREATE TABLE private.ksol_result_github_dispatch (
 run_id text NOT NULL CHECK(run_id ~ '^[0-9]{1,24}$'),
 run_attempt text NOT NULL CHECK(run_attempt ~ '^[0-9]{1,8}$'),
 dispatched_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(run_id,run_attempt)
);
ALTER TABLE private.ksol_result_github_dispatch ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ksol_result_github_dispatch FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.ksol_dispatch_automatic_result(p_run_id text,p_run_attempt text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE n integer;
BEGIN
 IF p_run_id IS NULL OR p_run_id !~ '^[0-9]{1,24}$' OR p_run_attempt IS NULL OR p_run_attempt !~ '^[0-9]{1,8}$'
 OR NOT EXISTS(SELECT 1 FROM private.ksol_result_auto_config WHERE id=1 AND enabled) THEN RETURN false; END IF;
 DELETE FROM private.ksol_result_github_dispatch WHERE dispatched_at<clock_timestamp()-interval '1 day';
 INSERT INTO private.ksol_result_github_dispatch(run_id,run_attempt) VALUES(p_run_id,p_run_attempt) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RETURN false; END IF;
 PERFORM private.ksol_enqueue_latest_result_cards();
 RETURN true;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_dispatch_automatic_result(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_dispatch_automatic_result(text,text) TO service_role;
