-- Review-only one-use scheduler dispatch authorization. No static secret.
-- pg_net sends only short-lived token and a public anon JWT; never service keys or PII.
CREATE TABLE private.ksol_result_worker_dispatch (
 id integer PRIMARY KEY CHECK(id=1),
 token_sha256 bytea NOT NULL CHECK(octet_length(token_sha256)=32),
 expires_at timestamptz NOT NULL
);
ALTER TABLE private.ksol_result_worker_dispatch ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ksol_result_worker_dispatch FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.ksol_consume_result_dispatch(p_token text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE n integer;
BEGIN
 IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' OR NOT EXISTS(SELECT 1 FROM private.ksol_result_auto_config WHERE id=1 AND enabled) THEN RETURN false; END IF;
 DELETE FROM private.ksol_result_worker_dispatch
 WHERE id=1 AND expires_at>=clock_timestamp() AND token_sha256=extensions.digest(p_token,'sha256');
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n=1;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_consume_result_dispatch(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_consume_result_dispatch(text) TO service_role;
-- Scheduler wrapper and public anon JWT are configured on the hosted target only.
-- One-use token is stored as a digest; no auth identity or release grant.
