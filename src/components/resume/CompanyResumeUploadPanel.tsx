import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Upload, Loader2, Eye, Download, Sparkles, Target, FileText } from "lucide-react";
import { formatExternalUrl } from "@/lib/utils";
import {
  extractResumeText,
  analyzeResumeWithAI,
  uploadCompanyResumeFile,
  readLocalCompanyResumes,
  writeLocalCompanyResume,
  type ResumeAnalysisResult,
} from "@/lib/resumeAnalyzer";
import { ResumeScoreCard } from "@/components/resume/ResumeScoreCard";

interface CompanyResumeUploadPanelProps {
  company: any;
  onAnalysisSaved?: (record: any) => void;
}

export function CompanyResumeUploadPanel({
  company,
  onAnalysisSaved,
}: CompanyResumeUploadPanelProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [scanStep, setScanStep] = useState("");
  const [record, setRecord] = useState<any | null>(null);

  const companyId = company?.id;
  const isRealCompanyId =
    Boolean(companyId) &&
    !String(companyId).startsWith("comp-") &&
    !String(companyId).startsWith("onboarded-");

  useEffect(() => {
    if (!user?.id || !companyId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const localMap = readLocalCompanyResumes(user.id);
    if (localMap[companyId]) {
      setRecord(localMap[companyId]);
    }

    if (!isRealCompanyId) {
      setLoading(false);
      return;
    }

    (supabase.from("company_resume_analyses" as any) as any)
      .select("*")
      .eq("student_id", user.id)
      .eq("company_id", companyId)
      .maybeSingle()
      .then(({ data, error }: any) => {
        if (cancelled) return;
        if (!error && data) {
          setRecord(data);
          writeLocalCompanyResume(user.id, companyId, data);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, companyId, isRealCompanyId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user?.id || !companyId) return;

    const MAX_SIZE = 1 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      toast.error(`File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 1 MB limit.`);
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".pdf") && !lowerName.endsWith(".docx") && !lowerName.endsWith(".txt") && !lowerName.endsWith(".md")) {
      toast.error("Please upload a PDF, DOCX, or TXT resume file.");
      return;
    }

    setScanning(true);
    try {
      setScanStep("Extracting resume text...");
      const text = await extractResumeText(file);
      if (!text || text.trim().length < 20) {
        toast.warning("Could not extract much text (scanned image PDF?). Scoring with limited data.");
      }

      setScanStep(`Scanning against ${company.name} JD & computing scores...`);
      const analysis: ResumeAnalysisResult = await analyzeResumeWithAI({
        text,
        fileName: file.name,
        company: {
          id: company.id,
          name: company.name,
          job_role: company.job_role,
          description: company.description,
          requirements: company.requirements,
          skills_priority: company.skills_priority,
          industry: company.industry,
        },
      });

      setScanStep("Uploading tailored resume...");
      let publicUrl: string | null = null;
      const uploadRes = await uploadCompanyResumeFile(user.id, companyId, file);
      if (uploadRes.publicUrl) {
        publicUrl = uploadRes.publicUrl;
      }

      const payload: any = {
        student_id: user.id,
        company_id: companyId,
        resume_url: publicUrl,
        resume_file_name: file.name,
        ai_score: analysis.aiScore,
        ats_score: analysis.atsScore,
        match_score: analysis.matchScore ?? 0,
        matched_skills: analysis.matchedSkills,
        missing_skills: analysis.missingSkills,
        analysis,
        updated_at: new Date().toISOString(),
      };

      let saved = payload;
      if (isRealCompanyId) {
        const { data: upserted, error: dbErr } = await (supabase.from("company_resume_analyses" as any) as any)
          .upsert(payload, { onConflict: "student_id,company_id" })
          .select("*")
          .maybeSingle();

        if (!dbErr && upserted) {
          saved = upserted;
        } else if (dbErr) {
          console.warn("company_resume_analyses upsert warning:", dbErr.message);
        }
      }

      writeLocalCompanyResume(user.id, companyId, saved);
      setRecord(saved);
      onAnalysisSaved?.(saved);

      toast.success(
        `Resume scanned for ${company.name}! Match: ${analysis.matchScore}% · ATS: ${analysis.atsScore}% · AI: ${analysis.aiScore}%`
      );
    } catch (err: any) {
      console.error("Company resume scan error:", err);
      toast.error(err?.message || "Failed to analyze resume for this company.");
    } finally {
      setScanning(false);
      setScanStep("");
    }
  };

  if (!company || !user) return null;

  const formattedAnalysis = record
    ? {
        ...(record.analysis || {}),
        aiScore: record.ai_score ?? record.analysis?.aiScore,
        atsScore: record.ats_score ?? record.analysis?.atsScore,
        matchScore: record.match_score ?? record.analysis?.matchScore,
        matchedSkills: record.matched_skills ?? record.analysis?.matchedSkills ?? [],
        missingSkills: record.missing_skills ?? record.analysis?.missingSkills ?? [],
        fileName: record.resume_file_name || record.analysis?.fileName,
        analyzedAt: record.updated_at || record.analysis?.analyzedAt,
      }
    : null;

  return (
    <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <Target className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-bold text-foreground">
                Tailored Resume for {company.name}
              </h4>
              <Badge variant="outline" className="text-[10px] border-primary/30 text-primary gap-1">
                <Sparkles className="h-3 w-3" /> Match + ATS + AI Score
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Upload a role-specific resume (PDF, DOCX, or TXT, max 1 MB) to check how well it matches{" "}
              <strong className="text-foreground">{company.job_role || company.name}</strong>. Recruiters for{" "}
              {company.name} will also see this score and tailored resume.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="cursor-pointer inline-block">
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              disabled={scanning}
              onChange={handleUpload}
            />
            <Button
              type="button"
              size="sm"
              asChild
              disabled={scanning}
              className="h-9 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold gap-1.5"
            >
              <span>
                {scanning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {scanning ? "Scanning..." : record ? "Replace & Re-scan" : "Upload Resume"}
              </span>
            </Button>
          </label>

          {record?.resume_url && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => window.open(formatExternalUrl(record.resume_url), "_blank")}
                className="h-9 rounded-xl text-xs gap-1.5"
              >
                <Eye className="h-3.5 w-3.5" /> View
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                asChild
                className="h-9 rounded-xl text-xs gap-1.5"
              >
                <a
                  href={formatExternalUrl(record.resume_url)}
                  download={record.resume_file_name || `${company.name}_Resume.pdf`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Download className="h-3.5 w-3.5" />
                </a>
              </Button>
            </>
          )}
        </div>
      </div>

      {scanning && (
        <div className="flex items-center gap-2.5 rounded-xl border border-primary/20 bg-background/70 px-3.5 py-2.5 text-xs font-medium text-primary">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>{scanStep || "Analyzing resume with AI..."}</span>
        </div>
      )}

      {!loading && formattedAnalysis && (
        <ResumeScoreCard
          analysis={formattedAnalysis}
          title={`${company.name} — Resume Match & ATS Report`}
          companyName={company.name}
        />
      )}

      {!loading && !formattedAnalysis && !scanning && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground bg-background/50 rounded-xl border border-dashed border-border px-3.5 py-2.5">
          <FileText className="h-4 w-4 shrink-0" />
          <span>No tailored resume uploaded for {company.name} yet. Upload one to get your instant Match, ATS, and AI scores.</span>
        </div>
      )}
    </div>
  );
}
