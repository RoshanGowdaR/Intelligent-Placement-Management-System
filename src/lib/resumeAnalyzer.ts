import { askGemini } from "@/lib/gemini";
import { supabase } from "@/integrations/supabase/client";

export interface ResumeAtsCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface ResumeAnalysisResult {
  aiScore: number;
  atsScore: number;
  matchScore: number | null;
  summary: string;
  strengths: string[];
  improvements: string[];
  matchedSkills: string[];
  missingSkills: string[];
  atsChecks: ResumeAtsCheck[];
  wordCount: number;
  engine: "ai" | "ats-rules";
  analyzedAt: string;
  fileName?: string;
}

export interface CompanyMatchContext {
  id?: string;
  name?: string;
  job_role?: string | null;
  description?: string | null;
  requirements?: string[] | string | null;
  skills_priority?: string[] | null;
  industry?: string | null;
}

function clampScore(value: unknown, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return Math.max(0, Math.min(100, Math.round(fallback)));
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function getScoreLabel(score: number): string {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Strong";
  if (score >= 55) return "Good";
  if (score >= 40) return "Fair";
  return "Needs Work";
}

export function getScoreTone(score: number): {
  text: string;
  bg: string;
  border: string;
  bar: string;
} {
  if (score >= 75) {
    return {
      text: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/12",
      border: "border-emerald-500/30",
      bar: "bg-emerald-500",
    };
  }
  if (score >= 50) {
    return {
      text: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/12",
      border: "border-amber-500/30",
      bar: "bg-amber-500",
    };
  }
  return {
    text: "text-rose-600 dark:text-rose-400",
    bg: "bg-rose-500/12",
    border: "border-rose-500/30",
    bar: "bg-rose-500",
  };
}

const COMMON_TECH_KEYWORDS = [
  "javascript", "typescript", "python", "java", "c++", "c#", "sql", "mysql", "postgresql",
  "mongodb", "react", "node", "express", "next.js", "html", "css", "tailwind", "git",
  "docker", "kubernetes", "aws", "azure", "gcp", "rest", "api", "graphql", "linux",
  "data structures", "algorithms", "oop", "dbms", "operating systems", "computer networks",
  "machine learning", "deep learning", "tensorflow", "pytorch", "pandas", "numpy", "flask",
  "django", "spring boot", "firebase", "supabase", "redis", "ci/cd", "agile", "testing",
];

const ACTION_VERBS = [
  "built", "developed", "designed", "implemented", "engineered", "created", "optimized",
  "improved", "reduced", "increased", "automated", "deployed", "integrated", "led",
  "architected", "launched", "delivered", "analyzed", "collaborated", "solved", "achieved",
];

const SECTION_KEYWORDS = [
  { key: "education", terms: ["education", "academic", "b.e", "b.tech", "cgpa", "university", "college"] },
  { key: "skills", terms: ["skills", "technical skills", "technologies", "tech stack", "tools"] },
  { key: "projects", terms: ["projects", "personal projects", "academic projects", "capstone"] },
  { key: "experience", terms: ["experience", "internship", "intern", "work experience", "employment"] },
  { key: "achievements", terms: ["achievements", "certifications", "awards", "honors", "hackathon"] },
];

function normalizeCompanySkills(company?: CompanyMatchContext | null): string[] {
  if (!company) return [];
  const raw: string[] = [];
  if (Array.isArray(company.skills_priority)) {
    raw.push(...company.skills_priority);
  }
  const reqArr = Array.isArray(company.requirements)
    ? company.requirements
    : typeof company.requirements === "string"
      ? company.requirements.split(/[,;\n]+/)
      : [];
  for (const r of reqArr) {
    if (typeof r === "string" && r.trim().length > 1 && r.trim().length <= 40) {
      raw.push(r.trim());
    }
  }
  // Extract known tech keywords mentioned in job role / description if explicit skills list is sparse
  const descText = `${company.job_role || ""} ${company.description || ""}`.toLowerCase();
  for (const kw of COMMON_TECH_KEYWORDS) {
    if (descText.includes(kw)) {
      raw.push(kw.replace(/\b\w/g, (c) => c.toUpperCase()));
    }
  }
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const item of raw) {
    const clean = item.trim();
    const norm = clean.toLowerCase();
    if (!clean || seen.has(norm)) continue;
    seen.add(norm);
    deduped.push(clean);
  }
  return deduped.slice(0, 18);
}

function skillMatchesText(skill: string, lowerText: string): boolean {
  const norm = skill.toLowerCase().trim();
  if (!norm) return false;
  if (lowerText.includes(norm)) return true;
  // Handle aliases like "Data Structures & Algorithms" -> "dsa" / "data structures"
  if (norm.includes("data structures") && (lowerText.includes("dsa") || lowerText.includes("algorithm"))) return true;
  if (norm.includes("react") && lowerText.includes("reactjs")) return true;
  if (norm.includes("node") && lowerText.includes("nodejs")) return true;
  if (norm.includes("c++") && lowerText.includes("cpp")) return true;
  if (norm.includes("machine learning") && /\bml\b/.test(lowerText)) return true;
  if (norm.includes("artificial intelligence") && /\bai\b/.test(lowerText)) return true;
  if (norm.includes("cloud") && (lowerText.includes("aws") || lowerText.includes("azure") || lowerText.includes("gcp"))) return true;
  if (norm.includes("object-oriented") && /\boop\b/.test(lowerText)) return true;
  const tokens = norm.split(/[\s,/&()-]+/).filter((t) => t.length >= 3);
  if (tokens.length >= 2) {
    return tokens.every((t) => lowerText.includes(t));
  }
  return false;
}

/**
 * Deterministic ATS + AI Quality + Optional Company Match Scorer.
 * Guarantees reliable, reproducible scores even when the external AI API is unavailable.
 */
export function computeDeterministicResumeScores(
  resumeText: string,
  company?: CompanyMatchContext | null,
  fileName?: string
): ResumeAnalysisResult {
  const cleanText = (resumeText || "").trim();
  const lower = cleanText.toLowerCase();
  const words = cleanText ? cleanText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(cleanText);
  const hasPhone = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)?\d{3}[\s.-]?\d{4}|\b\d{10}\b/.test(cleanText);
  const hasLinks = /(github\.com|linkedin\.com|portfolio|vercel\.app|netlify\.app|leetcode)/i.test(cleanText);
  const hasQuantifiedImpact = /(\d+\s*%|\d+\+|\b\d+\s*(users|requests|ms|x|projects|members|students|lpa|k\+)\b|\$\d+)/i.test(cleanText);

  const matchedSections = SECTION_KEYWORDS.filter((sec) => sec.terms.some((t) => lower.includes(t)));
  const foundActionVerbs = ACTION_VERBS.filter((v) => new RegExp(`\\b${v}\\b`, "i").test(lower));
  const foundTechKeywords = COMMON_TECH_KEYWORDS.filter((kw) => lower.includes(kw));
  const hasBullets = /[•\-▪*]|\n\s*\d+\./.test(cleanText);
  const idealLength = wordCount >= 220 && wordCount <= 950;

  // Company-specific keyword match
  const targetSkills = normalizeCompanySkills(company);
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const skill of targetSkills) {
    if (skillMatchesText(skill, lower)) matchedSkills.push(skill);
    else missingSkills.push(skill);
  }

  // Build ATS Checks
  const atsChecks: ResumeAtsCheck[] = [
    {
      label: "Contact Information",
      passed: hasEmail && hasPhone,
      detail: hasEmail && hasPhone
        ? "Email and phone number detected."
        : !hasEmail && !hasPhone
          ? "Missing both email and phone number."
          : !hasEmail ? "Add a professional email address." : "Add a reachable phone number.",
    },
    {
      label: "Core Resume Sections",
      passed: matchedSections.length >= 4,
      detail: `${matchedSections.length}/${SECTION_KEYWORDS.length} standard sections found (${matchedSections.map((s) => s.key).join(", ") || "none"}).`,
    },
    {
      label: "Online Profile Links",
      passed: hasLinks,
      detail: hasLinks ? "GitHub / LinkedIn / portfolio link detected." : "Add GitHub, LinkedIn, or portfolio links.",
    },
    {
      label: "Optimal Resume Length",
      passed: idealLength,
      detail: wordCount === 0
        ? "Could not extract readable text from document."
        : idealLength
          ? `Good length (${wordCount} words) for ATS parsing.`
          : wordCount < 220
            ? `Short resume (${wordCount} words). Aim for 250–750 words.`
            : `Long resume (${wordCount} words). Tighten to 1–2 concise pages.`,
    },
    {
      label: "Quantified Impact & Metrics",
      passed: hasQuantifiedImpact,
      detail: hasQuantifiedImpact ? "Measurable outcomes/numbers detected." : "Add metrics (%, latency, users, scale) to bullet points.",
    },
    {
      label: "Technical Keyword Density",
      passed: foundTechKeywords.length >= 6,
      detail: `${foundTechKeywords.length} industry technical keywords detected.`,
    },
  ];

  // ATS Score (0–100)
  let atsScore = 0;
  if (wordCount > 0) {
    if (hasEmail) atsScore += 10;
    if (hasPhone) atsScore += 8;
    if (hasLinks) atsScore += 8;
    atsScore += Math.min(24, matchedSections.length * 5);
    if (idealLength) atsScore += 12;
    else if (wordCount >= 100) atsScore += 6;
    if (hasBullets) atsScore += 8;
    if (hasQuantifiedImpact) atsScore += 10;
    atsScore += Math.min(20, foundTechKeywords.length * 2.5);
  }
  atsScore = clampScore(atsScore, 0);

  // AI Quality Score (0–100)
  let aiScore = 0;
  if (wordCount > 0) {
    aiScore += Math.min(22, matchedSections.length * 4.5);
    aiScore += Math.min(20, foundActionVerbs.length * 3.5);
    aiScore += Math.min(20, foundTechKeywords.length * 2.2);
    if (hasQuantifiedImpact) aiScore += 14;
    if (hasLinks) aiScore += 8;
    if (hasEmail && hasPhone) aiScore += 6;
    if (idealLength) aiScore += 10;
    else if (wordCount >= 120) aiScore += 5;
  }
  aiScore = clampScore(aiScore, 0);

  // Company Match Score (0–100)
  let matchScore: number | null = null;
  if (company) {
    if (wordCount === 0) {
      matchScore = 0;
    } else if (targetSkills.length > 0) {
      const skillRatio = matchedSkills.length / targetSkills.length;
      const roleTokens = (company.job_role || "")
        .toLowerCase()
        .split(/[^a-z0-9+#]+/)
        .filter((t) => t.length >= 3 && !["and", "the", "for", "with", "engineer", "campus", "digital", "prime", "track"].includes(t));
      const roleOverlap = roleTokens.length > 0
        ? roleTokens.filter((t) => lower.includes(t)).length / roleTokens.length
        : 0.5;
      matchScore = clampScore(Math.round(skillRatio * 70 + roleOverlap * 15 + (atsScore / 100) * 15));
    } else {
      matchScore = clampScore(Math.round(atsScore * 0.6 + aiScore * 0.4));
    }
  }

  const strengths: string[] = [];
  if (matchedSections.length >= 4) strengths.push("Well-structured with standard ATS-friendly sections.");
  if (foundTechKeywords.length >= 6) strengths.push(`Strong technical keyword coverage (${foundTechKeywords.slice(0, 6).join(", ")}).`);
  if (foundActionVerbs.length >= 4) strengths.push("Effective action-oriented bullet phrasing.");
  if (hasQuantifiedImpact) strengths.push("Includes measurable results and quantified achievements.");
  if (hasLinks) strengths.push("Includes verifiable GitHub, LinkedIn, or portfolio links.");
  if (company && matchedSkills.length > 0) strengths.push(`Directly matches ${matchedSkills.length} key skills for ${company.name || "this role"}.`);
  if (strengths.length === 0 && wordCount > 0) strengths.push("Readable text extracted successfully for ATS parsing.");

  const improvements: string[] = [];
  if (!hasEmail || !hasPhone) improvements.push("Include both a professional email and phone number at the top.");
  if (!hasLinks) improvements.push("Add clickable GitHub, LinkedIn, or portfolio URLs.");
  if (matchedSections.length < 4) improvements.push("Add clearly labeled Education, Technical Skills, Projects, and Experience sections.");
  if (!hasQuantifiedImpact) improvements.push("Quantify project/internship outcomes with numbers (e.g., 'Reduced latency by 35%').");
  if (foundActionVerbs.length < 4) improvements.push("Start bullet points with strong action verbs like Built, Engineered, Optimized, Deployed.");
  if (missingSkills.length > 0 && company) {
    improvements.push(`Tailor for ${company.name || "this company"} by highlighting: ${missingSkills.slice(0, 5).join(", ")}.`);
  }
  if (!idealLength && wordCount > 0) {
    improvements.push(wordCount < 220 ? "Expand project descriptions and technical stacks (target 300–650 words)." : "Trim verbose bullets to keep the resume concise (1–2 pages).");
  }

  const summary = company
    ? `Analyzed ${wordCount} words against ${company.name || "the company"} (${company.job_role || "target role"}). Match: ${matchScore}% · ATS: ${atsScore}% · AI: ${aiScore}%.`
    : `Analyzed ${wordCount} words across ATS structure, technical keywords, and impact clarity. ATS Score: ${atsScore}% · AI Score: ${aiScore}%.`;

  return {
    aiScore,
    atsScore,
    matchScore,
    summary,
    strengths: strengths.slice(0, 5),
    improvements: improvements.slice(0, 5),
    matchedSkills,
    missingSkills: missingSkills.slice(0, 12),
    atsChecks,
    wordCount,
    engine: "ats-rules",
    analyzedAt: new Date().toISOString(),
    fileName,
  };
}

/**
 * Safely parse AI JSON response into a validated ResumeAnalysisResult,
 * falling back to deterministic checks for any missing fields.
 */
export function parseResumeAnalysisJSON(
  raw: string,
  fallback: ResumeAnalysisResult
): ResumeAnalysisResult {
  const cleaned = (raw || "")
    .replace(/^```json\s*/gim, "")
    .replace(/^```\s*/gim, "")
    .replace(/```$/gm, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found in AI resume analysis output");
  }

  const parsed = JSON.parse(cleaned.slice(start, end + 1));

  const toStringArray = (val: unknown, fb: string[]) =>
    Array.isArray(val) && val.length > 0
      ? val.map((v) => String(v).trim()).filter(Boolean).slice(0, 8)
      : fb;

  const hasCompany = fallback.matchScore !== null;

  return {
    aiScore: clampScore(parsed.ai_score ?? parsed.aiScore, fallback.aiScore),
    atsScore: clampScore(parsed.ats_score ?? parsed.atsScore, fallback.atsScore),
    matchScore: hasCompany
      ? clampScore(parsed.match_score ?? parsed.matchScore, fallback.matchScore ?? 0)
      : null,
    summary: typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim() : fallback.summary,
    strengths: toStringArray(parsed.strengths, fallback.strengths),
    improvements: toStringArray(parsed.improvements, fallback.improvements),
    matchedSkills: hasCompany
      ? toStringArray(parsed.matched_skills ?? parsed.matchedSkills, fallback.matchedSkills)
      : fallback.matchedSkills,
    missingSkills: hasCompany
      ? toStringArray(parsed.missing_skills ?? parsed.missingSkills, fallback.missingSkills)
      : fallback.missingSkills,
    atsChecks: fallback.atsChecks,
    wordCount: fallback.wordCount,
    engine: "ai",
    analyzedAt: new Date().toISOString(),
    fileName: fallback.fileName,
  };
}

/**
 * Extracts readable text from PDF, DOCX, TXT, or MD files in the browser.
 */
export async function extractResumeText(file: File): Promise<string> {
  const name = file.name.toLowerCase();

  if (name.endsWith(".txt") || name.endsWith(".md")) {
    return (await file.text()).trim();
  }

  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return (result.value || "").trim();
  }

  if (name.endsWith(".pdf")) {
    const pdfjsLib = await import("pdfjs-dist");
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
    }
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const chunks: string[] = [];
    const maxPages = Math.min(pdf.numPages, 6);
    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item: any) => ("str" in item ? item.str : ""))
        .join(" ");
      chunks.push(pageText);
    }
    return chunks.join("\n").replace(/\s{2,}/g, " ").trim();
  }

  return (await file.text()).trim();
}

/**
 * Runs AI resume scanning via /api/gemini and merges with deterministic ATS rules.
 * Always succeeds with high-signal scores even if the AI endpoint is offline or throttled.
 */
export async function analyzeResumeWithAI(params: {
  text: string;
  fileName?: string;
  company?: CompanyMatchContext | null;
}): Promise<ResumeAnalysisResult> {
  const { text, fileName, company } = params;
  const fallback = computeDeterministicResumeScores(text, company, fileName);

  if (!text || text.trim().length < 25) {
    return fallback;
  }

  const trimmedResume = text.slice(0, 7500);
  const companyBlock = company
    ? `
TARGET COMPANY & ROLE:
- Company: ${company.name || "Target Company"}
- Role: ${company.job_role || "Campus Placement Role"}
- Industry: ${company.industry || "Technology"}
- Required Skills: ${(company.skills_priority || []).join(", ") || "Not specified"}
- Job Description: ${(company.description || "").slice(0, 1200)}
- Requirements: ${Array.isArray(company.requirements) ? company.requirements.join("; ") : String(company.requirements || "")}
`
    : "";

  const prompt = `You are an expert Campus Placement Resume Reviewer and ATS Scoring Engine.
Analyze the following student resume${company ? ` specifically for ${company.name || "the target company"}` : ""}.
${companyBlock}
RESUME TEXT:
"""
${trimmedResume}
"""

Score strictly and realistically (0 to 100 integers):
- ai_score: Overall resume quality (projects, impact, clarity, technical depth, structure).
- ats_score: Applicant Tracking System compatibility (contact info, standard sections, keywords, formatting).
${company ? "- match_score: Role/skill alignment specifically against the target company JD and required skills." : ""}

Return ONLY a valid JSON object (no markdown fences, no commentary):
{
  "ai_score": 0,
  "ats_score": 0,
  ${company ? '"match_score": 0,' : ""}
  "summary": "1-2 concise sentences summarizing candidate readiness",
  "strengths": ["up to 4 concise strengths"],
  "improvements": ["up to 4 concrete, actionable improvements"]${company ? ',\n  "matched_skills": ["skills from the JD found in the resume"],\n  "missing_skills": ["important JD skills missing from the resume"]' : ""}
}`;

  try {
    const raw = await askGemini(prompt);
    return parseResumeAnalysisJSON(raw, fallback);
  } catch (err) {
    console.warn("AI resume scan fallback to deterministic ATS rules:", err);
    return fallback;
  }
}

/**
 * Uploads a resume file to the Supabase `resumes` storage bucket and returns its public URL.
 */
export async function uploadCompanyResumeFile(
  userId: string,
  companyId: string,
  file: File
): Promise<{ publicUrl: string | null; error: string | null }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${userId}/company-${companyId}/${Date.now()}_${safeName}`;
  const { error } = await supabase.storage.from("resumes").upload(path, file, { upsert: true });
  if (error) return { publicUrl: null, error: error.message };
  const { data } = supabase.storage.from("resumes").getPublicUrl(path);
  return { publicUrl: data.publicUrl, error: null };
}

/** Local backup helper so company resume scores persist even before DB migration is run. */
const localCompanyKey = (userId: string) => `ipms_company_resumes_${userId}`;

export function readLocalCompanyResumes(userId?: string | null): Record<string, any> {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(localCompanyKey(userId));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLocalCompanyResume(userId: string, companyId: string, record: any): void {
  try {
    const current = readLocalCompanyResumes(userId);
    current[companyId] = record;
    localStorage.setItem(localCompanyKey(userId), JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}
