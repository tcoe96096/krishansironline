-- Student authorization hardening.
-- Removes the legacy permissive SELECT policy that bypassed lifecycle eligibility
-- and scopes support read receipts to the ticket requester or an administrator.
-- This migration is a candidate for controlled Supabase rollout; it is not
-- automatically applied by GitHub Pages.

DROP POLICY IF EXISTS "students read own attempts"
  ON public.test_attempts;

DROP POLICY IF EXISTS "support_receipt_insert"
  ON public.support_ticket_message_reads;

CREATE POLICY "support_receipt_insert"
  ON public.support_ticket_message_reads
  FOR INSERT
  TO authenticated
  WITH CHECK (
    reader_id = auth.uid()
    AND NOT COALESCE((auth.jwt()->>'is_anonymous')::boolean, false)
    AND EXISTS (
      SELECT 1
      FROM public.support_ticket_messages AS m
      JOIN public.support_tickets AS t
        ON t.id = m.ticket_id
      WHERE m.id = public.support_ticket_message_reads.message_id
        AND m.sender_id <> auth.uid()
        AND (
          t.requester_id = auth.uid()
          OR public.is_admin()
        )
    )
  );

COMMENT ON POLICY "support_receipt_insert"
  ON public.support_ticket_message_reads
  IS 'Only a ticket requester or administrator may mark another participant message as read.';
