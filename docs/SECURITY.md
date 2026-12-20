# 🔒 Security Policy & Vulnerability Reporting
## Intelligent Placement Management System (IPMS)

---

### Security Overview
IPMS handles sensitive student academic records, corporate hiring requirements, and live examination sessions. Security is implemented via defense-in-depth across the client, network, and database layers.

---

## 1. Vulnerability Reporting Policy

We take security vulnerabilities seriously. If you discover a security vulnerability in IPMS, please follow these guidelines:

### Private Disclosure
- **DO NOT** open public GitHub issues for security vulnerabilities.
- Email your findings directly to the platform security lead: `security@ipms-elite.internal` or contact the repository administrators privately.
- Include:
  1. Description of the vulnerability.
  2. Proof-of-concept steps to reproduce.
  3. Potential impact assessment.
- **SLA**: We acknowledge receipt within **24 hours** and aim to deploy patches within **72 hours** for high-severity vulnerabilities.

---

## 2. Row Level Security (RLS) Enforcement

Every table in the PostgreSQL database is protected by Row Level Security policies evaluated by the database engine:

| Table | SELECT Policy | INSERT Policy | UPDATE Policy | DELETE Policy |
| :--- | :--- | :--- | :--- | :--- |
| **`profiles`** | Authenticated user (`id = auth.uid()`) or Admin (`has_role('admin')`) | Self only on registration | Self only or Admin | Admin only |
| **`companies`** | Public read (Anyone can view active recruiters) | Admin or Recruiter (`user_id = auth.uid()`) | Recruiter owner (`user_id = auth.uid()`), Admin, or matching unlinked invite | Admin or Recruiter owner |
| **`user_roles`** | Authenticated user reads own role; Admin reads all | Admin, or invited user claiming eligible `company`/`admin` role via `company_invites` | Admin, or invited user syncing own claimed role | Admin, or user revoking own `company`/`admin` role |
| **`company_invites`** | Admin manages all | Admin only | Admin, or invited user marking own `accepted_at` | Admin (2FA-gated) |
| **`audit_logs`** | Admin (`has_role('admin')`) | Admin (`has_role('admin')`) | — | — |
| **`tests`** | Public read (Anyone can view scheduled tests) | Admin or Recruiter | Test author or Admin | Admin or Test author |
| **`test_attempts`**| Student owner (`student_id = auth.uid()`) or Admin/Recruiter | Student owner during live test | Auto-submit / Score grading | Admin only |
| **`drive_rounds`** | Students view published rounds; Admin/Recruiter manage | Admin or Recruiter | Recruiter owner or Admin | Admin or Recruiter |
| **`round_participants`**| Student views own status; Recruiter evaluates | Recruiter or Admin | Recruiter or Admin | Recruiter or Admin |
| **`notifications`**| User owns notification (`user_id = auth.uid()`) | Admin, Company (or `companies` owner), or self | User owns notification (mark read) | User owns notification (delete) |

| **`announcements`** | All authenticated users (`SELECT`) | Admin only (`has_role('admin')`) | Admin only | Admin only |

> See migrations [`20261106110000_revoke_role_enforcement_and_purge_hemanth.sql`](../supabase/migrations/20261106110000_revoke_role_enforcement_and_purge_hemanth.sql), [`20261112000000_fix_recruiter_onboarding_rls.sql`](../supabase/migrations/20261112000000_fix_recruiter_onboarding_rls.sql), [`20261220000000_complete_invite_role_rls_and_jd_pdf.sql`](../supabase/migrations/20261220000000_complete_invite_role_rls_and_jd_pdf.sql), and [`20261220120000_announcements_role_demotion_and_demo_seed.sql`](../supabase/migrations/20261220120000_announcements_role_demotion_and_demo_seed.sql).

---

## 3. Privacy-Preserving Computer Vision Architecture

- **No Remote Video Streaming**: Webcam video feeds captured during proctored examinations are processed **strictly in the candidate's browser RAM** using TensorFlow.js (`COCO-SSD` `mobilenet_v2` + `BlazeFace` + native `FaceDetector`) and WebGL.
- **Zero Video Serialization**: Video frames are analyzed ephemerally and discarded immediately after inference (every `450ms`). No video or audio is ever written to disk or uploaded to any server.
- **Telemetry Only**: The only data transmitted to Supabase is discrete numeric telemetry: timestamped violation event strings (e.g., `"tab_switch"`, `"Prohibited Device (Mobile Phone / Smartphone)"`).

---

## 4. API Key Protection & Serverless Proxies

- Upstream AI inference API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`) and SMTP credentials (`GMAIL_APP_PASSWORD`) are vaulted in serverless environment variables.
- Client applications never directly contact upstream LLM providers with secret keys; all calls route through the `/api/gemini` proxy which strips client identity and injects credentials server-side.

---

## 5. Session Security, Inactivity Protection & Universal Admin 2FA

- GoTrue JWT tokens are stored in secure browser storage and refreshed automatically.
- The `useSessionTimeout` hook monitors administrative user inactivity (mouse movement, keystrokes, touch events). After 25 minutes of inactivity, a warning modal appears; at 30 minutes, the session is terminated and the user is redirected to `/login`.
- **Universal 2FA Deletion Gate (`AdminDeleteWith2FADialog.tsx`)**: All destructive admin actions (deleting companies, tests, reports, notifications, or cancelling recruiter/admin invites) require TOTP challenge verification via Supabase MFA (`gowdaroshan49@gmail.com`).
- **Dynamic Invite Revocation (`useAuth.tsx`)**: When an admin cancels a recruiter or admin invite in `AdminSettings.tsx`, the revoked user's privileged role access is dynamically denied while preserving their base account so they can sign up again cleanly.
