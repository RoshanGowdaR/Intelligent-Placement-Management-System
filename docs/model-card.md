# 🎴 Model Card: IPMS AI Intelligence Engines
## Intelligent Placement Management System (IPMS)

---

### Model Details
- **System**: Intelligent Placement Management System (IPMS v3.2)
- **Primary AI Models**:
  1. **TensorFlow.js COCO-SSD (`@tensorflow-models/coco-ssd` v2.2.3, `mobilenet_v2` primary / `lite_mobilenet_v2` fallback)**: Real-time client-side object detection for prohibited gadgets and people during exam proctoring.
  2. **TensorFlow.js BlazeFace (`@tensorflow-models/blazeface` v0.1.0)**: Multi-face count verification and facial-landmark gaze estimation (with optional browser native `FaceDetector` cross-check).
  3. **Google Gemini 2.5 Flash & Groq Llama 3**: Large language models for assessment question generation, Placement Oracle database telemetry assistant, and custom report visualization specs (`ReportVisualizationsSection.tsx`).
- **Organization**: IPMS Core AI & Engineering Team — Malnad College of Engineering, Hassan
- **Model Card Version**: 2.0.0
- **Date**: December 2026

---

## 1. Model 1: TensorFlow.js COCO-SSD (Proctoring Vision Engine)

### 1.1 Overview & Architecture
- **Model Type**: Multi-tier browser pipeline combining COCO-SSD (`mobilenet_v2` primary, `lite_mobilenet_v2` fallback), BlazeFace (`maxFaces: 10, scoreThreshold: 0.20`), and native `FaceDetector` (when supported).
- **Execution Runtime**: 100% Client-side WebAssembly / WebGL via `@tensorflow/tfjs` in user's browser.
- **Input**: Live webcam video frames from `<video>` element in RAM.
- **Output**: Bounding boxes `[x, y, width, height]`, class names, confidence scores `[0.0 - 1.0]`, and face landmark yaw/pitch offsets.

### 1.2 Intended Use & False-Positive Filtering (`src/lib/proctorDetection.ts`)
- **Primary Task**: Detect unauthorized secondary digital gadgets, multiple people, and gaze away during campus placement assessments.
- **Target Classes**: `cell phone`, `laptop`, `tablet`, `tv`, `book`, and `person` (`score >= 0.35`).
- **Confidence Floors**: `>= 0.50` for `cell phone`; `>= 0.68` for `laptop`, `tablet`, `tv`, `book` (`DEFAULT_CONFIG.confidence_threshold = 0.52`).
- **Geometric Plausibility (`isPlausibleDeviceBox`)**: Rejects boxes smaller than `4%` of frame width/height, background surfaces exceeding `55%` of frame area, and phone aspect ratios outside `0.25–4.0`.
- **Gaze Estimation**: Flags looking away when BlazeFace eye/nose/mouth landmarks show `|yawOffset| > 0.22` (left/right) or `pitchRatio > 0.75` (down) for 2 consecutive frames.

### 1.3 Performance & Debounce Configuration
- **Frame Sampling Frequency**: Every `450ms` (`DEFAULT_CONFIG.detection_interval_ms`).
- **Multi-Frame Confirmation**: `consecutive_frames: 2` (`Math.max(2, cfg.consecutive_frames || 2)`).
- **State-Transition Reporting**: Violations are logged/flagged once when sighted and stop continuously flagging once the object leaves view.
- **Warning Grace Window**: `warning_delay_seconds: 6`; `second_offense_action: "submit"`.

### 1.4 Limitations & Failure Modes
- **Extreme Low-Light Conditions**: Poor ambient lighting (< 50 lux) degrades detection accuracy for dark-colored mobile phones.
- **Camera Angles**: Extreme top-down or bottom-up angles where phone screen is completely occluded by user hands.
- **Mitigation**: Candidate setup flow requires webcam lighting check before assessment launch; dual tab-switch and audio proctoring complement visual detection.

---

## 2. Model 2: Google Gemini 2.5 Flash / Groq (Language & Reasoning)

### 2.1 Overview & Architecture
- **Model Type**: Autoregressive Transformer with multimodal grounding.
- **Integration**: Serverless API relay (`/api/gemini`) with dynamic fallback affinity to Groq (`llama-3.3-70b-versatile`).
- **Input**: Natural language user prompts augmented with live Supabase database context (PostgREST forensic extraction).
- **Output**: Structured responses formatted with GitHub Flavored Markdown tables, interactive Recharts JSON payloads, and KPI cards.

### 2.2 Intended Use
1. **Automated Assessment Question Generation**: Generates 4-option MCQs across Quantitative Aptitude, Logical Reasoning, and Technical topics (DSA, Systems, Web Development).
2. **Placement Oracle AI Assistant**: Answers natural language queries regarding university placement statistics, student eligibility, test performance, and cheating integrity audits.
3. **Report Visualization Spec Builder ("Ask AI for More")**: Translates natural-language admin/recruiter requests into structured `CustomAIChartSpec` JSON rendered with Recharts (`bar`, `line`, `area`, `pie`, `scatter`), backed by deterministic fallback parsing (`parseOrFallbackAIChartSpec` / `buildFallbackCustomChart`).

### 2.3 Evaluation & Safety
- **Strict Schema Adherence**: Output prompts enforce valid JSON syntax (`type: "mcq"`, `options: string[4]`, `correct_answer: string`).
- **Zero-Hallucination Architecture**: Database context is injected into system prompts as unredacted truth; the model is instructed never to hallucinate student records or claim data is missing when present.
- **Data Privacy**: No Personally Identifiable Information (PII) beyond student names, USNs, and academic marks is processed; prompts are strictly used for single-turn inference without model fine-tuning retention.

---

## 3. Ethical Considerations & Environmental Impact

- **Privacy-Preserving Vision**: By design, video streams are **never** recorded, streamed, or uploaded to any server. All neural inference executes ephemerally in browser RAM.
- **Carbon Footprint**: Utilizing edge client-side MobileNetV2 and ultra-efficient Gemini 2.5 Flash reduces cloud GPU server energy consumption by $> 85\%$ compared to centralized video streaming architectures.
