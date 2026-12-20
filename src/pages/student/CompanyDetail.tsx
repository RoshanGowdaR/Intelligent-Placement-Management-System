import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { format } from "date-fns";
import { ArrowLeft, CalendarDays, Clock, Users } from "lucide-react";
import { DriveProgressTimeline } from "@/components/student/DriveProgressTimeline";
import { CompanyDetailsContent } from "@/components/company/CompanyDetailsDialog";

export default function CompanyDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [company, setCompany] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [tests, setTests] = useState<any[]>([]);
  const [dbRounds, setDbRounds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id || !user) return;
    const fetchData = async () => {
      const [compRes, profRes, testRes, roundsRes] = await Promise.all([
        supabase.from("companies").select("*").eq("id", id).maybeSingle(),
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("tests").select("*").eq("company_id", id).order("scheduled_date", { ascending: true }),
        supabase.from("drive_rounds").select("*").eq("company_id", id).order("round_number", { ascending: true }),
      ]);
      setCompany(compRes.data);
      setProfile(profRes.data);
      setTests(testRes.data ?? []);
      setDbRounds(roundsRes.data ?? []);
      setLoading(false);
    };
    fetchData();
  }, [id, user]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!company) {
    return (
      <div className="space-y-4">
        <Link to="/dashboard/companies" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to companies
        </Link>
        <p className="text-muted-foreground">Company not found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      <Link to="/dashboard/companies" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to companies
      </Link>

      {/* Superset-Style 3-Section View: Job Description (+ JD PDF Preview/Download) | Rounds Details | Eligibility Criteria */}
      <Card className="rounded-3xl border-border/80">
        <CardContent className="p-6 md:p-8">
          <CompanyDetailsContent
            company={company}
            viewerRole="student"
            studentProfile={profile}
            dbRounds={dbRounds}
          />
        </CardContent>
      </Card>

      {/* Live Multi-Round Progress Status for Student */}
      {id && user && (
        <DriveProgressTimeline companyId={id} studentId={user.id} />
      )}

      {/* Upcoming Tests */}
      <Card className="rounded-3xl border-border/80">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <CalendarDays className="h-5 w-5" /> Tests for {company.name}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {tests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tests scheduled for this company yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {tests.map((t) => (
                <div key={t.id} className="rounded-xl border p-4 space-y-2">
                  <p className="font-medium">{t.title}</p>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {format(new Date(t.scheduled_date), "MMM d, yyyy h:mm a")}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    {t.duration} minutes
                  </div>
                  {t.max_participants && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Users className="h-3.5 w-3.5" />
                      Max {t.max_participants} participants
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
