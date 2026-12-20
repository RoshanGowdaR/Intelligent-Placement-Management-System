import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchCompanyForUser } from "@/lib/companyLookup";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Building2, Pencil, Loader2, GitBranch, ClipboardList } from "lucide-react";
import { CompanyDetailsContent } from "@/components/company/CompanyDetailsDialog";

export default function CompanyProfile() {
  const { user } = useAuth();
  const [company, setCompany] = useState<any>(null);
  const [dbRounds, setDbRounds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const comp = await fetchCompanyForUser(user.id, user.email, "*");
        if (!cancelled) setCompany(comp);
        if (comp?.id) {
          const { data: rounds } = await supabase
            .from("drive_rounds")
            .select("*")
            .eq("company_id", comp.id)
            .order("round_number", { ascending: true });
          if (!cancelled) setDbRounds(rounds ?? []);
        }
      } catch (err) {
        console.error("Error loading company profile:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading company profile…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px] font-bold uppercase tracking-wider">
              <Building2 className="h-3 w-3 mr-1" /> Recruiter Profile
            </Badge>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-foreground">
            Company Profile
          </h1>
          <p className="text-sm text-muted-foreground">
            Preview how students and placement admins view your job description, hiring rounds, and eligibility criteria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild variant="outline" className="rounded-xl gap-2">
            <Link to="/company/rounds">
              <GitBranch className="h-4 w-4 text-primary" /> Manage Rounds
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl gap-2">
            <Link to="/company/tests">
              <ClipboardList className="h-4 w-4 text-primary" /> Assessments
            </Link>
          </Button>
          <Button asChild className="rounded-xl gap-2 font-bold">
            <Link to="/company/onboarding?mode=edit">
              <Pencil className="h-4 w-4" /> Edit Company Profile
            </Link>
          </Button>
        </div>
      </div>

      {!company ? (
        <Card className="rounded-3xl border-border/80">
          <CardContent className="p-10 text-center space-y-4">
            <Building2 className="h-12 w-12 text-muted-foreground mx-auto opacity-50" />
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-foreground">Complete Your Company Profile</h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Add your role details, JD PDF, selection rounds, and eligibility criteria so students can discover and apply to your campus drive.
              </p>
            </div>
            <Button asChild className="rounded-xl font-bold gap-2">
              <Link to="/company/onboarding?mode=edit">
                <Pencil className="h-4 w-4" /> Set Up Company Profile
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="rounded-3xl border-border/80">
          <CardContent className="p-6 md:p-8">
            <CompanyDetailsContent
              company={company}
              viewerRole="company"
              dbRounds={dbRounds}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
