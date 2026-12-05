-- Scoped official-result activation. One private rate row per authorized recipient.
CREATE TABLE private.ksol_result_download_rate (
 recipient_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 window_started timestamptz NOT NULL,
 requests integer NOT NULL CHECK(requests BETWEEN 1 AND 10)
);
ALTER TABLE private.ksol_result_download_rate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ksol_result_download_rate FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.ksol_take_result_download_slot(p_attempt_id uuid,p_expected_version integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_user uuid:=auth.uid(); v_now timestamptz:=clock_timestamp(); v_count integer;
BEGIN
 IF v_user IS NULL OR public.ksol_result_pdf_manifest(p_attempt_id,p_expected_version) IS NULL THEN
  RETURN FALSE;
 END IF;
 INSERT INTO private.ksol_result_download_rate AS r(recipient_id,window_started,requests)
 VALUES(v_user,v_now,1)
 ON CONFLICT(recipient_id) DO UPDATE SET
  window_started=CASE WHEN r.window_started<=v_now-interval '60 seconds' THEN v_now ELSE r.window_started END,
  requests=CASE WHEN r.window_started<=v_now-interval '60 seconds' THEN 1 ELSE r.requests+1 END
 WHERE r.window_started<=v_now-interval '60 seconds' OR r.requests<10
 RETURNING requests INTO v_count;
 RETURN v_count IS NOT NULL;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_take_result_download_slot(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_take_result_download_slot(uuid,integer) TO authenticated;
