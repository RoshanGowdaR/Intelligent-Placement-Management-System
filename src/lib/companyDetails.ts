export interface CompanyRoundDetail {
  id: string;
  roundNumber: number;
  name: string;
  type: "test" | "interview" | "group_discussion" | "other";
  durationMinutes?: number | null;
  platform?: string | null;
  passingCutoff?: number | null;
  scheduledDate?: string | null;
  isPublished?: boolean;
}

export interface EligibilityCriterionResult {
  key: string;
  label: string;
  requiredText: string;
  actualText?: string;
  passed: boolean;
  hasStudentData: boolean;
}

export interface StudentEligibilitySummary {
  isEligible: boolean;
  criteria: EligibilityCriterionResult[];
  matchedSkills: string[];
  missingSkills: string[];
  failedCount: number;
}

const BRANCH_ALIASES: Record<string, string[]> = {
  cse: ["cse", "computer science", "computer science and engineering", "cs"],
  ise: ["ise", "information science", "information science and engineering", "is"],
  ece: ["ece", "electronics & communication", "electronics and communication", "electronics"],
  eee: ["eee", "electrical & electronics", "electrical and electronics", "electrical engineering", "electrical"],
  aiml: ["aiml", "ai & ml", "artificial intelligence & machine learning", "artificial intelligence and machine learning", "ai/ml"],
  aids: ["aids", "ai & ds", "artificial intelligence & data science", "artificial intelligence and data science", "ai/ds"],
  mech: ["mech", "mechanical", "mechanical engineering", "me"],
  civil: ["civil", "civil engineering", "ce"],
};

export function normalizeBranchToken(raw?: string | null): string {
  const clean = (raw || "").trim().toLowerCase();
  if (!clean) return "";
  // Extract code inside parentheses if present, e.g., "Computer Science (CSE)" -> "cse"
  const parenMatch = clean.match(/\(([a-z/& ]+)\)/i);
  const candidate = parenMatch ? parenMatch[1].trim().toLowerCase() : clean;

  for (const [canonical, aliases] of Object.entries(BRANCH_ALIASES)) {
    if (aliases.includes(candidate) || aliases.includes(clean)) {
      return canonical;
    }
    if (aliases.some((a) => a.length > 3 && clean.includes(a))) {
      return canonical;
    }
  }
  return candidate;
}

export function doesBranchMatch(studentBranch: string | null | undefined, allowedBranches: string[]): boolean {
  if (!allowedBranches || allowedBranches.length === 0) return true;
  if (!studentBranch || !studentBranch.trim()) return false;
  const studentNorm = normalizeBranchToken(studentBranch);
  const studentLower = studentBranch.trim().toLowerCase();

  return allowedBranches.some((b) => {
    const allowedNorm = normalizeBranchToken(b);
    const allowedLower = b.trim().toLowerCase();
    return allowedNorm === studentNorm || allowedLower === studentLower;
  });
}

export function formatRoundTypeLabel(type?: string | null): string {
  switch ((type || "").toLowerCase()) {
    case "test":
      return "Online Assessment / Test";
    case "interview":
      return "Technical / HR Interview";
    case "group_discussion":
      return "Group Discussion (GD)";
    default:
      return "Selection Round";
  }
}

/**
 * Merges round information from drive_rounds table rows, company.contact_info.rounds_detail,
 * and fallback company.selection_process strings so Students, Admins, and Recruiters always
 * see consistent round counts and details.
 */
export function getCompanyRounds(company: any, dbRounds?: any[] | null): CompanyRoundDetail[] {
  const contact = (company?.contact_info as any) || {};
  const onboardingRounds: any[] = Array.isArray(contact.rounds_detail) ? contact.rounds_detail : [];
  const tableRounds: any[] = Array.isArray(dbRounds) ? dbRounds : [];

  if (tableRounds.length > 0) {
    const sorted = [...tableRounds].sort((a, b) => (a.round_number || 0) - (b.round_number || 0));
    return sorted.map((r, idx) => {
      const match =
        onboardingRounds[idx] ||
        onboardingRounds.find(
          (or: any) => (or.name || "").trim().toLowerCase() === (r.round_name || "").trim().toLowerCase()
        );
      return {
        id: r.id || match?.id || `round-${idx + 1}`,
        roundNumber: r.round_number || idx + 1,
        name: r.round_name || match?.name || `Round ${idx + 1}`,
        type: (r.round_type || match?.type || "other") as CompanyRoundDetail["type"],
        durationMinutes: match?.durationMinutes ?? null,
        platform: match?.platform ?? null,
        passingCutoff:
          r.passing_value !== null && r.passing_value !== undefined
            ? Number(r.passing_value)
            : match?.passingCutoff ?? null,
        scheduledDate: r.registration_deadline || null,
        isPublished: Boolean(r.is_published),
      };
    });
  }

  if (onboardingRounds.length > 0) {
    return onboardingRounds.map((r: any, idx: number) => ({
      id: r.id || `round-${idx + 1}`,
      roundNumber: idx + 1,
      name: r.name || `Round ${idx + 1}`,
      type: (r.type || "other") as CompanyRoundDetail["type"],
      durationMinutes: r.durationMinutes ?? null,
      platform: r.platform ?? null,
      passingCutoff: r.passingCutoff ?? null,
    }));
  }

  const selectionProcess: string[] = Array.isArray(company?.selection_process)
    ? company.selection_process.filter(Boolean)
    : [];

  if (selectionProcess.length > 0) {
    return selectionProcess.map((raw, idx) => {
      const cleaned = raw.replace(/^\d+\.\s*/, "").trim();
      const lower = cleaned.toLowerCase();
      let type: CompanyRoundDetail["type"] = "other";
      if (lower.includes("test") || lower.includes("assessment") || lower.includes("coding") || lower.includes("oa")) {
        type = "test";
      } else if (lower.includes("gd") || lower.includes("group discussion")) {
        type = "group_discussion";
      } else if (lower.includes("interview") || lower.includes("hr") || lower.includes("technical")) {
        type = "interview";
      }
      const platformMatch = cleaned.match(/\(([^)]+)\)\s*$/);
      return {
        id: `proc-${idx + 1}`,
        roundNumber: idx + 1,
        name: platformMatch ? cleaned.replace(platformMatch[0], "").trim() : cleaned,
        type,
        platform: platformMatch ? platformMatch[1].trim() : null,
      };
    });
  }

  return [];
}

export function getCompanyJdPdf(company: any): { url: string; name: string } | null {
  const contact = (company?.contact_info as any) || {};
  const url = company?.jd_pdf_url || contact.jd_pdf_url || "";
  if (!url) return null;
  const name = company?.jd_pdf_name || contact.jd_pdf_name || `${company?.name || "Company"}_Job_Description.pdf`;
  return { url, name };
}

export function downloadJdPdf(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.toLowerCase().endsWith(".pdf") ? filename : `${filename}.pdf`;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function getCompanyTypeLabel(company: any): string {
  const contact = (company?.contact_info as any) || {};
  return company?.job_type || contact.job_type || "Full-time";
}

export function evaluateStudentEligibility(company: any, profile: any): StudentEligibilitySummary {
  const criteriaObj = (company?.eligibility_criteria as Record<string, any>) ?? {};
  const allowedBranches = Array.isArray(company?.allowed_branches)
    ? company.allowed_branches
    : Array.isArray(criteriaObj.allowed_branches)
      ? criteriaObj.allowed_branches
      : [];
  const skills = Array.isArray(company?.skills_priority) ? company.skills_priority : [];
  const studentSkills: string[] = Array.isArray(profile?.skills) ? profile.skills : [];

  const criteria: EligibilityCriterionResult[] = [];

  // 1. Minimum CGPA
  const minCgpa = Number(criteriaObj.min_cgpa || 0);
  if (minCgpa > 0) {
    const actualCgpa = profile?.cgpa !== null && profile?.cgpa !== undefined ? Number(profile.cgpa) : null;
    const passed = actualCgpa !== null && !Number.isNaN(actualCgpa) && actualCgpa >= minCgpa;
    criteria.push({
      key: "cgpa",
      label: "Minimum CGPA",
      requiredText: `Required: ${minCgpa} CGPA or above`,
      actualText: actualCgpa !== null ? `Your CGPA: ${actualCgpa}` : "Your CGPA: Not updated in profile",
      passed,
      hasStudentData: actualCgpa !== null,
    });
  }

  // 2. Maximum Active Backlogs
  const maxBacklogsRaw =
    company?.max_backlogs !== null && company?.max_backlogs !== undefined
      ? company.max_backlogs
      : criteriaObj.max_backlogs;
  const maxBacklogs = maxBacklogsRaw !== null && maxBacklogsRaw !== undefined ? Number(maxBacklogsRaw) : 0;
  const studentBacklogsRaw =
    profile?.active_backlogs ?? profile?.backlogs ?? profile?.current_backlogs;
  const studentBacklogs =
    studentBacklogsRaw !== null && studentBacklogsRaw !== undefined ? Number(studentBacklogsRaw) : 0;
  criteria.push({
    key: "backlogs",
    label: "Active Backlogs",
    requiredText: maxBacklogs === 0 ? "No active backlogs allowed" : `Maximum ${maxBacklogs} active backlog(s)`,
    actualText: `Your active backlogs: ${studentBacklogs}`,
    passed: studentBacklogs <= maxBacklogs,
    hasStudentData: studentBacklogsRaw !== null && studentBacklogsRaw !== undefined,
  });

  // 3. Allowed Branches
  if (allowedBranches.length > 0) {
    const branchMatched = doesBranchMatch(profile?.branch, allowedBranches);
    criteria.push({
      key: "branch",
      label: "Allowed Branches",
      requiredText: allowedBranches.join(", "),
      actualText: profile?.branch ? `Your branch: ${profile.branch}` : "Your branch: Not updated in profile",
      passed: branchMatched,
      hasStudentData: Boolean(profile?.branch),
    });
  }

  // 4. Allowed Batches / Graduation Year
  const requiredYear = Number(criteriaObj.year_of_passing || 0);
  const allowedBatches: number[] = Array.isArray(criteriaObj.allowed_batches)
    ? criteriaObj.allowed_batches.map(Number).filter(Boolean)
    : requiredYear > 0
      ? [requiredYear]
      : [];
  if (allowedBatches.length > 0) {
    const studentYear = profile?.year_of_passing ? Number(profile.year_of_passing) : null;
    const yearOk = studentYear !== null && allowedBatches.includes(studentYear);
    criteria.push({
      key: "batch",
      label: "Allowed Batches",
      requiredText: allowedBatches.map((y) => `${y} Passout Batch`).join(", "),
      actualText: studentYear ? `Your batch: ${studentYear} Passout Batch` : "Your batch: Not updated in profile",
      passed: yearOk,
      hasStudentData: studentYear !== null,
    });
  }

  // 5. Class X (10th) Percentage
  const minTenth = Number(criteriaObj.min_tenth_pct || 0);
  if (minTenth > 0) {
    const actualTenth =
      profile?.tenth_percentage ?? profile?.tenth_pct ?? profile?.class_x_percentage ?? null;
    const hasTenth = actualTenth !== null && actualTenth !== undefined && actualTenth !== "";
    criteria.push({
      key: "tenth",
      label: "Class X (10th) Percentage",
      requiredText: `Required: ${minTenth}%`,
      actualText: hasTenth ? `Actual: ${actualTenth}%` : "Actual: Not updated in profile",
      passed: hasTenth ? Number(actualTenth) >= minTenth : true,
      hasStudentData: hasTenth,
    });
  }

  // 6. Class XII (12th) Percentage
  const minTwelfth = Number(criteriaObj.min_twelfth_pct || 0);
  if (minTwelfth > 0) {
    const actualTwelfth =
      profile?.twelfth_percentage ?? profile?.twelfth_pct ?? profile?.class_xii_percentage ?? null;
    const hasTwelfth = actualTwelfth !== null && actualTwelfth !== undefined && actualTwelfth !== "";
    criteria.push({
      key: "twelfth",
      label: "Class XII (12th) Percentage",
      requiredText: `Required: ${minTwelfth}%`,
      actualText: hasTwelfth ? `Actual: ${actualTwelfth}%` : "Actual: Not updated in profile",
      passed: hasTwelfth ? Number(actualTwelfth) >= minTwelfth : true,
      hasStudentData: hasTwelfth,
    });
  }

  const matchedSkills = skills.filter((s: string) =>
    studentSkills.some((ps) => ps.toLowerCase() === s.toLowerCase())
  );
  const missingSkills = skills.filter(
    (s: string) => !studentSkills.some((ps) => ps.toLowerCase() === s.toLowerCase())
  );

  const failedCount = criteria.filter((c) => !c.passed).length;
  return {
    isEligible: failedCount === 0,
    criteria,
    matchedSkills,
    missingSkills,
    failedCount,
  };
}
