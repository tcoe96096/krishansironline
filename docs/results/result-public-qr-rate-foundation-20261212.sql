-- Additive production foundation, no student data and no public grants.
BEGIN;
CREATE SCHEMA ksol_qr_runtime;
REVOKE ALL ON SCHEMA ksol_qr_runtime FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA ksol_qr_runtime TO service_role;
CREATE TABLE ksol_qr_runtime.request_budget (
 id integer PRIMARY KEY CHECK(id=1),
 window_started timestamptz NOT NULL,
 requests integer NOT NULL CHECK(requests BETWEEN 0 AND 60)
);
ALTER TABLE ksol_qr_runtime.request_budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ksol_qr_runtime.request_budget FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,UPDATE ON ksol_qr_runtime.request_budget TO service_role;
INSERT INTO ksol_qr_runtime.request_budget VALUES(1,pg_catalog.clock_timestamp(),0);
CREATE FUNCTION public.ksol_result_public_allow_server()
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $$
DECLARE t timestamptz:=pg_catalog.clock_timestamp();
BEGIN
 UPDATE ksol_qr_runtime.request_budget
 SET window_started=CASE WHEN t>=window_started+interval '1 minute' THEN t ELSE window_started END,
 requests=CASE WHEN t>=window_started+interval '1 minute' THEN 1 ELSE requests+1 END
 WHERE id=1 AND (t>=window_started+interval '1 minute' OR requests<60);
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_result_public_allow_server() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_result_public_allow_server() TO service_role;
COMMIT;
