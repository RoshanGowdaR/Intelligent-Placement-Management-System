import { useState, useEffect, useRef } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { fetchCompanyForUser } from "@/lib/companyLookup";
import type { Database } from "@/integrations/supabase/types";

type AppRole = Database["public"]["Enums"]["app_role"];

interface Props {
  children?: React.ReactNode;
  requiredRole?: AppRole;
}

export function ProtectedRoute({ children, requiredRole }: Props) {
  const { user, role, loading } = useAuth();
  const location = useLocation();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const checkedOnboardingKeyRef = useRef<string | null>(null);

  useEffect(() => {
    async function checkCompanyOnboarding() {
      if (!user || role !== "company") {
        setOnboardingChecked(true);
        return;
      }

      // If already on /company/onboarding, allow access directly without blocking
      if (location.pathname === "/company/onboarding") {
        setOnboardingChecked(true);
        setNeedsOnboarding(false);
        return;
      }

      // Check onboarding once per session/user (never re-check or flash spinner on sidebar navigation)
      const checkKey = `${user.id}:${role}`;
      if (checkedOnboardingKeyRef.current === checkKey && onboardingChecked && !needsOnboarding) {
        return;
      }

      try {
        const comp = await fetchCompanyForUser(
          user.id,
          user.email,
          "id, name, job_role, salary_package, contact_info"
        );

        const contact = (comp?.contact_info as any) || {};
        const isComplete = Boolean(
          comp &&
          (contact.onboarding_completed === true || (comp.job_role && comp.salary_package))
        );

        if (!isComplete) {
          setNeedsOnboarding(true);
        } else {
          setNeedsOnboarding(false);
          checkedOnboardingKeyRef.current = checkKey;
        }
      } catch (err) {
        console.warn("Onboarding verification check:", err);
      } finally {
        setOnboardingChecked(true);
      }
    }

    if (!loading && user) {
      checkCompanyOnboarding();
    }
  }, [user?.id, role, loading, location.pathname, onboardingChecked, needsOnboarding]);

  if (loading || (role === "company" && !onboardingChecked)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (requiredRole && role !== requiredRole) {
    const dest = role === "admin" ? "/admin" : role === "company" ? "/company" : "/dashboard";
    return <Navigate to={dest} replace />;
  }

  if (role === "company" && needsOnboarding && location.pathname !== "/company/onboarding") {
    return <Navigate to="/company/onboarding" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}
