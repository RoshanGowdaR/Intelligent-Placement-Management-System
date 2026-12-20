# 🎓 Intelligent Placement Management System (IPMS v3.3)

> **Autonomous Campus Placement, AI Anti-Cheat Proctoring & Recruitment Intelligence Ecosystem — Malnad College of Engineering, Hassan**

[![CI Status](https://img.shields.io/badge/CI-Passing-brightgreen?style=for-the-badge&logo=github-actions)](https://github.com/RoshanGowdaR/Intelligent-Placement-Management-System/actions)
[![Tests](https://img.shields.io/badge/Tests-84%20Passed-brightgreen?style=for-the-badge&logo=vitest)](https://vitest.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![React 18](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react)](https://reactjs.org/)
[![Supabase](https://img.shields.io/badge/Database-Supabase%20Postgres-3ECF8E?style=for-the-badge&logo=supabase)](https://supabase.com/)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](LICENSE)
[![Deployment](https://img.shields.io/badge/Deployed%20on-Vercel-black?style=for-the-badge&logo=vercel)](https://intelligent-placement-management-sy.vercel.app)

---

## 📑 Table of Contents
1. [Executive Summary & Problem Solved](#-executive-summary--problem-solved)
2. [Role-Based Access & Feature Matrix](#-role-based-access--feature-matrix)
3. [System Architecture & End-to-End Data Flow](#-system-architecture--end-to-end-data-flow)
4. [Installation & Verified Execution Steps](#-installation--verified-execution-steps)
5. [Environment Variables & Configuration](#-environment-variables--configuration)
6. [Database Schema & Data Dictionary](#-database-schema--data-dictionary)
7. [API Endpoints & Serverless Specifications](#-api-endpoints--serverless-specifications)
8. [Computer Vision & Anti-Cheat Proctoring Pipeline](#-computer-vision--anti-cheat-proctoring-pipeline)
9. [Placement AI Oracle Assistant & Generative UI](#-placement-ai-oracle-assistant--generative-ui)
10. [Automated Testing & Quality Assurance](#-automated-testing--quality-assurance)
11. [Containerization & Docker Execution](#-containerization--docker-execution)
12. [Production Deployment Guide](#-production-deployment-guide)
13. [Production Readiness Checklist](#-production-readiness-checklist)
14. [Known Limitations & Future Roadmap](#-known-limitations--future-roadmap)
15. [Contributing & License](#-contributing--license)

---

## 🌟 Executive Summary & Problem Solved

Traditional university campus placements rely heavily on unverified spreadsheets, fragmented messaging apps, and unsupervised online exams vulnerable to rampant cheating.

**IPMS** transforms campus recruitment into an autonomous, forensic-grade, AI-orchestrated platform:
- **Zero-Trust Proctoring**: Client-side computer vision (`@tensorflow-models/coco-ssd` with `mobilenet_v2` primary + `@tensorflow-models/blazeface` + native `FaceDetector`) detects prohibited gadgets, multiple people, and gaze away in real time with strict confidence floors, geometric bounding-box checks, and zero video upload.
- **Universal Admin 2FA Protection**: Destructive admin operations (deleting companies, tests, reports, notifications, or cancelling recruiter/admin invites) require TOTP 2FA verification via `AdminDeleteWith2FADialog` bound to `gowdaroshan49@gmail.com`.
- **Superset-Style Company Details & Rounds Visibility**: Students, Admins, and Recruiters see round counts, detailed round pipelines, and a **`More Details`** 3-section modal (`Job Description` with **JD PDF Preview & Download**, `Rounds Details` timeline, and `Eligibility Criteria` with live student `Eligible` / `Not eligible` comparison).
- **Atomic Invite Role Claiming**: `resolveUserRole()` + `public.claim_invited_role()` RPC + `handle_new_user()` trigger ensure invited Admins and Recruiters always route to `/admin` or `/company/onboarding` (never falling back to `student` on transient RLS errors).
- **Interactive Report Visualizations & Ask AI Builder**: Admins and recruiters can generate 7 built-in Recharts visualizations directly below any filtered report, plus describe custom charts via **"Ask AI for More"** (`ReportVisualizationsSection.tsx` / `reportVisualizations.ts`).
- **Automated Sequential Drive Gating**: Dynamically enforces recruitment rounds (Round 1 &rarr; Round 2 &rarr; Round 3) using customizable passing logic (`cutoff_score`, `top_n`, `top_percent`).
- **Placement AI Oracle**: A live database intelligence engine (Google Gemini 2.5 Flash / Groq) that synthesizes institutional telemetry into interactive Recharts bar charts, KPI cards, and forensic audit logs.
- **Strict Storage Quotas**: Prevents server blowouts by enforcing document quotas (Resume $\le 1$ MB, Certificates $\le 800$ KB, Avatars $\le 500$ KB) designed for university free-tier constraints.

---

## 🧭 Role-Based Access & Feature Matrix

| Feature Module | 🎓 Student Candidate (`/dashboard`) | 🏛️ Placement Admin (`/admin`) | 🏢 Visiting Recruiter (`/company`) |
| :--- | :---: | :---: | :---: |
| **Profile Studio & Document Quotas** | Edit details, upload resumes ($\le 1$MB), certs | Audit candidate documents | View verified applicant profiles |
| **Assessment Registration** | Self-register for active drives | Open/Close registration windows | Manage company-specific cutoffs |
| **Live Proctored Exam Engine** | Fullscreen lock, webcam CV, auto-submit | Live proctor feeds & audit logs | Review applicant proctor summaries |
| **Recruitment Drive Rounds** | Track drive progress timeline | Campus-wide round oversight | Configure sequential hiring rounds |
| **AI Question Bank Generator** | Personalized post-test revision plans | Synthesize MCQs with Groq/Gemini | Author tailored technical tests |
| **Placement AI Assistant** | Career mentoring & MCQ practice | Live institutional database RAG | Company-scoped hiring pipeline AI |
| **Notification Feed** | Persistent sidebar notifications | Institutional system notifications | Candidate application alerts |
| **Analytics & PDF Reports** | Personal score card & percentile | NIRF/NAAC placement reports | Exportable CSV candidate rosters |

---

## 🏗️ System Architecture & End-to-End Data Flow

```mermaid
flowchart TD
    subgraph Clients["Web Presentation Layer (React 18 SPA)"]
        Student["🎓 Student Candidate\n(/dashboard)"]
        Admin["🏛️ Placement Admin\n(/admin)"]
        Recruiter["🏢 Corporate Recruiter\n(/company)"]
    end

    subgraph Security["Edge Security & Route Gating"]
        AuthGuard["ProtectedRoute & useAuth\n(GoTrue JWT Session)"]
        Timeout["useSessionTimeout\n(30m Inactivity Guard)"]
    end

    subgraph Vision["Client-Side Computer Vision Engine"]
        TF["TensorFlow.js COCO-SSD (mobilenet_v2)\n+ BlazeFace + Native FaceDetector"]
        Webcam["Webcam Video Stream\n(Ephemeral in RAM)"]
        GadgetAlert["Debounced Gadget, Multi-Person\n& Gaze Alerts"]
        Webcam --> TF --> GadgetAlert
    end

    subgraph Backend["Persistence & Database Layer (Supabase)"]
        PG[("PostgreSQL 15 Database")]
        RLS["Row Level Security (RLS)"]
        Storage["Storage Buckets\n(Resumes ≤1MB, Certs ≤800KB)"]
        Realtime["Realtime WebSocket Telemetry"]
    end

    subgraph Relays["Serverless & AI Services"]
        APIGemini["/api/gemini Relay\n(Groq + Gemini 2.5 Flash)"]
        APIEmail["/api/send-email Relay\n(Nodemailer SMTP)"]
    end

    Clients --> AuthGuard --> Timeout
    Student -.-> Vision
    AuthGuard --> RLS --> PG
    AuthGuard --> Storage
    Admin & Recruiter --> APIGemini
    Admin --> APIEmail
    PG --> Realtime -.-> Clients
```

---

## ⚡ Installation & Verified Execution Steps

### Prerequisites
- **Node.js**: `v20.x` or higher (Active LTS)
- **npm**: `v10.x` or higher
- **Git**: Installed

### Step-by-Step Setup

```bash
# 1. Clone the repository
git clone https://github.com/RoshanGowdaR/Intelligent-Placement-Management-System.git
cd Intelligent-Placement-Management-System

# 2. Install dependencies with strict lockfile resolution
npm ci

# 3. Create and configure environment variables
cp .env.example .env
# Edit .env with your Supabase credentials (see next section)

# 4. Start local development server
npm run dev
# The application will launch at http://localhost:5173
```

### Verified Development Scripts
```bash
npm run dev           # Start Vite local HMR server (http://localhost:5173)
npm run typecheck     # Run root tsconfig check (app config: npx tsc -p tsconfig.app.json --noEmit)
npm run lint          # Run ESLint across codebase
npm test              # Run full Vitest suite (17 suites, 84 tests)
npm run test:backend  # Run backend recruitment & proctor engine tests
npm run build         # Production bundling with Vite (dist/)
npm run preview       # Preview production build locally
```

---

## 🔐 Environment Variables & Configuration

Create a `.env` file in the root directory:

```env
# Supabase Database & Auth Configuration
VITE_SUPABASE_URL="https://your-project.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_your_key_here"

# AI Inference Providers (Serverless Relay & Client)
VITE_GROQ_API_KEY="gsk_your_groq_api_key"
VITE_GEMINI_API_KEY="AIzaSy_your_primary_gemini_key"
VITE_GEMINI_API_KEY_BACKUP="AQ.Ab8RN6K7..._backup_key"

# Email Delivery SMTP Relay (Optional for invitation emails)
GMAIL_USER="placement-office@university.edu"
GMAIL_APP_PASSWORD="your-app-specific-password"
```

---

## 🗄️ Database Schema & Data Dictionary

| Table Name | Primary Key | Key Foreign Keys | Key Columns | Row Level Security (RLS) Policy |
| :--- | :--- | :--- | :--- | :--- |
| `profiles` | `id` (UUID) | `auth.users(id)` | `name`, `email`, `usn`, `branch`, `cgpa`, `backlogs`, `resume_url`, `skills`, `marks_cards` | Users read/update own profile; Admins have read access. |
| `companies` | `id` (UUID) | `user_id` &rarr; `auth.users` | `name`, `job_role`, `salary_package`, `eligibility_criteria`, `allowed_branches`, `logo_url` | Public read; Admins & Recruiter owners manage. |
| `tests` | `id` (UUID) | `company_id` &rarr; `companies` | `title`, `duration`, `scheduled_date`, `pass_criteria`, `question_bank`, `questions_per_student` | Anyone can view scheduled tests; Admins/Companies manage. |
| `test_attempts`| `id` (UUID) | `test_id`, `student_id` | `total_score`, `passed`, `tab_switches`, `auto_submitted`, `proctor_events`, `scores` | Students view own attempts; Admins/Companies view candidate scores. |
| `drive_rounds` | `id` (UUID) | `company_id` &rarr; `companies` | `round_number`, `round_name`, `round_type`, `passing_logic`, `passing_value`, `auto_progress` | Students view published rounds; Companies configure pipeline. |
| `round_participants`| `id` (UUID)| `drive_round_id`, `student_id` | `status` (`qualified`, `not_qualified`), `score`, `recruiter_notes`, `evaluated_at` | Students view own status; Companies manage evaluations. |
| `notifications`| `id` (UUID) | `user_id` &rarr; `auth.users` | `title`, `message`, `type`, `read`, `link`, `created_at` | Users manage own notification feed; Admins & Companies can insert notifications. |
| `company_invites`| `id` (UUID) | — | `email`, `company_name`, `token`, `accepted_at` | Admins manage/revoke invites (2FA-gated); invited users can mark their own invite accepted. |
| `audit_logs` | `id` (UUID) | `user_id` | `action`, `entity_type`, `entity_id`, `details`, `ip_address`, `created_at` | Admins view/insert audit logs (`useAuditLog` disables calls for the session on `PGRST205`/`42P01`). |

---

## 🌐 API Endpoints & Serverless Specifications

### 1. `POST /api/gemini`
Serverless proxy managing Groq and Google Gemini inference with zero browser key leaks.
- **Request Body**:
  ```json
  {
    "prompt": "Synthesize 5 Aptitude MCQs on Time & Work",
    "systemInstruction": "Return strict JSON array with 4 options per question."
  }
  ```
- **Response**:
  ```json
  { "text": "[ { \"id\": \"...\", \"text\": \"...\", \"options\": [...], \"correct_answer\": \"B\" } ]" }
  ```

### 2. `POST /api/send-email`
Nodemailer SMTP proxy delivering institutional invitations (both recruiter and `admin_invite` templates) and round results.
- **Request Body**:
  ```json
  {
    "to": "hr@google.com",
    "action": "admin_invite",
    "companyName": "Placement Admin",
    "inviteLink": "https://your-app/signup?admin_invite=..."
  }
  ```

---

## 👁️ Computer Vision & Anti-Cheat Proctoring Pipeline

The anti-cheat proctoring engine operates **100% client-side** using `@tensorflow/tfjs`, `@tensorflow-models/coco-ssd`, `@tensorflow-models/blazeface`, and native browser `FaceDetector` (when available):
1. **Fullscreen & Window Focus**: Test locks into fullscreen via synchronous user gesture (`ProctorGateModal`). Exiting triggers high-priority audio alerts and increments `tab_switches`.
2. **Cheat Threshold Auto-Submit**: Reaching 3 tab switches or repeating a proctoring violation (when `second_offense_action` is `"submit"`) terminates the exam with `auto_submitted = true`.
3. **False-Positive-Hardened Gadget & Phone Detection (`src/lib/proctorDetection.ts`)**:
   - Uses COCO-SSD `mobilenet_v2` primary (with fallback to `lite_mobilenet_v2`), sampling every `450ms` (`detection_interval_ms`).
   - Enforces strict confidence floors (`>= 0.50` for `cell phone`, `>= 0.68` for `laptop`, `tablet`, `tv`, `book`) and bounding-box geometry checks (rejects specks `< 4%` of frame dimensions, walls/backgrounds `> 55%` frame area, and extreme phone aspect ratios outside `0.25–4.0`).
   - Requires multi-frame confirmation (`consecutive_frames: 2`) and fires violations only on state transitions so alerts flag once per sighting and stop once the gadget leaves view.
4. **Multi-Person & Gaze-Away Detection**: Cross-checks COCO-SSD `person` detections, BlazeFace (`maxFaces: 10, scoreThreshold: 0.20`), and native `FaceDetector`. Evaluates eye/nose/mouth yaw (`|yawOffset| > 0.22`) and pitch (`pitchRatio > 0.75`) over 2 consecutive frames.
5. **Proctor Integrity Score Formula**:
   $$S = \max\left(0, \min\left(100, 100 - (N_{\text{tabs}} \times 15) - (G_{\text{gadget}} \times 40)\right)\right)$$
   *(If auto-submitted for cheating, $S \le 20$. Scores $\ge 85$: Clean, $60-84$: Warning, $<60$: Flagged Cheat).*

---

## 🤖 Placement AI Oracle Assistant & Generative UI

The Placement AI Oracle (`/admin/ai`, `/company/ai`) features an unredacted forensic database pipeline:
- **Zero-Hallucination RAG**: Injects unredacted student rosters, company cutoffs, exam scores, and proctoring logs directly into system prompts.
- **Remark-GFM HTML Tables**: Fully styled, responsive markdown tables with borders and zebra striping.
- **Interactive Recharts Bar Charts**: Automatically transforms ```chart blocks into live, hoverable Recharts Bar Charts.
- **KPI Metric Cards**: Displays institutional counters (Registered, Attended, Passed, Failed, Placed) at the top of responses.
- **Proctor Report Cards**: Visual gauge cards displaying candidate proctor scores, tab switches, and integrity status.

---

## 🧪 Automated Testing & Quality Assurance

IPMS maintains an automated testing suite implemented with **Vitest**:

```bash
# Run all 17 test suites (84 unit and integration tests)
npm test

# Run backend services, recruitment engine, and proctor scoring tests
npm run test:backend

# Check app TypeScript project
npx tsc -p tsconfig.app.json --noEmit
```

### Test Suites Included (`src/test/`):
- `AIAssistantContext.test.ts`: Proctor score calculation, candidate eligibility matching, chart payload validation.
- `AntiCheat.test.ts`: Tab switch counters, fullscreen departure handlers, auto-submit violation limits.
- `EligibilityChecker.test.ts`: CGPA cutoffs, backlog restrictions, branch gating.
- `PassingLogic.test.ts`: `cutoff_score`, `top_n`, and `top_percent` recruitment logic.
- `CompanyDetails.test.ts`: Branch alias normalization, round merging, eligibility criteria evaluation, and JD PDF metadata extraction.
- `ProctorEval.test.ts`: Confidence floors, bounding-box plausibility, and gadget classification rules.
- `ReportVisualizations.test.ts`: Report chart aggregation and AI fallback chart generation.
- `RoundStateMachine.test.ts` & `RoundGating.test.ts`: Sequential drive progression and gating rules.
- `SessionTimeout.test.ts`: Inactivity guards and auto-logout timers.
- `TestScoring.test.ts`: Question mark weighting and percentage grading.

---

## 🐳 Containerization & Docker Execution

Build and run IPMS in a containerized, production-ready environment:

```bash
# 1. Build the Docker container
docker build -t ipms:latest .

# 2. Run container on port 80
docker run -d -p 8080:80 --name ipms-container ipms:latest

# Access the application at http://localhost:8080
```

---

## 🚀 Production Deployment Guide

### Deploying to Vercel
1. Push your code to the `main` branch on GitHub.
2. Link the repository in the **Vercel Dashboard**.
3. In **Settings &rarr; Environment Variables**, configure:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_GEMINI_API_KEY`
   - `VITE_GROQ_API_KEY`
4. Deploy! Vercel will automatically build the Vite SPA and deploy edge functions.

---

## ✅ Production Readiness Checklist

### Documentation
- [x] `README.md` is complete with architecture diagrams, API specs, and setup instructions.
- [x] Installation and execution steps verified across Windows, macOS, and Linux.
- [x] Architecture and end-to-end data flow documented with Mermaid diagrams.
- [x] API, database schema, and data dictionary fully documented.
- [x] Product Requirements Document ([`docs/PRD.md`](docs/PRD.md)) published.
- [x] Master Test Plan ([`TEST_PLAN.md`](TEST_PLAN.md)) and Manual Test Matrix ([`MANUAL_TESTING.md`](MANUAL_TESTING.md)) complete.
- [x] Model Card ([`docs/model-card.md`](docs/model-card.md)) and Data Card ([`docs/data-card.md`](docs/data-card.md)) published.

### Engineering
- [x] Project dependencies and `package-lock.json` committed with zero peer dependency conflicts.
- [x] No API keys, credentials, or `.env` files committed to Git.
- [x] Strict input validation, document size quotas, and Row Level Security (RLS) active.
- [x] Automated test suite passing with 84 tests across 17 test suites (`npm test`).
- [x] Production Vite build verified (`npm run build`).

### Delivery
- [x] GitHub Actions CI/CD workflows active (`.github/workflows/ci.yml`, `backend-test.yml`, `deploy.yml`).
- [x] Production Dockerfile and container execution verified.
- [x] Deployment instructions for Vercel verified.
- [x] Known limitations and future roadmap documented.

---

## 🔮 Known Limitations & Future Roadmap

### Known Limitations
1. **Low-Light Webcam Proctoring**: COCO-SSD object detection accuracy decreases in ambient lighting below 50 lux.
2. **Non-Circuital Question Banks**: Default AI question banks are optimized for CS/IT/Aptitude; core engineering questions (Mechanical/Civil) require authoring by recruiters.

### Future Roadmap (Q1 2027)
- [ ] **Integrated Video Interview Rooms**: In-app WebRTC video interview rooms with automated AI transcription and sentiment scoring.
- [ ] **Mobile Companion PWA**: Native notifications and schedule syncing on student smartphones.
- [ ] **TypeScript Strictness Cleanup**: Resolve remaining pre-existing `tsconfig.app.json` type mismatches across student portal pages.

---

## 📄 Contributing & License

- **Contributing**: Please review [`CONTRIBUTING.md`](CONTRIBUTING.md) for branch naming, commit standards, and pull request guidelines.
- **License**: Licensed under the [MIT License](LICENSE).
