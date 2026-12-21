import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanyForUser } from "@/lib/companyLookup";
import { useAuth } from "@/hooks/useAuth";
import { GlassCard } from "@/components/3d/GlassCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Printer, Loader2, ShieldAlert, AlertTriangle, Monitor, Smartphone, CheckCircle2, UserCheck, UserCircle, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { format } from "date-fns";
import { toast } from "sonner";
import { ReportVisualizationsSection } from "@/components/reports/ReportVisualizationsSection";
import { StudentProfileDialog } from "@/components/profile/StudentProfileDialog";
import { ResumeScoreBadges } from "@/components/resume/ResumeScoreCard";
import { getCompanyRounds, type CompanyRoundDetail } from "@/lib/companyDetails";

const getShortlistStorageKey = (companyId?: string | null, userId?: string | null) =>
  `ipms_shortlisted_${companyId || userId || "default"}`;

const readLocalShortlists = (companyId?: string | null, userId?: string | null): string[] => {
  try {
    const raw = localStorage.getItem(getShortlistStorageKey(companyId, userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
};

const writeLocalShortlists = (companyId: string | null | undefined, userId: string | null | undefined, ids: Iterable<string>) => {
  try {
    localStorage.setItem(getShortlistStorageKey(companyId, userId), JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage quota errors
  }
};

const reportsCache: Record<string, {
  company: any;
  companyRounds: CompanyRoundDetail[];
  dbRounds: any[];
  reportData: any[];
  shortlistedIds: string[];
  companyResumeMap: Record<string, any>;
}> = {};

export default function CompanyReports() {
  const { user } = useAuth();
  const cached = user?.id ? reportsCache[user.id] : undefined;
  const [company, setCompany] = useState<any>(cached?.company ?? null);
  const [companyRounds, setCompanyRounds] = useState<CompanyRoundDetail[]>(cached?.companyRounds ?? []);
  const [dbRounds, setDbRounds] = useState<any[]>(cached?.dbRounds ?? []);
  const [reportData, setReportData] = useState<any[]>(cached?.reportData ?? []);
  const [shortlistedIds, setShortlistedIds] = useState<Set<string>>(new Set(cached?.shortlistedIds ?? []));
  const [companyResumeMap, setCompanyResumeMap] = useState<Record<string, any>>(cached?.companyResumeMap ?? {});
  const [shortlistingId, setShortlistingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!cached);
  const [selectedAuditRow, setSelectedAuditRow] = useState<any | null>(null);
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [profileStudentData, setProfileStudentData] = useState<any | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (!reportsCache[user.id]) {
      fetchReportData();
    }
    const handleRefresh = () => {
      fetchReportData(true);
    };
    window.addEventListener("ipms-refresh", handleRefresh);
    return () => window.removeEventListener("ipms-refresh", handleRefresh);
  }, [user?.id]);

  const fetchReportData = async (force = false) => {
    if (!user) return;
    if (!force && reportsCache[user.id]) return;
    setLoading(true);

    try {
      const comp = await fetchCompanyForUser(user.id, user.email, "*");
      setCompany(comp);

      let loadedDbRounds: any[] = [];
      if (comp?.id) {
        const { data: rData } = await supabase
          .from("drive_rounds")
          .select("*")
          .eq("company_id", comp.id)
          .order("round_number", { ascending: true });
        loadedDbRounds = rData ?? [];
        setDbRounds(loadedDbRounds);
        setCompanyRounds(getCompanyRounds(comp, loadedDbRounds));
      }

      // Fetch company's tests separately (avoids PostgREST embedded join 400 errors)
      let testQuery = supabase.from("tests").select("id, title, scheduled_date, pass_criteria, question_bank, company_id");
      if (comp?.id) {
        testQuery = testQuery.or(`created_by.eq.${user.id},company_id.eq.${comp.id}`);
      } else {
        testQuery = testQuery.eq("created_by", user.id);
      }
      const { data: compTests } = await testQuery;
      const testMap: Record<string, any> = {};
      (compTests ?? []).forEach((t: any) => { testMap[t.id] = t; });
      const testIds = (compTests ?? []).map((t: any) => t.id);

      let rows: any[] = [];
      if (testIds.length > 0) {
        const [attemptsRes, profilesRes, compResumesRes] = await Promise.all([
          supabase
            .from("test_attempts")
            .select("id, student_id, test_id, total_score, scores, passed, tab_switches, auto_submitted, proctor_events, completed_at")
            .in("test_id", testIds)
            .order("completed_at", { ascending: false }),
          supabase
            .from("profiles")
            .select("*"),
          comp?.id
            ? (supabase.from("company_resume_analyses" as any) as any)
                .select("*")
                .eq("company_id", comp.id)
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (attemptsRes.error) throw attemptsRes.error;
        const profileMap: Record<string, any> = {};
        (profilesRes.data ?? []).forEach((p: any) => { profileMap[p.id] = p; });
        const crMap: Record<string, any> = {};
        if (!compResumesRes?.error && Array.isArray(compResumesRes?.data)) {
          compResumesRes.data.forEach((cr: any) => {
            if (cr.student_id) crMap[cr.student_id] = cr;
          });
        }
        setCompanyResumeMap(crMap);
        rows = (attemptsRes.data ?? []).map((a: any) => ({
          ...a,
          profiles: profileMap[a.student_id] || null,
          tests: testMap[a.test_id] || null,
          companyResume: crMap[a.student_id] || null,
        }));
      }
      setReportData(rows);

      // Load already-shortlisted students from local backup + round_participants + shortlist notifications
      const shortlisted = new Set<string>([
        ...readLocalShortlists(comp?.id, user.id),
        ...readLocalShortlists(null, user.id),
      ]);

      if (loadedDbRounds.length > 0) {
        const rIds = loadedDbRounds.map((r) => r.id);
        const { data: parts, error: partsErr } = await supabase
          .from("round_participants")
          .select("drive_round_id, student_id, status, recruiter_notes")
          .in("drive_round_id", rIds);
        if (partsErr) {
          console.warn("Unable to load round_participants:", partsErr.message);
        }
        (parts ?? []).forEach((p: any) => {
          const roundObj = loadedDbRounds.find((r) => r.id === p.drive_round_id);
          if (!roundObj) return;
          if (p.status === "qualified") {
            shortlisted.add(`${p.student_id}:${roundObj.round_number}`);
          } else if (
            roundObj.round_number > 1 &&
            String(p.recruiter_notes || "").toLowerCase().includes("shortlisted")
          ) {
            shortlisted.add(`${p.student_id}:${roundObj.round_number - 1}`);
          }
        });
      }

      if (rows.length > 0) {
        const sIds = Array.from(new Set(rows.map((r) => r.student_id).filter(Boolean)));
        if (sIds.length > 0) {
          const { data: notifs, error: notifsErr } = await supabase
            .from("notifications")
            .select("user_id, title, type")
            .in("user_id", sIds)
            .ilike("title", `%Shortlisted%${comp?.name || ""}%`);
          if (!notifsErr) {
            (notifs ?? []).forEach((n: any) => {
              rows.forEach((r) => {
                if (r.student_id === n.user_id) {
                  const rNum = Number(r.tests?.pass_criteria?.round_number) || 1;
                  shortlisted.add(`${r.student_id}:${rNum}`);
                }
              });
            });
          }
        }
      }

      writeLocalShortlists(comp?.id, user.id, shortlisted);
      setShortlistedIds(shortlisted);
      const nextRounds = comp?.id ? getCompanyRounds(comp, loadedDbRounds) : [];
      const nextCrMap: Record<string, any> = {};
      rows.forEach((r: any) => {
        if (r.student_id && r.companyResume) nextCrMap[r.student_id] = r.companyResume;
      });
      reportsCache[user.id] = {
        company: comp,
        companyRounds: nextRounds,
        dbRounds: loadedDbRounds,
        reportData: rows,
        shortlistedIds: Array.from(shortlisted),
        companyResumeMap: nextCrMap,
      };
    } catch (err: any) {
      console.error("Error fetching report data:", err);
      toast.error("Failed to load recruitment report");
    } finally {
      setLoading(false);
    }
  };

  const handleShortlist = async (row: any) => {
    const studentId = row.student_id || row.profiles?.id;
    const studentEmail = row.profiles?.email;
    const studentName = row.profiles?.name || studentEmail || "Candidate";
    const currentRoundNum = Number(row.tests?.pass_criteria?.round_number) || 1;
    const currentRoundObj = companyRounds.find((r) => r.roundNumber === currentRoundNum) || companyRounds[0];
    const nextRoundObj = companyRounds.find((r) => r.roundNumber === currentRoundNum + 1) || null;
    const currentRoundName = row.tests?.pass_criteria?.round_name || currentRoundObj?.name || `Round ${currentRoundNum}`;
    const nextRoundName = nextRoundObj
      ? (nextRoundObj.name.toLowerCase().startsWith("round") ? nextRoundObj.name : `Round ${nextRoundObj.roundNumber}: ${nextRoundObj.name}`)
      : "Final Offer / HR Selection";
    const compName = company?.name || "Campus Recruitment";
    const key = `${studentId}:${currentRoundNum}`;

    if (!studentId) {
      toast.error("Candidate account ID missing.");
      return;
    }

    setShortlistingId(row.id);
    try {
      // 1. Mark qualified in current drive_rounds & pending in next round
      let dbSaved = false;
      let currentDbRound = dbRounds.find((r) => r.round_number === currentRoundNum);

      // Ensure a drive_round row exists if the company hasn't synced rounds into DB yet
      if (!currentDbRound && company?.id) {
        const { data: createdRound, error: createRoundErr } = await supabase
          .from("drive_rounds")
          .upsert(
            {
              company_id: company.id,
              round_number: currentRoundNum,
              round_name: currentRoundName,
              round_type: "test",
              passing_logic: "cutoff_score",
              passing_value: 60,
              is_published: true,
              auto_progress: false,
              created_by: user?.id ?? null,
            },
            { onConflict: "company_id,round_number" }
          )
          .select("*")
          .maybeSingle();
        if (!createRoundErr && createdRound) {
          currentDbRound = createdRound;
          setDbRounds((prev) => [...prev.filter((r) => r.id !== createdRound.id), createdRound].sort((a, b) => a.round_number - b.round_number));
        }
      }

      if (currentDbRound) {
        const { error: curErr } = await supabase.from("round_participants").upsert(
          {
            drive_round_id: currentDbRound.id,
            student_id: studentId,
            status: "qualified",
            score: row.total_score ?? null,
            recruiter_notes: `Shortlisted from ${row.tests?.title || currentRoundName}`,
            evaluated_by: user?.id ?? null,
            evaluated_at: new Date().toISOString(),
          },
          { onConflict: "drive_round_id,student_id" }
        );
        if (curErr) {
          console.warn("round_participants qualified upsert error:", curErr.message);
          // Fallback: explicit update or insert in case conflict constraint isn't available
          const { data: existing } = await supabase
            .from("round_participants")
            .select("id")
            .eq("drive_round_id", currentDbRound.id)
            .eq("student_id", studentId)
            .maybeSingle();
          if (existing?.id) {
            const { error: updErr } = await supabase
              .from("round_participants")
              .update({
                status: "qualified",
                score: row.total_score ?? null,
                recruiter_notes: `Shortlisted from ${row.tests?.title || currentRoundName}`,
                evaluated_by: user?.id ?? null,
                evaluated_at: new Date().toISOString(),
              })
              .eq("id", existing.id);
            dbSaved = !updErr;
          } else {
            const { error: insErr } = await supabase.from("round_participants").insert({
              drive_round_id: currentDbRound.id,
              student_id: studentId,
              status: "qualified",
              score: row.total_score ?? null,
              recruiter_notes: `Shortlisted from ${row.tests?.title || currentRoundName}`,
              evaluated_by: user?.id ?? null,
              evaluated_at: new Date().toISOString(),
            });
            dbSaved = !insErr;
          }
        } else {
          dbSaved = true;
        }
      }

      const nextDbRound = dbRounds.find((r) => r.round_number === currentRoundNum + 1);
      if (nextDbRound) {
        const { error: nextErr } = await supabase.from("round_participants").upsert(
          {
            drive_round_id: nextDbRound.id,
            student_id: studentId,
            status: "pending",
            recruiter_notes: `Shortlisted to ${nextRoundName}`,
          },
          { onConflict: "drive_round_id,student_id" }
        );
        if (nextErr) {
          console.warn("round_participants next round upsert error:", nextErr.message);
        }
      }

      // 2. Insert immediate website notification for the student
      const { error: notifErr } = await supabase.from("notifications").insert({
        user_id: studentId,
        title: `🎉 Shortlisted for Next Round — ${compName}`,
        message: `Congratulations ${studentName}! You cleared "${currentRoundName}" (${row.tests?.title || compName}) and have been shortlisted for ${nextRoundName}.`,
        type: "shortlist",
        link: "/dashboard/tests",
        read: false,
      });
      if (notifErr) {
        console.warn("Shortlist notification insert error:", notifErr.message);
      }

      // 3. Immediately dispatch email automation from gowdaroshan49@gmail.com
      let emailSent = false;
      if (studentEmail) {
        try {
          const emailRes = await fetch("/api/send-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "shortlist",
              to: studentEmail,
              studentName,
              companyName: compName,
              assessmentTitle: row.tests?.title || currentRoundName,
              currentRound: currentRoundName,
              nextRound: nextRoundName,
              portalLink: `${window.location.origin}/dashboard/tests`,
            }),
          });
          emailSent = emailRes.ok;
        } catch (emailErr) {
          console.warn("Shortlist email dispatch warning:", emailErr);
        }
      }

      setShortlistedIds((prev) => {
        const next = new Set(prev);
        next.add(key);
        writeLocalShortlists(company?.id, user?.id, next);
        if (user?.id && reportsCache[user.id]) {
          reportsCache[user.id].shortlistedIds = Array.from(next);
        }
        return next;
      });

      toast.success(
        emailSent
          ? `${studentName} shortlisted!${dbSaved ? "" : " (Run shortlist SQL migration for cross-device sync)"} Notification & email sent from gowdaroshan49@gmail.com.`
          : `${studentName} shortlisted! Website notification sent to student.`
      );
    } catch (err: any) {
      console.error("Shortlist error:", err);
      toast.error(err?.message || "Failed to shortlist candidate");
    } finally {
      setShortlistingId(null);
    }
  };

  const getMarksBreakdown = (r: any) => {
    const testTotalMarks = ((r.tests?.question_bank as any[]) || []).reduce((sum: number, q: any) => sum + (q.points || 1), 0) || 100;
    const scoresObj = (r.scores as any) || {};
    const earnedMarks = scoresObj._earned_marks !== undefined ? Number(scoresObj._earned_marks) : Math.round(((r.total_score || 0) * testTotalMarks) / 100);
    const totalMarks = scoresObj._total_marks !== undefined ? Number(scoresObj._total_marks) : testTotalMarks;
    return { earnedMarks, totalMarks };
  };

  const exportCSV = () => {
    if (reportData.length === 0) {
      toast.error("No data available to export");
      return;
    }

    const headers = ["Candidate Name", "Email", "USN", "Branch", "CGPA", "Assessment Title", "Round", "Marks", "Score (%)", "Status", "Tab Switches", "Submission Date"];
    const rows = reportData.map((r) => {
      const { earnedMarks, totalMarks } = getMarksBreakdown(r);
      return [
        `"${r.profiles?.name || ""}"`,
        `"${r.profiles?.email || ""}"`,
        `"${r.profiles?.usn || ""}"`,
        `"${r.profiles?.branch || ""}"`,
        `"${r.profiles?.cgpa || ""}"`,
        `"${r.tests?.title || ""}"`,
        `"${r.tests?.pass_criteria?.round_name || r.tests?.round_name || `Round ${r.tests?.pass_criteria?.round_number || r.tests?.round_number || 1}`}"`,
        `"${earnedMarks} / ${totalMarks}"`,
        r.total_score,
        r.passed ? "QUALIFIED" : "BELOW_CUTOFF",
        r.tab_switches,
        r.completed_at ? new Date(r.completed_at).toLocaleString() : "",
      ];
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${company?.name || "Company"}_Recruitment_Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Recruitment report exported as CSV!");
  };

  return (
    <div className="space-y-6 sm:space-y-8 pb-16 w-full min-w-0">
      
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between min-w-0">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-foreground">Recruitment Reports</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Export evaluation metrics, candidate qualification logs &amp; proctoring audit records for your assessments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            onClick={() => fetchReportData(true)}
            disabled={loading}
            variant="outline"
            className="h-10 sm:h-11 px-4 rounded-xl text-foreground border-border gap-2 hover:bg-muted text-xs sm:text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>

          <Button onClick={exportCSV} className="h-10 sm:h-11 px-4 sm:px-5 rounded-xl bg-primary text-primary-foreground font-bold gap-2 text-xs sm:text-sm">
            <Download className="h-4 w-4" /> Export CSV
          </Button>

          <Button onClick={() => window.print()} variant="outline" className="h-10 sm:h-11 px-4 rounded-xl text-foreground border-border gap-2 hover:bg-muted text-xs sm:text-sm">
            <Printer className="h-4 w-4" /> Print Report
          </Button>
        </div>
      </div>

      {/* Report Table View */}
      <GlassCard className="p-4 sm:p-6 border-border w-full min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-foreground">
            Assessment Attempts Roster ({reportData.length} records)
          </div>
          <Badge className="bg-purple-500/20 text-purple-400 dark:text-purple-300 border-purple-500/30 text-xs whitespace-nowrap">
            {company?.name || "Company Portal"}
          </Badge>
        </div>

        {loading ? (
          <div className="p-12 text-center text-muted-foreground">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary mb-2" />
            Generating report…
          </div>
        ) : reportData.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">
            No test submissions found for your company assessments yet.
          </div>
        ) : (
          <div className="w-full overflow-x-auto -mx-1 px-1">
            <table className="w-full min-w-[1160px] text-left text-xs text-muted-foreground">
              <thead className="bg-muted/50 uppercase text-muted-foreground font-semibold border-b border-border">
                <tr>
                  <th className="p-3 whitespace-nowrap">Candidate</th>
                  <th className="p-3 whitespace-nowrap">Branch &amp; CGPA</th>
                  <th className="p-3 whitespace-nowrap">Assessment &amp; Round</th>
                  <th className="p-3 whitespace-nowrap">Score &amp; Marks</th>
                  <th className="p-3 whitespace-nowrap">Status</th>
                  <th className="p-3 whitespace-nowrap">Proctor Summary</th>
                  <th className="p-3 whitespace-nowrap">Submitted At</th>
                  <th className="p-3 whitespace-nowrap">AI / ATS Score</th>
                  <th className="p-3 whitespace-nowrap">Profile</th>
                  <th className="p-3 text-right whitespace-nowrap">Shortlist</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {reportData.map((row) => {
                  const { earnedMarks, totalMarks } = getMarksBreakdown(row);
                  const proctorEvents: any[] = Array.isArray(row.proctor_events) ? row.proctor_events : [];
                  const tabSwitches = typeof row.tab_switches === "number" ? row.tab_switches : 0;
                  const isClean = tabSwitches === 0 && proctorEvents.length === 0 && !row.auto_submitted;
                  const gadgets = [...new Set(proctorEvents.filter((e) => e.gadget !== "tab_switch").map((e) => e.gadget))];

                  return (
                    <tr key={row.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3 min-w-[160px]">
                        <div className="font-bold text-foreground whitespace-nowrap">{row.profiles?.name || row.profiles?.email || "Candidate"}</div>
                        <div className="text-[11px] text-muted-foreground font-mono whitespace-nowrap">{row.profiles?.usn || row.profiles?.email || (row.student_id ? `ID: ${String(row.student_id).slice(0, 8)}` : "—")}</div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="text-foreground">{row.profiles?.branch || "—"}</div>
                        <div className="text-[11px] text-primary font-bold">CGPA: {row.profiles?.cgpa ?? "N/A"}</div>
                      </td>
                      <td className="p-3 min-w-[220px]">
                        <div className="font-semibold text-foreground">{row.tests?.title || "Test"}</div>
                        {row.tests?.pass_criteria?.round_name && (
                          <Badge variant="outline" className="text-[10px] mt-1 px-2 py-0.5 border-primary/30 text-primary whitespace-nowrap">
                            {row.tests.pass_criteria.round_name}
                          </Badge>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-bold font-mono text-foreground">{earnedMarks} / {totalMarks}</span>
                          <span className="text-[10px] text-muted-foreground font-mono">({row.total_score}%)</span>
                        </div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <Badge className={`whitespace-nowrap text-[10px] ${row.passed ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-destructive/20 text-destructive"}`}>
                          {row.passed ? "QUALIFIED" : "BELOW CUTOFF"}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-between gap-2 min-w-[200px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isClean ? (
                              <Badge variant="outline" className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 text-xs whitespace-nowrap">
                                <CheckCircle2 className="h-3 w-3 mr-1 inline shrink-0" /> Clean
                              </Badge>
                            ) : (
                              <>
                                {tabSwitches > 0 && (
                                  <Badge variant="secondary" className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-[10px] whitespace-nowrap">
                                    {tabSwitches} tab switch{tabSwitches > 1 ? "es" : ""}
                                  </Badge>
                                )}
                                {gadgets.length > 0 && (
                                  <Badge variant="destructive" className="text-[10px] whitespace-nowrap">
                                    {gadgets.length} gadget{gadgets.length > 1 ? "s" : ""}
                                  </Badge>
                                )}
                                {row.auto_submitted && (
                                  <Badge variant="destructive" className="text-[10px] whitespace-nowrap">
                                    Auto-submitted
                                  </Badge>
                                )}
                              </>
                            )}
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs font-medium shrink-0"
                            onClick={() => setSelectedAuditRow({ ...row, earnedMarks, totalMarks, proctorEvents, tabSwitches })}
                          >
                            View
                          </Button>
                        </div>
                      </td>
                      <td className="p-3 text-muted-foreground whitespace-nowrap">
                        {row.completed_at ? new Date(row.completed_at).toLocaleDateString() : "-"}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {(() => {
                          const cr = row.companyResume || companyResumeMap[row.student_id];
                          return (
                            <ResumeScoreBadges
                              matchScore={cr?.match_score ?? null}
                              aiScore={cr?.ai_score ?? row.profiles?.resume_ai_score ?? null}
                              atsScore={cr?.ats_score ?? row.profiles?.resume_ats_score ?? null}
                              compact
                            />
                          );
                        })()}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs font-semibold gap-1.5 rounded-lg"
                          onClick={() => {
                            const sid = row.student_id || row.profiles?.id || null;
                            setProfileStudentId(sid);
                            setProfileStudentData(row.profiles || (sid ? { id: sid } : null));
                            setProfileOpen(true);
                          }}
                        >
                          <UserCircle className="h-3.5 w-3.5 text-primary" /> View Profile
                        </Button>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        {(() => {
                          const rNum = Number(row.tests?.pass_criteria?.round_number) || 1;
                          const isShortlisted = shortlistedIds.has(`${row.student_id || row.profiles?.id}:${rNum}`);
                          const isBusy = shortlistingId === row.id;
                          return isShortlisted ? (
                            <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-bold gap-1 whitespace-nowrap px-2.5 py-1">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Shortlisted
                            </Badge>
                          ) : (
                            <Button
                              size="sm"
                              disabled={isBusy}
                              onClick={() => handleShortlist(row)}
                              className="h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold gap-1.5 px-3"
                            >
                              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}
                              Shortlist
                            </Button>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {reportData.length > 0 && (
        <ReportVisualizationsSection
          rows={reportData.map((r) => {
            const { earnedMarks, totalMarks } = getMarksBreakdown(r);
            return {
              attemptId: r.id,
              studentName: r.profiles?.name || r.profiles?.email || "Candidate",
              usn: r.profiles?.usn || "—",
              branch: r.profiles?.branch || "General",
              cgpa: typeof r.profiles?.cgpa === "number" ? r.profiles.cgpa : null,
              totalScore: r.total_score ?? 0,
              earnedMarks,
              totalMarks,
              passed: Boolean(r.passed),
              attemptNumber: r.attempt_number || 1,
              tabSwitches: typeof r.tab_switches === "number" ? r.tab_switches : 0,
              proctorEvents: Array.isArray(r.proctor_events) ? r.proctor_events : [],
              autoSubmitted: Boolean(r.auto_submitted),
            };
          })}
          reportLabel={company?.name || "Recruitment Drive"}
        />
      )}

      {/* Proctoring & Integrity Detail Dialog */}
      <Dialog open={!!selectedAuditRow} onOpenChange={(open) => !open && setSelectedAuditRow(null)}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <ShieldAlert className="h-5 w-5 text-primary" /> Proctoring & Integrity Audit
            </DialogTitle>
            <DialogDescription>
              Candidate: <span className="font-semibold text-foreground">{selectedAuditRow?.profiles?.name || selectedAuditRow?.profiles?.email}</span> ({selectedAuditRow?.profiles?.email})
            </DialogDescription>
          </DialogHeader>

          {selectedAuditRow && (
            <div className="space-y-4 pt-2">
              {/* Integrity Overview Banner */}
              <div className={`p-3.5 rounded-lg border flex items-center justify-between ${
                selectedAuditRow.tabSwitches === 0 && (selectedAuditRow.proctorEvents?.length || 0) === 0 && !selectedAuditRow.auto_submitted
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                  : "bg-destructive/10 border-destructive/30 text-destructive"
              }`}>
                <div className="flex items-center gap-2.5">
                  {selectedAuditRow.tabSwitches === 0 && (selectedAuditRow.proctorEvents?.length || 0) === 0 && !selectedAuditRow.auto_submitted ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                      <div>
                        <div className="font-bold text-sm">Clean Integrity Record</div>
                        <div className="text-xs text-muted-foreground">No tab switching or gadget detection flagged during session.</div>
                      </div>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-5 w-5 text-destructive" />
                      <div>
                        <div className="font-bold text-sm">Integrity Infractions Detected</div>
                        <div className="text-xs text-muted-foreground">Violations recorded during assessment session.</div>
                      </div>
                    </>
                  )}
                </div>
                <Badge variant={selectedAuditRow.tabSwitches === 0 && (selectedAuditRow.proctorEvents?.length || 0) === 0 && !selectedAuditRow.auto_submitted ? "default" : "destructive"}>
                  {selectedAuditRow.tabSwitches === 0 && (selectedAuditRow.proctorEvents?.length || 0) === 0 && !selectedAuditRow.auto_submitted ? "VERIFIED" : "FLAGGED"}
                </Badge>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1 font-medium">
                    <Monitor className="h-3.5 w-3.5" /> Tab Switches
                  </div>
                  <div className="text-xl font-bold font-mono mt-1 text-foreground">
                    {selectedAuditRow.tabSwitches}
                  </div>
                </div>

                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1 font-medium">
                    <Smartphone className="h-3.5 w-3.5" /> Gadgets Flagged
                  </div>
                  <div className="text-xl font-bold font-mono mt-1 text-foreground">
                    {[...new Set((selectedAuditRow.proctorEvents || []).filter((e: any) => e.gadget !== "tab_switch").map((e: any) => e.gadget))].length}
                  </div>
                </div>

                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1 font-medium">
                    Score Breakdown
                  </div>
                  <div className="text-sm font-bold font-mono mt-1 text-foreground">
                    {selectedAuditRow.earnedMarks} / {selectedAuditRow.totalMarks}
                  </div>
                  <div className="text-[10px] text-muted-foreground">({selectedAuditRow.total_score ?? 0}%)</div>
                </div>

                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1 font-medium">
                    Auto-Submitted
                  </div>
                  <div className="text-base font-bold mt-1">
                    {selectedAuditRow.auto_submitted ? (
                      <span className="text-destructive font-mono">YES</span>
                    ) : (
                      <span className="text-emerald-500 font-mono">NO</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Chronological Event Timeline */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Audit Timeline & Event Log
                </h4>

                {(selectedAuditRow.proctorEvents?.length || 0) === 0 && selectedAuditRow.tabSwitches === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed text-center text-xs text-muted-foreground">
                    Candidate completed the assessment without any detected gadget infractions or tab switches.
                  </div>
                ) : (
                  <div className="rounded-lg border divide-y max-h-60 overflow-y-auto">
                    {selectedAuditRow.tabSwitches > 0 && !(selectedAuditRow.proctorEvents || []).some((e: any) => e.gadget === "tab_switch") && (
                      <div className="p-3 flex items-start gap-3 bg-amber-500/5">
                        <Monitor className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                        <div className="flex-1 text-xs">
                          <div className="font-semibold text-foreground flex items-center gap-2">
                            <span>Window / Tab Focus Lost</span>
                            <Badge variant="outline" className="text-[9px] text-amber-600 dark:text-amber-400 border-amber-500/30">
                              {selectedAuditRow.tabSwitches} occurrence{selectedAuditRow.tabSwitches > 1 ? "s" : ""}
                            </Badge>
                          </div>
                          <div className="text-muted-foreground mt-0.5">
                            Candidate navigated away from the assessment window or switched tabs.
                          </div>
                        </div>
                      </div>
                    )}

                    {(selectedAuditRow.proctorEvents || [])
                      .slice()
                      .sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
                      .map((ev: any, i: number) => (
                        <div key={i} className="p-3 flex items-start gap-3 hover:bg-muted/30">
                          <div className={`mt-1 h-2 w-2 rounded-full shrink-0 ${ev.action === "auto_submit" ? "bg-destructive" : "bg-amber-500"}`} />
                          <div className="flex-1 text-xs">
                            <div className="flex items-center gap-2">
                              <Badge variant={ev.action === "auto_submit" ? "destructive" : "secondary"} className="text-[10px]">
                                {ev.action === "auto_submit" ? "Auto-submitted" : "AI Warning"}
                              </Badge>
                              <span className="font-semibold text-foreground">
                                {ev.gadget === "tab_switch" ? "Tab Switch Detected" : `Gadget Flagged: ${ev.gadget}`}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1 font-mono">
                              {format(new Date(ev.timestamp), "yyyy-MM-dd HH:mm:ss")}
                            </p>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <StudentProfileDialog
        studentId={profileStudentId}
        initialData={profileStudentData}
        open={profileOpen}
        onOpenChange={setProfileOpen}
        companyId={company?.id}
        companyName={company?.name}
      />

    </div>
  );
}
