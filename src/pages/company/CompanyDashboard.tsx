import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanyForUser } from "@/lib/companyLookup";
import { useAuth } from "@/hooks/useAuth";
import { GlassCard } from "@/components/3d/GlassCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Building2, Users, ClipboardList, TrendingUp, Plus, Calendar,
  CheckCircle2, Clock, ChevronRight, FileText, Sparkles, UserCheck, Layers, Eye, MapPin
} from "lucide-react";
import CompanyLogo from "@/components/CompanyLogo";
import { CompanyDetailsDialog } from "@/components/company/CompanyDetailsDialog";
import { getCompanyRounds, formatRoundTypeLabel } from "@/lib/companyDetails";
import { motion } from "framer-motion";
import { isPast } from "date-fns";

export default function CompanyDashboard() {
  const { user } = useAuth();
  const [company, setCompany] = useState<any>(null);
  const [stats, setStats] = useState({
    eligibleStudents: 0,
    registeredCandidates: 0,
    testsCreated: 0,
    passRate: 0,
  });
  const [companyTests, setCompanyTests] = useState<any[]>([]);
  const [driveRounds, setDriveRounds] = useState<any[]>([]);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [recentCandidates, setRecentCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCompanyData();
  }, [user]);

  const fetchCompanyData = async () => {
    if (!user) return;
    setLoading(true);

    try {
      // 1. Fetch current company record linked to user_id or email
      let compData = await fetchCompanyForUser(user.id, user.email, "*");

      // If not linked yet, look up company by invite company_name
      if (!compData && user.email) {
        const { data: inviteList } = await supabase
          .from("company_invites" as any)
          .select("company_name")
          .ilike("email", user.email)
          .neq("company_name", "Placement Admin")
          .order("created_at", { ascending: false })
          .limit(1);

        const targetCompanyName = (inviteList?.[0] as any)?.company_name || user.user_metadata?.company_name;

        if (targetCompanyName) {
          const { data: matchedComps } = await supabase
            .from("companies")
            .select("*")
            .ilike("name", targetCompanyName)
            .order("created_at", { ascending: false })
            .limit(1);

          const matchedComp = matchedComps?.[0];
          if (matchedComp) {
            try {
              await supabase.from("companies").update({ user_id: user.id }).eq("id", matchedComp.id);
            } catch (_) {}
            compData = { ...matchedComp, user_id: user.id };
          }
        }
      }

      const currentCompany = compData || {
        name: user.user_metadata?.company_name || "Visiting Recruiter",
        id: null,
      };
      setCompany(currentCompany);

      // 2. Fetch tests & drive_rounds linked to this company
      let testQuery = supabase.from("tests").select("*");
      if (currentCompany.id) {
        testQuery = testQuery.or(`created_by.eq.${user.id},company_id.eq.${currentCompany.id}`);
      } else {
        testQuery = testQuery.eq("created_by", user.id);
      }
      const { data: tests } = await testQuery;
      const testsList = tests ?? [];
      setCompanyTests(testsList);

      if (currentCompany.id) {
        const { data: roundRows } = await supabase
          .from("drive_rounds")
          .select("*")
          .eq("company_id", currentCompany.id)
          .order("round_number", { ascending: true });
        setDriveRounds(roundRows ?? []);
      } else {
        setDriveRounds([]);
      }

      const testIds = testsList.map((t) => t.id);

      // 3. Fetch registered schedules count & attempts count for company tests
      let registeredCount = 0;
      let attemptsList: any[] = [];

      if (testIds.length > 0) {
        const [schedulesRes, attemptsRes, profilesRes] = await Promise.all([
          supabase.from("schedules").select("id", { count: "exact", head: true }).in("test_id", testIds),
          supabase.from("test_attempts").select("id, student_id, test_id, total_score, passed, completed_at").in("test_id", testIds).order("completed_at", { ascending: false }).limit(6),
          supabase.from("profiles").select("id, name, email, branch, cgpa"),
        ]);

        const testMap: Record<string, any> = {};
        testsList.forEach((t: any) => { testMap[t.id] = t; });
        const profileMap: Record<string, any> = {};
        (profilesRes.data ?? []).forEach((p: any) => { profileMap[p.id] = p; });

        registeredCount = schedulesRes.count ?? 0;
        attemptsList = (attemptsRes.data ?? []).map((a: any) => ({
          ...a,
          profiles: profileMap[a.student_id] || null,
          tests: testMap[a.test_id] || null,
        }));
        setRecentCandidates(attemptsList);
      }

      // 4. Calculate eligible students on campus based on max_backlogs or branch
      const { count: totalStudents } = await supabase.from("profiles").select("id", { count: "exact", head: true });

      const passedAttempts = attemptsList.filter((a) => a.passed).length;
      const passRate = attemptsList.length > 0 ? Math.round((passedAttempts / attemptsList.length) * 100) : 0;

      setStats({
        eligibleStudents: totalStudents ?? 0,
        registeredCandidates: registeredCount,
        testsCreated: testsList.length,
        passRate,
      });
    } catch (err) {
      console.error("Error loading company dashboard:", err);
    } finally {
      setLoading(false);
    }
  };

  const statCards = [
    {
      title: "Eligible Students on Campus",
      value: stats.eligibleStudents,
      subtitle: "Matching campus talent pool",
      icon: UserCheck,
      color: "text-blue-400",
      glow: "from-blue-500/20 to-indigo-500/10",
      border: "border-blue-500/30",
    },
    {
      title: "Registered Candidates",
      value: stats.registeredCandidates,
      subtitle: "Enrolled for your assessments",
      icon: Users,
      color: "text-purple-400",
      glow: "from-purple-500/20 to-pink-500/10",
      border: "border-purple-500/30",
    },
    {
      title: "Assessments Created",
      value: stats.testsCreated,
      subtitle: "Active test suites",
      icon: ClipboardList,
      color: "text-amber-400",
      glow: "from-amber-500/20 to-orange-500/10",
      border: "border-amber-500/30",
    },
    {
      title: "Assessment Pass Rate",
      value: `${stats.passRate}%`,
      subtitle: "Candidate qualification velocity",
      icon: TrendingUp,
      color: "text-emerald-400",
      glow: "from-emerald-500/20 to-teal-500/10",
      border: "border-emerald-500/30",
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8 pb-16 w-full min-w-0">
      
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <CompanyLogo
            name={company?.name}
            logoUrl={company?.contact_info?.logo_url || company?.logo_url}
            size="xl"
            className="shadow-md hidden sm:flex shrink-0 mt-1"
          />
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge className="bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30 font-mono text-[11px] px-2.5 py-0.5">
                RECRUITER PORTAL
              </Badge>
              <span className="text-xs text-muted-foreground font-semibold">{company?.name || "Company Recruiter"}</span>
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-foreground md:text-4xl">
              Recruitment Command Center
            </h1>
            <p className="text-sm text-muted-foreground">
              Schedule hiring assessments, monitor candidate registration deadlines &amp; evaluate performance.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4 rounded-xl border-primary/40 text-primary hover:bg-primary/10 gap-2 font-semibold"
            onClick={() => setDetailsOpen(true)}
            disabled={!company}
          >
            <Eye className="h-4 w-4" /> More Details
          </Button>

          <Button asChild className="h-11 px-5 rounded-xl bg-primary text-white font-bold shadow-md gap-2">
            <Link to="/company/tests">
              <Plus className="h-4 w-4" /> Create Assessment
            </Link>
          </Button>

          <Button asChild variant="outline" className="h-11 px-4 rounded-xl border-border/80 text-foreground hover:bg-muted/80 gap-2">
            <Link to="/company/onboarding?mode=edit">
              <Building2 className="h-4 w-4 text-primary" /> Edit Drive Profile
            </Link>
          </Button>

          <Button asChild variant="outline" className="h-11 px-4 rounded-xl border-border/80 text-foreground hover:bg-muted/80 gap-2">
            <Link to="/company/reports">
              <FileText className="h-4 w-4 text-emerald-500" /> Drive Reports
            </Link>
          </Button>
        </div>
      </div>

      {/* 3D Stat Grid */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card, idx) => (
          <motion.div
            key={card.title}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.08 }}
          >
            <div className={`rounded-3xl bg-card relative overflow-hidden p-6 border border-border/70 shadow-sm ${card.border}`}>
              <div className={`absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br ${card.glow} blur-2xl pointer-events-none opacity-40`} />

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{card.title}</span>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-muted/60 border border-border/60 ${card.color}`}>
                  <card.icon className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-4 flex items-baseline gap-3">
                <span className="font-display text-3xl font-extrabold text-foreground">{card.value}</span>
              </div>

              <div className="mt-2 text-xs text-muted-foreground">{card.subtitle}</div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Drive Rounds Overview Card */}
      {company && (() => {
        const rounds = getCompanyRounds(company, driveRounds);
        return (
          <div className="rounded-3xl bg-card border border-border/70 p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-foreground flex items-center gap-2">
                  <Layers className="h-5 w-5 text-primary" /> Selection Rounds &amp; Pipeline
                  <Badge variant="outline" className="text-xs font-bold border-primary/30 text-primary ml-1">
                    {rounds.length} {rounds.length === 1 ? "Round" : "Rounds"}
                  </Badge>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Rounds visible to students and admins in your company drive details.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" className="rounded-xl text-xs gap-1.5" onClick={() => setDetailsOpen(true)}>
                  <Eye className="h-3.5 w-3.5" /> More Details
                </Button>
                <Button asChild size="sm" variant="ghost" className="rounded-xl text-xs text-primary">
                  <Link to="/company/rounds">Manage Rounds <ChevronRight className="h-3.5 w-3.5 ml-1" /></Link>
                </Button>
              </div>
            </div>

            {rounds.length === 0 ? (
              <p className="text-xs text-muted-foreground">No selection rounds configured yet. Update your drive profile or add rounds in Manage Rounds.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {rounds.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-border/70 bg-muted/20 p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-primary">Round {r.roundNumber}</span>
                      <Badge variant="secondary" className="text-[10px] whitespace-nowrap">{formatRoundTypeLabel(r.type)}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-foreground line-clamp-2">{r.name}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground pt-1">
                      {r.durationMinutes ? <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {r.durationMinutes} min</span> : null}
                      {r.platform ? <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {r.platform}</span> : null}
                      {r.passingCutoff != null ? <span className="font-semibold text-emerald-600 dark:text-emerald-400">Cutoff: {r.passingCutoff}%</span> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Main Grid: My Tests & Deadlines + Candidate Submissions */}
      <div className="grid gap-6 lg:grid-cols-7">
        
        {/* Left 4 cols: My Scheduled Assessments */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-foreground flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" /> My Scheduled Assessments
            </h2>
            <Link to="/company/tests" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              Create New <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {companyTests.length === 0 ? (
              <div className="p-8 text-center rounded-3xl bg-card border border-border/70 shadow-sm">
                <ClipboardList className="mx-auto h-10 w-10 text-muted-foreground mb-2 opacity-50" />
                <p className="text-sm font-semibold text-foreground">No assessments created yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Create a tailored placement test with custom questions and a registration window for students.
                </p>
                <Button asChild size="sm" className="mt-4 rounded-xl bg-primary text-white">
                  <Link to="/company/tests">
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Launch First Test
                  </Link>
                </Button>
              </div>
            ) : (
              companyTests.map((t) => {
                const deadlinePast = t.registration_deadline ? isPast(new Date(t.registration_deadline)) : false;
                return (
                  <div key={t.id} className="p-5 rounded-2xl bg-card border border-border/70 hover:border-primary/40 transition-colors shadow-sm">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <CompanyLogo name={company?.name} logoUrl={company?.contact_info?.logo_url || company?.logo_url} size="md" />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-base font-bold text-foreground">{t.title}</h3>
                            {t.round_name && (
                              <Badge variant="outline" className="text-[10px] px-2 py-0 border-primary/30 text-primary">
                                {t.round_name}
                              </Badge>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-primary" />
                              Date: {new Date(t.scheduled_date).toLocaleDateString()}
                            </span>
                            <span>•</span>
                            <span>Duration: {t.duration} mins</span>
                            <span>•</span>
                            <span>Passing Cutoff: {t.pass_criteria?.pass_percentage ?? 50}%</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {t.registration_deadline ? (
                          deadlinePast ? (
                            <Badge variant="destructive" className="text-[10px]">
                              Registration Closed
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                              Open till {new Date(t.registration_deadline).toLocaleDateString()}
                            </Badge>
                          )
                        ) : (
                          <Badge className="bg-blue-500/20 text-blue-600 dark:text-blue-300 border-blue-500/30 text-[10px]">
                            Open
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right 3 cols: Recent Candidate Submissions */}
        <div className="lg:col-span-3 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-foreground flex items-center gap-2">
              <Users className="h-5 w-5 text-purple-500" /> Candidate Submissions
            </h2>
            <Link to="/company/candidates" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              All Candidates <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="p-4 rounded-3xl bg-card border border-border/70 divide-y divide-border/60 shadow-sm">
            {recentCandidates.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No candidate submissions for your tests yet.
              </div>
            ) : (
              recentCandidates.map((attempt) => (
                <div key={attempt.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">
                      {attempt.profiles?.name || attempt.profiles?.email || "Candidate"}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {attempt.profiles?.branch || "B.Tech"} • CGPA: {attempt.profiles?.cgpa || "N/A"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-mono text-xs font-bold ${attempt.passed ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                      {attempt.total_score}%
                    </span>
                    <Badge className={attempt.passed ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border-emerald-500/30 text-[10px]" : "bg-muted text-muted-foreground text-[10px]"}>
                      {attempt.passed ? "Qualified" : "Below Cutoff"}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      <CompanyDetailsDialog
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        company={company}
        viewerRole="company"
        dbRounds={driveRounds}
      />

    </div>
  );
}
