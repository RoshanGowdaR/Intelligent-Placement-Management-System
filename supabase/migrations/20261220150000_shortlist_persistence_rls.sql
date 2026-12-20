-- ==============================================================================
-- Ensure shortlist state persists across page refreshes & devices for recruiters.
-- Run once in Supabase Dashboard -> SQL Editor.
-- ==============================================================================

-- 1. Allow recruiters matched by user_id OR email to manage their company's drive_rounds
DROP POLICY IF EXISTS "Admin and Company recruiters can manage drive_rounds" ON public.drive_rounds;
CREATE POLICY "Admin and Company recruiters can manage drive_rounds"
ON public.drive_rounds
FOR ALL
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR company_id IN (
    SELECT c.id FROM public.companies c
    WHERE c.user_id = auth.uid()
       OR lower(COALESCE(c.email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
  )
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR company_id IN (
    SELECT c.id FROM public.companies c
    WHERE c.user_id = auth.uid()
       OR lower(COALESCE(c.email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
  )
);

-- 2. Allow recruiters matched by user_id OR email to read/write their company's round_participants
DROP POLICY IF EXISTS "Admin and Company recruiters can manage round_participants" ON public.round_participants;
CREATE POLICY "Admin and Company recruiters can manage round_participants"
ON public.round_participants
FOR ALL
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR drive_round_id IN (
    SELECT dr.id
    FROM public.drive_rounds dr
    JOIN public.companies c ON dr.company_id = c.id
    WHERE c.user_id = auth.uid()
       OR lower(COALESCE(c.email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
  )
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR drive_round_id IN (
    SELECT dr.id
    FROM public.drive_rounds dr
    JOIN public.companies c ON dr.company_id = c.id
    WHERE c.user_id = auth.uid()
       OR lower(COALESCE(c.email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
  )
);

-- 3. Allow recruiters to SELECT shortlist notifications for their own company
DROP POLICY IF EXISTS "Recruiters can view company shortlist notifications" ON public.notifications;
CREATE POLICY "Recruiters can view company shortlist notifications"
ON public.notifications
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR (
    type = 'shortlist'
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE (
        c.user_id = auth.uid()
        OR lower(COALESCE(c.email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
      )
      AND lower(COALESCE(notifications.title, '')) LIKE '%' || lower(c.name) || '%'
    )
  )
);

-- 4. Backfill round_participants from existing shortlist notifications (e.g., Anime Lover on TCS)
INSERT INTO public.round_participants (drive_round_id, student_id, status, recruiter_notes, evaluated_at)
SELECT DISTINCT dr1.id, n.user_id, 'qualified', 'Shortlisted (backfilled from shortlist notification)', n.created_at
FROM public.notifications n
JOIN public.companies c
  ON lower(COALESCE(n.title, '')) LIKE '%shortlisted%' || lower(c.name) || '%'
JOIN public.drive_rounds dr1
  ON dr1.company_id = c.id AND dr1.round_number = 1
WHERE n.type = 'shortlist'
ON CONFLICT (drive_round_id, student_id) DO UPDATE
SET status = 'qualified',
    recruiter_notes = COALESCE(public.round_participants.recruiter_notes, EXCLUDED.recruiter_notes);

INSERT INTO public.round_participants (drive_round_id, student_id, status, recruiter_notes)
SELECT DISTINCT dr2.id, n.user_id, 'pending', 'Shortlisted to Round 2 (backfilled from shortlist notification)'
FROM public.notifications n
JOIN public.companies c
  ON lower(COALESCE(n.title, '')) LIKE '%shortlisted%' || lower(c.name) || '%'
JOIN public.drive_rounds dr2
  ON dr2.company_id = c.id AND dr2.round_number = 2
WHERE n.type = 'shortlist'
ON CONFLICT (drive_round_id, student_id) DO NOTHING;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
