-- Only the watermark slot is protected and invalidates prepared reports.
-- Existing approved/released PDFs and examination marks are never touched.
CREATE OR REPLACE FUNCTION private.ksol_requeue_on_watermark_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF NEW.slot <> 'watermark' THEN RETURN NEW; END IF;
  IF NEW.image_data IS NULL THEN
    RAISE EXCEPTION 'Replace the published watermark with an image' USING ERRCODE='22023';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW.image_data IS NOT DISTINCT FROM OLD.image_data THEN RETURN NEW; END IF;
  END IF;
  UPDATE private.ksol_result_auto_queue q
     SET state='queued',enqueued_at=clock_timestamp(),request_key=gen_random_uuid(),
         claimed_at=NULL,claim_token=NULL,tries=0,prepared_sha256=NULL,
         prepared_snapshot=NULL,prepared_at=NULL
   WHERE q.state='prepared'
     AND q.prepared_snapshot#>>'{branding,watermark}' IS DISTINCT FROM NEW.image_data
     AND NOT EXISTS (SELECT 1 FROM private.ksol_result_release r WHERE r.attempt_id=q.attempt_id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.ksol_requeue_on_watermark_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER ksol_requeue_on_watermark_change
AFTER INSERT OR UPDATE OF image_data ON public.result_card_brand_assets
FOR EACH ROW EXECUTE FUNCTION private.ksol_requeue_on_watermark_change();
