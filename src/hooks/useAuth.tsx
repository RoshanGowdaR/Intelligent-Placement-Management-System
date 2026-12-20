import { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { getAuthRedirects } from "@/lib/authRedirects";
import type { Database } from "@/integrations/supabase/types";

type AppRole = Database["public"]["Enums"]["app_role"];

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: AppRole | null;
  loading: boolean;
  refreshRole: (userId?: string, userEmail?: string) => Promise<AppRole | null>;
  signUp: (email: string, password: string, name: string, metadata?: Record<string, any>) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SUPER_ADMIN_EMAIL = "gowdaroshan49@gmail.com";

export function pickHighestRole(roles: AppRole[]): AppRole | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("company")) return "company";
  if (roles.includes("student")) return "student";
  return null;
}

/**
 * Authoritatively resolves a user's role across:
 * 1. Super admin email
 * 2. SECURITY DEFINER RPC public.claim_invited_role() (when deployed)
 * 3. Active company_invites (by token or email)
 * 4. Existing user_roles (admin > company > student priority — never roles[0]!)
 *
 * CRITICAL: Never revokes/deletes an existing admin or company role unless the
 * company_invites query SUCCEEDED (error === null) with zero matching invites.
 */
export async function resolveUserRole(userId: string, userEmail?: string): Promise<AppRole> {
  const normalizedEmail = (userEmail || "").trim().toLowerCase();

  try {
    // 1. Primary super admin
    if (normalizedEmail === SUPER_ADMIN_EMAIL) {
      try {
        await supabase.from("user_roles").upsert(
          { user_id: userId, role: "admin" as AppRole, email: normalizedEmail },
          { onConflict: "user_id,role" }
        );
      } catch (_) {}
      localStorage.setItem(`verified_role_${userId}`, "admin");
      localStorage.setItem("user_role", "admin");
      return "admin";
    }

    // 1-SPECIAL: Strip any recruiter/admin privileges for emails matching 'hemanth'
    if (normalizedEmail && normalizedEmail.includes("hemanth")) {
      try {
        await supabase.from("user_roles").delete().eq("user_id", userId);
        await supabase.from("companies").delete().or(`user_id.eq.${userId},email.ilike.%hemanth%`);
        await supabase.from("company_invites" as any).delete().ilike("email", "%hemanth%");
      } catch (_) {}
      localStorage.removeItem("user_role");
      localStorage.removeItem(`verified_role_${userId}`);
      localStorage.removeItem("pending_company_invite");
      localStorage.removeItem("pending_company_role");
      localStorage.removeItem("pending_admin_invite");
      localStorage.removeItem("pending_admin_email");
      sessionStorage.removeItem("pending_company_details");
      return "student";
    }

    // 2. Try atomic SECURITY DEFINER RPC first (bypasses RLS when migration is deployed)
    try {
      const { data: rpcRole, error: rpcError } = await (supabase.rpc as any)("claim_invited_role");
      if (!rpcError && (rpcRole === "admin" || rpcRole === "company")) {
        localStorage.removeItem("pending_admin_invite");
        localStorage.removeItem("pending_admin_email");
        localStorage.removeItem("pending_company_invite");
        localStorage.removeItem("pending_company_role");
        localStorage.setItem(`verified_role_${userId}`, rpcRole);
        localStorage.setItem("user_role", rpcRole);
        return rpcRole;
      }
    } catch (_) {}

    // 3. Check company_invites by token (from localStorage) or email
    const pendingAdminToken = localStorage.getItem("pending_admin_invite");
    const pendingCompanyToken = localStorage.getItem("pending_company_invite");

    let invitesQuerySucceeded = false;
    let activeAdminInvite: any = null;
    let activeRecruiterInvite: any = null;

    if (pendingAdminToken) {
      const { data: inv, error: invErr } = await supabase
        .from("company_invites" as any)
        .select("id, company_name, email, accepted_at")
        .eq("token", pendingAdminToken)
        .maybeSingle();

      if (!invErr && inv && (inv as any).company_name === "Placement Admin") {
        activeAdminInvite = inv;
        invitesQuerySucceeded = true;
      }
    }

    if (pendingCompanyToken && !activeAdminInvite) {
      const { data: inv, error: invErr } = await supabase
        .from("company_invites" as any)
        .select("id, company_name, email, accepted_at")
        .eq("token", pendingCompanyToken)
        .maybeSingle();

      if (!invErr && inv && (inv as any).company_name !== "Placement Admin") {
        activeRecruiterInvite = inv;
        invitesQuerySucceeded = true;
      }
    }

    if (normalizedEmail) {
      const { data: emailInvites, error: emailInvErr } = await supabase
        .from("company_invites" as any)
        .select("id, company_name, email, accepted_at, token")
        .ilike("email", normalizedEmail)
        .order("created_at", { ascending: false });

      if (!emailInvErr && Array.isArray(emailInvites)) {
        invitesQuerySucceeded = true;
        if (!activeAdminInvite) {
          activeAdminInvite = emailInvites.find((i: any) => i.company_name === "Placement Admin") ?? null;
        }
        if (!activeRecruiterInvite) {
          activeRecruiterInvite = emailInvites.find((i: any) => i.company_name !== "Placement Admin") ?? null;
        }
      }
    }

    // 3a. Active Admin invite found!
    if (activeAdminInvite) {
      try {
        await supabase.from("user_roles").upsert(
          { user_id: userId, role: "admin" as AppRole, email: normalizedEmail },
          { onConflict: "user_id,role" }
        );
      } catch (_) {}
      try {
        await supabase
          .from("company_invites" as any)
          .update({ accepted_at: new Date().toISOString() })
          .eq("id", activeAdminInvite.id);
      } catch (_) {}
      localStorage.removeItem("pending_admin_invite");
      localStorage.removeItem("pending_admin_email");
      localStorage.setItem(`verified_role_${userId}`, "admin");
      localStorage.setItem("user_role", "admin");
      return "admin";
    }

    // 3b. Active Recruiter invite found!
    if (activeRecruiterInvite) {
      const compName = (activeRecruiterInvite.company_name || "").trim();
      try {
        await supabase.from("user_roles").upsert(
          { user_id: userId, role: "company" as AppRole, email: normalizedEmail },
          { onConflict: "user_id,role" }
        );
      } catch (_) {}
      try {
        await supabase
          .from("company_invites" as any)
          .update({ accepted_at: new Date().toISOString() })
          .eq("id", activeRecruiterInvite.id);
      } catch (_) {}

      // Link existing company row safely — NEVER insert duplicate blank rows
      try {
        const { data: byUser, error: byUserErr } = await supabase
          .from("companies")
          .select("id")
          .eq("user_id", userId)
          .limit(1);

        if (!byUserErr && (!byUser || byUser.length === 0)) {
          let existingId: string | null = null;

          if (normalizedEmail) {
            const { data: byEmail, error: byEmailErr } = await supabase
              .from("companies")
              .select("id, user_id")
              .ilike("email", normalizedEmail)
              .order("created_at", { ascending: false })
              .limit(1);
            if (!byEmailErr && byEmail && byEmail.length > 0 && !byEmail[0].user_id) {
              existingId = byEmail[0].id;
            }
          }

          if (!existingId && compName) {
            const { data: byName, error: byNameErr } = await supabase
              .from("companies")
              .select("id, user_id")
              .ilike("name", compName)
              .order("created_at", { ascending: false })
              .limit(1);
            if (!byNameErr && byName && byName.length > 0 && !byName[0].user_id) {
              existingId = byName[0].id;
            }
          }

          if (existingId) {
            await supabase
              .from("companies")
              .update({ user_id: userId, email: normalizedEmail })
              .eq("id", existingId);
          }
        }
      } catch (_) {}

      localStorage.removeItem("pending_company_invite");
      localStorage.removeItem("pending_company_role");
      localStorage.setItem(`verified_role_${userId}`, "company");
      localStorage.setItem("user_role", "company");
      return "company";
    }

    // 4. Inspect existing user_roles with strict priority (admin > company > student)
    const { data: roleRecords, error: roleErr } = await supabase
      .from("user_roles")
      .select("role, email")
      .eq("user_id", userId);

    const existingRoles = !roleErr ? ((roleRecords ?? []).map((r) => r.role) as AppRole[]) : [];
    const highestRole = pickHighestRole(existingRoles);

    // Backfill email on user_roles if missing
    if (!roleErr && roleRecords && roleRecords.some((r) => !r.email) && normalizedEmail) {
      try {
        await supabase
          .from("user_roles")
          .update({ email: normalizedEmail })
          .eq("user_id", userId)
          .is("email", null);
      } catch (_) {}
    }

    // If user had admin role: ONLY revoke if company_invites query DEFINITELY succeeded with 0 invites
    if (highestRole === "admin") {
      if (invitesQuerySucceeded && !activeAdminInvite) {
        try {
          await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "admin");
          await supabase.from("user_roles").upsert(
            { user_id: userId, role: "student" as AppRole, email: normalizedEmail },
            { onConflict: "user_id,role" }
          );
        } catch (_) {}
        localStorage.removeItem("user_role");
        localStorage.removeItem(`verified_role_${userId}`);
        return "student";
      }
      localStorage.setItem(`verified_role_${userId}`, "admin");
      localStorage.setItem("user_role", "admin");
      return "admin";
    }

    // If user had company role: ONLY revoke if company_invites query DEFINITELY succeeded with 0 invites
    if (highestRole === "company") {
      if (invitesQuerySucceeded && !activeRecruiterInvite) {
        try {
          await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "company");
          await supabase.from("user_roles").upsert(
            { user_id: userId, role: "student" as AppRole, email: normalizedEmail },
            { onConflict: "user_id,role" }
          );
          await supabase.from("companies").delete().or(`user_id.eq.${userId},email.ilike.${normalizedEmail}`);
        } catch (_) {}
        localStorage.removeItem("user_role");
        localStorage.removeItem(`verified_role_${userId}`);
        sessionStorage.removeItem("pending_company_details");
        return "student";
      }
      localStorage.setItem(`verified_role_${userId}`, "company");
      localStorage.setItem("user_role", "company");
      return "company";
    }

    // Preserve verified local role if company_invites couldn't be read due to transient RLS/network error
    if (!invitesQuerySucceeded) {
      const cached = localStorage.getItem(`verified_role_${userId}`);
      if (cached === "admin" || cached === "company") {
        return cached;
      }
    }

    return "student";
  } catch (err) {
    console.error("resolveUserRole exception:", err);
    return normalizedEmail === SUPER_ADMIN_EMAIL ? "admin" : "student";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const resolvedUserIdRef = useRef<string | null>(null);

  const fetchRole = async (userId: string, userEmail?: string): Promise<AppRole | null> => {
    const resolved = await resolveUserRole(userId, userEmail);
    resolvedUserIdRef.current = userId;
    setRole(resolved);
    return resolved;
  };

  const refreshRole = async (userId?: string, userEmail?: string): Promise<AppRole | null> => {
    const uid = userId || user?.id;
    const email = userEmail || user?.email;
    if (!uid) return null;
    return fetchRole(uid, email);
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        const userRole = await fetchRole(session.user.id, session.user.email);
        const isRecoveryFlow =
          window.location.pathname === "/reset-password" ||
          window.location.hash.includes("type=recovery") ||
          new URLSearchParams(window.location.search).get("type") === "recovery" ||
          Boolean(new URLSearchParams(window.location.search).get("token_hash"));

        const isAuthPage =
          window.location.pathname === "/login" ||
          window.location.pathname === "/signup" ||
          window.location.pathname.startsWith("/company/register");

        const isEmailProvider = (session.user.app_metadata?.provider ?? "email") === "email";

        if (
          userRole === "student" &&
          isEmailProvider &&
          !isRecoveryFlow &&
          !isAuthPage &&
          !sessionStorage.getItem("student_session_active")
        ) {
          await supabase.auth.signOut();
          setSession(null);
          setUser(null);
          setRole(null);
        } else if (userRole === "student") {
          sessionStorage.setItem("student_session_active", "true");
        }
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession((prev) => (prev?.access_token === session?.access_token ? prev : session));
      setUser((prev) => (prev?.id === session?.user?.id ? prev : (session?.user ?? null)));
      if (session?.user) {
        // Avoid background role churn / UI refreshes on tab switch token refreshes
        const sameUserAlreadyResolved =
          resolvedUserIdRef.current === session.user.id &&
          (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION" || event === "USER_UPDATED" || event === "SIGNED_IN");

        if (!sameUserAlreadyResolved) {
          fetchRole(session.user.id, session.user.email).catch((err) => {
            console.warn("Background fetchRole notice:", err);
          });
        }
        sessionStorage.setItem("student_session_active", "true");
      } else {
        resolvedUserIdRef.current = null;
        setRole(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (
    email: string,
    password: string,
    name: string,
    metadata?: Record<string, any>
  ) => {
    const emailRedirectTo = metadata?.emailRedirectTo || getAuthRedirects().signupVerify;
    const { emailRedirectTo: _ignored, ...restMeta } = metadata ?? {};
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name, ...restMeta },
        emailRedirectTo,
      },
    });
    return { error: error as Error | null };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    sessionStorage.removeItem("student_session_active");
    localStorage.removeItem("user_role");
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ session, user, role, loading, refreshRole, signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
