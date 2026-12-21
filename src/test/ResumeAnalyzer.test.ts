import { describe, it, expect } from "vitest";
import {
  computeDeterministicResumeScores,
  parseResumeAnalysisJSON,
  getScoreLabel,
  getScoreTone,
} from "@/lib/resumeAnalyzer";

const STRONG_RESUME = `
Roshan Gowda
roshan@example.com | +91 9876543210 | github.com/RoshanGowdaR | linkedin.com/in/roshan-gowda

Education
B.E. in Computer Science Engineering, Malnad College of Engineering, CGPA: 8.6 (2026)

Technical Skills
JavaScript, TypeScript, React, Node.js, Python, SQL, PostgreSQL, Supabase, Docker, Git, REST API, Data Structures, Algorithms, OOP

Experience
Software Engineering Intern — TechCorp
- Built a placement portal serving 500+ students and reduced manual scheduling time by 60%.
- Optimized PostgreSQL queries and implemented JWT authentication with React and TypeScript.
- Deployed serverless API endpoints and automated email notifications using CI/CD.

Projects
- Intelligent Placement Management System: Engineered a full-stack web platform using React, TypeScript, Supabase, and TensorFlow.js. Increased assessment integrity by 45%.
- Real-Time Analytics Dashboard: Designed interactive Recharts visualizations and integrated REST APIs.

Achievements & Certifications
- Led a 4-member team to win 1st place at Campus Hackathon 2025.
- AWS Cloud Practitioner Certified.
`;

const WEAK_RESUME = `
My resume. I am a student looking for a job. I like coding and learning new things.
`;

describe("Resume Analyzer & ATS/Match Scorer", () => {
  it("scores a strong structured resume much higher than a weak resume", () => {
    const strong = computeDeterministicResumeScores(STRONG_RESUME, null, "roshan.pdf");
    const weak = computeDeterministicResumeScores(WEAK_RESUME, null, "weak.pdf");

    expect(strong.atsScore).toBeGreaterThanOrEqual(75);
    expect(strong.aiScore).toBeGreaterThanOrEqual(70);
    expect(strong.matchScore).toBeNull();
    expect(strong.engine).toBe("ats-rules");
    expect(strong.atsChecks.filter((c) => c.passed).length).toBeGreaterThanOrEqual(4);

    expect(weak.atsScore).toBeLessThan(35);
    expect(weak.aiScore).toBeLessThan(35);
    expect(weak.improvements.length).toBeGreaterThan(0);
  });

  it("computes company-specific match score with matched and missing skills", () => {
    const result = computeDeterministicResumeScores(STRONG_RESUME, {
      id: "c1",
      name: "TCS",
      job_role: "Software Development Engineer",
      skills_priority: ["React", "TypeScript", "SQL", "Kubernetes", "Spring Boot"],
      description: "Full-stack campus role requiring React, SQL, and cloud fundamentals.",
    });

    expect(result.matchScore).not.toBeNull();
    expect(result.matchScore!).toBeGreaterThan(40);
    expect(result.matchedSkills).toContain("React");
    expect(result.matchedSkills).toContain("TypeScript");
    expect(result.matchedSkills).toContain("SQL");
    expect(result.missingSkills).toContain("Kubernetes");
    expect(result.missingSkills).toContain("Spring Boot");
  });

  it("handles empty resume text safely with zero scores", () => {
    const result = computeDeterministicResumeScores("", {
      name: "Google",
      skills_priority: ["C++", "Algorithms"],
    });

    expect(result.aiScore).toBe(0);
    expect(result.atsScore).toBe(0);
    expect(result.matchScore).toBe(0);
    expect(result.wordCount).toBe(0);
  });

  it("parses fenced AI JSON output and clamps out-of-range scores", () => {
    const fallback = computeDeterministicResumeScores(STRONG_RESUME, {
      name: "Amazon",
      skills_priority: ["React", "AWS"],
    });

    const raw = `\`\`\`json
    {
      "ai_score": 120,
      "ats_score": -10,
      "match_score": 84.6,
      "summary": "Strong full-stack fit for Amazon SDE.",
      "strengths": ["Clear impact metrics"],
      "improvements": ["Add system design depth"],
      "matched_skills": ["React"],
      "missing_skills": ["AWS"]
    }
    \`\`\``;

    const parsed = parseResumeAnalysisJSON(raw, fallback);
    expect(parsed.engine).toBe("ai");
    expect(parsed.aiScore).toBe(100);
    expect(parsed.atsScore).toBe(0);
    expect(parsed.matchScore).toBe(85);
    expect(parsed.summary).toBe("Strong full-stack fit for Amazon SDE.");
    expect(parsed.matchedSkills).toEqual(["React"]);
    expect(parsed.missingSkills).toEqual(["AWS"]);
  });

  it("throws when AI response contains no JSON object", () => {
    const fallback = computeDeterministicResumeScores(STRONG_RESUME);
    expect(() => parseResumeAnalysisJSON("Sorry, I cannot score this.", fallback)).toThrow();
  });

  it("maps scores to consistent labels and tone styles", () => {
    expect(getScoreLabel(90)).toBe("Excellent");
    expect(getScoreLabel(72)).toBe("Strong");
    expect(getScoreLabel(58)).toBe("Good");
    expect(getScoreLabel(42)).toBe("Fair");
    expect(getScoreLabel(20)).toBe("Needs Work");

    expect(getScoreTone(80).text).toContain("emerald");
    expect(getScoreTone(60).text).toContain("amber");
    expect(getScoreTone(30).text).toContain("rose");
  });
});
