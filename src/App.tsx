import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { DashboardLayout } from "@/components/DashboardLayout";
import { ThemeProvider } from "@/components/ThemeProvider";

import Index from "./pages/Index";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";

import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminCompanies from "./pages/admin/AdminCompanies";
import AdminTests from "./pages/admin/AdminTests";
import AdminStudents from "./pages/admin/AdminStudents";
import AdminAnalytics from "./pages/admin/AdminAnalytics";
import AdminReports from "./pages/admin/AdminReports";
import AdminLeaderboard from "./pages/admin/AdminLeaderboard";
import AdminSettings from "./pages/admin/AdminSettings";
import AdminNotifications from "./pages/admin/AdminNotifications";

import StudentDashboard from "./pages/student/StudentDashboard";
import StudentTests from "./pages/student/StudentTests";
import StudentResults from "./pages/student/StudentResults";
import StudentSchedule from "./pages/student/StudentSchedule";
import StudentProfile from "./pages/student/StudentProfile";
import StudentCompanies from "./pages/student/StudentCompanies";
import StudentMeetings from "./pages/student/StudentMeetings";
import StudentScoreCard from "./pages/student/StudentScoreCard";
import StudentNotifications from "./pages/student/StudentNotifications";
import CompanyDetail from "./pages/student/CompanyDetail";

import CompanyRegister from "./pages/company/CompanyRegister";
import CompanyDashboard from "./pages/company/CompanyDashboard";
import CompanyDriveRounds from "./pages/company/CompanyDriveRounds";
import CompanyTests from "./pages/company/CompanyTests";
import CompanyCandidates from "./pages/company/CompanyCandidates";
import CompanyReports from "./pages/company/CompanyReports";
import CompanyOnboarding from "./pages/company/CompanyOnboarding";
import CompanyProfile from "./pages/company/CompanyProfile";
import CompanyNotifications from "./pages/company/CompanyNotifications";
import PlacementAIChat from "./pages/ai/PlacementAIChat";
import Announcements from "./pages/Announcements";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 60 * 1000,
    },
  },
});

function AuthRedirect() {
  const { user, role, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={role === "admin" ? "/admin" : role === "company" ? "/company" : "/dashboard"} replace />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />

              {/* Company Registration Forum (Open / Invites) */}
              <Route path="/company/register" element={<CompanyRegister />} />

              {/* Admin routes (persistent layout — never remounts sidebar/header on navigation) */}
              <Route element={<ProtectedRoute requiredRole="admin"><DashboardLayout /></ProtectedRoute>}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/ai" element={<PlacementAIChat forcedRole="admin" />} />
                <Route path="/admin/companies" element={<AdminCompanies />} />
                <Route path="/admin/tests" element={<AdminTests />} />
                <Route path="/admin/students" element={<AdminStudents />} />
                <Route path="/admin/analytics" element={<AdminAnalytics />} />
                <Route path="/admin/reports" element={<AdminReports />} />
                <Route path="/admin/leaderboard" element={<AdminLeaderboard />} />
                <Route path="/admin/announcements" element={<Announcements mode="admin" />} />
                <Route path="/admin/notifications" element={<AdminNotifications />} />
                <Route path="/admin/settings" element={<AdminSettings />} />
              </Route>

              {/* Company Recruiter routes */}
              <Route path="/company/onboarding" element={<ProtectedRoute requiredRole="company"><CompanyOnboarding /></ProtectedRoute>} />
              <Route element={<ProtectedRoute requiredRole="company"><DashboardLayout /></ProtectedRoute>}>
                <Route path="/company" element={<CompanyDashboard />} />
                <Route path="/company/ai" element={<PlacementAIChat forcedRole="company" />} />
                <Route path="/company/dashboard" element={<CompanyDashboard />} />
                <Route path="/company/profile" element={<CompanyProfile />} />
                <Route path="/company/rounds" element={<CompanyDriveRounds />} />
                <Route path="/company/tests" element={<CompanyTests />} />
                <Route path="/company/candidates" element={<CompanyCandidates />} />
                <Route path="/company/reports" element={<CompanyReports />} />
                <Route path="/company/notifications" element={<CompanyNotifications />} />
              </Route>

              {/* Student routes */}
              <Route element={<ProtectedRoute requiredRole="student"><DashboardLayout /></ProtectedRoute>}>
                <Route path="/dashboard" element={<StudentDashboard />} />
                <Route path="/dashboard/ai" element={<PlacementAIChat forcedRole="student" />} />
                <Route path="/dashboard/tests" element={<StudentTests />} />
                <Route path="/dashboard/results" element={<StudentResults />} />
                <Route path="/dashboard/schedule" element={<StudentSchedule />} />
                <Route path="/dashboard/meetings" element={<StudentMeetings />} />
                <Route path="/dashboard/scorecard" element={<StudentScoreCard />} />
                <Route path="/dashboard/announcements" element={<Announcements mode="student" />} />
                <Route path="/dashboard/notifications" element={<StudentNotifications />} />
                <Route path="/dashboard/profile" element={<StudentProfile />} />
                <Route path="/dashboard/companies" element={<StudentCompanies />} />
                <Route path="/dashboard/companies/:id" element={<CompanyDetail />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
