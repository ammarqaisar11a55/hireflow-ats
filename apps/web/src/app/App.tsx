import { QueryClientProvider } from '@tanstack/react-query';
import { Navigate, RouterProvider, createBrowserRouter, Link } from 'react-router-dom';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { ApplicationDetailPage } from '@/features/applications/ApplicationDetailPage';
import { AuditPage } from '@/features/audit/AuditPage';
import { AcceptInvitationPage, ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from '@/features/auth/AuthPages';
import { CandidateDetailPage } from '@/features/candidates/CandidateDetailPage';
import { CandidatesPage } from '@/features/candidates/CandidatesPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { LandingPage } from '@/features/landing/LandingPage';
import { InterviewDetailPage } from '@/features/interviews/InterviewDetailPage';
import { InterviewsPage } from '@/features/interviews/InterviewsPage';
import { JobDetailPage } from '@/features/jobs/JobDetailPage';
import { JobFormPage } from '@/features/jobs/JobFormPage';
import { JobsPage } from '@/features/jobs/JobsPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { OrganizationDetailPage, OrganizationsPage, PlatformAccountPage } from '@/features/platform/PlatformPages';
import { PipelinePage } from '@/features/pipeline/PipelinePage';
import { BrowseJobsPage } from '@/features/portal/BrowseJobsPage';
import { JobViewPage } from '@/features/portal/JobViewPage';
import { MyApplicationDetailPage, MyApplicationsPage, MyInterviewsPage } from '@/features/portal/MyApplicationsPage';
import { PortalHome } from '@/features/portal/PortalHome';
import { ProfilePage } from '@/features/portal/ProfilePage';
import { RequireAuth, homeFor, useBootstrapSession } from '@/features/session';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { TeamPage } from '@/features/team/TeamPage';
import { CandidateLayout } from '@/layouts/CandidateLayout';
import { PlatformLayout } from '@/layouts/PlatformLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { StaffLayout } from '@/layouts/StaffLayout';
import { useAuth } from '@/stores/auth';
import { queryClient } from './queryClient';

/** Signed-in people go to their home; everyone else sees the public landing page. */
function RootRedirect() {
  const { status, user } = useAuth();
  if (status === 'authenticated' && user) return <Navigate to={homeFor(user.role)} replace />;
  if (status === 'unknown') return <LandingPage />;
  return <LandingPage />;
}

function NotFound() {
  return (
    <AuthLayout title="Page not found" description="The link may be out of date, or the record belongs to another organization.">
      <Link to="/" className="btn btn--primary">Go to HireFlow</Link>
    </AuthLayout>
  );
}

const STAFF = ['HR_ADMIN', 'RECRUITER', 'HIRING_MANAGER'] as const;

export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/accept-invitation', element: <AcceptInvitationPage /> },
  {
    element: <RequireAuth roles={[...STAFF]}><StaffLayout /></RequireAuth>,
    children: [
      { path: '/dashboard', element: <DashboardPage /> },
      { path: '/pipeline', element: <PipelinePage /> },
      { path: '/jobs', element: <JobsPage /> },
      { path: '/jobs/new', element: <RequireAuth roles={['HR_ADMIN', 'RECRUITER']}><JobFormPage /></RequireAuth> },
      { path: '/jobs/:id', element: <JobDetailPage /> },
      { path: '/jobs/:id/edit', element: <RequireAuth roles={['HR_ADMIN', 'RECRUITER']}><JobFormPage /></RequireAuth> },
      { path: '/applications/:id', element: <ApplicationDetailPage /> },
      { path: '/candidates', element: <CandidatesPage /> },
      { path: '/candidates/:id', element: <CandidateDetailPage /> },
      { path: '/interviews', element: <InterviewsPage /> },
      { path: '/interviews/:id', element: <InterviewDetailPage /> },
      { path: '/analytics', element: <AnalyticsPage /> },
      { path: '/team', element: <RequireAuth roles={['HR_ADMIN', 'RECRUITER']}><TeamPage /></RequireAuth> },
      { path: '/audit', element: <RequireAuth roles={['HR_ADMIN']}><AuditPage /></RequireAuth> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/notifications', element: <NotificationsPage /> },
    ],
  },
  {
    element: <RequireAuth roles={['PLATFORM_ADMIN']}><PlatformLayout /></RequireAuth>,
    children: [
      { path: '/platform', element: <Navigate to="/platform/organizations" replace /> },
      { path: '/platform/organizations', element: <OrganizationsPage /> },
      { path: '/platform/organizations/:id', element: <OrganizationDetailPage /> },
      { path: '/platform/account', element: <PlatformAccountPage /> },
    ],
  },
  {
    element: <RequireAuth roles={['CANDIDATE']}><CandidateLayout /></RequireAuth>,
    children: [
      { path: '/my', element: <PortalHome /> },
      { path: '/my/jobs', element: <BrowseJobsPage /> },
      { path: '/my/jobs/:id', element: <JobViewPage /> },
      { path: '/my/applications', element: <MyApplicationsPage /> },
      { path: '/my/applications/:id', element: <MyApplicationDetailPage /> },
      { path: '/my/interviews', element: <MyInterviewsPage /> },
      { path: '/my/profile', element: <ProfilePage /> },
      { path: '/my/notifications', element: <NotificationsPage /> },
    ],
  },
  { path: '*', element: <NotFound /> },
]);

export function App() {
  useBootstrapSession();
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
