import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Bot,
  Download,
  FileText,
  KeyRound,
  LifeBuoy,
  Lock,
  MessageSquare,
  PhoneCall,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
  UsersRound,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { useAdminStore } from "../stores/useAdminStore";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminFilter } from "../components/AdminFilter";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import {
  AnalyticsActivityHeatmap,
  AnalyticsAreaChart,
  AnalyticsDonutChart,
  AnalyticsHorizontalBarChart,
  AnalyticsLineChart,
  AnalyticsRetentionHeatmap,
  AnalyticsVerticalBarChart,
} from "../components/analytics/AnalyticsCharts";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

type AnalyticsSectionId =
  | "overview"
  | "users"
  | "messaging"
  | "groups"
  | "calling"
  | "stories"
  | "ai"
  | "security"
  | "performance";

const SECTIONS: Array<{ id: AnalyticsSectionId; label: string }> = [
  { id: "overview", label: "Executive Overview" },
  { id: "users", label: "User Growth & Engagement" },
  { id: "messaging", label: "Messaging Intelligence" },
  { id: "groups", label: "Groups & Communities" },
  { id: "calling", label: "Audio & Video Calling" },
  { id: "stories", label: "Stories & Notifications" },
  { id: "ai", label: "AI Operations" },
  { id: "security", label: "Security & Moderation" },
  { id: "performance", label: "Platform Performance" },
];

const formatDelta = (delta: number | null | undefined, suffix = "vs prev period") => {
  if (delta === null || delta === undefined) return undefined;
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta}% ${suffix}`;
};

export const AdminAnalyticsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();
  const socketConnected = useAdminStore((s) => s.socketConnected);

  const [preset, setPreset] = useState("14d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [activeSection, setActiveSection] = useState<AnalyticsSectionId>("overview");
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const queryParams = useMemo(() => {
    if (preset === "custom" && customStart && customEnd) {
      return { preset: "custom", startDate: customStart, endDate: customEnd };
    }
    return { preset };
  }, [preset, customStart, customEnd]);

  const loadAnalytics = useCallback(async () => {
    if (preset === "custom" && (!customStart || !customEnd)) return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAnalytics(queryParams);
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load platform analytics."));
    } finally {
      setLoading(false);
    }
  }, [preset, customStart, customEnd, queryParams]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    const onAnalyticsEvent = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        loadAnalytics();
      }, 2500);
    };
    window.addEventListener("chatty:admin-analytics-updated", onAnalyticsEvent);
    return () => {
      window.removeEventListener("chatty:admin-analytics-updated", onAnalyticsEvent);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [loadAnalytics]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await adminApi.exportAnalyticsCsv({
        ...queryParams,
        category: activeSection,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chatty-analytics-${preset}-${activeSection}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Analytics CSV exported (audit logged)");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await adminApi.exportAnalyticsReport(queryParams);
      toast.success("Executive report prepared (audit logged) — opening print dialog");
      window.print();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExportingPdf(false);
    }
  };

  if (loading && !data) return <AdminLoadingSkeleton cards={6} rows={6} />;
  if (error && !data) return <AdminErrorState message={error} onRetry={loadAnalytics} />;
  if (!data) return null;

  const kpis = data.kpis || {};
  const charts = data.charts || {};
  const availability = data.dataAvailability || {};
  const showAll = activeSection === "overview";

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Platform Analytics & Intelligence"
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`badge badge-sm font-semibold gap-1.5 ${
                socketConnected ? "badge-success badge-outline" : "badge-ghost"
              }`}
            >
              <Radio className="size-3" />
              {socketConnected ? "LIVE" : "OFFLINE"}
            </span>
            {data.generatedAt && (
              <span
                className="badge badge-sm badge-ghost tabular-nums"
                title={formatDateTime(data.generatedAt)}
              >
                Synced {formatRelativeTime(data.generatedAt)}
              </span>
            )}
          </div>
        }
        description={`Verified MongoDB & Socket.IO intelligence over ${data.rangeDays}-day UTC window (${data.range?.timezone || "UTC"}).`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminFilter
              label="Range"
              value={preset}
              onChange={setPreset}
              options={[
                { label: "Today", value: "today" },
                { label: "Last 7 Days", value: "7d" },
                { label: "Last 14 Days", value: "14d" },
                { label: "Last 30 Days", value: "30d" },
                { label: "Last 90 Days", value: "90d" },
                { label: "This Month", value: "this_month" },
                { label: "Previous Month", value: "previous_month" },
                { label: "Custom Range", value: "custom" },
              ]}
            />
            {preset === "custom" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="input input-xs input-bordered rounded-lg"
                  aria-label="Custom start date"
                />
                <span className="text-xs text-base-content/50">to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="input input-xs input-bordered rounded-lg"
                  aria-label="Custom end date"
                />
              </div>
            )}
            <button
              type="button"
              onClick={loadAnalytics}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {hasPermission("analytics.export") && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={exporting}
                  className="btn btn-sm btn-primary rounded-xl"
                >
                  <Download className="size-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exportingPdf}
                  className="btn btn-sm btn-outline border-base-300 rounded-xl"
                >
                  <FileText className="size-3.5" />
                  Export PDF
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Category Navigation Tabs + Cross-Module Links */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`btn btn-xs sm:btn-sm rounded-xl ${
                activeSection === sec.id
                  ? "btn-primary"
                  : "btn-ghost border border-base-300/75"
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {hasPermission("users.read") && (
            <Link to="/admin/users" className="btn btn-xs btn-ghost border border-base-300/75 rounded-lg">
              <Users className="size-3" /> User Directory
            </Link>
          )}
          {hasPermission("reports.read") && (
            <Link to="/admin/moderation" className="btn btn-xs btn-ghost border border-base-300/75 rounded-lg">
              <ShieldAlert className="size-3" /> Moderation
            </Link>
          )}
          {hasPermission("sessions.read") && (
            <Link to="/admin/sessions" className="btn btn-xs btn-ghost border border-base-300/75 rounded-lg">
              <KeyRound className="size-3" /> Sessions
            </Link>
          )}
          {hasPermission("users.read") && hasPermission("reports.read") && (
            <Link to="/admin/support" className="btn btn-xs btn-ghost border border-base-300/75 rounded-lg">
              <LifeBuoy className="size-3" /> Support Desk
            </Link>
          )}
        </div>
      </div>

      {/* Executive KPI Overview */}
      {(showAll || activeSection === "users") && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminStatCard
            title="Total Registered Users"
            value={kpis.totalUsers}
            subtitle={`${kpis.activeUsers ?? 0} active • ${kpis.onlineUsers ?? 0} online now`}
            icon={<Users className="size-5" />}
            accent="primary"
            to={hasPermission("users.read") ? "/admin/users" : undefined}
          />
          <AdminStatCard
            title="New Registrations"
            value={kpis.newRegistrations}
            subtitle={formatDelta(kpis.newRegistrationsDeltaPct) || `DAU ${kpis.dau ?? 0} • MAU ${kpis.mau ?? 0}`}
            icon={<Sparkles className="size-5" />}
            accent="success"
          />
          <AdminStatCard
            title="DAU / MAU"
            value={`${kpis.dau ?? 0} / ${kpis.mau ?? 0}`}
            subtitle={`Retention (7d): ${kpis.retentionRateDay7 !== null && kpis.retentionRateDay7 !== undefined ? `${kpis.retentionRateDay7}%` : "Insufficient history"}`}
            icon={<Activity className="size-5" />}
            accent="info"
          />
          <AdminStatCard
            title="Daily Active Sessions"
            value={kpis.dailyActiveSessions}
            subtitle={`${kpis.revokedSessions ?? 0} revoked sessions`}
            icon={<KeyRound className="size-5" />}
            accent="secondary"
            to={hasPermission("sessions.read") ? "/admin/sessions" : undefined}
          />
        </div>
      )}

      {(showAll || activeSection === "messaging" || activeSection === "groups") && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminStatCard
            title="Messages in Range"
            value={kpis.messagesInRange}
            subtitle={formatDelta(kpis.messagesDeltaPct) || `${kpis.totalMessages ?? 0} all-time • ${kpis.e2eeAdoptionRate ?? 0}% E2EE`}
            icon={<MessageSquare className="size-5" />}
            accent="primary"
          />
          <AdminStatCard
            title="Direct vs Group"
            value={`${kpis.directMessages ?? 0} / ${kpis.groupMessages ?? 0}`}
            subtitle={`Avg ${kpis.avgMessagesPerUser ?? 0} msgs / user`}
            icon={<MessageSquare className="size-5" />}
            accent="secondary"
          />
          <AdminStatCard
            title="Groups"
            value={kpis.totalGroups}
            subtitle={`${kpis.activeGroups ?? 0} active groups`}
            icon={<UsersRound className="size-5" />}
            accent="info"
            to={hasPermission("groups.read") ? "/admin/groups" : undefined}
          />
          <AdminStatCard
            title="Communities"
            value={kpis.communitiesCount}
            unavailableReason={availability.communitiesReason || "No backend Communities model/module exists yet."}
            icon={<Lock className="size-5" />}
            accent="warning"
          />
        </div>
      )}

      {(showAll || activeSection === "calling" || activeSection === "ai" || activeSection === "stories") && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminStatCard
            title="Calls in Range"
            value={kpis.totalCalls}
            subtitle={formatDelta(kpis.callsDeltaPct) || `${kpis.liveCalls ?? 0} live • avg ${kpis.avgCallDurationSec ?? 0}s`}
            icon={<PhoneCall className="size-5" />}
            accent="info"
            to={hasPermission("calls.read") ? "/admin/calls" : undefined}
          />
          <AdminStatCard
            title="Stories & Notifications"
            value={`${kpis.activeStories ?? 0} / ${kpis.notificationReadRate ?? 0}%`}
            subtitle={`${kpis.storyViewsInRange ?? 0} story views • ${kpis.notificationsSentInRange ?? 0} notifs`}
            icon={<Activity className="size-5" />}
            accent="success"
          />
          <AdminStatCard
            title="AI Requests"
            value={kpis.aiRequests}
            subtitle={`${kpis.aiSuccessfulRequests ?? 0} ok • ${kpis.aiFailedRequests ?? 0} failed • ${kpis.aiTotalTokens !== null && kpis.aiTotalTokens !== undefined ? `${kpis.aiTotalTokens.toLocaleString()} tokens` : "no token logs"}`}
            icon={<Bot className="size-5" />}
            accent="secondary"
            to={hasPermission(["ai.analytics.read", "ai.quotas.read"]) ? "/admin/ai" : undefined}
          />
          <AdminStatCard
            title="AI Estimated Cost"
            value={kpis.aiEstimatedCostUsd}
            unavailableReason={availability.aiCostReason || "Provider billing rate table is not configured."}
            icon={<Bot className="size-5" />}
            accent="warning"
          />
        </div>
      )}

      {/* Charts: User Growth & Engagement */}
      {(showAll || activeSection === "users") && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <AnalyticsLineChart
            title="User Growth & Previous-Period Comparison"
            subtitle="Daily new registrations vs active users and prior period"
            data={charts.userGrowth || []}
            series={[
              { key: "registrations", label: "New Users", color: "#f97316" },
              { key: "activeUsers", label: "Active Users", color: "#22c55e" },
              { key: "prevRegistrations", label: "Prev Period", color: "#94a3b8", dashed: true },
            ]}
          />
          <AnalyticsAreaChart
            title="User Engagement & Session Trend"
            subtitle="Daily active users and new authenticated sessions"
            data={charts.engagement || []}
            series={[
              { key: "dau", label: "Daily Active Users", color: "#f97316" },
              { key: "activeSessions", label: "Sessions Created", color: "#38bdf8" },
            ]}
          />
        </div>
      )}

      {/* Charts: Messaging & Groups */}
      {(showAll || activeSection === "messaging" || activeSection === "groups") && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <AnalyticsAreaChart
              title="Messaging Activity (Stacked)"
              subtitle="Direct vs Group message volume (E2EE metadata only)"
              data={charts.messaging || []}
              stacked
              series={[
                { key: "directMessages", label: "Direct Messages", color: "#f97316" },
                { key: "groupMessages", label: "Group Messages", color: "#a855f7" },
              ]}
            />
          </div>
          <AnalyticsDonutChart
            title="Message Distribution"
            subtitle="Direct vs Group split in range"
            centerLabel="Messages"
            slices={[
              {
                key: "direct",
                label: "Direct Messages",
                count: charts.messageDistribution?.[0]?.count ?? 0,
                percentage: charts.messageDistribution?.[0]?.percentage,
                color: "#f97316",
              },
              {
                key: "group",
                label: "Group Messages",
                count: charts.messageDistribution?.[1]?.count ?? 0,
                percentage: charts.messageDistribution?.[1]?.percentage,
                color: "#a855f7",
              },
            ]}
          />
        </div>
      )}

      {(showAll || activeSection === "groups") && (
        <AnalyticsHorizontalBarChart
          title="Top Groups by Membership & Message Activity"
          subtitle="Non-deleted groups ranked by member count with message volume in selected range"
          items={charts.topGroups || []}
        />
      )}

      {/* Charts: Calling Analytics */}
      {(showAll || activeSection === "calling") && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <AnalyticsLineChart
              title="Calling Volume by Type"
              subtitle="1:1 Audio, 1:1 Video, and Group calls"
              data={charts.calling || []}
              series={[
                { key: "audioCalls", label: "Audio Calls", color: "#22c55e" },
                { key: "videoCalls", label: "Video Calls", color: "#f97316" },
                { key: "groupCalls", label: "Group Calls", color: "#38bdf8" },
              ]}
            />
          </div>
          <AnalyticsDonutChart
            title="Call Outcomes"
            subtitle="Completed vs Failed vs Missed/Unanswered"
            centerLabel="Calls"
            slices={[
              {
                key: "completed",
                label: "Completed",
                count: charts.callOutcomes?.[0]?.count ?? 0,
                percentage: charts.callOutcomes?.[0]?.percentage,
                color: "#22c55e",
              },
              {
                key: "failed",
                label: "Failed",
                count: charts.callOutcomes?.[1]?.count ?? 0,
                percentage: charts.callOutcomes?.[1]?.percentage,
                color: "#ef4444",
              },
              {
                key: "missed",
                label: "Missed / Unanswered",
                count: charts.callOutcomes?.[2]?.count ?? 0,
                percentage: charts.callOutcomes?.[2]?.percentage,
                color: "#eab308",
              },
            ]}
          />
        </div>
      )}

      {/* Charts: Stories, Notifications & AI */}
      {(showAll || activeSection === "stories" || activeSection === "ai") && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <AnalyticsVerticalBarChart
            title="Story Activity"
            subtitle="Daily stories created vs total story views"
            data={charts.stories || []}
            primaryKey="storiesCreated"
            primaryLabel="Stories"
            secondaryKey="storyViews"
            secondaryLabel="Views"
          />
          <AnalyticsDonutChart
            title="Notification Read Rate"
            subtitle={`Read rate: ${charts.notifications?.readRate ?? 0}%`}
            centerLabel="Notifs"
            slices={[
              {
                key: "read",
                label: "Read",
                count: charts.notifications?.read ?? 0,
                color: "#22c55e",
              },
              {
                key: "unread",
                label: "Unread",
                count: charts.notifications?.unread ?? 0,
                color: "#f97316",
              },
            ]}
          />
          <AnalyticsAreaChart
            title="AI Requests & Outcomes"
            subtitle="Daily AI requests, successes, and failures"
            data={charts.aiUsage || []}
            series={[
              { key: "successfulRequests", label: "Success", color: "#22c55e" },
              { key: "failedRequests", label: "Failed", color: "#ef4444" },
            ]}
          />
        </div>
      )}

      {/* Heatmaps: Activity & Cohort Retention */}
      {(showAll || activeSection === "users" || activeSection === "messaging" || activeSection === "performance") && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <AnalyticsActivityHeatmap
            title="Platform Activity Heatmap (UTC)"
            subtitle="Message activity by Day of Week × Hour of Day"
            matrix={charts.activityHeatmap?.matrix || []}
            maxCount={charts.activityHeatmap?.maxCount || 0}
            totalEvents={charts.activityHeatmap?.totalEvents || 0}
          />
          <AnalyticsRetentionHeatmap
            title="User Retention Cohorts"
            subtitle="Weekly registration cohorts (Day 1, Day 7, Day 30)"
            cohorts={charts.retentionCohorts || []}
          />
        </div>
      )}

      {/* Security, Moderation & Platform Performance */}
      {(showAll || activeSection === "security" || activeSection === "performance") && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <AnalyticsLineChart
              title="Security, Moderation & Admin Audit Trend"
              subtitle="Daily reports, security events, and administrative actions"
              data={charts.securityModeration || []}
              series={[
                { key: "reports", label: "Abuse Reports", color: "#eab308" },
                { key: "securityEvents", label: "Security Events", color: "#ef4444" },
                { key: "adminActions", label: "Admin Actions", color: "#38bdf8" },
              ]}
            />
          </div>
          <div className="admin-surface p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-base-content pb-2 border-b border-base-300/60">
              Operational & WebRTC Health
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-base-content/65">Pending Reports</span>
                <span className="font-bold tabular-nums">{kpis.pendingReports ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/65">Critical Security Events</span>
                <span className="font-bold tabular-nums text-error">
                  {kpis.criticalSecurityEventsInRange ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/65">WebRTC Avg Packet Loss</span>
                <span className="font-bold tabular-nums">
                  {kpis.webRtcAvgPacketLossPercent !== null && kpis.webRtcAvgPacketLossPercent !== undefined
                    ? `${kpis.webRtcAvgPacketLossPercent}%`
                    : "Not Available"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/65">WebRTC Avg RTT / Jitter</span>
                <span className="font-bold tabular-nums">
                  {kpis.webRtcAvgRttMs !== null && kpis.webRtcAvgRttMs !== undefined
                    ? `${kpis.webRtcAvgRttMs}ms / ${kpis.webRtcAvgJitterMs ?? 0}ms`
                    : "Not Available"}
                </span>
              </div>
              {!availability.webRtcMediaQualityTracked && availability.webRtcReason && (
                <p className="text-[11px] text-base-content/50 pt-1 border-t border-base-300/50">
                  {availability.webRtcReason}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
