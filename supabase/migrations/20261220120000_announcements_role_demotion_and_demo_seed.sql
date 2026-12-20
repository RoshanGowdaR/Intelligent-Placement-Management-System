-- ==============================================================================
-- IPMS v3.4: Announcements Table, Role Demotion Cleanup & Realistic Demo Seed
-- Run this once in Supabase Dashboard -> SQL Editor (after 20261220000000).
-- Idempotent: safe to re-run without creating duplicate data.
-- ==============================================================================

-- 1. Create public.announcements table (Admin Write, Student Read-Only)
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'drive', 'deadline', 'urgent')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_name TEXT DEFAULT 'Placement Office',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "All authenticated users can read announcements" ON public.announcements;
CREATE POLICY "All authenticated users can read announcements"
ON public.announcements FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Only admins can insert announcements" ON public.announcements;
CREATE POLICY "Only admins can insert announcements"
ON public.announcements FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
);

DROP POLICY IF EXISTS "Only admins can delete announcements" ON public.announcements;
CREATE POLICY "Only admins can delete announcements"
ON public.announcements FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR lower(COALESCE(auth.jwt()->>'email', '')) = 'gowdaroshan49@gmail.com'
);

CREATE INDEX IF NOT EXISTS idx_announcements_created_at ON public.announcements(created_at DESC);

-- 2. Demote animelover636294@gmail.com from recruiter/admin back to student everywhere
DO $$
DECLARE
  v_uid uuid;
BEGIN
  SELECT id INTO v_uid FROM public.profiles WHERE lower(email) = 'animelover636294@gmail.com' LIMIT 1;
  IF v_uid IS NOT NULL THEN
    DELETE FROM public.user_roles WHERE user_id = v_uid AND role IN ('company'::app_role, 'admin'::app_role);
    INSERT INTO public.user_roles (user_id, role, email)
    VALUES (v_uid, 'student'::app_role, 'animelover636294@gmail.com')
    ON CONFLICT (user_id, role) DO UPDATE SET email = EXCLUDED.email;
    DELETE FROM public.companies WHERE user_id = v_uid;
  END IF;
  DELETE FROM public.user_roles WHERE lower(COALESCE(email, '')) = 'animelover636294@gmail.com' AND role IN ('company'::app_role, 'admin'::app_role);
  DELETE FROM public.companies WHERE lower(COALESCE(email, '')) = 'animelover636294@gmail.com';
  DELETE FROM public.company_invites WHERE lower(COALESCE(email, '')) = 'animelover636294@gmail.com';
END $$;

-- 3. Remove duplicate blank placeholder company rows (e.g. Disha N Jain)
DELETE FROM public.companies
WHERE job_role IS NULL
  AND salary_package IS NULL
  AND lower(name) = 'disha n jain';

-- 4. Seed TCS recruiter (basavarajrm33@gmail.com), company rounds, tests & student attempts
DO $$
DECLARE
  v_basa_uid uuid;
  v_tcs_id uuid;
  v_tcs_test_id uuid;
  v_comp record;
  v_demo_test_id uuid;
  v_student record;
  v_score numeric;
  v_passed boolean;
  v_is_fail boolean;
  v_idx int := 0;
  v_questions jsonb := '[
    {"id":"q1","type":"mcq","subject":"Technical Aptitude","topic":"Algorithms","text":"What is the time complexity of binary search on a sorted array?","options":["O(1)","O(log N)","O(N)","O(N log N)"],"correct_answer":"O(log N)","points":1},
    {"id":"q2","type":"mcq","subject":"Data Structures","topic":"Stacks","text":"Which data structure follows LIFO order?","options":["Queue","Stack","Heap","Graph"],"correct_answer":"Stack","points":1},
    {"id":"q3","type":"mcq","subject":"DBMS","topic":"SQL","text":"Which SQL clause filters grouped records after aggregation?","options":["WHERE","HAVING","ORDER BY","LIMIT"],"correct_answer":"HAVING","points":1},
    {"id":"q4","type":"mcq","subject":"OS","topic":"Scheduling","text":"Which scheduling algorithm can cause starvation?","options":["Round Robin","FCFS","Shortest Job First","FIFO"],"correct_answer":"Shortest Job First","points":1},
    {"id":"q5","type":"mcq","subject":"Networks","topic":"HTTP","text":"Which HTTP status code indicates Forbidden?","options":["401","403","404","500"],"correct_answer":"403","points":1}
  ]'::jsonb;
  v_fail_emails text[] := ARRAY[
    'hmtchn777@gmail.com',
    'dhanushct26@gmail.com',
    'guest9806789@gmail.com',
    'testuser946046@gmail.com'
  ];
BEGIN
  -- Locate basavarajrm33@gmail.com profile/user id
  SELECT id INTO v_basa_uid FROM public.profiles WHERE lower(email) = 'basavarajrm33@gmail.com' LIMIT 1;

  -- Ensure TCS exists & is linked to basavarajrm33@gmail.com
  SELECT id INTO v_tcs_id FROM public.companies WHERE lower(name) = 'tcs' ORDER BY created_at DESC LIMIT 1;
  IF v_tcs_id IS NULL THEN
    INSERT INTO public.companies (
      name, email, user_id, job_role, salary_package, job_location, job_type, industry, description,
      max_backlogs, allowed_branches, skills_priority,
      eligibility_criteria, contact_info
    )
    VALUES (
      'TCS', 'basavarajrm33@gmail.com', v_basa_uid,
      'Software Development Engineer (Digital / Prime)', '9 - 14 LPA', 'Bengaluru, Pan-India', 'Full-time',
      'Technology & Global IT Services',
      'Tata Consultancy Services campus hiring drive across Digital and Prime engineering tracks.',
      0, ARRAY['Computer Science (CSE)','Information Science (ISE)','Electronics & Communication (ECE)'],
      ARRAY['Java','Python','Data Structures','SQL','React'],
      '{"min_cgpa":6.5,"min_tenth_pct":60,"min_twelfth_pct":60,"year_of_passing":2027}'::jsonb,
      '{"hr_name":"Basavaraj Gowda","onboarding_completed":true,"rounds_detail":[{"id":"1","name":"Round 1: Online Technical & Coding Assessment","type":"test","durationMinutes":90,"platform":"IPMS Platform","passingCutoff":60},{"id":"2","name":"Round 2: Technical Interview (Core CS & Problem Solving)","type":"interview","durationMinutes":45,"platform":"Microsoft Teams","passingCutoff":65},{"id":"3","name":"Round 3: Managerial & HR Fitment Round","type":"other","durationMinutes":30,"platform":"In-Person / Teams","passingCutoff":60}]}'::jsonb
    )
    RETURNING id INTO v_tcs_id;
  ELSE
    UPDATE public.companies
    SET email = 'basavarajrm33@gmail.com',
        user_id = COALESCE(v_basa_uid, user_id),
        contact_info = COALESCE(contact_info, '{}'::jsonb) || '{"onboarding_completed":true}'::jsonb
    WHERE id = v_tcs_id;
  END IF;

  -- Ensure drive_rounds for TCS (3 rounds)
  INSERT INTO public.drive_rounds (company_id, round_number, round_name, round_type, passing_logic, passing_value, is_published, auto_progress, created_by)
  VALUES
    (v_tcs_id, 1, 'Round 1: Online Technical & Coding Assessment', 'test', 'cutoff_score', 60, true, false, v_basa_uid),
    (v_tcs_id, 2, 'Round 2: Technical Interview (Core CS & Problem Solving)', 'interview', 'cutoff_score', 65, true, false, v_basa_uid),
    (v_tcs_id, 3, 'Round 3: Managerial & HR Fitment Round', 'other', 'cutoff_score', 60, true, false, v_basa_uid)
  ON CONFLICT (company_id, round_number) DO UPDATE
  SET round_name = EXCLUDED.round_name,
      passing_value = EXCLUDED.passing_value,
      is_published = true;

  -- Create TCS Round 1 Assessment for basavarajrm33@gmail.com (idempotent by title+company_id)
  SELECT id INTO v_tcs_test_id
  FROM public.tests
  WHERE company_id = v_tcs_id AND lower(title) LIKE '%tcs%'
  ORDER BY created_at DESC LIMIT 1;

  IF v_tcs_test_id IS NULL THEN
    INSERT INTO public.tests (
      title, company_id, created_by, scheduled_date, duration, max_participants,
      question_bank, questions_per_student, pass_criteria
    )
    VALUES (
      'TCS Digital & Prime — Round 1 Technical Assessment',
      v_tcs_id,
      v_basa_uid,
      now() - interval '2 days',
      60,
      200,
      v_questions,
      5,
      '{"pass_percentage":60,"round_number":1,"round_name":"Round 1: Online Technical & Coding Assessment"}'::jsonb
    )
    RETURNING id INTO v_tcs_test_id;
  END IF;

  -- Link test_id to TCS Round 1
  UPDATE public.drive_rounds
  SET test_id = v_tcs_test_id
  WHERE company_id = v_tcs_id AND round_number = 1;

  -- Seed attempts for ALL students (non-admin, non-recruiter) for TCS Round 1
  FOR v_student IN
    SELECT p.id, lower(COALESCE(p.email, '')) AS email
    FROM public.profiles p
    WHERE lower(COALESCE(p.email, '')) <> 'gowdaroshan49@gmail.com'
      AND lower(COALESCE(p.email, '')) <> 'basavarajrm33@gmail.com'
      AND NOT EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = p.id AND ur.role IN ('admin'::app_role, 'company'::app_role)
      )
    ORDER BY p.created_at
  LOOP
    v_idx := v_idx + 1;
    v_is_fail := v_student.email = ANY(v_fail_emails);
    IF v_is_fail THEN
      v_score := 20 + ((v_idx * 7) % 25); -- 20%..44% (strictly below 60% cutoff)
      v_passed := false;
    ELSE
      v_score := 72 + ((v_idx * 5) % 25); -- 72%..96% (clears 60% cutoff)
      v_passed := true;
    END IF;

    -- Schedule registration
    INSERT INTO public.schedules (test_id, student_id, status)
    VALUES (v_tcs_test_id, v_student.id, 'registered')
    ON CONFLICT DO NOTHING;

    -- Replace previous seeded attempt for this student+test cleanly
    DELETE FROM public.test_attempts WHERE test_id = v_tcs_test_id AND student_id = v_student.id;
    INSERT INTO public.test_attempts (
      test_id, student_id, total_score, passed, attempt_number,
      tab_switches, auto_submitted, proctor_events, scores, answers, completed_at
    )
    VALUES (
      v_tcs_test_id, v_student.id, v_score, v_passed, 1,
      CASE WHEN v_is_fail THEN 1 ELSE 0 END,
      false,
      CASE WHEN v_is_fail THEN '[{"timestamp":"2026-12-18T09:15:00Z","gadget":"tab_switch","action":"warning"}]'::jsonb ELSE '[]'::jsonb END,
      jsonb_build_object('_earned_marks', round((v_score / 100.0) * 5), '_total_marks', 5),
      '{"q1":"O(log N)","q2":"Stack","q3":"HAVING"}'::jsonb,
      now() - interval '1 day'
    );
  END LOOP;

  -- Seed demo drive_rounds & tests for all other companies (Google, Microsoft, Amazon, etc.)
  FOR v_comp IN
    SELECT id, name FROM public.companies
    WHERE id <> v_tcs_id AND job_role IS NOT NULL
  LOOP
    INSERT INTO public.drive_rounds (company_id, round_number, round_name, round_type, passing_logic, passing_value, is_published, auto_progress)
    VALUES
      (v_comp.id, 1, 'Round 1: Online Technical Assessment (OA)', 'test', 'cutoff_score', 65, true, false),
      (v_comp.id, 2, 'Round 2: Technical Interview (Core CS)', 'interview', 'cutoff_score', 70, true, false),
      (v_comp.id, 3, 'Round 3: Managerial & HR Interview', 'other', 'cutoff_score', 60, true, false)
    ON CONFLICT (company_id, round_number) DO NOTHING;

    SELECT id INTO v_demo_test_id FROM public.tests WHERE company_id = v_comp.id LIMIT 1;
    IF v_demo_test_id IS NULL THEN
      INSERT INTO public.tests (
        title, company_id, scheduled_date, duration, max_participants,
        question_bank, questions_per_student, pass_criteria
      )
      VALUES (
        v_comp.name || ' — Campus Hiring Round 1 Assessment',
        v_comp.id,
        now() - interval '3 days',
        60,
        200,
        v_questions,
        5,
        '{"pass_percentage":65,"round_number":1,"round_name":"Round 1: Online Technical Assessment (OA)"}'::jsonb
      )
      RETURNING id INTO v_demo_test_id;

      UPDATE public.drive_rounds SET test_id = v_demo_test_id WHERE company_id = v_comp.id AND round_number = 1;
    END IF;
  END LOOP;

  -- Seed welcome announcement if table is empty
  IF NOT EXISTS (SELECT 1 FROM public.announcements LIMIT 1) THEN
    INSERT INTO public.announcements (title, message, category, created_by_name)
    VALUES (
      'Welcome to IPMS Official Announcements Channel',
      'Placement Admins will post drive schedules, shortlist updates, assessment deadlines, and important campus notices here. Students have read-only access.',
      'drive',
      'Placement Office'
    );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
