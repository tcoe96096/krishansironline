-- Review-only additive logo configuration. Contains branding only, no student data.
BEGIN;
CREATE TABLE public.result_card_brand_logo (
 id integer PRIMARY KEY CHECK(id=1),
 image_data text CHECK(image_data IS NULL OR (octet_length(image_data)<=120000 AND image_data ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$')),
 updated_by uuid NOT NULL REFERENCES auth.users(id)
);
ALTER TABLE public.result_card_brand_logo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.result_card_brand_logo FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,image_data) ON public.result_card_brand_logo TO authenticated;
GRANT INSERT(id,image_data,updated_by),UPDATE(image_data,updated_by,id) ON public.result_card_brand_logo TO authenticated;
CREATE POLICY result_logo_read ON public.result_card_brand_logo FOR SELECT TO authenticated USING(id=1 AND (SELECT auth.uid()) IS NOT NULL);
CREATE POLICY result_logo_insert ON public.result_card_brand_logo FOR INSERT TO authenticated WITH CHECK(id=1 AND (SELECT public.is_super_admin()) IS TRUE AND updated_by=(SELECT auth.uid()));
CREATE POLICY result_logo_update ON public.result_card_brand_logo FOR UPDATE TO authenticated USING(id=1 AND (SELECT public.is_super_admin()) IS TRUE) WITH CHECK(id=1 AND (SELECT public.is_super_admin()) IS TRUE AND updated_by=(SELECT auth.uid()));
COMMIT;
