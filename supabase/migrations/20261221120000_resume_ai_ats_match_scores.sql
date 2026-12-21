-- ==============================================================================
-- AI Resume Score, ATS Score, and Individual Company Resume Match Scoring
-- Run once in Supabase Dashboard -> SQL Editor.
-- ==============================================================================

-- 1. Master resume AI & ATS score columns on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS resume_ai_score integer,
  ADD COLUMN IF NOT EXISTS resume_ats_score integer,
  ADD COLUMN IF NOT EXISTS resume_analysis jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS resume_analyzed_at timestamptz;

-- 2. Per-company tailored resume uploads & AI/ATS/Match score table
CREATE TABLE IF NOT EXISTS public.company_resume_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  resume_url text,
  resume_file_name text,
  ai_score integer CHECK (ai_score BETWEEN 0 AND 100),
  ats_score integer CHECK (ats_score BETWEEN 0 AND 100),
  match_score integer CHECK (match_score BETWEEN 0 AND 100),
  matched_skills text[] DEFAULT '{}',
  missing_skills text[] DEFAULT '{}',
  analysis jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT uq_student_company_resume UNIQUE (student_id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_company_resume_student ON public.company_resume_analyses(student_id);
CREATE INDEX IF NOT EXISTS idx_company_resume_company ON public.company_resume_analyses(company_id);

ALTER TABLE public.company_resume_analyses ENABLE ROW LEVEL SECURITY;

-- Students can manage (SELECT/INSERT/UPDATE/DELETE) their own tailored resumes
DROP POLICY IF EXISTS "Students can manage own company resume analyses" ON public.company_resume_analyses;
CREATE POLICY "Students can manage own company resume analyses"
ON public.company_resume_analyses
FOR ALL
TO authenticated
USING (student_id = auth.uid())
WITH CHECK (student_id = auth.uid());

-- Admins can view all company resume analyses
DROP POLICY IF EXISTS "Admins can view all company resume analyses" ON public.company_resume_analyses;
CREATE POLICY "Admins can view all company resume analyses"
ON public.company_resume_analyses
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
);

-- Recruiters can view tailored resumes submitted to their own company
DROP POLICY IF EXISTS "Recruiters can view company resume analyses" ON public.company_resume_analyses;
CREATE POLICY "Recruiters can view company resume analyses"
ON public.company_resume_analyses
FOR SELECT
TO authenticated
USING (
  company_id IN (
    SELECT c.id FROM public.companies c
    WHERE c.user_id = auth.uid()
       OR lower(COALESCE(c.email, '')) = lower(COALESCE(auth.jwt()->>'email', ''))
  )
);

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
