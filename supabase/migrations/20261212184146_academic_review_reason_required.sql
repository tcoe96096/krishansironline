alter table public.academic_review_requests add constraint academic_review_reason_required check(status='pending' or (reason is not null and length(btrim(reason))>0));
