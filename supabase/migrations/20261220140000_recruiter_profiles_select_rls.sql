-- ==============================================================================
-- Allow Recruiters (company role) to view student profiles in Candidate Roster,
-- Drive Reports, and Recruitment Command Center.
-- Run once in Supabase Dashboard -> SQL Editor.
-- ==============================================================================

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users admins and recruiters can view profiles" ON public.profiles;
CREATE POLICY "Users admins and recruiters can view profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'company'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR EXISTS (SELECT 1 FROM public.companies c WHERE c.user_id = auth.uid())
);

-- Also ensure recruiters can view test_attempts for tests belonging to their company
DROP POLICY IF EXISTS "Companies can view attempts for their tests" ON public.test_attempts;
CREATE POLICY "Companies can view attempts for their tests"
ON public.test_attempts FOR SELECT
TO authenticated
USING (
  student_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR EXISTS (
    SELECT 1 FROM public.tests t
    WHERE t.id = test_attempts.test_id
      AND (
        t.created_by = auth.uid()
        OR t.company_id IN (SELECT c.id FROM public.companies c WHERE c.user_id = auth.uid())
      )
  )
);

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
