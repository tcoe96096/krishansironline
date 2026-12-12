-- Candidate only, do not apply automatically.
-- Bounded global request budget; no token/IP logs or unbounded rows.
BEGIN;
CREATE TABLE private.ksol_result_public_rate (
 id integer PRIMARY KEY CHECK(id=1),
 window_started timestamptz NOT NULL,
 requests integer NOT NULL CHECK(requests BETWEEN 0 AND 60)
);
ALTER TABLE private.ksol_result_public_rate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ksol_result_public_rate FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,UPDATE ON private.ksol_result_public_rate TO service_role;
INSERT INTO private.ksol_result_public_rate VALUES(1,pg_catalog.clock_timestamp(),0);
CREATE FUNCTION public.ksol_result_public_allow_server()
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $$
DECLARE
 t timestamptz:=pg_catalog.clock_timestamp();
BEGIN
 UPDATE private.ksol_result_public_rate
 SET window_started=CASE WHEN t>=window_started+interval '1 minute' THEN t ELSE window_started END,
 requests=CASE WHEN t>=window_started+interval '1 minute' THEN 1 ELSE requests+1 END
 WHERE id=1 AND (t>=window_started+interval '1 minute' OR requests<60);
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_result_public_allow_server() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_result_public_allow_server() TO service_role;
COMMIT;
-- Global limit is deliberately conservative; may temporarily deny legitimate traffic under abuse.
-- Add a trusted ingress limit if justified; do not trust a caller-provided forwarding header.
