import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import CompanyLogo from "@/components/CompanyLogo";
import { CompanyDetailsDialog } from "@/components/company/CompanyDetailsDialog";
import { evaluateStudentEligibility, getCompanyRounds } from "@/lib/companyDetails";
import { readLocalCompanyResumes } from "@/lib/resumeAnalyzer";
import { ResumeScoreBadges } from "@/components/resume/ResumeScoreCard";
import {
  Search, Building2, CheckCircle2, XCircle, ArrowRight, Briefcase,
  MapPin, DollarSign, Sparkles, Filter, ShieldCheck, Globe, Layers, Eye
} from "lucide-react";

export default function StudentCompanies() {
  const { user } = useAuth();
  const [companies, setCompanies] = useState<any[]>([]);
  const [roundsByCompany, setRoundsByCompany] = useState<Record<string, any[]>>({});
  const [companyResumes, setCompanyResumes] = useState<Record<string, any>>({});
  const [selectedCompany, setSelectedCompany] = useState<any | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "eligible">("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchData = async () => {
      setLoading(true);
      try {
        const [compRes, profRes, notifRes, roundsRes] = await Promise.all([
          supabase.from("companies").select("*").order("created_at", { ascending: false }),
          supabase.from("profiles").select("*").eq("id", user.id).single(),
          supabase
            .from("notifications")
            .select("title, message, created_at")
            .ilike("title", "%New Company Onboarded%")
            .order("created_at", { ascending: false }),
          supabase.from("drive_rounds").select("*").order("round_number", { ascending: true }),
        ]);

        const rMap: Record<string, any[]> = {};
        (roundsRes.data ?? []).forEach((r: any) => {
          if (!r.company_id) return;
          if (!rMap[r.company_id]) rMap[r.company_id] = [];
          rMap[r.company_id].push(r);
        });
        setRoundsByCompany(rMap);

        // Load student's per-company tailored resume match/ATS/AI scores
        const resumeMap: Record<string, any> = { ...readLocalCompanyResumes(user.id) };
        try {
          const { data: compResumes } = await (supabase.from("company_resume_analyses" as any) as any)
            .select("*")
            .eq("student_id", user.id);
          if (Array.isArray(compResumes)) {
            compResumes.forEach((cr: any) => {
              if (cr.company_id) resumeMap[cr.company_id] = cr;
            });
          }
        } catch {
          // ignore if migration not yet applied
        }
        setCompanyResumes(resumeMap);

        let compList: any[] = compRes.data ?? [];

        // If companies table is empty or missing onboarded companies from notifications, reconstruct them
        const onboardedNotifs = notifRes.data ?? [];
        for (const notif of onboardedNotifs) {
          const match = notif.title.match(/New Company Onboarded:\s*(.+)/i);
          const compName = match ? match[1].trim() : null;
          if (compName && !compList.some(c => c.name.toLowerCase() === compName.toLowerCase())) {
            // Extract role and package from message if available
            // e.g. "tcs has joined the placement platform for Software Development Engineer roles (12 - 18 LPA)..."
            const roleMatch = notif.message.match(/for\s+(.+?)\s+roles\s+\((.+?)\)/i);
            const discoveredComp = {
              id: `onboarded-${compName.toLowerCase()}`,
              name: compName.toUpperCase(),
              job_role: roleMatch ? roleMatch[1] : "Software Development Engineer",
              salary_package: roleMatch ? roleMatch[2] : "12 - 18 LPA",
              job_location: "Bengaluru, Hybrid",
              industry: "Technology & IT Services",
              description: notif.message,
              skills_priority: ["Java", "Python", "Data Structures", "SQL", "React"],
              eligibility_criteria: { min_cgpa: 6.5, year_of_passing: 2026 },
              allowed_branches: ["Computer Science", "Information Science", "Electronics & Communication"],
              created_at: notif.created_at,
            };

            // Proactively persist into companies table so it is saved in database
            try {
              supabase.from("companies").insert({
                name: compName.toUpperCase(),
                job_role: discoveredComp.job_role,
                salary_package: discoveredComp.salary_package,
                job_location: discoveredComp.job_location,
                industry: discoveredComp.industry,
                description: discoveredComp.description,
                skills_priority: discoveredComp.skills_priority,
                eligibility_criteria: discoveredComp.eligibility_criteria,
                allowed_branches: discoveredComp.allowed_branches,
              }).then(({ data, error }) => {
                if (!error) console.log("Persisted onboarded company:", compName);
              });
            } catch (_) {}

            compList = [discoveredComp, ...compList];
          }
        }

        // Demonstration companies guaranteeing at least Google, Microsoft, Amazon, and TCS are present
        const demoCompanies = [
          {
            id: "comp-google-campus-2026",
            name: "GOOGLE",
            logo_url: "https://upload.wikimedia.org/wikipedia/commons/2/2f/Google_2015_logo.svg",
            contact_info: {
              logo_url: "https://upload.wikimedia.org/wikipedia/commons/2/2f/Google_2015_logo.svg",
              rounds_detail: [
                { id: "g1", name: "Round 1: Online Coding & Algorithmic Assessment", type: "test", durationMinutes: 90, platform: "Google Assessment Platform", passingCutoff: 70 },
                { id: "g2", name: "Round 2: Technical Interview I (DSA & Problem Solving)", type: "interview", durationMinutes: 45, platform: "Google Meet", passingCutoff: 75 },
                { id: "g3", name: "Round 3: Technical Interview II (System Design)", type: "interview", durationMinutes: 45, platform: "Google Meet", passingCutoff: 75 },
                { id: "g4", name: "Round 4: Googleyness & Leadership Interview", type: "other", durationMinutes: 45, platform: "Google Meet", passingCutoff: 70 },
              ],
            },
            job_role: "Software Development Engineer (Campus 2026)",
            job_type: "Full-time",
            salary_package: "24 - 32 LPA",
            job_location: "Bengaluru / Hyderabad, India",
            industry: "Internet & Cloud Technology",
            description: "Google Campus Engineering hiring drive for 2026 graduates. Roles across Search, Cloud, Ads, and Core Systems infrastructure.",
            skills_priority: ["Data Structures", "Algorithms", "System Design", "C++ / Java / Python", "Distributed Systems"],
            eligibility_criteria: { min_cgpa: 7.5, year_of_passing: 2026 },
            allowed_branches: ["Computer Science", "Information Science", "Electronics & Communication"],
            created_at: new Date().toISOString(),
          },
          {
            id: "comp-microsoft-sde-2026",
            name: "MICROSOFT",
            logo_url: "https://upload.wikimedia.org/wikipedia/commons/9/96/Microsoft_logo_%282012%29.svg",
            contact_info: {
              logo_url: "https://upload.wikimedia.org/wikipedia/commons/9/96/Microsoft_logo_%282012%29.svg",
              rounds_detail: [
                { id: "m1", name: "Round 1: Online Technical Assessment", type: "test", durationMinutes: 75, platform: "Codility / IPMS Platform", passingCutoff: 65 },
                { id: "m2", name: "Round 2: Technical Interview (Core CS & Azure)", type: "interview", durationMinutes: 45, platform: "Microsoft Teams", passingCutoff: 70 },
                { id: "m3", name: "Round 3: AA / Hiring Manager Round", type: "other", durationMinutes: 45, platform: "Microsoft Teams", passingCutoff: 65 },
              ],
            },
            job_role: "Software Engineer - Core Platform & Azure",
            job_type: "Full-time",
            salary_package: "18 - 24 LPA",
            job_location: "Bengaluru / Hyderabad, Hybrid",
            industry: "Enterprise Cloud & Software",
            description: "Microsoft IDC hiring drive for engineering talent. Focus on Azure cloud infrastructure, AI platforms, and developer tooling.",
            skills_priority: ["C#", "C++", "Python", "Data Structures", "Cloud Architecture", "Object Oriented Design"],
            eligibility_criteria: { min_cgpa: 7.0, year_of_passing: 2026 },
            allowed_branches: ["Computer Science", "Information Science", "Electronics & Communication", "Electrical Engineering"],
            created_at: new Date().toISOString(),
          },
          {
            id: "comp-amazon-sde-2026",
            name: "AMAZON",
            logo_url: "https://upload.wikimedia.org/wikipedia/commons/4/4a/Amazon_icon.svg",
            contact_info: {
              logo_url: "https://upload.wikimedia.org/wikipedia/commons/4/4a/Amazon_icon.svg",
              rounds_detail: [
                { id: "a1", name: "Round 1: Online Coding & Work Style Assessment", type: "test", durationMinutes: 90, platform: "Amazon Chime / HackerRank", passingCutoff: 65 },
                { id: "a2", name: "Round 2: Technical Interview (DSA & OS)", type: "interview", durationMinutes: 60, platform: "Amazon Chime", passingCutoff: 70 },
                { id: "a3", name: "Round 3: Bar Raiser & Leadership Principles", type: "interview", durationMinutes: 60, platform: "Amazon Chime", passingCutoff: 70 },
              ],
            },
            job_role: "Graduate SDE - AWS Cloud & Systems",
            job_type: "Full-time",
            salary_package: "16 - 22 LPA",
            job_location: "Bengaluru / Chennai, India",
            industry: "E-Commerce & AWS Cloud",
            description: "Amazon India campus hiring program. Build high-scale distributed systems and customer-facing web services with AWS.",
            skills_priority: ["Java", "Distributed Systems", "AWS", "SQL / NoSQL", "Problem Solving", "Operating Systems"],
            eligibility_criteria: { min_cgpa: 7.0, year_of_passing: 2026 },
            allowed_branches: ["Computer Science", "Information Science", "Electronics & Communication"],
            created_at: new Date().toISOString(),
          },
          {
            id: "comp-tcs-digital-2026",
            name: "TCS",
            logo_url: "https://upload.wikimedia.org/wikipedia/commons/8/8e/Tata_logo.svg",
            contact_info: {
              logo_url: "https://upload.wikimedia.org/wikipedia/commons/8/8e/Tata_logo.svg",
              rounds_detail: [
                { id: "t1", name: "Round 1: TCS NQT / Online Aptitude & Coding Test", type: "test", durationMinutes: 120, platform: "iON Assessment Center", passingCutoff: 60 },
                { id: "t2", name: "Round 2: Technical Interview", type: "interview", durationMinutes: 40, platform: "On-Campus / MS Teams", passingCutoff: 65 },
                { id: "t3", name: "Round 3: Managerial & HR Interview", type: "other", durationMinutes: 30, platform: "On-Campus / MS Teams", passingCutoff: 60 },
              ],
            },
            job_role: "Software Development Engineer (Digital / Prime)",
            job_type: "Full-time",
            salary_package: "9 - 14 LPA",
            job_location: "Bengaluru, Pan-India",
            industry: "Technology & Global IT Services",
            description: "Tata Consultancy Services campus hiring drive for Engineering 2026 batch candidates across Digital and Prime delivery tracks.",
            skills_priority: ["Java", "Python", "Data Structures", "Algorithms", "SQL", "React"],
            eligibility_criteria: { min_cgpa: 6.5, year_of_passing: 2026 },
            allowed_branches: ["Computer Science", "Information Science", "Electronics & Communication"],
            created_at: new Date().toISOString(),
          },
        ];

        // Merge demonstration companies if not already present in the list
        for (const demo of demoCompanies) {
          if (!compList.some(c => c.name.toLowerCase() === demo.name.toLowerCase())) {
            compList.push(demo);
          }
        }

        setCompanies(compList);
        setProfile(profRes.data);
      } catch (err) {
        console.error("Failed fetching companies:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [user]);

  const checkEligibility = (company: any) => {
    return evaluateStudentEligibility(company, profile).isEligible;
  };

  const filtered = companies.filter(c => {
    const matchesSearch = c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.job_role && c.job_role.toLowerCase().includes(search.toLowerCase())) ||
      (c.industry && c.industry.toLowerCase().includes(search.toLowerCase()));
    if (!matchesSearch) return false;
    if (filterMode === "eligible") return checkEligibility(c);
    return true;
  });

  const eligibleCount = companies.filter(c => checkEligibility(c)).length;

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16">
      
      {/* 1. Hero Banner matching modern template */}
      <div className="rounded-3xl bg-card border border-border/80 text-foreground p-6 md:p-8 shadow-sm relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-[10px] uppercase font-bold tracking-widest text-primary">
              <Building2 className="h-3.5 w-3.5" />
              <span>Campus Recruitment Drives • Batch of 2026</span>
            </div>

            <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
              Visiting Companies &amp; Opportunities
            </h1>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Explore visiting enterprise recruiters, review package offerings and job descriptions, verify your real-time criteria eligibility, and register for scheduled hiring drives.
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0 font-mono">
            <div className="p-3.5 rounded-2xl bg-muted/40 border border-border text-center min-w-[90px] shadow-sm">
              <div className="font-display text-2xl font-black text-foreground">{companies.length}</div>
              <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold">Total Drives</div>
            </div>

            <div className="p-3.5 rounded-2xl bg-muted/40 border border-border text-center min-w-[90px] shadow-sm">
              <div className="font-display text-2xl font-black text-emerald-600 dark:text-emerald-400">{eligibleCount}</div>
              <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold">Eligible for You</div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search company, job role, or industry..."
            className="pl-10 h-10 rounded-2xl bg-card border-border/80 text-xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setFilterMode("all")}
            className={`rounded-xl text-xs font-bold h-9 px-4 ${
              filterMode === "all"
                ? "bg-[#5b51d8] text-white"
                : "bg-muted/40 text-muted-foreground hover:text-foreground"
            }`}
          >
            All Companies ({companies.length})
          </Button>

          <Button
            size="sm"
            onClick={() => setFilterMode("eligible")}
            className={`rounded-xl text-xs font-bold h-9 px-4 ${
              filterMode === "eligible"
                ? "bg-[#5b51d8] text-white"
                : "bg-muted/40 text-muted-foreground hover:text-foreground"
            }`}
          >
            Eligible ({eligibleCount})
          </Button>
        </div>
      </div>

      {/* 3. Companies Grid */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((c) => {
          const eligible = checkEligibility(c);
          const skills = (c.skills_priority as string[]) ?? [];
          const rounds = getCompanyRounds(c, roundsByCompany[c.id]);

          return (
            <div
              key={c.id}
              className="h-full rounded-3xl bg-card border border-border/60 hover:border-[#5b51d8]/50 hover:shadow-lg transition-all p-6 flex flex-col justify-between gap-5 group"
            >
              {/* Header: Name + Eligibility Badge */}
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CompanyLogo
                      name={c.name}
                      logoUrl={(c.contact_info as any)?.logo_url || c.logo_url}
                      size="lg"
                      className="shadow-sm shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-extrabold text-foreground group-hover:text-[#5b51d8] transition-colors line-clamp-1">
                        {c.name}
                      </h3>
                      <p className="text-[11px] text-muted-foreground font-medium line-clamp-1">
                        {c.industry || "Enterprise Technology"}
                      </p>
                    </div>
                  </div>

                  <Badge
                    className={
                      eligible
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-bold shrink-0 gap-1 whitespace-nowrap"
                        : "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30 text-[10px] font-bold shrink-0 gap-1 whitespace-nowrap"
                    }
                  >
                    {eligible ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                    {eligible ? "Eligible" : "Not eligible"}
                  </Badge>
                </div>

                {/* Role & Package Badges */}
                <div className="space-y-1.5 pt-1">
                  {c.job_role && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <Briefcase className="h-3.5 w-3.5 text-[#5b51d8] shrink-0" />
                      <span className="line-clamp-1">{c.job_role}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    {c.salary_package && (
                      <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                        <DollarSign className="h-3 w-3" /> {c.salary_package}
                      </span>
                    )}
                    {c.job_location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {c.job_location}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-semibold text-[#5b51d8]">
                      <Layers className="h-3 w-3" /> {rounds.length} {rounds.length === 1 ? "Round" : "Rounds"}
                    </span>
                  </div>
                </div>

                {/* Compact Round Details Preview */}
                {rounds.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {rounds.slice(0, 2).map((r) => (
                      <span
                        key={r.id}
                        className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-medium line-clamp-1 max-w-full"
                      >
                        R{r.roundNumber}: {r.name.replace(/^Round\s*\d+:\s*/i, "")}
                      </span>
                    ))}
                    {rounds.length > 2 && (
                      <span className="px-2 py-0.5 rounded-md bg-muted text-muted-foreground text-[10px] font-medium">
                        +{rounds.length - 2} more
                      </span>
                    )}
                  </div>
                )}

                {/* Description snippet */}
                {c.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                    {c.description}
                  </p>
                )}
              </div>

              {/* Footer: Skills + More Details Button */}
              <div className="space-y-3 pt-3 border-t border-border/40">
                {skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {skills.slice(0, 3).map((s, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-0.5 rounded-lg bg-muted/60 text-[10px] font-semibold text-muted-foreground"
                      >
                        {s}
                      </span>
                    ))}
                    {skills.length > 3 && (
                      <span className="px-1.5 py-0.5 rounded-lg bg-muted/30 text-[10px] text-muted-foreground">
                        +{skills.length - 3}
                      </span>
                    )}
                  </div>
                )}

                {/* Tailored Resume Match/ATS/AI Score Pills */}
                {companyResumes[c.id] && (
                  <div className="pt-1">
                    <ResumeScoreBadges
                      matchScore={companyResumes[c.id].match_score}
                      aiScore={companyResumes[c.id].ai_score}
                      atsScore={companyResumes[c.id].ats_score}
                      compact
                    />
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1 rounded-xl bg-[#5b51d8] hover:bg-[#4d43cc] text-white text-xs font-bold gap-1.5"
                    onClick={() => {
                      setSelectedCompany(c);
                      setDetailsOpen(true);
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    More Details
                  </Button>
                  <Button asChild size="sm" variant="outline" className="rounded-xl text-xs font-semibold gap-1 shrink-0">
                    <Link to={`/dashboard/companies/${c.id}`}>
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full p-12 text-center rounded-3xl bg-card border border-border/60 space-y-2">
            <Building2 className="h-10 w-10 text-muted-foreground mx-auto opacity-50" />
            <p className="font-bold text-sm text-foreground">No matching recruitment drives found</p>
            <p className="text-xs text-muted-foreground">Try clearing your search query or filter mode.</p>
          </div>
        )}
      </div>

      <CompanyDetailsDialog
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        company={selectedCompany}
        viewerRole="student"
        studentProfile={profile}
        dbRounds={selectedCompany ? roundsByCompany[selectedCompany.id] : null}
        onCompanyResumeAnalyzed={(rec) => {
          if (rec?.company_id) {
            setCompanyResumes((prev) => ({ ...prev, [rec.company_id]: rec }));
          }
        }}
      />

    </div>
  );
}
