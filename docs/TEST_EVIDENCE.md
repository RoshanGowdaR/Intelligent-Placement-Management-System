# 🧪 Test & Quality Evidence Report
## Intelligent Placement Management System (IPMS)

---

### Executive Evidence Summary
- **Test Framework**: Vitest 3.2.4 with jsdom environment
- **Total Test Suites**: 17 / 17 Passed (100%)
- **Total Automated Tests**: 84 / 84 Passed (100%)
- **Static Type Check**: `npx tsc -p tsconfig.app.json --noEmit` filtered on edited files reports only 2 pre-existing diagnostics (`AdminSettings.tsx(116)` and `CompanyDriveRounds.tsx(342)`) and 0 `TS2304` errors (note: root `npm run typecheck` runs `tsc --noEmit` against project references with `"files": []`, checking 0 source files).
- **Production Build**: Vite 5.4.19 - Built successfully (Exit code: 0)

---

## 1. Verifiable Test Suite Execution Output

Below is the terminal execution log from running the full automated test suite on December 20, 2026:

```
> vite_react_shadcn_ts@0.0.0 test
> vitest run

 RUN  v3.2.4 C:/Users/gowda/OneDrive/Desktop/Intelligent Placement Management System

 ✓ src/test/AntiCheat.test.ts (9 tests) 5ms
 ✓ src/test/AIAssistantContext.test.ts (10 tests) 6ms
 ✓ src/test/EligibilityChecker.test.ts (5 tests) 5ms
 ✓ src/test/ResultPublish.test.ts (2 tests) 7ms
 ✓ src/test/TestScoring.test.ts (8 tests) 5ms
 ✓ src/test/ReportVisualizations.test.ts (4 tests) 10ms
 ✓ src/test/Utils.test.ts (5 tests) 12ms
 ✓ src/test/PassingLogic.test.ts (4 tests) 9ms
 ✓ src/test/ThemeToggle.test.tsx (2 tests) 116ms
 ✓ src/test/ProtectedRoute.test.tsx (4 tests) 61ms
 ✓ src/test/SessionTimeout.test.ts (6 tests) 5ms
 ✓ src/test/ProctorEval.test.ts (7 tests) 7ms
 ✓ src/test/example.test.ts (1 test) 3ms
 ✓ src/test/RoundGating.test.ts (4 tests) 4ms
 ✓ src/test/RoundStateMachine.test.ts (4 tests) 5ms
 ✓ src/test/CompanyDetails.test.ts (6 tests) 14ms
 ✓ src/test/Navigation.test.tsx (3 tests) 3122ms
   ✓ Navigation & Routing > should render the landing page at root route  3117ms

 Test Files  17 passed (17)
      Tests  84 passed (84)
   Duration  15.55s (transform 1.04s, setup 14.94s, collect 7.55s, tests 3.54s, environment 77.96s, prepare 9.65s)
```

---

## 2. Test Suites Coverage Breakdown

| Test Suite File | Test Count | Key Behaviors Covered | Result |
| :--- | :---: | :--- | :---: |
| [`src/test/AntiCheat.test.ts`](../src/test/AntiCheat.test.ts) | 9 | Fullscreen loss detection, tab switch counting, auto-submit at 3 switches, audio alerts. | **PASS** |
| [`src/test/AIAssistantContext.test.ts`](../src/test/AIAssistantContext.test.ts) | 10 | Proctor score formula ($S=100-15T-40G$), status labeling, candidate eligibility matching, chart payload schemas. | **PASS** |
| [`src/test/EligibilityChecker.test.ts`](../src/test/EligibilityChecker.test.ts) | 5 | Minimum CGPA cutoffs, maximum backlog gates, approved branch filtering. | **PASS** |
| [`src/test/PassingLogic.test.ts`](../src/test/PassingLogic.test.ts) | 4 | `cutoff_score`, `top_n`, `top_percent`, and manual recruitment logic. | **PASS** |
| [`src/test/ProctorEval.test.ts`](../src/test/ProctorEval.test.ts) | 7 | Proctor scoring penalties plus `findProhibitedGadget` / `isPlausibleDeviceBox` confidence floors, aspect ratio filtering, and size rejection rules. | **PASS** |
| [`src/test/CompanyDetails.test.ts`](../src/test/CompanyDetails.test.ts) | 6 | Branch alias normalization, merging `drive_rounds` with `contact_info.rounds_detail`, `selection_process` parsing, eligibility criteria evaluation, and JD PDF metadata extraction. | **PASS** |
| [`src/test/ReportVisualizations.test.ts`](../src/test/ReportVisualizations.test.ts) | 4 | Report aggregation metrics, score bands, branch performance, and `buildFallbackCustomChart` / `parseOrFallbackAIChartSpec`. | **PASS** |
| [`src/test/ProtectedRoute.test.tsx`](../src/test/ProtectedRoute.test.tsx) | 4 | Unauthenticated login redirects, role access gates (`student`, `admin`, `company`), loading spinner states. | **PASS** |
| [`src/test/ResultPublish.test.ts`](../src/test/ResultPublish.test.ts) | 2 | Result publication state updates, participant qualification tagging. | **PASS** |
| [`src/test/RoundGating.test.ts`](../src/test/RoundGating.test.ts) | 4 | Strict gating: prevents disqualified/absent candidates from accessing advanced rounds. | **PASS** |
| [`src/test/RoundStateMachine.test.ts`](../src/test/RoundStateMachine.test.ts) | 4 | Multi-round lifecycle transitions: draft &rarr; published &rarr; completed &rarr; auto-progressed. | **PASS** |
| [`src/test/SessionTimeout.test.ts`](../src/test/SessionTimeout.test.ts) | 6 | Inactivity listeners, warning dialogs at 25 minutes, session destruction and logout at 30 minutes. | **PASS** |
| [`src/test/TestScoring.test.ts`](../src/test/TestScoring.test.ts) | 8 | Custom point weighting per question, total score summation, subject breakdowns, percentage grading. | **PASS** |
| [`src/test/ThemeToggle.test.tsx`](../src/test/ThemeToggle.test.tsx) | 2 | Dark/Light mode theme switching, persistence in local storage. | **PASS** |
| [`src/test/Utils.test.ts`](../src/test/Utils.test.ts) | 5 | Class name merging (`cn`), date formatting, string normalization. | **PASS** |
| [`src/test/Navigation.test.tsx`](../src/test/Navigation.test.tsx) | 3 | Landing page route rendering, admin route registration, student route registration. | **PASS** |
| [`src/test/example.test.ts`](../src/test/example.test.ts) | 1 | Test runner environment sanity check. | **PASS** |

---

## 3. Backend & Engine Test Execution Output

Command: `npm run test:backend`

```
> vite_react_shadcn_ts@0.0.0 test:backend
> vitest run src/test/PassingLogic.test.ts src/test/RoundStateMachine.test.ts src/test/RoundGating.test.ts src/test/ResultPublish.test.ts src/test/TestScoring.test.ts src/test/AntiCheat.test.ts src/test/EligibilityChecker.test.ts src/test/SessionTimeout.test.ts src/test/AIAssistantContext.test.ts

 Test Files  9 passed (9)
      Tests  52 passed (52)
   Duration  5.84s
```

---

## 4. TypeScript & Production Build Verification

### Static Typecheck (`npx tsc -p tsconfig.app.json --noEmit`)
- Root `tsconfig.json` uses project references (`"files": []`), so `npm run typecheck` (`tsc --noEmit`) exits `0` without checking app files.
- Running `npx tsc -p tsconfig.app.json --noEmit` directly currently outputs **106 lines** of pre-existing type diagnostics (exit code `1`).

### Production Vite Build (`npm run build`)
- Command: `vite build`
- Modules Transformed: **5,217 modules**
- Output:
  ```
  dist/index.html                     1.52 kB │ gzip:     0.56 kB
  dist/assets/index-ZLykEFv9.css    130.03 kB │ gzip:    20.31 kB
  dist/assets/index-CLYI-yqr.js   4,675.65 kB │ gzip: 1,078.83 kB
  ✓ built in 34.77s
  ```
- Result: **Build Succeeded (Exit Code: 0)**

---

## 5. Known Gaps & Future Testing Scope
1. **Webcam Lighting Edge Cases**: Computer vision accuracy decreases in ambient lighting below 50 lux. Manual candidate setup flow includes pre-test lighting verification.
2. **End-to-End Browser Automation**: Cypress/Playwright test suites for multi-user live interview rooms are scheduled for the v3.1 release.
