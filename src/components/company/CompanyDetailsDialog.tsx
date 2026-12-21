import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Briefcase,
  CheckCircle2,
  XCircle,
  MapPin,
  Clock,
  Globe,
  FileText,
  Download,
  Eye,
  Trophy,
  Award,
  AlertCircle,
  Layers,
  X,
  ExternalLink,
  Check,
  ShieldCheck,
} from "lucide-react";
import CompanyLogo from "@/components/CompanyLogo";
import { CompanyResumeUploadPanel } from "@/components/resume/CompanyResumeUploadPanel";
import {
  getCompanyRounds,
  getCompanyJdPdf,
  downloadJdPdf,
  getCompanyTypeLabel,
  evaluateStudentEligibility,
  formatRoundTypeLabel,
  type CompanyRoundDetail,
} from "@/lib/companyDetails";

export interface CompanyDetailsContentProps {
  company: any;
  viewerRole: "student" | "admin" | "company";
  studentProfile?: any | null;
  dbRounds?: any[] | null;
  defaultTab?: "jd" | "rounds" | "eligibility";
  onCompanyResumeAnalyzed?: (record: any) => void;
}

export function CompanyDetailsContent({
  company,
  viewerRole,
  studentProfile,
  dbRounds,
  defaultTab = "jd",
  onCompanyResumeAnalyzed,
}: CompanyDetailsContentProps) {
  const [liveRounds, setLiveRounds] = useState<any[] | null>(dbRounds ?? null);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  // Fetch drive_rounds automatically when caller doesn't supply them
  useEffect(() => {
    if (dbRounds) {
      setLiveRounds(dbRounds);
      return;
    }
    const compId = company?.id;
    if (!compId || String(compId).startsWith("comp-") || String(compId).startsWith("onboarded-")) {
      setLiveRounds([]);
      return;
    }
    let cancelled = false;
    supabase
      .from("drive_rounds")
      .select("*")
      .eq("company_id", compId)
      .order("round_number", { ascending: true })
      .then(({ data }) => {
        if (!cancelled) setLiveRounds(data ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [company?.id, dbRounds]);

  if (!company) return null;

  const contact = (company.contact_info as any) || {};
  const rounds: CompanyRoundDetail[] = getCompanyRounds(company, liveRounds);
  const jdPdf = getCompanyJdPdf(company);
  const jobType = getCompanyTypeLabel(company);
  const skills: string[] = Array.isArray(company.skills_priority) ? company.skills_priority : [];
  const requirements: string[] = Array.isArray(company.requirements) ? company.requirements : [];
  const eligibility = evaluateStudentEligibility(company, studentProfile);
  const isStudent = viewerRole === "student";

  const fixedLpa = contact.fixed_lpa ? `${contact.fixed_lpa} LPA` : null;
  const variableLpa = contact.variable_lpa ? `${contact.variable_lpa} LPA` : null;

  return (
    <div className="space-y-5">
      {/* Superset-Style Role Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <CompanyLogo
            name={company.name}
            logoUrl={contact.logo_url || company.logo_url}
            size="lg"
            className="shadow-sm shrink-0"
          />
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-foreground leading-tight">
              {company.job_role || `${company.name} Campus Drive`}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-muted-foreground">
              <span className="font-semibold text-primary">{company.name}</span>
              <span className="text-border">|</span>
              <span>{jobType}</span>
              {company.job_location && (
                <>
                  <span className="text-border">|</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {company.job_location}
                  </span>
                </>
              )}
              <span className="text-border">|</span>
              <Badge variant="outline" className="text-[11px] font-semibold gap-1 border-primary/30 text-primary">
                <Layers className="h-3 w-3" />
                {rounds.length} {rounds.length === 1 ? "Round" : "Rounds"}
              </Badge>
            </div>
          </div>
        </div>

        {/* Eligibility Pill (Students) */}
        {isStudent && (
          <div className="shrink-0">
            {eligibility.isEligible ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 px-3 py-1.5 text-xs font-bold gap-1.5 whitespace-nowrap">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Eligible
              </Badge>
            ) : (
              <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 px-3 py-1.5 text-xs font-bold gap-1.5 whitespace-nowrap">
                <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                Not eligible
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* Contextual Status Banner for Students (Superset-style) */}
      {isStudent && (
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            eligibility.isEligible
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
              : "border-border bg-muted/70 text-muted-foreground"
          }`}
        >
          {eligibility.isEligible ? (
            <>
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>You meet all eligibility requirements for this job profile.</span>
            </>
          ) : (
            <>
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                You are not eligible for this job profile ({eligibility.failedCount}{" "}
                {eligibility.failedCount === 1 ? "criterion" : "criteria"} not met — see Eligibility Criteria tab).
              </span>
            </>
          )}
        </div>
      )}

      {/* 3-Section Tabs: Job Description | Rounds Details | Eligibility Criteria */}
      <Tabs defaultValue={defaultTab} className="w-full">
        <TabsList className="w-full justify-start rounded-none border-b border-border bg-transparent p-0 h-auto gap-2 sm:gap-6 overflow-x-auto">
          <TabsTrigger
            value="jd"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-primary px-1 pb-3 pt-1 text-sm font-semibold whitespace-nowrap"
          >
            Job Description
          </TabsTrigger>
          <TabsTrigger
            value="rounds"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-primary px-1 pb-3 pt-1 text-sm font-semibold whitespace-nowrap gap-1.5"
          >
            Rounds Details
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-bold">
              {rounds.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="eligibility"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-primary px-1 pb-3 pt-1 text-sm font-semibold whitespace-nowrap gap-1.5"
          >
            Eligibility Criteria
            {isStudent &&
              (eligibility.isEligible ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-500" />
              ))}
          </TabsTrigger>
        </TabsList>

        {/* SECTION 1: ROLE DETAILS & JOB DESCRIPTION (including JD PDF Preview + Download) */}
        <TabsContent value="jd" className="pt-5 space-y-6">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-foreground">Opening Overview</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 text-sm">
              <div className="flex gap-2">
                <span className="text-muted-foreground min-w-[125px] shrink-0">Hiring Role:</span>
                <span className="font-medium text-foreground">{company.job_role || "—"}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-muted-foreground min-w-[125px] shrink-0">Job Functions:</span>
                <span className="font-medium text-foreground">{company.industry || "Information Technology"}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-muted-foreground min-w-[125px] shrink-0">Job Profile CTC:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {company.salary_package || "To be announced"}
                  {fixedLpa && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      Fixed: {fixedLpa}
                      {variableLpa ? ` • Variable: ${variableLpa}` : ""}
                    </span>
                  )}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="text-muted-foreground min-w-[125px] shrink-0">Job Type:</span>
                <span className="font-medium text-foreground">{jobType}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-muted-foreground min-w-[125px] shrink-0">Location:</span>
                <span className="font-medium text-foreground">{company.job_location || "To be announced"}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-muted-foreground min-w-[125px] shrink-0">Bond Details:</span>
                <span className="font-medium text-foreground">{company.bond_details || "None"}</span>
              </div>
              {company.website && (
                <div className="flex gap-2 sm:col-span-2">
                  <span className="text-muted-foreground min-w-[125px] shrink-0">Website:</span>
                  <a
                    href={company.website.startsWith("http") ? company.website : `https://${company.website}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline truncate"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    {company.website}
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Job Description Text */}
          <div className="space-y-2 border-t border-border/60 pt-4">
            <h3 className="text-base font-bold text-foreground">Job Description</h3>
            <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
              {company.description || "Detailed job description will be updated by the recruiter soon."}
            </p>
          </div>

          {/* JD PDF Section — ONLY inside Role Details tab, with Preview AND Download */}
          <div className="space-y-3 border-t border-border/60 pt-4">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Job Description PDF
            </h3>
            {jdPdf ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{jdPdf.name}</p>
                      <p className="text-xs text-muted-foreground">Official Job Description Document (PDF)</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant={showPdfPreview ? "secondary" : "outline"}
                      className="gap-1.5 rounded-xl font-semibold"
                      onClick={() => setShowPdfPreview((prev) => !prev)}
                    >
                      {showPdfPreview ? <X className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {showPdfPreview ? "Close Preview" : "Preview"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="gap-1.5 rounded-xl font-semibold"
                      onClick={() => downloadJdPdf(jdPdf.url, jdPdf.name)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                  </div>
                </div>

                {/* In-website PDF Preview Viewer */}
                {showPdfPreview && (
                  <div className="rounded-2xl border border-border overflow-hidden bg-muted/40">
                    <div className="flex items-center justify-between px-4 py-2 bg-muted/80 border-b border-border text-xs">
                      <span className="font-semibold text-foreground truncate">{jdPdf.name}</span>
                      <a
                        href={jdPdf.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline font-medium shrink-0 ml-2"
                      >
                        Open in New Tab <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <object
                      data={jdPdf.url}
                      type="application/pdf"
                      className="w-full h-[460px] bg-white"
                    >
                      <iframe
                        src={jdPdf.url}
                        title={jdPdf.name}
                        className="w-full h-[460px] border-0 bg-white"
                      />
                    </object>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
                No JD PDF has been uploaded for this role yet.
                {(viewerRole === "admin" || viewerRole === "company") &&
                  " You can attach one while editing the company drive profile."}
              </div>
            )}
          </div>

          {/* Required Skills */}
          <div className="space-y-3 border-t border-border/60 pt-4">
            <h3 className="text-base font-bold text-foreground">
              Required Skills
              {isStudent && skills.length > 0 && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  ({eligibility.matchedSkills.length}/{skills.length} matched with your profile)
                </span>
              )}
            </h3>
            {skills.length === 0 ? (
              <p className="text-sm text-muted-foreground">No specific skills listed for this job profile.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {skills.map((skill, idx) => {
                  const matched = isStudent && eligibility.matchedSkills.includes(skill);
                  return (
                    <Badge
                      key={idx}
                      variant={matched ? "default" : "secondary"}
                      className={
                        matched
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 gap-1"
                          : "text-xs"
                      }
                    >
                      {matched && <Check className="h-3 w-3" />}
                      {skill}
                    </Badge>
                  );
                })}
              </div>
            )}
          </div>

          {/* Individual Company Tailored Resume Upload & Match/ATS/AI Scoring (Students) */}
          {isStudent && (
            <div className="border-t border-border/60 pt-4">
              <CompanyResumeUploadPanel
                company={company}
                onAnalysisSaved={onCompanyResumeAnalyzed}
              />
            </div>
          )}
        </TabsContent>

        {/* SECTION 2: ROUNDS DETAILS (Hiring Workflow Timeline) */}
        <TabsContent value="rounds" className="pt-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-foreground">Hiring Workflow &amp; Rounds</h3>
              <p className="text-xs text-muted-foreground">
                {rounds.length > 0
                  ? `Total ${rounds.length} selection ${rounds.length === 1 ? "round" : "rounds"} configured for this recruitment drive.`
                  : "Selection rounds have not been configured yet."}
              </p>
            </div>
            <Badge className="bg-primary/10 text-primary border border-primary/25 font-bold">
              {rounds.length} {rounds.length === 1 ? "Round" : "Rounds"}
            </Badge>
          </div>

          <div className="relative pl-4 space-y-0">
            {/* Start Node: Application */}
            <div className="relative flex gap-4 pb-6">
              <div className="absolute left-[11px] top-6 bottom-0 w-0.5 bg-border" />
              <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted border border-border text-muted-foreground">
                <Check className="h-3.5 w-3.5" />
              </div>
              <div className="pt-0.5">
                <p className="text-sm font-bold text-foreground">Application &amp; Eligibility Screening</p>
                <p className="text-xs text-muted-foreground">Candidate profile &amp; academic cutoff verification</p>
              </div>
            </div>

            {/* Configured Rounds */}
            {rounds.map((r, idx) => (
              <div key={r.id} className="relative flex gap-4 pb-6">
                <div className="absolute left-[11px] top-6 bottom-0 w-0.5 bg-border" />
                <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-bold shadow-sm">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0 rounded-2xl border border-border/80 bg-card/80 p-4 space-y-2 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-bold text-foreground">{r.name}</p>
                    <Badge variant="outline" className="text-[10px] font-semibold border-primary/30 text-primary whitespace-nowrap">
                      {formatRoundTypeLabel(r.type)}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                      Venue / Platform: <strong className="text-foreground font-medium">{r.platform || "To be announced"}</strong>
                    </span>
                    {r.durationMinutes ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                        Duration: <strong className="text-foreground font-medium">{r.durationMinutes} min</strong>
                      </span>
                    ) : null}
                    {r.passingCutoff !== null && r.passingCutoff !== undefined ? (
                      <span className="inline-flex items-center gap-1">
                        <Award className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        Passing Cutoff: <strong className="text-foreground font-medium">{r.passingCutoff}%</strong>
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}

            {/* Final Node: Offer */}
            <div className="relative flex gap-4">
              <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400">
                <Trophy className="h-3.5 w-3.5" />
              </div>
              <div className="pt-0.5">
                <p className="text-sm font-bold text-foreground">Final Offer</p>
                <p className="text-xs text-muted-foreground">
                  Selected candidates receive official offer rollout ({company.salary_package || "CTC per company policy"})
                </p>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* SECTION 3: ELIGIBILITY CRITERIA (with student Eligible / Not Eligible comparison) */}
        <TabsContent value="eligibility" className="pt-5 space-y-5">
          {isStudent ? (
            <div
              className={`flex items-center gap-2.5 text-sm font-bold ${
                eligibility.isEligible
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {eligibility.isEligible ? (
                <>
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>You are Eligible for this Job Profile</span>
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 shrink-0" />
                  <span>You are not Eligible for this Job Profile</span>
                </>
              )}
            </div>
          ) : (
            <p className="text-sm font-bold text-foreground">
              Company Eligibility Criteria
            </p>
          )}

          <div className="space-y-3">
            {eligibility.criteria.map((c) => {
              const showStudentResult = isStudent;
              return (
                <div
                  key={c.key}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 ${
                    showStudentResult && !c.passed
                      ? "border-rose-500/30 bg-rose-500/5"
                      : "border-border/70 bg-card/60"
                  }`}
                >
                  {showStudentResult ? (
                    c.passed ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-4.5 w-4.5 text-rose-500 shrink-0 mt-0.5" />
                    )
                  ) : (
                    <CheckCircle2 className="h-4.5 w-4.5 text-primary shrink-0 mt-0.5" />
                  )}
                  <div className="text-sm space-y-0.5 min-w-0">
                    <p className="text-foreground">
                      <strong className="font-semibold">{c.label}:</strong>{" "}
                      <span className="text-muted-foreground">{c.requiredText}</span>
                    </p>
                    {showStudentResult && c.actualText && (
                      <p
                        className={`text-xs font-medium ${
                          c.passed
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {c.actualText}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {requirements.length > 0 && (
            <div className="border-t border-border/60 pt-4 space-y-2">
              <h4 className="text-sm font-bold text-foreground">Additional Restrictions / Requirements</h4>
              <ul className="space-y-1 text-sm text-muted-foreground list-disc list-inside">
                {requirements.map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface CompanyDetailsDialogProps extends CompanyDetailsContentProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CompanyDetailsDialog({
  open,
  onOpenChange,
  company,
  viewerRole,
  studentProfile,
  dbRounds,
  defaultTab = "jd",
  onCompanyResumeAnalyzed,
}: CompanyDetailsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6">
        <DialogHeader className="sr-only">
          <DialogTitle>{company?.name || "Company"} Role Details</DialogTitle>
          <DialogDescription>Job description, selection rounds, and eligibility criteria.</DialogDescription>
        </DialogHeader>
        {company && (
          <CompanyDetailsContent
            company={company}
            viewerRole={viewerRole}
            studentProfile={studentProfile}
            dbRounds={dbRounds}
            defaultTab={defaultTab}
            onCompanyResumeAnalyzed={onCompanyResumeAnalyzed}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
