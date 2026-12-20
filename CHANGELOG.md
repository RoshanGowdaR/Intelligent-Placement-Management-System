# 📜 Changelog
All notable changes to the **Intelligent Placement Management System (IPMS)** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.4.0] - 2026-12-20

### Added
- **Dedicated Recruiter Company Profile Page (`CompanyProfile.tsx`)**:
  - Updated the Recruiter Portal **Company Profile** sidebar link to `/company/profile` displaying the 3-section preview (Job Description + JD PDF, Rounds Details, Eligibility Criteria) with an **Edit Company Profile** button routing to `/company/onboarding?mode=edit`.
- **Recruiter Dynamic Round Selection (`CompanyTests.tsx`)**:
  - Populated the **Hiring Round** dropdown during assessment creation directly from the company's configured rounds (merging `drive_rounds` and onboarding `contact_info.rounds_detail`) and automatically linked `drive_rounds.test_id`.
- **Shortlist Automation + Email from `gowdaroshan49@gmail.com` (`CompanyReports.tsx`, `api/send-email.ts`)**:
  - Added a **`Shortlist`** button on every student row inside Recruiter Reports (updating to **`Shortlisted`** once selected).
  - Clicking **Shortlist** updates `round_participants` (marking the current round `qualified` and advancing the student to the next round as `pending`), inserts an immediate website notification, and triggers `POST /api/send-email` with `action: "shortlist"` (SMTP reply-to `gowdaroshan49@gmail.com`).
- **Student Assessments `Not Attended` & `Attended & Hiring Flow` Tabs (`StudentTests.tsx`)**:
  - Split **My Assessments** into **Not Attended** and **Attended & Hiring Flow** tabs.
  - Inside **Attended**, each card renders a live vertical hiring flow showing completed/shortlisted stages, the upcoming shortlisted round, and `Final Offer`.
- **Admin-Only Announcements Channel (`Announcements.tsx`)**:
  - Added `/admin/announcements` (Admin can post & delete announcements with category tags) and `/dashboard/announcements` (strictly read-only for Students).
  - Backed by `public.announcements` (with automatic `notifications` fallback if the migration has not yet been run).
- **SQL Migration (`20261220120000_announcements_role_demotion_and_demo_seed.sql`)**:
  - Creates `public.announcements` with RLS (Admin write, authenticated read-only).
  - Demotes `animelover636294@gmail.com` back to `student` and removes duplicate blank `"Disha N Jain"` company rows.
  - Links `basavarajrm33@gmail.com` (`TCS`) with 3 rounds, creates TCS & demo company assessments, and seeds student attempts where `hmtchn777@gmail.com`, `dhanushct26@gmail.com`, `guest9806789@gmail.com`, and `testuser946046@gmail.com` fail and all other students clear.

### Changed
- **Clean Admin Companies Table (`AdminCompanies.tsx`)**:
  - Removed redundant `Role`, `Package`, `Rounds`, `Min CGPA`, and `Skills` columns from the table listing because all details live inside **`More Details`**.

### Fixed
- **Cross-Portal Role Demotion Sync (`AdminStudents.tsx`, `AdminSettings.tsx`, `useAuth.tsx`)**:
  - `AdminStudents.tsx` now cross-checks `user_roles` against `company_invites` and automatically demotes stale revoked `company`/`admin` rows (such as `animelover636294@gmail.com`) to `student`.
  - `TwoFactorRevokeDialog` in `AdminSettings.tsx` and `resolveUserRole()` in `useAuth.tsx` now explicitly upsert `student` role when revoking an admin or recruiter invite.
- Fixed `CompanyReports.tsx` query to load company `test_id`s explicitly via `.in("test_id", testIds)` instead of a joined-table `.or(...)` filter.

---

## [3.3.0] - 2026-12-20

### Added
- **Superset-Style 3-Section Company "More Details" View (`CompanyDetailsDialog.tsx`, `src/lib/companyDetails.ts`)**:
  - Reusable 3-tab modal and inline page view (`CompanyDetailsContent`) for **Students, Admins, and Recruiters**:
    1. **Job Description (Role Details)**: Opening overview (role, functions, CTC with fixed/variable breakdown, job type, location, bond, website), description, required skills (with matched badges for students), and **JD PDF** section with **in-website Preview** (`<object>`/`<iframe>`) and **Download** options (shown strictly in Role Details).
    2. **Rounds Details (Hiring Workflow)**: Vertical timeline stepper showing total round count and every round's title, type, duration (minutes), platform/venue, and passing cutoff (%).
    3. **Eligibility Criteria**: Live `Eligible` / `Not eligible` verdict and tab indicator for students with per-criterion checklist comparing company requirements vs. student profile values (CGPA, backlogs, normalized branch matching, batch/graduation year, 10th/12th %).
- **Cross-Portal Rounds Visibility & More Details Triggers**:
  - **Students (`StudentCompanies.tsx`, `CompanyDetail.tsx`)**: Rounds count badge, compact round preview chips, and **`More Details`** button on every company card; full 3-section view on `/dashboard/companies/:id`.
  - **Admins (`AdminCompanies.tsx`)**: Added **`Rounds`** column, **`More Details`** button on every company row, and JD PDF upload/replace/remove inside the Add/Edit Company modal.
  - **Recruiters (`CompanyDashboard.tsx`, `CompanyDriveRounds.tsx`)**: Added **`Selection Rounds & Pipeline`** overview card, round count badge, and **`More Details`** button.
- **JD PDF Upload in Recruiter Onboarding (`CompanyOnboarding.tsx`)**:
  - Added PDF attachment support (Supabase Storage bucket `jd-documents` with inline fallback under 2 MB), `job_type`, and `bond_details` fields.
- **Database Migration (`20261220000000_complete_invite_role_rls_and_jd_pdf.sql`)**:
  - Adds `jd_pdf_url`/`jd_pdf_name` columns, `jd-documents` storage bucket policies, comprehensive RLS policies for `company_invites`, `companies`, `user_roles`, `drive_rounds`, and `notifications`, plus `SECURITY DEFINER` RPC `public.claim_invited_role()` and updated `handle_new_user()` trigger.
- **Unit Tests (`src/test/CompanyDetails.test.ts`)**: Added 6 tests covering branch alias normalization, round merging, `selection_process` parsing, eligibility evaluation, and JD PDF extraction.

### Fixed
- **Invited Admin & Recruiter Accounts Logging in as Students (`useAuth.tsx`, `Login.tsx`, `Signup.tsx`, `AdminSettings.tsx`)**:
  - Extracted authoritative `resolveUserRole()` preferring `admin > company > student` (fixing `existingRoles[0]` picking the trigger-created `student` role over `admin`/`company`).
  - Stopped `useAuth` from revoking `admin`/`company` roles or deleting `companies` rows when `company_invites` returns an RLS/network error — revocation now only occurs when the query succeeds with zero matching invites.
  - Updated `Login.tsx` `navigateByRole()` to await `refreshRole()` / `resolveUserRole()` instead of checking stale `user_roles`, and preserved `admin_invite` tokens across OAuth redirects.
  - Updated `Signup.tsx` to preserve invite tokens/metadata across email verification and OAuth, display recruiter invite banners, and route incomplete recruiters to `/company/onboarding`.
  - Fixed `AdminSettings.tsx` `manuallyActivateAdmin` (removed misleading local-browser `localStorage` write), fixed MFA verification code digit filter (`/D/g` → `/\D/g`), and stopped `sendRecruiterInvite` / `useAuth` from inserting duplicate blank `companies` rows (e.g., `"Disha N Jain"`).
  - Updated `CompanyOnboarding.tsx` to call `claim_invited_role()` before saving and show the exact migration file for any 403 error.

---

## [3.2.0] - 2026-11-13

### Added
- **Universal 2FA-Gated Admin Deletions (`AdminDeleteWith2FADialog.tsx`)**:
  - Enforced TOTP two-factor authentication verification (`gowdaroshan49@gmail.com`) before destructive deletions across `AdminCompanies`, `AdminTests`, `AdminReports`, `AdminNotifications`, and invite revocation in `AdminSettings`.
- **Recruiter & Admin Invite Lifecycle Management**:
  - Added recruiter/admin invite management UI inside `AdminSettings.tsx` with dynamic revocation in `useAuth.tsx` (revoked invites preserve the base user account while revoking privileged role access so users can re-register cleanly).
  - Added `admin_invite` email template support in `api/send-email.ts`.
  - Added database migrations `20261106110000_revoke_role_enforcement_and_purge_hemanth.sql` and `20261112000000_fix_recruiter_onboarding_rls.sql` fixing 403 RLS errors on recruiter onboarding, role claiming, invite acceptance, notifications, and `audit_logs` creation.
- **Interactive Report Visualizations & "Ask AI for More" Builder**:
  - Added `src/components/reports/ReportVisualizationsSection.tsx` and `src/lib/reportVisualizations.ts` directly beneath filtered candidate tables in `AdminReports.tsx` and `CompanyReports.tsx`.
  - Offers 7 selectable Recharts visualizations (`pass_fail`, `score_bins`, `branch_perf`, `candidate_scores`, `proctor_integrity`, `cgpa_vs_score`, `attempt_outcomes`) plus natural-language **"Ask AI for More"** custom charts with `buildFallbackCustomChart` and `parseOrFallbackAIChartSpec`.
  - Added `src/test/ReportVisualizations.test.ts` (4 tests).
- **Hardened Multi-Tier AI Proctoring (`src/lib/proctorDetection.ts`)**:
  - Added `@tensorflow-models/blazeface` (`maxFaces: 10, scoreThreshold: 0.20`), COCO-SSD `mobilenet_v2` primary detector (with `lite_mobilenet_v2` fallback), and native `FaceDetector` cross-verification.
  - Added strict confidence floors (`>= 0.50` for `cell phone`, `>= 0.68` for `laptop`/`tablet`/`tv`/`book`), bounding-box geometry plausibility filtering (`isPlausibleDeviceBox`), 2-frame debounce (`consecutive_frames: 2`), and state-transition alerting so violations flag once per sighting and stop when cleared.
  - Expanded `src/test/ProctorEval.test.ts` to 7 tests.
- **Malnad College of Engineering Branding & Team Gallery**:
  - Added real team portraits in `public/team/` (`roshan-gowda.jpg`, `hemanth-gowda.jpg`, `druthika-yb.jpg`, `disha-n-jain.jpg`) and removed obstructing initials overlays in `LandingTeam.tsx`.
  - Updated `LandingHero.tsx` with the Malnad College of Engineering grand entrance photo (`public/mce-entrance.jpg`) and MCE crest (`public/mce.png`).
  - Upgraded `Login.tsx` into a split desktop showcase / mobile banner featuring MCE campus imagery and institutional details.

### Changed
- **Unified Company Lookup Helper (`src/lib/companyLookup.ts`)**:
  - Replaced fragile `.single()` queries with `fetchCompanyForUser` (latest row by `user_id`, falling back to email) across recruiter pages to prevent PostgREST `PGRST116` errors.
- **Brand Standardization**:
  - Removed "ELITE" badges and text across `DashboardLayout.tsx`, `index.html`, `src/index.css`, `LandingNav.tsx`, and `LandingFooter.tsx`; standardized on **IPMS**.

### Fixed
- Fixed `AdminDeleteWith2FADialog is not defined` runtime crash on `AdminReports.tsx`, `AdminTests.tsx`, and `AdminNotifications.tsx`, plus `AdminAnalytics.tsx` `category` 400 error.
- Fixed `AdminTests.tsx` horizontal table overflow, pill/badge vertical wrapping, and bottom clearance (`pb-24`) for the floating Admin AI pill.
- Removed nonexistent top-level `round_number` and `round_name` fields from `tests` payloads in `AdminTests.tsx` and `CompanyTests.tsx` (stored inside `pass_criteria`).
- Updated `useAuditLog.ts` to recognize `PGRST205` / `"Could not find"` responses and persist `ipms_audit_logs_disabled` in `sessionStorage` to stop repeated `404`s.
- Deferred Supabase Realtime subscription in `NotificationCenter.tsx` by 200ms and keyed `useEffect` to `user?.id` to prevent premature WebSocket teardown.
- Fixed Proctor Summary and Branch pill wrapping (`whitespace-nowrap`) and Admin AI button overlap in `AdminReports.tsx`, `CompanyReports.tsx`, and `ReportVisualizationsSection.tsx`.
- Fixed missing imports in `StudentAIAssistant.tsx`, `StudentDashboard.tsx`, `CompanyRegister.tsx`, and `PlacementAIChat.tsx`.

---

## [3.1.0] - 2026-10-23

### Added
- **Multi-Dimensional Reports & Analytics Filtering**:
  - Filter console in `AdminAnalytics.tsx` supporting simultaneous slicing by Assessment, Visiting Recruiter, Engineering Branch, Graduation Batch (Year), and Time Horizon (7d, 30d, 90d, All Time).
  - Search and filter bar in `AdminReports.tsx` with dedicated filters for USN / Candidate Name, Engineering Branch, Graduation Year, Recruiter, Pass/Fail Status, Submission Mode (Manual vs Auto-Submitted), and Retake Attempts.
  - Fully filtered CSV export delivering candidate USN, Branch, Graduation Year, CGPA, Score, Status, Attempt Number, and detailed Proctoring Audit Notes.
- **Session-Scoped State Persistence**:
  - Engineered `usePersistentState.ts` custom hook utilizing browser `sessionStorage`.
  - Guarantees search criteria, multi-select dropdown filters, and table pagination remain intact when navigating between portal modules (e.g. Reports ➔ Students ➔ Reports).
- **Mandatory Pre-Flight Assessment Gating & Fullscreen Lockout**:
  - Added `ProctorGateModal` blocking test initialization until webcam video streaming is active and fullscreen mode is entered via a direct, synchronous user gesture.
  - Added in-test fullscreen violation lockout overlay that immediately freezes questions and obscures test content until the candidate restores fullscreen.
  - Guarded active test taking route (`/dashboard/tests`) to completely suppress floating AI assistants to prevent cheating.
- **Enhanced AI Proctoring Sensitivity & Multi-Person Detection**:
  - Lowered TensorFlow.js COCO-SSD detection thresholds to `0.22` for mobile phones and `0.25` for digital gadgets.
  - Implemented multi-person detection (`preds.filter(p => p.class === "person").length > 1`) triggering immediate proctoring violation alarms.
- **Admin Floating AI Assistant & Deep Think Mode**:
  - Bottom-right draggable/resizable floating assistant for administrators with top-left resize handles and minimize/maximize states.
  - Integrated `<think>...</think>` forensic parsing rendering an interactive collapsible "Forensic Reasoning & Thought Process" accordion card.
  - Strict Charts-on-Demand policy: Recharts graphs are strictly generated only when explicitly prompted by the user.
- **Student AI Assistant Privacy Boundary & Clean Typography**:
  - Enforced strict privacy guard blocking student queries that attempt to access cohort rankings, database dumps, or other students' private marks.
  - Removed awkward green pill backgrounds on bold words; added full GitHub-flavored markdown table support with zebra striping.
- **Team Section Image Fallbacks**:
  - Integrated dynamic `onError` avatar fallback on landing page team cards displaying stylized member initials when portrait URLs fail to load.

### Fixed
- Fixed browser security exception: `"Failed to execute 'requestFullscreen' on 'Element': API can only be initiated by a user gesture"` by synchronizing fullscreen requests with direct button click triggers.
- Fixed PostgREST HTTP 400 Bad Request error on test attempt updates by targeting specific IDs instead of chaining unsupported `.order().limit()` on `.update()`.
- Fixed Supabase Edge Function CORS/400 errors (`generate-feedback`, `send-result-notification`) by routing AI generation to Gemini client and notifications to direct table writes.
- Fixed unclosed JSX tags in `StudentTests.tsx` and unescaped triple backticks in `PlacementAIChat.tsx`.

---

## [3.0.0] - 2026-10-22

### Added
- **Placement AI Oracle Forensics**: Live database context gathering in `PlacementAIChat.tsx` and `AdminAIAssistant.tsx` mapping student rosters, test attendees, passed/failed candidates, and company cutoffs without hallucinations.
- **Interactive Generative UI**: Custom code block renderers for `chart`, `kpi`, and `proctor` transforming LLM responses into live Recharts Bar Charts, glowing KPI metric cards, and proctor integrity gauges.
- **Remark-GFM Table Support**: Integrated `remark-gfm` v4 across ReactMarkdown components for responsive HTML table rendering with zebra striping and borders.
- **Proctor Integrity Score**: Mathematical scoring engine ($S = 100 - (Tabs \times 15) - (Gadgets \times 40)$) calculating candidate integrity scores out of 100 with automated violation breakdown.
- **Universal Gadget Detection**: Enforced automatic alarms for cellphones and digital gadgets without requiring manual tester selection.
- **Assessment Deletion Safety**: Added `AlertDialog` confirmation modal to prevent accidental test deletions.
- **TCS Recruiter Branding**: Added crisp Tata Consultancy Services logo asset with standardized 40x40px sizing and vertical flex alignment across admin and assessment views.
- **GitHub Actions CI/CD Pipelines**:
  - `.github/workflows/ci.yml`: Automated TypeScript typecheck, ESLint, Vitest test suite, and production build verification.
  - `.github/workflows/backend-test.yml`: Dedicated recruitment engine, proctor scoring, and SQL migration verification.
  - `.github/workflows/deploy.yml`: Pre-deployment validation gates.
- **Comprehensive Quality & Governance Documentation**:
  - `TEST_PLAN.md`: Master Software Test Plan (IEEE 829 standard).
  - `MANUAL_TESTING.md`: 50 manual test cases with steps, inputs, expected/actual results across all 8 modules.
  - `EXPLORATORY_TESTING.md`: Timeboxed exploratory session charters and formal bug reports (BUG-001 through BUG-006).
  - `docs/PRD.md`: Exhaustive Product Requirements Document v3.0.
  - `docs/architecture.md` & `docs/architecture-diagram.svg`: Vector architectural blueprint and data flow sequence diagrams.
  - `docs/ERD.md` & `docs/ERD.svg`: Relational entity-relationship diagram and data dictionary.
  - `docs/API.md`, `docs/SETUP.md`, `docs/DEPLOYMENT.md`, `docs/SECURITY.md`.
  - `docs/model-card.md`, `docs/data-card.md`, `docs/evaluation.md`.
  - `docs/decisions/`: Architecture Decision Records (ADRs 0001 through 0005).
  - `Dockerfile` & `.dockerignore`: Multi-stage production container build.

### Fixed
- Fixed PostgREST column mismatches (`min_cgpa`, `category`, `score`) causing queries to fail and report 0 companies/tests.
- Fixed unescaped backtick syntax error in template string prompt.
- Fixed Vitest timeout on heavy dynamic full App import in `Navigation.test.tsx`.

---

## [2.5.0] - 2026-10-07

### Added
- **Multi-Round Recruitment Drive Engine**: Sequential drive rounds (Round 1 to Round N) with strict candidate round gating.
- **Automated Passing Logic**: Implemented `cutoff_score`, `top_n`, `top_percent`, and `manual` evaluation modes.
- **Document Quotas**: Enforced file size limits optimized for university free-tier constraints (Resume $\le 1$MB, Certs $\le 800$KB, Avatars $\le 500$KB).
- **Persistent Sidebar Notifications**: Centralized notification feeds for students, admins, and recruiters.

---

## [2.0.0] - 2026-09-15

### Added
- **AI Assessment Builder**: Groq and Google Gemini automated MCQ question generation.
- **Computer Vision Anti-Cheat**: Client-side TensorFlow.js COCO-SSD object detection for live webcam feeds.
- **Tokenized Recruiter Invitations**: Direct Gmail SMTP relay dispatching onboarding links.

---

## [1.0.0] - 2026-08-01

### Added
- Initial release with Supabase GoTrue authentication, role-based routing, student profile creation, assessment scheduling, and basic admin oversight.
