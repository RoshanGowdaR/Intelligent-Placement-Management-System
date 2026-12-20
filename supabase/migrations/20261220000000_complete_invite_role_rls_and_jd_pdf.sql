-- ==============================================================================
-- Complete Invite Role Claim, Recruiter Onboarding RLS, and JD PDF Storage
-- Run this script once in the Supabase Dashboard -> SQL Editor.
-- Fixes:
--   1. 403 Forbidden on /company/onboarding saving companies, drive_rounds, user_roles
--   2. Invited Admins & Recruiters being logged in as Students
--   3. Missing jd_pdf_url / jd-documents storage bucket for JD PDF preview & download
--   4. Safe SECURITY DEFINER RPC public.claim_invited_role() for atomic role activation
-- ==============================================================================

-- 1. Optional columns on public.companies for JD PDF attachment
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS jd_pdf_url TEXT,
  ADD COLUMN IF NOT EXISTS jd_pdf_name TEXT;

-- 2. Storage bucket for Job Description PDFs (public read for preview & download)
INSERT INTO storage.buckets (id, name, public)
VALUES ('jd-documents', 'jd-documents', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public can view JD documents" ON storage.objects;
CREATE POLICY "Public can view JD documents"
ON storage.objects FOR SELECT
USING (bucket_id = 'jd-documents');

DROP POLICY IF EXISTS "Recruiters and admins can upload JD documents" ON storage.objects;
CREATE POLICY "Recruiters and admins can upload JD documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'jd-documents'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'company'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.company_invites ci
      WHERE lower(ci.email) = lower(COALESCE(auth.jwt()->>'email', ''))
    )
  )
);

DROP POLICY IF EXISTS "Recruiters and admins can update JD documents" ON storage.objects;
CREATE POLICY "Recruiters and admins can update JD documents"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'jd-documents'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'company'::app_role)
  )
);

-- 3. public.company_invites policies (allow invited users to read & accept their own invite)
DROP POLICY IF EXISTS "Anyone can view company invite by token" ON public.company_invites;
CREATE POLICY "Anyone can view company invite by token"
ON public.company_invites FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Admins can manage company invites" ON public.company_invites;
CREATE POLICY "Admins can manage company invites"
ON public.company_invites FOR ALL
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
);

DROP POLICY IF EXISTS "Invited users can accept own invite" ON public.company_invites;
CREATE POLICY "Invited users can accept own invite"
ON public.company_invites FOR UPDATE
TO authenticated
USING (lower(email) = lower(COALESCE(auth.jwt()->>'email', '')))
WITH CHECK (lower(email) = lower(COALESCE(auth.jwt()->>'email', '')));

-- 4. public.companies RLS policies
DROP POLICY IF EXISTS "Anyone can view companies" ON public.companies;
CREATE POLICY "Anyone can view companies"
ON public.companies FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Admins can insert companies" ON public.companies;
DROP POLICY IF EXISTS "Recruiters or Admins can insert companies" ON public.companies;
CREATE POLICY "Recruiters or Admins can insert companies"
ON public.companies FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR user_id = auth.uid()
);

DROP POLICY IF EXISTS "Admins can update companies" ON public.companies;
DROP POLICY IF EXISTS "Companies can update own profile" ON public.companies;
CREATE POLICY "Companies can update own profile"
ON public.companies FOR UPDATE
TO authenticated
USING (
  user_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR (
    user_id IS NULL
    AND (
      lower(COALESCE(email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
      OR EXISTS (
        SELECT 1 FROM public.company_invites ci
        WHERE lower(ci.email) = lower(COALESCE(auth.jwt()->>'email', ''))
          AND lower(COALESCE(ci.company_name, '')) = lower(companies.name)
      )
    )
  )
)
WITH CHECK (
  user_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
);

DROP POLICY IF EXISTS "Admins can delete companies" ON public.companies;
CREATE POLICY "Admins can delete companies"
ON public.companies FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR user_id = auth.uid()
);

-- 5. public.user_roles RLS policies (allow invited users to claim & sync their role)
DROP POLICY IF EXISTS "Admins can insert roles" ON public.user_roles;
DROP POLICY IF EXISTS "Invited users can claim invited role" ON public.user_roles;
CREATE POLICY "Invited users can claim invited role"
ON public.user_roles FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR (
    user_id = auth.uid()
    AND (
      (
        role = 'company'::app_role
        AND EXISTS (
          SELECT 1 FROM public.company_invites ci
          WHERE lower(ci.email) = lower(COALESCE(auth.jwt()->>'email', ''))
            AND COALESCE(ci.company_name, '') <> 'Placement Admin'
        )
      )
      OR (
        role = 'admin'::app_role
        AND EXISTS (
          SELECT 1 FROM public.company_invites ci
          WHERE lower(ci.email) = lower(COALESCE(auth.jwt()->>'email', ''))
            AND ci.company_name = 'Placement Admin'
        )
      )
    )
  )
);

DROP POLICY IF EXISTS "Admins can update roles" ON public.user_roles;
DROP POLICY IF EXISTS "Invited users can update own claimed role" ON public.user_roles;
CREATE POLICY "Invited users can update own claimed role"
ON public.user_roles FOR UPDATE
TO authenticated
USING (
  user_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR (
    user_id = auth.uid()
    AND (
      role = 'student'::app_role
      OR (
        role = 'company'::app_role
        AND EXISTS (
          SELECT 1 FROM public.company_invites ci
          WHERE lower(ci.email) = lower(COALESCE(auth.jwt()->>'email', ''))
            AND COALESCE(ci.company_name, '') <> 'Placement Admin'
        )
      )
      OR (
        role = 'admin'::app_role
        AND EXISTS (
          SELECT 1 FROM public.company_invites ci
          WHERE lower(ci.email) = lower(COALESCE(auth.jwt()->>'email', ''))
            AND ci.company_name = 'Placement Admin'
        )
      )
    )
  )
);

DROP POLICY IF EXISTS "Admins can delete roles" ON public.user_roles;
CREATE POLICY "Admins can delete roles"
ON public.user_roles FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR user_id = auth.uid()
);

-- 6. public.drive_rounds policy so invited recruiters can manage rounds for their company
DROP POLICY IF EXISTS "Admin and Company recruiters can manage drive_rounds" ON public.drive_rounds;
CREATE POLICY "Admin and Company recruiters can manage drive_rounds"
ON public.drive_rounds FOR ALL
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR company_id IN (SELECT id FROM public.companies WHERE user_id = auth.uid())
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR company_id IN (SELECT id FROM public.companies WHERE user_id = auth.uid())
);

-- 7. public.notifications INSERT policy for recruiters broadcasting new drives
DROP POLICY IF EXISTS "Admins can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Admins and Companies can insert notifications" ON public.notifications;
CREATE POLICY "Admins and Companies can insert notifications"
ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'company'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
  OR EXISTS (SELECT 1 FROM public.companies c WHERE c.user_id = auth.uid())
  OR user_id = auth.uid()
);

-- 8. SECURITY DEFINER RPC to atomically claim an invited role on login/signup
CREATE OR REPLACE FUNCTION public.claim_invited_role()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text := lower(COALESCE(auth.jwt()->>'email', ''));
  v_admin_invite_id uuid;
  v_recruiter_invite record;
BEGIN
  IF v_user_id IS NULL OR v_email = '' THEN
    RETURN 'student';
  END IF;

  -- Super admin
  IF v_email = 'gowdaroshan49@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role, email)
    VALUES (v_user_id, 'admin'::app_role, v_email)
    ON CONFLICT (user_id, role) DO UPDATE SET email = EXCLUDED.email;
    RETURN 'admin';
  END IF;

  -- Check active Placement Admin invite
  SELECT id INTO v_admin_invite_id
  FROM public.company_invites
  WHERE lower(email) = v_email
    AND company_name = 'Placement Admin'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_admin_invite_id IS NOT NULL THEN
    DELETE FROM public.user_roles WHERE user_id = v_user_id AND role = 'student'::app_role;
    INSERT INTO public.user_roles (user_id, role, email)
    VALUES (v_user_id, 'admin'::app_role, v_email)
    ON CONFLICT (user_id, role) DO UPDATE SET email = EXCLUDED.email;
    UPDATE public.company_invites SET accepted_at = COALESCE(accepted_at, now()) WHERE id = v_admin_invite_id;
    RETURN 'admin';
  END IF;

  -- Check active Recruiter invite
  SELECT id, company_name INTO v_recruiter_invite
  FROM public.company_invites
  WHERE lower(email) = v_email
    AND COALESCE(company_name, '') <> 'Placement Admin'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_recruiter_invite.id IS NOT NULL THEN
    DELETE FROM public.user_roles WHERE user_id = v_user_id AND role = 'student'::app_role;
    INSERT INTO public.user_roles (user_id, role, email)
    VALUES (v_user_id, 'company'::app_role, v_email)
    ON CONFLICT (user_id, role) DO UPDATE SET email = EXCLUDED.email;
    UPDATE public.company_invites SET accepted_at = COALESCE(accepted_at, now()) WHERE id = v_recruiter_invite.id;

    -- Link existing unowned company row with matching email or company name (do not duplicate)
    UPDATE public.companies
    SET user_id = v_user_id, email = v_email
    WHERE id = (
      SELECT id FROM public.companies
      WHERE (user_id IS NULL OR user_id = v_user_id)
        AND (
          lower(COALESCE(email, '')) = v_email
          OR (COALESCE(v_recruiter_invite.company_name, '') <> '' AND lower(name) = lower(v_recruiter_invite.company_name))
        )
      ORDER BY created_at DESC
      LIMIT 1
    );

    RETURN 'company';
  END IF;

  -- Return highest existing assigned role if any
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_user_id AND role = 'admin'::app_role) THEN
    RETURN 'admin';
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_user_id AND role = 'company'::app_role) THEN
    RETURN 'company';
  END IF;

  RETURN 'student';
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_invited_role() TO authenticated;

-- 9. Update handle_new_user trigger so newly invited signups never get stuck as 'student'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(COALESCE(NEW.email, ''));
  v_role app_role := 'student'::app_role;
BEGIN
  INSERT INTO public.profiles (id, email, name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, ''), '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;

  IF v_email = 'gowdaroshan49@gmail.com' OR EXISTS (
    SELECT 1 FROM public.company_invites
    WHERE lower(email) = v_email AND company_name = 'Placement Admin'
  ) THEN
    v_role := 'admin'::app_role;
  ELSIF EXISTS (
    SELECT 1 FROM public.company_invites
    WHERE lower(email) = v_email AND COALESCE(company_name, '') <> 'Placement Admin'
  ) THEN
    v_role := 'company'::app_role;
  END IF;

  INSERT INTO public.user_roles (user_id, role, email)
  VALUES (NEW.id, v_role, v_email)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 10. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- Optional cleanup: remove duplicate blank placeholder rows created by earlier invite bug
-- DELETE FROM public.companies
-- WHERE job_role IS NULL AND salary_package IS NULL AND lower(name) = 'disha n jain';
