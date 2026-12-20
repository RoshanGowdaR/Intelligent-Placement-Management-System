# 🏗️ System Architecture & Engineering Blueprint
## Intelligent Placement Management System (IPMS)

---

### Document Control
- **Document ID**: `IPMS-ARCH-2026-V3.2`
- **Classification**: Highly Recommended Technical Reference
- **Status**: Production Approved
- **Architectural Paradigm**: Distributed Single-Page Application (SPA) + PostgREST BaaS + Serverless AI & SMTP Relays

---

## 1. System Topology & Architectural Overview

The **Intelligent Placement Management System (IPMS)** operates as a distributed, event-driven web application composed of three distinct architectural tiers:

```
+-----------------------------------------------------------------------------------------+
|                                TIER 1: CLIENT PRESENTATION                              |
|   React 18.3 • TypeScript 5.8 • Vite 5.4 • Tailwind CSS v3 • shadcn/ui • Radix UI      |
|   Client-Side Vision: TensorFlow.js (COCO-SSD mobilenet_v2 + BlazeFace + FaceDetector) |
+--------------------------------------------+--------------------------------------------+
                                             |
                     HTTPS (TLS 1.3) / WebSocket WSS / REST PostgREST
                                             |
+--------------------------------------------v--------------------------------------------+
|                         TIER 2: API & SERVERLESS EDGE RELAYS                            |
|   Vercel Serverless Functions (Node.js 20):                                             |
|   • /api/gemini      -> Groq / Gemini 2.5 Flash Proxy with Failover                     |
|   • /api/send-email  -> Nodemailer SMTP IPv4 Transport for Automated Invites            |
+--------------------------------------------+--------------------------------------------+
                                             |
                      Database Wire Protocol (pgBouncer / PostgREST)
                                             |
+--------------------------------------------v--------------------------------------------+
|                      TIER 3: DATA PERSISTENCE & SECURITY (SUPABASE)                     |
|   • PostgreSQL 15 Relational Database (Strict Foreign Keys, Unique USNs)                |
|   • Database-Level Row Level Security (RLS) Policies on Every Table                    |
|   • GoTrue Auth Service (JWT Token Verification, Role Claims)                           |
|   • Encrypted Object Storage Buckets: resumes (≤1MB), certificates (≤800KB), avatars   |
+-----------------------------------------------------------------------------------------+
```

---

## 2. Core Components & Service Communication

### 2.1 Web Presentation Engine (Frontend SPA)
- **Role-Gated Routing (`ProtectedRoute`)**: Intercepts every route transition (`/dashboard/*`, `/admin/*`, `/company/*`). Verifies the active JWT session and validates user role metadata before mounting view components.
- **Client Cache Synchronization (`TanStack Query v5`)**: Manages asynchronous server state with intelligent background invalidation, optimistic updates, and automatic caching.
- **Realtime Notification Consumer**: Subscribes to Supabase WebSocket channels (`postgres_changes` on `notifications` table, deferred by 200ms and keyed to `user?.id` in `NotificationCenter.tsx`) to stream live notifications without premature WebSocket teardown.

### 2.2 Client-Side Computer Vision Engine (Privacy-Preserving Anti-Cheat)
- **Engine**: `@tensorflow/tfjs` + `@tensorflow-models/coco-ssd` (`mobilenet_v2` primary, `lite_mobilenet_v2` fallback) + `@tensorflow-models/blazeface` (`maxFaces: 10, scoreThreshold: 0.20`) + optional browser native `FaceDetector`.
- **Communication**: Zero network transmission. Video frames are captured from `navigator.mediaDevices.getUserMedia()` into an ephemeral HTML5 `<video>` element in browser RAM.
- **Inference Pipeline**: Runs every `450ms`. `src/lib/proctorDetection.ts` enforces strict confidence floors (`>= 0.50` for `cell phone`, `>= 0.68` for `laptop`/`tablet`/`tv`/`book`), bounding-box plausibility (`isPlausibleDeviceBox`), and 2-frame debounce (`consecutive_frames: 2`). Gaze-away checks use BlazeFace eye/nose/mouth yaw (`|yawOffset| > 0.22`) and pitch (`pitchRatio > 0.75`). Violations fire once per sighting and dispatch JSON telemetry to `test_attempts.proctor_events`.

### 2.3 Edge Serverless Proxy Layer (`/api/gemini`)
- **Purpose**: Protects private API keys from browser inspection.
- **Communication**: Accepts `{ prompt, systemInstruction }`, attaches authorization tokens from server environment variables, and communicates upstream with Groq Cloud (`llama-3.3-70b-versatile`) or Google AI (`gemini-2.5-flash`). Returns normalized text/JSON.

### 2.4 Multi-Round Recruitment Drive Engine
- **Service**: `src/services/driveEngine.ts`.
- **Communication**: Executes pure state machine calculations on candidate scores against round passing criteria (`cutoff_score`, `top_n`, `top_percent`, `manual`).
- **Gating Logic**: Before granting candidate access to Round $N$, the engine performs an atomic check against `round_participants` for Round $N-1$ requiring `status = 'qualified'`.

---

## 3. End-to-End Data Flow Scenarios

### 3.1 Proctored Exam Execution & Anti-Cheat Telemetry
```mermaid
sequenceDiagram
    autonumber
    actor Candidate as 🎓 Student Candidate
    participant SPA as 💻 IPMS Exam Interface
    participant CV as 👁️ TensorFlow.js (RAM)
    participant Edge as 🌐 Supabase Database

    Candidate->>SPA: Click "Start Assessment"
    SPA->>SPA: Request Fullscreen Mode
    SPA->>CV: Initialize Webcam & Load COCO-SSD
    loop Every 450ms
        CV->>CV: Inspect Video Frame (COCO-SSD + BlazeFace)
        alt Prohibited Device Confirmed (2 frames, floor >= 0.50 phone / >= 0.68 other)
            CV->>SPA: Trigger Alert Once on State Transition
            SPA->>Edge: Append Event to test_attempts.proctor_events
        end
    end
    alt Window Blur / Alt+Tab
        SPA->>SPA: Increment tab_switches
        alt tab_switches >= 3
            SPA->>Edge: Update auto_submitted = true, score, completed_at
            SPA->>Candidate: Lock Exam & Display Violation Modal
        end
    end
    Candidate->>SPA: Submit Completed Exam
    SPA->>Edge: Save total_score, answers, completed_at
    Edge-->>SPA: Return Confirmation
    SPA->>Candidate: Redirect to Results Scorecard
```

### 3.2 AI Placement Oracle Context Gathering & Generative UI
```mermaid
sequenceDiagram
    autonumber
    actor Admin as 🏛️ Placement Admin
    participant Chat as 🤖 PlacementAIChat
    participant PostgREST as 🗄️ Supabase PostgREST
    participant Relay as 🌐 /api/gemini Relay
    participant LLM as 🧠 Gemini / Groq LLM

    Admin->>Chat: Ask "Give me placement summary & eligible students"
    Chat->>PostgREST: Parallel Query (profiles, companies, tests, test_attempts, rounds)
    PostgREST-->>Chat: Return unredacted records
    Chat->>Chat: Calculate unique attended, passed, failed, placed & student roster
    Chat->>Relay: POST prompt + Database Context JSON
    Relay->>LLM: Forward system instruction + prompt
    LLM-->>Relay: Return Response (Markdown Table + ```kpi + ```chart)
    Relay-->>Chat: Forward stream/text
    Chat->>Chat: Parse with remark-gfm + Recharts
    Chat->>Admin: Display Styled Tables, Live Bar Chart & KPI Metric Cards
```

---

## 4. Hardware, Network & Platform Requirements

- **Client Devices**: Standard desktop/laptop (minimum 4 GB RAM, 2 CPU cores, functional webcam & mic).
- **Supported Browsers**: Chrome 110+, Edge 110+, Safari 16+, Firefox 115+.
- **Network Bandwidth**: Minimum 512 Kbps continuous connection for assessment submissions and WebSocket updates.
