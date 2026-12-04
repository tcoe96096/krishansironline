-- Additive branding-only migration; no changes to student records.
BEGIN;
CREATE TABLE public.result_card_brand_assets (
 slot text PRIMARY KEY CHECK(slot IN ('right_logo','watermark','signature')),
 image_data text CHECK(image_data IS NULL OR (octet_length(image_data)<=120000 AND image_data ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$')),
 updated_by uuid NOT NULL REFERENCES auth.users(id)
);
ALTER TABLE public.result_card_brand_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.result_card_brand_assets FROM PUBLIC,anon,authenticated;
GRANT SELECT(slot,image_data) ON public.result_card_brand_assets TO authenticated;
GRANT INSERT(slot,image_data,updated_by),UPDATE(slot,image_data,updated_by) ON public.result_card_brand_assets TO authenticated;
CREATE POLICY assets_read ON public.result_card_brand_assets FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
CREATE POLICY assets_insert ON public.result_card_brand_assets FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_super_admin()) IS TRUE AND updated_by=(SELECT auth.uid()));
CREATE POLICY assets_update ON public.result_card_brand_assets FOR UPDATE TO authenticated USING ((SELECT public.is_super_admin()) IS TRUE) WITH CHECK ((SELECT public.is_super_admin()) IS TRUE AND updated_by=(SELECT auth.uid()));
COMMIT;
