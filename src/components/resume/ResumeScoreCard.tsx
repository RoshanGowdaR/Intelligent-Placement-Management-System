import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  ShieldCheck,
  Target,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Lightbulb,
  FileText,
} from "lucide-react";
import { getScoreLabel, getScoreTone, type ResumeAnalysisResult } from "@/lib/resumeAnalyzer";

interface ResumeScoreBadgesProps {
  aiScore?: number | null;
  atsScore?: number | null;
  matchScore?: number | null;
  compact?: boolean;
}

/**
 * Compact score pills for tables, candidate cards, and company cards.
 */
export function ResumeScoreBadges({
  aiScore,
  atsScore,
  matchScore,
  compact = false,
}: ResumeScoreBadgesProps) {
  const hasAny =
    typeof aiScore === "number" ||
    typeof atsScore === "number" ||
    typeof matchScore === "number";

  if (!hasAny) {
    return (
      <span className="text-[11px] text-muted-foreground whitespace-nowrap">
        Not scanned
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {typeof matchScore === "number" && (
        <Badge
          variant="outline"
          className={`${getScoreTone(matchScore).bg} ${getScoreTone(matchScore).text} ${getScoreTone(matchScore).border} text-[10px] font-bold gap-1 whitespace-nowrap px-2 py-0.5`}
        >
          <Target className="h-3 w-3 shrink-0" />
          Match {matchScore}%
        </Badge>
      )}
      {typeof aiScore === "number" && (
        <Badge
          variant="outline"
          className={`${getScoreTone(aiScore).bg} ${getScoreTone(aiScore).text} ${getScoreTone(aiScore).border} text-[10px] font-bold gap-1 whitespace-nowrap px-2 py-0.5`}
        >
          <Sparkles className="h-3 w-3 shrink-0" />
          {compact ? `AI ${aiScore}` : `AI ${aiScore}%`}
        </Badge>
      )}
      {typeof atsScore === "number" && (
        <Badge
          variant="outline"
          className={`${getScoreTone(atsScore).bg} ${getScoreTone(atsScore).text} ${getScoreTone(atsScore).border} text-[10px] font-bold gap-1 whitespace-nowrap px-2 py-0.5`}
        >
          <ShieldCheck className="h-3 w-3 shrink-0" />
          {compact ? `ATS ${atsScore}` : `ATS ${atsScore}%`}
        </Badge>
      )}
    </div>
  );
}

interface ScoreMeterProps {
  label: string;
  score: number;
  icon: React.ReactNode;
  subtitle?: string;
}

function ScoreMeter({ label, score, icon, subtitle }: ScoreMeterProps) {
  const tone = getScoreTone(score);
  return (
    <div className={`rounded-2xl border ${tone.border} ${tone.bg} p-3.5 sm:p-4 space-y-2 min-w-0`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground min-w-0">
          {icon}
          <span className="truncate">{label}</span>
        </div>
        <span className={`text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${tone.text}`}>
          {getScoreLabel(score)}
        </span>
      </div>

      <div className="flex items-baseline gap-1">
        <span className={`font-mono text-2xl sm:text-3xl font-extrabold ${tone.text}`}>
          {score}
        </span>
        <span className="text-xs font-semibold text-muted-foreground">/ 100</span>
      </div>

      <div className="h-2 w-full rounded-full bg-background/70 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${tone.bar}`}
          style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
        />
      </div>

      {subtitle && (
        <p className="text-[11px] text-muted-foreground leading-snug">{subtitle}</p>
      )}
    </div>
  );
}

interface ResumeScoreCardProps {
  analysis: Partial<ResumeAnalysisResult> & {
    aiScore?: number | null;
    atsScore?: number | null;
    matchScore?: number | null;
  };
  title?: string;
  companyName?: string;
  compact?: boolean;
}

/**
 * Detailed AI / ATS / Match Score breakdown card shared by Student, Recruiter, and Admin portals.
 */
export function ResumeScoreCard({
  analysis,
  title = "AI & ATS Resume Score Report",
  companyName,
  compact = false,
}: ResumeScoreCardProps) {
  const aiScore = typeof analysis.aiScore === "number" ? analysis.aiScore : 0;
  const atsScore = typeof analysis.atsScore === "number" ? analysis.atsScore : 0;
  const hasMatch = typeof analysis.matchScore === "number";
  const matchScore = hasMatch ? (analysis.matchScore as number) : 0;
  const strengths = Array.isArray(analysis.strengths) ? analysis.strengths : [];
  const improvements = Array.isArray(analysis.improvements) ? analysis.improvements : [];
  const matchedSkills = Array.isArray(analysis.matchedSkills) ? analysis.matchedSkills : [];
  const missingSkills = Array.isArray(analysis.missingSkills) ? analysis.missingSkills : [];
  const atsChecks = Array.isArray(analysis.atsChecks) ? analysis.atsChecks : [];

  return (
    <div className="rounded-2xl border border-border/80 bg-card/80 p-4 sm:p-5 space-y-4 w-full min-w-0">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-foreground truncate">{title}</h4>
            {analysis.fileName && (
              <p className="text-[11px] text-muted-foreground flex items-center gap-1 truncate">
                <FileText className="h-3 w-3 shrink-0" />
                <span className="truncate">{analysis.fileName}</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="text-[10px] font-semibold border-primary/30 text-primary whitespace-nowrap">
            {analysis.engine === "ai" ? "AI Scanned" : "ATS Rule Engine"}
          </Badge>
          {analysis.analyzedAt && (
            <span className="text-[10px] text-muted-foreground whitespace-nowrap">
              {new Date(analysis.analyzedAt).toLocaleDateString()}
            </span>
          )}
        </div>
      </div>

      {/* Score Meters */}
      <div className={`grid gap-3 ${hasMatch ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}`}>
        {hasMatch && (
          <ScoreMeter
            label={companyName ? `${companyName} Match` : "Role Match Score"}
            score={matchScore}
            icon={<Target className="h-3.5 w-3.5 text-primary shrink-0" />}
            subtitle="Alignment against JD, skills & role"
          />
        )}
        <ScoreMeter
          label="AI Quality Score"
          score={aiScore}
          icon={<Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />}
          subtitle="Projects, impact, clarity & depth"
        />
        <ScoreMeter
          label="ATS Compatibility"
          score={atsScore}
          icon={<ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />}
          subtitle="Sections, keywords & parsing"
        />
      </div>

      {/* Summary */}
      {analysis.summary && (
        <p className="text-xs text-muted-foreground leading-relaxed bg-muted/40 rounded-xl px-3.5 py-2.5 border border-border/50">
          {analysis.summary}
        </p>
      )}

      {/* Company Match Skill Chips */}
      {(matchedSkills.length > 0 || missingSkills.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {matchedSkills.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Matched Skills ({matchedSkills.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matchedSkills.map((sk, i) => (
                  <Badge
                    key={`${sk}-${i}`}
                    variant="outline"
                    className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]"
                  >
                    {sk}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {missingSkills.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5" /> Missing JD Keywords ({missingSkills.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {missingSkills.map((sk, i) => (
                  <Badge
                    key={`${sk}-${i}`}
                    variant="outline"
                    className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]"
                  >
                    {sk}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Strengths & Improvements */}
      {!compact && (strengths.length > 0 || improvements.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2 pt-1">
          {strengths.length > 0 && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1.5">
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> Strengths
              </div>
              <ul className="space-y-1 text-[11px] text-muted-foreground list-disc list-inside">
                {strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}

          {improvements.length > 0 && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 space-y-1.5">
              <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5" /> Actionable Improvements
              </div>
              <ul className="space-y-1 text-[11px] text-muted-foreground list-disc list-inside">
                {improvements.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* ATS Checks */}
      {!compact && atsChecks.length > 0 && (
        <div className="space-y-2 pt-1 border-t border-border/50">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            ATS Readiness Checklist
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {atsChecks.map((check, i) => (
              <div key={i} className="flex items-start gap-2 text-[11px]">
                {check.passed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <span className="font-semibold text-foreground">{check.label}: </span>
                  <span className="text-muted-foreground">{check.detail}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
