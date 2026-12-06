-- Public visitors may read published configuration only.
-- The existing authenticated admin policy retains all admin management permissions.
ALTER POLICY "Public reads published site config"
  ON public.site_config_versions
  USING (status = 'published');
