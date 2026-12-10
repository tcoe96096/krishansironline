-- Applied to production on 2026-12-10 after catalogue and access preflight.
-- Authenticated only; owner and student eligibility checks remain in the RPCs.
grant execute on function private.ksol_read_mobile_exam_snapshot(uuid) to authenticated;
grant execute on function public.ksol_read_mobile_exam_snapshot(uuid) to authenticated;
grant execute on function public.ksol_start_mobile_exam(text) to authenticated;
