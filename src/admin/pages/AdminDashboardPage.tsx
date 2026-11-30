import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bot,
  Clock,
  Cpu,
  Database,
  KeyRound,
  LifeBuoy,
  Lock,
  MessageSquare,
  PhoneCall,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  UsersRound,
  Wifi,
} from "lucide-react";
import { useAdminStore } from "../stores/useAdminStore";
import { usePlatformConfigStore } from "../../store/usePlatformConfigStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminAccessOverviewPanel } from "../components/AdminAccessOverviewPanel";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import {
  AnalyticsAreaChart,
  AnalyticsDonutChart,
  AnalyticsLineChart,
} from "../components/analytics/AnalyticsCharts";
import {
  formatDateTime,
  formatDurationSec,
  formatRelativeTime,
} from "../utils/formatters";

export const AdminDashboardPage: React.FC = () => {
  const adminUser = useAdminStore((s) => s.adminUser);
  const dashboard = useAdminStore((s) => s.dashboard);
  const loading = useAdminStore((s) => s.dashboardLoading);
  const error = useAdminStore((s) => s.dashboardError);
  const fetchDashboard = useAdminStore((s) => s.fetchDashboard);
  const realtimeEvents = useAdminStore((s) => s.realtimeEvents);
  const socketConnected = useAdminStore((s) => s.socketConnected);
  const latestHealthHeartbeat = useAdminStore((s) => s.latestHealthHeartbeat);
  const platformConfig = usePlatformConfigStore((s) => s.config);
  const { hasPermission, adminRoles, permissions, isSuperAdmin } =
    useAdminPermission();
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const onDashboardEvent = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        fetchDashboard();
      }, 2500);
    };
    window.addEventListener("chatty:admin-dashboard-updated", onDashboardEvent);
    return () => {
      window.removeEventListener("chatty:admin-dashboard-updated", onDashboardEvent);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [fetchDashboard]);

  if (loading && !dashboard) {
    return <AdminLoadingSkeleton cards={8} rows={6} />;
  }

  if (error && !dashboard) {
    return <AdminErrorState message={error} onRetry={fetchDashboard} />;
  }

  if (!dashboard) return null;

  const {
    kpis,
    charts,
    platformHealth,
    recentAuditLogs,
    recentReports,
    recentSecurityEvents,
    dataAvailability,
  } = dashboard;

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
  const canHealth = hasPermission("system.health.read");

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

  const liveOnlineCount =
    typeof latestHealthHeartbeat?.onlineUsersCount === "number"
      ? latestHealthHeartbeat.onlineUsersCount
      : kpis.onlineUsers;
  const liveUptimeSec =
    typeof latestHealthHeartbeat?.uptimeSec === "number"
      ? latestHealthHeartbeat.uptimeSec
      : platformHealth?.uptimeSec ?? 0;
  const liveHeapPct =
    typeof latestHealthHeartbeat?.heapUsagePct === "number"
      ? latestHealthHeartbeat.heapUsagePct
      : platformHealth?.heapUsagePct ?? 0;

  return (
    <div className="admin-page-stack">
      <AdminPageHeader
        title={`Welcome back, ${adminUser?.fullName?.split(" ")[0] || "Admin"}`}
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-sm badge-ghost font-medium tabular-nums">
              {todayLabel}
            </span>
            <span
              className={`badge badge-sm font-semibold gap-1 ${
                socketConnected ? "badge-success badge-outline" : "badge-ghost"
              }`}
            >
              <Radio className="size-3" />
              {socketConnected ? "Live Sync" : "Disconnected"}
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
        description={`Permission-scoped operational telemetry synced from MongoDB & Socket.IO • Updated ${formatRelativeTime(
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

      {/* Section B: Platform Health Overview */}
      {platformHealth && (
        <section
          aria-label="Platform Health Overview"
          className="admin-surface p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-base-300/60">
            <h2 className="text-sm font-bold text-base-content">Platform Health</h2>
            {canHealth && (
              <Link to="/admin/system-health" className="text-xs font-medium text-primary hover:underline">
                System Observability →
              </Link>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="admin-surface-subtle p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-base-content/60">
                <Server className="size-3.5 text-success" />
                <span>API Server</span>
              </div>
              <p className="font-bold capitalize text-success">{platformHealth.api}</p>
            </div>
            <div className="admin-surface-subtle p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-base-content/60">
                <Database className="size-3.5 text-primary" />
                <span>MongoDB</span>
              </div>
              <p className="font-bold capitalize">{platformHealth.mongodb}</p>
            </div>
            <div className="admin-surface-subtle p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-base-content/60">
                <Wifi className="size-3.5 text-success" />
                <span>Socket.IO</span>
              </div>
              <p className="font-bold capitalize">
                {platformHealth.socketIo} ({platformHealth.activeSocketConnections})
              </p>
            </div>
            <div className="admin-surface-subtle p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-base-content/60">
                <Cpu className="size-3.5 text-info" />
                <span>Heap / CPU</span>
              </div>
              <p className="font-bold tabular-nums">
                {liveHeapPct}% • {platformHealth.cpuUtilizationPct}%
              </p>
            </div>
            <div className="admin-surface-subtle p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-base-content/60">
                <Clock className="size-3.5 text-secondary" />
                <span>Uptime</span>
              </div>
              <p className="font-bold tabular-nums">{formatDurationSec(liveUptimeSec)}</p>
            </div>
            <div className="admin-surface-subtle p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-base-content/60">
                <Database className="size-3.5 text-base-content/50" />
                <span>Redis Cache</span>
              </div>
              <p className="font-semibold text-base-content/60">
                {platformHealth.redis === "configured" ? "Configured" : "Not Available"}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Section C: Role-Scoped Primary KPIs */}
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
        {canUsers && liveOnlineCount !== null && (
          <AdminStatCard
            title="Online Right Now"
            value={liveOnlineCount}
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
            subtitle={`${kpis.suspendedUsers ?? 0} suspended • ${kpis.bannedUsers ?? 0} banned • ${kpis.deactivatedUsers ?? 0} deactivated`}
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
            subtitle={`${kpis.activeGroups ?? 0} active • ${kpis.suspendedGroups ?? 0} suspended • ${kpis.restrictedGroups ?? 0} restricted`}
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
                ? `${kpis.activeStories} active 24h stories • ${kpis.revokedSessions ?? 0} revoked`
                : `${kpis.revokedSessions ?? 0} revoked • ${kpis.expiredSessions ?? 0} expired`
            }
            icon={<KeyRound className="size-5" />}
            accent="primary"
            to="/admin/sessions"
          />
        )}
      </div>

      {/* Telemetry & Untracked Transparency Cards */}
      {(canAi || canCalls || canAnalytics) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {canAi && kpis.aiRequestsMonth !== null && (
            <AdminStatCard
              title="AI Requests (Month)"
              value={kpis.aiRequestsMonth}
              subtitle={`${kpis.aiSuccessfulRequestsMonth ?? 0} ok • ${kpis.aiFailedRequestsMonth ?? 0} failed • Gemini ${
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
              unavailableReason={
                dataAvailability.aiTokensTracked &&
                kpis.aiTotalTokensMonth !== null &&
                kpis.aiTotalTokensMonth !== undefined
                  ? `${kpis.aiTotalTokensMonth.toLocaleString()} tokens logged; USD billing table not configured`
                  : "AIUsage counts requests; USD billing table not configured"
              }
              icon={<Bot className="size-5" />}
              accent="info"
            />
          )}
          {canCalls && (
            <AdminStatCard
              title="WebRTC Packet Loss"
              value={
                kpis.webRtcPacketLossPercent !== null && kpis.webRtcPacketLossPercent !== undefined
                  ? `${kpis.webRtcPacketLossPercent}%`
                  : null
              }
              subtitle={
                kpis.webRtcPacketLossPercent !== null
                  ? `RTT ${kpis.webRtcAvgRttMs ?? 0}ms • Jitter ${kpis.webRtcAvgJitterMs ?? 0}ms${kpis.webRtcTelemetryStale ? " (stale)" : ""}`
                  : undefined
              }
              unavailableReason="No CallTelemetry RTP samples recorded in last 24h"
              icon={<Activity className="size-5" />}
              accent="warning"
              to={hasPermission("calls.read") ? "/admin/calls" : undefined}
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

      {/* Section D: Multi-Type 7-Day Charts */}
      {(canUsers || canAnalytics || canCalls) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {canUsers && (
            <AnalyticsAreaChart
              title="7-Day User Registrations"
              subtitle="Daily new accounts recorded in MongoDB (UTC)"
              data={charts.dailyActivity7d || []}
              series={[{ key: "newUsers", label: "New Users", color: "#f97316" }]}
            />
          )}
          {canAnalytics && (
            <AnalyticsAreaChart
              title="7-Day Messaging Volume (Stacked)"
              subtitle="Direct vs Group message counts (E2EE metadata only)"
              data={charts.dailyActivity7d || []}
              stacked
              series={[
                { key: "directMessages", label: "Direct Messages", color: "#f97316" },
                { key: "groupMessages", label: "Group Messages", color: "#a855f7" },
              ]}
            />
          )}
          {canCalls && (
            <AnalyticsLineChart
              title="7-Day Call Activity"
              subtitle="1:1 Audio, 1:1 Video, and Group calls"
              data={charts.dailyActivity7d || []}
              series={[
                { key: "audioCalls", label: "Audio", color: "#22c55e" },
                { key: "videoCalls", label: "Video", color: "#f97316" },
                { key: "groupCalls", label: "Group", color: "#38bdf8" },
              ]}
            />
          )}
          {canUsers && (charts.userStatusDistribution?.length ?? 0) > 0 && (
            <AnalyticsDonutChart
              title="User Account Distribution"
              subtitle="Active, Suspended, Banned, and Deactivated accounts"
              centerLabel="Accounts"
              slices={[
                { key: "active", label: "Active", count: kpis.activeUsers ?? 0, color: "#22c55e" },
                { key: "suspended", label: "Suspended", count: kpis.suspendedUsers ?? 0, color: "#eab308" },
                { key: "banned", label: "Banned", count: kpis.bannedUsers ?? 0, color: "#ef4444" },
                { key: "deactivated", label: "Deactivated", count: kpis.deactivatedUsers ?? 0, color: "#94a3b8" },
              ]}
            />
          )}
        </div>
      )}

      {/* Section E: Scoped Recent Operational Activity Feeds */}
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
                  {recentReports.map((r: any) => (
                    <Link
                      key={r._id}
                      to={`/admin/moderation/${r._id}`}
                      className="py-2.5 flex items-center justify-between gap-2 hover:bg-base-200/45 rounded-xl px-2 -mx-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">
                          {r.groupId?.name || r.reportedUserId?.fullName || "Target"} •{" "}
                          <span className="capitalize">{String(r.reason || "").replace(/_/g, " ")}</span>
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
                <h3 className="text-sm font-bold text-base-content">Security &amp; Live Feed</h3>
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
