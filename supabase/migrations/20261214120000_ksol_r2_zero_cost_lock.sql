-- Strict ₹0 mode: block accidental R2 route activation at the database layer.
-- Existing R2 row is disabled; this adds no data changes.
alter table ksol_media_private.provider_budget
  add constraint provider_budget_r2_zero_cost_guard
  check (provider <> 'r2' or enabled = false);
