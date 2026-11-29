import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  UserCheck,
  Radio,
  MessageSquare,
  UsersRound,
  PhoneCall,
  Bot,
  ShieldAlert,
  KeyRound,
  RefreshCw,
  Clock,
  Lock,
  ShieldCheck,
  BarChart3,
  LifeBuoy,
  Activity,
} from "lucide-react";
import { useAdminStore } from "../stores/useAdminStore";
import { usePlatformConfigStore } from "../../store/usePlatformConfigStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminAccessOverviewPanel } from "../components/AdminAccessOverviewPanel";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminChart } from "../components/AdminChart";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { formatDateTime, formatRelativeTime } from "../utils/formatters";

export const AdminDashboardPage: React.FC = () => {
  const adminUser = useAdminStore((s) => s.adminUser);
  const dashboard = useAdminStore((s) => s.dashboard);
  const loading = useAdminStore((s) => s.dashboardLoading);
  const error = useAdminStore((s) => s.dashboardError);
  const fetchDashboard = useAdminStore((s) => s.fetchDashboard);
  const realtimeEvents = useAdminStore((s) => s.realtimeEvents);
  const platformConfig = usePlatformConfigStore((s) => s.config);
  const { hasPermission, adminRoles, permissions, isSuperAdmin } =
    useAdminPermission();

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading && !dashboard) {
    return <AdminLoadingSkeleton cards={8} rows={6} />;
  }

  if (error && !dashboard) {
    return <AdminErrorState message={error} onRetry={fetchDashboard} />;
  }

  if (!dashboard) return null;

  const { kpis, charts, recentAuditLogs, recentReports, recentSecurityEvents } =
    dashboard;

  const canUsers = hasPermission(["users.read", "analytics.read"]);
  const canUsersStrict = hasPermission("users.read");
  const canAnalytics = hasPermission("analytics.read");
  const canReports = hasPermission("reports.read");
  const canGroups = hasPermission(["groups.read", "analytics.read"]);
  const canCalls = hasPermission(["calls.read", "analytics.read"]);
  const canSessions = hasPermission("sessions.read");
  const canAi = hasPermission(["ai.analytics.read", "ai.quotas.read", "analytics.read"]);
  const canAudit = hasPermission("audit.read");
  const canSecurity = hasPermission(["security.read", "security.manage"]);
  const canAdmins = hasPermission("admins.read");

  const quickActions = [
    canUsersStrict && { to: "/admin/users", label: "User Directory", icon: <Users className="size-3.5" /> },
    canReports && { to: "/admin/moderation", label: "Moderation Queue", icon: <ShieldAlert className="size-3.5" /> },
    canUsersStrict && canReports && { to: "/admin/support", label: "Support Desk", icon: <LifeBuoy className="size-3.5" /> },
    canAnalytics && { to: "/admin/analytics", label: "Analytics", icon: <BarChart3 className="size-3.5" /> },
    canAi && { to: "/admin/ai", label: "AI Operations", icon: <Bot className="size-3.5" /> },
    canSecurity && { to: "/admin/security", label: "Security Ops", icon: <Lock className="size-3.5" /> },
    canAdmins && { to: "/admin/admins", label: "Admin Governance", icon: <ShieldCheck className="size-3.5" /> },
  ].filter(Boolean) as Array<{ to: string; label: string; icon: React.ReactNode }>;

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`Welcome back, ${adminUser?.fullName?.split(" ")[0] || "Admin"}`}
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-sm badge-ghost font-medium tabular-nums">
              {todayLabel}
            </span>
            <Link
              to="/admin/settings"
              className={`badge badge-sm font-semibold ${
                platformConfig.maintenanceMode
                  ? "badge-warning"
                  : "badge-success badge-outline"
              }`}
              title={
                platformConfig.updatedAt
                  ? `Updated ${formatDateTime(platformConfig.updatedAt)}`
                  : "Global Availability Status"
              }
            >
              Maintenance Mode:{" "}
              {platformConfig.maintenanceMode ? "ACTIVE" : "INACTIVE"}
            </Link>
          </div>
        }
        description={`Permission-scoped operational telemetry synced from MongoDB and Socket.IO • Updated ${formatRelativeTime(
          dashboard.generatedAt,
        )}`}
        actions={
          <button
            type="button"
            onClick={fetchDashboard}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Metrics
          </button>
        }
      />

      {/* Enterprise RBAC Access & Permissions Panel */}
      <AdminAccessOverviewPanel
        adminId={adminUser?.id}
        adminStatus={adminUser?.status}
        adminRoles={adminRoles}
        permissions={permissions}
        isSuperAdmin={isSuperAdmin}
        canInspectGovernance={canAdmins}
        quickActions={quickActions}
      />

      {/* Role-Scoped Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {canUsers && kpis.totalUsers !== null && (
          <AdminStatCard
            title="Total Users"
            value={kpis.totalUsers}
            subtitle={`+${kpis.newRegistrations24h ?? 0} in 24h • +${kpis.newRegistrations7d ?? 0} in 7d`}
            icon={<Users className="size-5" />}
            accent="primary"
            to={canUsersStrict ? "/admin/users" : undefined}
          />
        )}
        {canUsers && kpis.onlineUsers !== null && (
          <AdminStatCard
            title="Online Right Now"
            value={kpis.onlineUsers}
            subtitle={`DAU: ${kpis.dau ?? 0} • MAU: ${kpis.mau ?? 0}`}
            icon={<Radio className="size-5" />}
            accent="success"
            to={canAnalytics ? "/admin/analytics" : undefined}
          />
        )}
        {canUsers && kpis.activeUsers !== null && (
          <AdminStatCard
            title="Account Health"
            value={kpis.activeUsers}
            subtitle={`${kpis.suspendedUsers ?? 0} suspended • ${kpis.bannedUsers ?? 0} banned`}
            icon={<UserCheck className="size-5" />}
            accent="info"
            to={canUsersStrict ? "/admin/users" : undefined}
          />
        )}
        {canReports && kpis.pendingReports !== null && (
          <AdminStatCard
            title="Pending Reports"
            value={kpis.pendingReports}
            subtitle={`${kpis.pendingAiReports ?? 0} AI moderation flags`}
            icon={<ShieldAlert className="size-5" />}
            accent={(kpis.pendingReports ?? 0) > 0 ? "warning" : "primary"}
            to="/admin/moderation"
          />
        )}
        {canAnalytics && kpis.totalMessages !== null && (
          <AdminStatCard
            title="Messages Volume"
            value={kpis.totalMessages}
            subtitle={`${kpis.messages24h ?? 0} in 24h • ${kpis.e2eeAdoptionRate ?? 0}% E2EE`}
            icon={<MessageSquare className="size-5" />}
            accent="secondary"
            to="/admin/analytics"
          />
        )}
        {canGroups && kpis.totalGroups !== null && (
          <AdminStatCard
            title="Groups"
            value={kpis.totalGroups}
            subtitle={`${kpis.activeGroups ?? 0} active • ${kpis.suspendedGroups ?? 0} suspended`}
            icon={<UsersRound className="size-5" />}
            accent="primary"
            to={hasPermission("groups.read") ? "/admin/groups" : undefined}
          />
        )}
        {canCalls && kpis.activeCalls !== null && (
          <AdminStatCard
            title="Calls (24h / Live)"
            value={`${kpis.calls24h ?? 0} / ${kpis.activeCalls}`}
            subtitle={`${kpis.activeDirectCalls ?? 0} live 1:1 • ${kpis.activeGroupCalls ?? 0} live group`}
            icon={<PhoneCall className="size-5" />}
            accent="info"
            to={hasPermission("calls.read") ? "/admin/calls" : undefined}
          />
        )}
        {canSessions && kpis.activeSessions !== null && (
          <AdminStatCard
            title="Active Sessions"
            value={kpis.activeSessions}
            subtitle={
              kpis.activeStories !== null
                ? `${kpis.activeStories} active 24h stories`
                : "Valid non-revoked sessions"
            }
            icon={<KeyRound className="size-5" />}
            accent="primary"
            to="/admin/sessions"
          />
        )}
      </div>

      {/* Honest Telemetry & Untracked Transparency Cards */}
      {(canAi || canCalls || canAnalytics) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {canAi && kpis.aiRequestsMonth !== null && (
            <AdminStatCard
              title="AI Requests (Month)"
              value={kpis.aiRequestsMonth}
              subtitle={`${kpis.aiActiveUsersMonth ?? 0} active users • Gemini ${
                kpis.aiGeminiConfigured ? "Configured" : "Not Set"
              }`}
              icon={<Bot className="size-5" />}
              accent="secondary"
              to={hasPermission(["ai.analytics.read", "ai.quotas.read"]) ? "/admin/ai" : undefined}
            />
          )}
          {canAi && (
            <AdminStatCard
              title="AI Token Cost"
              value={kpis.aiEstimatedCostUsd}
              unavailableReason="AIUsage counts requests; token billing not logged"
              icon={<Bot className="size-5" />}
              accent="info"
            />
          )}
          {canCalls && (
            <AdminStatCard
              title="WebRTC Packet Loss"
              value={kpis.webRtcPacketLossPercent}
              unavailableReason="Peer-to-peer RTP stats are not persisted server-side"
              icon={<Activity className="size-5" />}
              accent="warning"
            />
          )}
          {canAnalytics && (
            <AdminStatCard
              title="Communities"
              value={kpis.communitiesCount}
              unavailableReason="No backend Communities model/module exists yet"
              icon={<Lock className="size-5" />}
              accent="primary"
            />
          )}
        </div>
      )}

      {/* Scoped 7-day charts */}
      {(canUsers || canAnalytics) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {canUsers && (
            <AdminChart
              title="7-Day User Registrations"
              subtitle="Daily new accounts recorded in MongoDB"
              primaryLabel="New Users"
              data={charts.dailyActivity7d.map((d) => ({
                label: d.date,
                value: d.newUsers,
              }))}
            />
          )}
          {canAnalytics && (
            <AdminChart
              title="7-Day Messaging Volume"
              subtitle="Direct vs Group encrypted & standard message counts"
              primaryLabel="Direct Messages"
              secondaryLabel="Group Messages"
              data={charts.dailyActivity7d.map((d) => ({
                label: d.date,
                value: d.directMessages,
                secondaryValue: d.groupMessages,
              }))}
            />
          )}
        </div>
      )}

      {/* Scoped Recent Activity Feeds */}
      {(canReports || canAudit || canSecurity) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {canReports && (
            <div className="admin-surface p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-base-300/60">
                <h3 className="text-sm font-bold text-base-content">Recent Reports</h3>
                <Link to="/admin/moderation" className="text-xs font-medium text-primary hover:underline">
                  View all
                </Link>
              </div>
              {recentReports.length === 0 ? (
                <p className="text-xs text-base-content/55 py-8 text-center">
                  No moderation reports recorded.
                </p>
              ) : (
                <div className="divide-y divide-base-300/60">
                  {recentReports.map((r) => (
                    <Link
                      key={r._id}
                      to={`/admin/moderation/${r._id}`}
                      className="py-2.5 flex items-center justify-between gap-2 hover:bg-base-200/45 rounded-xl px-2 -mx-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">
                          {r.reportedUserId?.fullName || "User"} •{" "}
                          <span className="capitalize">{r.reason.replace(/_/g, " ")}</span>
                        </p>
                        <p className="text-[11px] text-base-content/55 truncate">
                          {formatRelativeTime(r.createdAt)}
                        </p>
                      </div>
                      <AdminStatusBadge status={r.status} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {canAudit && (
            <div className="admin-surface p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-base-300/60">
                <h3 className="text-sm font-bold text-base-content">Recent Admin Actions</h3>
                <Link to="/admin/audit-logs" className="text-xs font-medium text-primary hover:underline">
                  View all
                </Link>
              </div>
              {recentAuditLogs.length === 0 ? (
                <p className="text-xs text-base-content/55 py-8 text-center">
                  No admin audit entries yet.
                </p>
              ) : (
                <div className="divide-y divide-base-300/60">
                  {recentAuditLogs.map((log) => (
                    <div key={log._id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate font-mono text-base-content">
                          {log.action}
                        </p>
                        <p className="text-[11px] text-base-content/55 truncate">
                          {log.actorEmail || "Admin"} • {formatRelativeTime(log.createdAt)}
                        </p>
                      </div>
                      <AdminStatusBadge status={log.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {canSecurity && (
            <div className="admin-surface p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-base-300/60">
                <h3 className="text-sm font-bold text-base-content">Security & Live Feed</h3>
                <Link to="/admin/security" className="text-xs font-medium text-primary hover:underline">
                  Security Ops
                </Link>
              </div>
              {recentSecurityEvents.length === 0 && realtimeEvents.length === 0 ? (
                <p className="text-xs text-base-content/55 py-8 text-center">
                  No security alerts detected.
                </p>
              ) : (
                <div className="divide-y divide-base-300/60">
                  {realtimeEvents.slice(0, 3).map((evt) => (
                    <div key={evt.id} className="py-2 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-primary mr-1">LIVE</span>
                        <span className="truncate font-mono">{evt.event}</span>
                        <span className="block text-[10px] text-base-content/50">
                          {formatDateTime(evt.receivedAt)}
                        </span>
                      </div>
                      <Clock className="size-3.5 text-primary shrink-0" />
                    </div>
                  ))}
                  {recentSecurityEvents.map((ev) => (
                    <div key={ev._id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate capitalize">
                          {ev.type.replace(/_/g, " ")}
                        </p>
                        <p className="text-[11px] text-base-content/55 truncate">
                          {ev.email || ev.ip || "Unknown"} • {formatRelativeTime(ev.createdAt)}
                        </p>
                      </div>
                      <AdminStatusBadge status={ev.severity} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
