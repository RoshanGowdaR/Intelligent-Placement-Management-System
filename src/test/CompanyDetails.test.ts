import { describe, it, expect } from "vitest";
import {
  getCompanyRounds,
  evaluateStudentEligibility,
  getCompanyJdPdf,
  normalizeBranchToken,
  doesBranchMatch,
} from "@/lib/companyDetails";

describe("companyDetails helpers", () => {
  it("normalizes branch names and aliases across CSE/ISE/ECE/AIML", () => {
    expect(normalizeBranchToken("Computer Science (CSE)")).toBe("cse");
    expect(normalizeBranchToken("Computer Science")).toBe("cse");
    expect(normalizeBranchToken("CSE")).toBe("cse");
    expect(doesBranchMatch("Computer Science", ["Computer Science (CSE)", "Information Science (ISE)"])).toBe(true);
    expect(doesBranchMatch("Mechanical Engineering", ["Computer Science (CSE)"])).toBe(false);
  });

  it("merges drive_rounds with onboarding contact_info.rounds_detail preserving duration and platform", () => {
    const company = {
      name: "IBM",
      contact_info: {
        rounds_detail: [
          { id: "1", name: "Round 1: Online Technical & Coding Assessment", type: "test", durationMinutes: 90, platform: "HackerRank / IPMS Platform", passingCutoff: 65 },
          { id: "2", name: "Round 2: Technical Interview", type: "interview", durationMinutes: 45, platform: "Google Meet", passingCutoff: 70 },
        ],
      },
    };
    const dbRounds = [
      { id: "db-1", round_number: 1, round_name: "Round 1: Online Technical & Coding Assessment", round_type: "test", passing_value: 65, is_published: true },
      { id: "db-2", round_number: 2, round_name: "Round 2: Technical Interview", round_type: "interview", passing_value: 75, is_published: false },
    ];

    const rounds = getCompanyRounds(company, dbRounds);
    expect(rounds).toHaveLength(2);
    expect(rounds[0].durationMinutes).toBe(90);
    expect(rounds[0].platform).toBe("HackerRank / IPMS Platform");
    expect(rounds[1].passingCutoff).toBe(75);
  });

  it("falls back to contact_info.rounds_detail when drive_rounds table is empty", () => {
    const company = {
      contact_info: {
        rounds_detail: [
          { id: "r1", name: "Coding Test", type: "test", durationMinutes: 60, platform: "IPMS", passingCutoff: 60 },
        ],
      },
    };
    const rounds = getCompanyRounds(company, []);
    expect(rounds).toHaveLength(1);
    expect(rounds[0].name).toBe("Coding Test");
  });

  it("parses selection_process strings when structured rounds are absent", () => {
    const company = {
      selection_process: [
        "1. Online Coding Assessment (HackerRank)",
        "2. Technical Interview (Google Meet)",
      ],
    };
    const rounds = getCompanyRounds(company, []);
    expect(rounds).toHaveLength(2);
    expect(rounds[0].type).toBe("test");
    expect(rounds[0].platform).toBe("HackerRank");
    expect(rounds[1].type).toBe("interview");
  });

  it("evaluates student eligibility with Superset-style per-criterion results", () => {
    const company = {
      max_backlogs: 0,
      allowed_branches: ["Computer Science (CSE)", "Information Science (ISE)"],
      eligibility_criteria: {
        min_cgpa: 7.5,
        year_of_passing: 2026,
        min_twelfth_pct: 60,
      },
      skills_priority: ["Java", "React"],
    };

    const ineligibleStudent = {
      cgpa: 7.2,
      backlogs: 1,
      branch: "Computer Science",
      year_of_passing: 2027,
      twelfth_percentage: 83.1,
      skills: ["Java"],
    };

    const res = evaluateStudentEligibility(company, ineligibleStudent);
    expect(res.isEligible).toBe(false);
    expect(res.failedCount).toBe(3); // cgpa, backlogs, batch
    expect(res.criteria.find((c) => c.key === "branch")?.passed).toBe(true);
    expect(res.criteria.find((c) => c.key === "twelfth")?.passed).toBe(true);
    expect(res.matchedSkills).toEqual(["Java"]);
    expect(res.missingSkills).toEqual(["React"]);
  });

  it("extracts JD PDF metadata from contact_info or top-level columns", () => {
    expect(getCompanyJdPdf({ name: "Acme", contact_info: { jd_pdf_url: "https://example.com/jd.pdf", jd_pdf_name: "Acme_JD.pdf" } }))
      .toEqual({ url: "https://example.com/jd.pdf", name: "Acme_JD.pdf" });
    expect(getCompanyJdPdf({ name: "Acme", jd_pdf_url: "https://example.com/top.pdf" }))
      .toEqual({ url: "https://example.com/top.pdf", name: "Acme_Job_Description.pdf" });
    expect(getCompanyJdPdf({ name: "Acme" })).toBeNull();
  });
});
