import React, { Suspense, lazy, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAdminStore } from "../stores/useAdminStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { AdminLayout } from "../layouts/AdminLayout";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { hydrateChattyTheme } from "../utils/themeSync";

const AdminLoginPage = lazy(() =>
  import("../pages/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage })),
);
const AdminAcceptInvitePage = lazy(() =>
  import("../pages/AdminAcceptInvitePage").then((m) => ({
    default: m.AdminAcceptInvitePage,
  })),
);
const AdminAccessDeniedPage = lazy(() =>
  import("../pages/AdminAccessDeniedPage").then((m) => ({
    default: m.AdminAccessDeniedPage,
  })),
);
const AdminDashboardPage = lazy(() =>
  import("../pages/AdminDashboardPage").then((m) => ({
    default: m.AdminDashboardPage,
  })),
);
const AdminSupportPage = lazy(() =>
  import("../pages/AdminSupportPage").then((m) => ({
    default: m.AdminSupportPage,
  })),
);
const AdminAdminsPage = lazy(() =>
  import("../pages/AdminAdminsPage").then((m) => ({ default: m.AdminAdminsPage })),
);
const AdminDetailPage = lazy(() =>
  import("../pages/AdminDetailPage").then((m) => ({ default: m.AdminDetailPage })),
);
const AdminUsersPage = lazy(() =>
  import("../pages/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage })),
);
const AdminUserDetailPage = lazy(() =>
  import("../pages/AdminUserDetailPage").then((m) => ({
    default: m.AdminUserDetailPage,
  })),
);
const AdminSessionsPage = lazy(() =>
  import("../pages/AdminSessionsPage").then((m) => ({
    default: m.AdminSessionsPage,
  })),
);
const AdminGroupsPage = lazy(() =>
  import("../pages/AdminGroupsPage").then((m) => ({ default: m.AdminGroupsPage })),
);
const AdminModerationPage = lazy(() =>
  import("../pages/AdminModerationPage").then((m) => ({
    default: m.AdminModerationPage,
  })),
);
const AdminReportDetailPage = lazy(() =>
  import("../pages/AdminReportDetailPage").then((m) => ({
    default: m.AdminReportDetailPage,
  })),
);
const AdminCallsPage = lazy(() =>
  import("../pages/AdminCallsPage").then((m) => ({ default: m.AdminCallsPage })),
);
const AdminAiPage = lazy(() =>
  import("../pages/AdminAiPage").then((m) => ({ default: m.AdminAiPage })),
);
const AdminAnalyticsPage = lazy(() =>
  import("../pages/AdminAnalyticsPage").then((m) => ({
    default: m.AdminAnalyticsPage,
  })),
);
const AdminStoriesPage = lazy(() =>
  import("../pages/AdminStoriesPage").then((m) => ({
    default: m.AdminStoriesPage,
  })),
);
const AdminNotificationsPage = lazy(() =>
  import("../pages/AdminNotificationsPage").then((m) => ({
    default: m.AdminNotificationsPage,
  })),
);
const AdminGiftsPage = lazy(() =>
  import("../pages/AdminGiftsPage").then((m) => ({ default: m.AdminGiftsPage })),
);
const AdminBadgesPage = lazy(() =>
  import("../pages/AdminBadgesPage").then((m) => ({ default: m.AdminBadgesPage })),
);
const AdminStickersPage = lazy(() =>
  import("../pages/AdminStickersPage").then((m) => ({
    default: m.AdminStickersPage,
  })),
);
const AdminAuditLogsPage = lazy(() =>
  import("../pages/AdminAuditLogsPage").then((m) => ({
    default: m.AdminAuditLogsPage,
  })),
);
const AdminSecurityPage = lazy(() =>
  import("../pages/AdminSecurityPage").then((m) => ({
    default: m.AdminSecurityPage,
  })),
);
const AdminSystemHealthPage = lazy(() =>
  import("../pages/AdminSystemHealthPage").then((m) => ({
    default: m.AdminSystemHealthPage,
  })),
);
const AdminRolesPage = lazy(() =>
  import("../pages/AdminRolesPage").then((m) => ({ default: m.AdminRolesPage })),
);
const AdminSettingsPage = lazy(() =>
  import("../pages/AdminSettingsPage").then((m) => ({
    default: m.AdminSettingsPage,
  })),
);
const AdminLandingPage = lazy(() => import("../pages/AdminLandingPage").then((m) => ({ default: m.AdminLandingPage })));

const ProtectedAdminShell: React.FC<{
  permission?: string | string[];
  requireAll?: boolean;
  children: React.ReactNode;
}> = ({ permission, requireAll = false, children }) => {
  const adminUser = useAdminStore((s) => s.adminUser);
  const isCheckingAuth = useAdminStore((s) => s.isCheckingAuth);
  const { hasPermission } = useAdminPermission();

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-base-200/45 p-6 max-w-[1440px] mx-auto">
        <AdminLoadingSkeleton cards={4} rows={6} />
      </div>
    );
  }

  if (!adminUser) {
    return <Navigate to="/admin/login" replace />;
  }

  const permitted = !permission
    ? true
    : requireAll && Array.isArray(permission)
      ? permission.every((p) => hasPermission(p))
      : hasPermission(permission);

  if (!permitted) {
    return (
      <AdminLayout>
        <AdminErrorState message="Access Denied: You do not hold the required administrative permission for this section." />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <Suspense fallback={<AdminLoadingSkeleton cards={4} rows={5} />}>
        {children}
      </Suspense>
    </AdminLayout>
  );
};

export const AdminRoutes: React.FC = () => {
  const checkAdminAuth = useAdminStore((s) => s.checkAdminAuth);

  useEffect(() => {
    hydrateChattyTheme();
    checkAdminAuth();
    const handleExpired = () => {
      useAdminStore.setState({ adminUser: null, isCheckingAuth: false });
    };
    window.addEventListener("chatty:admin-auth-expired", handleExpired);
    return () => {
      window.removeEventListener("chatty:admin-auth-expired", handleExpired);
    };
  }, [checkAdminAuth]);

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-base-200/45 p-6 max-w-4xl mx-auto">
          <AdminLoadingSkeleton cards={2} rows={4} />
        </div>
      }
    >
      <Routes>
        <Route path="login" element={<AdminLoginPage />} />
        <Route path="accept-invite" element={<AdminAcceptInvitePage />} />
        <Route path="access-denied" element={<AdminAccessDeniedPage />} />

        <Route
          path="dashboard"
          element={
            <ProtectedAdminShell permission="dashboard.read">
              <AdminDashboardPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="support"
          element={
            <ProtectedAdminShell permission={["users.read", "reports.read"]} requireAll>
              <AdminSupportPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="admins"
          element={
            <ProtectedAdminShell permission="admins.read">
              <AdminAdminsPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="admins/:adminId"
          element={
            <ProtectedAdminShell permission="admins.read">
              <AdminDetailPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="users"
          element={
            <ProtectedAdminShell permission="users.read">
              <AdminUsersPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="users/:userId"
          element={
            <ProtectedAdminShell permission="users.read">
              <AdminUserDetailPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="sessions"
          element={
            <ProtectedAdminShell permission="sessions.read">
              <AdminSessionsPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="groups"
          element={
            <ProtectedAdminShell permission="groups.read">
              <AdminGroupsPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="moderation"
          element={
            <ProtectedAdminShell permission="reports.read">
              <AdminModerationPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="moderation/:reportId"
          element={
            <ProtectedAdminShell permission="reports.read">
              <AdminReportDetailPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="calls"
          element={
            <ProtectedAdminShell permission="calls.read">
              <AdminCallsPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="ai"
          element={
            <ProtectedAdminShell permission={["ai.analytics.read", "ai.quotas.read"]}>
              <AdminAiPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="analytics"
          element={
            <ProtectedAdminShell permission="analytics.read">
              <AdminAnalyticsPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="stories"
          element={
            <ProtectedAdminShell permission="stories.read">
              <AdminStoriesPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="notifications"
          element={
            <ProtectedAdminShell permission="notifications.read">
              <AdminNotificationsPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="gifts"
          element={
            <ProtectedAdminShell permission="gifts.manage">
              <AdminGiftsPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="badges"
          element={
            <ProtectedAdminShell permission="badges.manage">
              <AdminBadgesPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="stickers"
          element={
            <ProtectedAdminShell permission="stickers.manage">
              <AdminStickersPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="audit-logs"
          element={
            <ProtectedAdminShell permission="audit.read">
              <AdminAuditLogsPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="security"
          element={
            <ProtectedAdminShell permission={["security.read", "security.manage"]}>
              <AdminSecurityPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="system-health"
          element={
            <ProtectedAdminShell permission="system.health.read">
              <AdminSystemHealthPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="roles"
          element={
            <ProtectedAdminShell permission={["admins.read", "admins.roles.assign"]}>
              <AdminRolesPage />
            </ProtectedAdminShell>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedAdminShell permission={["settings.read", "settings.update"]}>
              <AdminSettingsPage />
            </ProtectedAdminShell>
          }
        />
        <Route path="landing" element={<ProtectedAdminShell permission="landing.content.read"><AdminLandingPage /></ProtectedAdminShell>} />

        <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
};

export default AdminRoutes;
