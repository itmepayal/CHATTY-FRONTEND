import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  Coins,
  Cpu,
  Gauge,
  History,
  Image as ImageIcon,
  Layers,
  Mic,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Terminal,
  Users,
  Zap,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { useAdminStore } from "../stores/useAdminStore";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminChart } from "../components/AdminChart";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { AiProvidersTab } from "../components/ai/AiProvidersTab";
import { AiFeaturesTab } from "../components/ai/AiFeaturesTab";
import { AiQuotasUsersTab } from "../components/ai/AiQuotasUsersTab";
import { AiLogsDiagnosticsTab } from "../components/ai/AiLogsDiagnosticsTab";
import { AiAuditTab } from "../components/ai/AiAuditTab";
import {
  AI_RANGE_OPTIONS,
  type AiControlTab,
  type AiTimeRange,
} from "../components/ai/aiConstants";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminAiPage: React.FC = () => {
  const { adminRole, hasPermission, isSuperAdmin } = useAdminPermission();
  const socketConnected = useAdminStore((s) => s.socketConnected);

  const canManageFeatures = hasPermission("ai.features.manage");
  const canUpdateQuotas = hasPermission("ai.quotas.update");
  const canReadAnalytics = hasPermission(["ai.analytics.read", "ai.quotas.read"]);

  const [activeTab, setActiveTab] = useState<AiControlTab>("overview");
  const [range, setRange] = useState<AiTimeRange>("7d");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const [overview, setOverview] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testingProvider, setTestingProvider] = useState(false);
  const [globalToggleConfirmOpen, setGlobalToggleConfirmOpen] = useState(false);

  // Quotas & Users tab state
  const [usersRows, setUsersRows] = useState<any[]>([]);
  const [usersPagination, setUsersPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersSearch, setUsersSearch] = useState("");
  const [usersQuotaFilter, setUsersQuotaFilter] = useState("all");
  const [usersPage, setUsersPage] = useState(1);

  // Request logs tab state
  const [logs, setLogs] = useState<any[]>([]);
  const [diagnostics, setDiagnostics] = useState<any[]>([]);
  const [logsPagination, setLogsPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsSearch, setLogsSearch] = useState("");
  const [logsStatusFilter, setLogsStatusFilter] = useState("all");
  const [logsProviderFilter, setLogsProviderFilter] = useState("all");
  const [logsFeatureFilter, setLogsFeatureFilter] = useState("all");
  const [logsFailureFilter, setLogsFailureFilter] = useState("all");
  const [logsPage, setLogsPage] = useState(1);

  // Audit tab state
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditPagination, setAuditPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditPage, setAuditPage] = useState(1);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getAiOverview({ month, range });
      setOverview(data);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load AI Operations Control Center."));
    } finally {
      setLoading(false);
    }
  }, [month, range]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const data = await adminApi.listAiUsersUsage({
        month,
        search: usersSearch || undefined,
        quotaFilter: usersQuotaFilter !== "all" ? usersQuotaFilter : undefined,
        page: usersPage,
        limit: 20,
      });
      setUsersRows(data.items || []);
      if (data.pagination) setUsersPagination(data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load AI user quotas."));
    } finally {
      setUsersLoading(false);
    }
  }, [month, usersSearch, usersQuotaFilter, usersPage]);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const data = await adminApi.listAiRequestLogs({
        month,
        range,
        search: logsSearch || undefined,
        status: logsStatusFilter !== "all" ? logsStatusFilter : undefined,
        provider: logsProviderFilter !== "all" ? logsProviderFilter : undefined,
        feature: logsFeatureFilter !== "all" ? logsFeatureFilter : undefined,
        failureCategory:
          logsFailureFilter !== "all" ? logsFailureFilter : undefined,
        page: logsPage,
        limit: 25,
      });
      setLogs(data.logs || []);
      setDiagnostics(data.diagnostics || []);
      if (data.pagination) setLogsPagination(data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load AI telemetry logs."));
    } finally {
      setLogsLoading(false);
    }
  }, [
    month,
    range,
    logsSearch,
    logsStatusFilter,
    logsProviderFilter,
    logsFeatureFilter,
    logsFailureFilter,
    logsPage,
  ]);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const data = await adminApi.listAiAuditLogs({
        search: auditSearch || undefined,
        page: auditPage,
        limit: 25,
      });
      setAuditLogs(data.logs || []);
      if (data.pagination) setAuditPagination(data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load AI audit trail."));
    } finally {
      setAuditLoading(false);
    }
  }, [auditSearch, auditPage]);

  useEffect(() => {
    if (canReadAnalytics) {
      loadOverview();
    }
  }, [canReadAnalytics, loadOverview]);

  useEffect(() => {
    if (activeTab === "quotas") {
      loadUsers();
    } else if (activeTab === "logs") {
      loadLogs();
    } else if (activeTab === "audit") {
      loadAuditLogs();
    }
  }, [activeTab, loadUsers, loadLogs, loadAuditLogs]);

  // Real-time /admin socket updates
  useEffect(() => {
    const onRealtime = () => {
      loadOverview();
      if (activeTab === "quotas") loadUsers();
      if (activeTab === "logs") loadLogs();
      if (activeTab === "audit") loadAuditLogs();
    };
    window.addEventListener("chatty:admin-ai-updated", onRealtime);
    window.addEventListener("chatty:admin-settings-updated", onRealtime);
    return () => {
      window.removeEventListener("chatty:admin-ai-updated", onRealtime);
      window.removeEventListener("chatty:admin-settings-updated", onRealtime);
    };
  }, [activeTab, loadOverview, loadUsers, loadLogs, loadAuditLogs]);

  const handleToggleGlobalAi = async (reason: string) => {
    setSaving(true);
    try {
      const next = !(overview?.aiAssistantEnabled !== false);
      await adminApi.toggleAiFeature(next, reason);
      toast.success(
        next
          ? "Global AI Assistant enabled across Chatty."
          : "Global AI Assistant paused across Chatty.",
      );
      setGlobalToggleConfirmOpen(false);
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update AI availability."));
    } finally {
      setSaving(false);
    }
  };

  const handleTestGemini = async () => {
    setTestingProvider(true);
    try {
      const res = await adminApi.testGeminiProvider();
      if (res.ok) {
        toast.success(
          `Gemini connection verified on ${res.modelTested} (${res.latencyMs}ms).`,
        );
      } else {
        toast.error(res.errorMessage || `Provider status: ${res.status}`);
      }
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to test Gemini provider."));
    } finally {
      setTestingProvider(false);
    }
  };

  const handleSaveGeminiConfig = async (payload: {
    geminiEnabled?: boolean;
    primaryModel?: string;
    fallbackModels?: string[];
    reason?: string;
  }) => {
    setSaving(true);
    try {
      await adminApi.updateAiProviderConfig(payload);
      toast.success("Gemini provider & model policy saved.");
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update provider configuration."));
    } finally {
      setSaving(false);
    }
  };

  const handleAbortInFlight = async (payload: {
    disableGemini?: boolean;
    reason?: string;
  }) => {
    setSaving(true);
    try {
      const res = await adminApi.abortActiveAiRequests(payload);
      toast.success(
        `Aborted ${res.abortedCount || 0} active AI request(s).`,
      );
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to abort active AI requests."));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateFeaturePolicy = async (
    featureKey: string,
    payload: Record<string, any>,
  ) => {
    setSaving(true);
    try {
      await adminApi.updateAiFeaturePolicy(featureKey, payload);
      toast.success("AI feature governance policy updated.");
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update AI feature policy."));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUserQuota = async (
    userId: string,
    payload: Record<string, unknown>,
  ) => {
    setSaving(true);
    try {
      await adminApi.updateAiUserQuota(userId, { ...payload, month });
      toast.success("User monthly AI quota updated.");
      await Promise.all([loadOverview(), loadUsers()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update user quota."));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGlobalQuotaDefaults = async (payload: Record<string, any>) => {
    setSaving(true);
    try {
      await adminApi.updateAiQuotaDefaults(payload);
      toast.success("Global AI quota defaults & enforcement policy updated.");
      await Promise.all([loadOverview(), loadUsers()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update global quota policy."));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUserRestriction = async (
    userId: string,
    payload: Record<string, any>,
  ) => {
    setSaving(true);
    try {
      await adminApi.updateAiUserRestriction(userId, payload);
      toast.success("User AI access policy updated.");
      await Promise.all([loadOverview(), loadUsers()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update user AI access."));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="AI Operations & Control Center"
          description="Loading enterprise AI infrastructure governance..."
        />
        <AdminLoadingSkeleton rows={6} />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="AI Operations & Control Center"
          description="Enterprise AI infrastructure monitoring and quota governance."
        />
        <AdminErrorState message={error} onRetry={loadOverview} />
      </div>
    );
  }

  const metrics = overview?.metrics || {};
  const provider = overview?.provider || {};
  const features = overview?.features || [];
  const trends = overview?.trends || [];
  const defaultQuotas = overview?.defaultQuotas || {
    text: 500,
    images: 50,
    voiceMinutes: 60,
    analysis: 200,
  };
  const globalAiEnabled = overview?.aiAssistantEnabled !== false;
  const providerHealthStatus =
    provider?.health?.status ||
    (provider?.geminiConfigured ? "unknown" : "unconfigured");

  const tabs: { id: AiControlTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: "overview", label: "Overview & Trends", icon: <Activity className="size-3.5" /> },
    { id: "providers", label: "Providers & Models", icon: <Cpu className="size-3.5" /> },
    {
      id: "features",
      label: "Feature Governance",
      icon: <Layers className="size-3.5" />,
      count: features.length,
    },
    { id: "quotas", label: "Quotas & Users", icon: <Users className="size-3.5" /> },
    {
      id: "logs",
      label: "Request Logs & Diagnostics",
      icon: <Terminal className="size-3.5" />,
      count: metrics.totalLoggedRequests || 0,
    },
    { id: "audit", label: "Audit Trail", icon: <History className="size-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="AI Operations & Control Center"
        description="Centralized governance for Gemini LLM routing, AI feature policies, monthly quotas, operational telemetry, and security guardrails."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <AdminRoleBadge role={adminRole} />
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                socketConnected
                  ? "bg-success/10 text-success border-success/25"
                  : "bg-base-200 text-base-content/55 border-base-300"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  socketConnected ? "bg-success animate-pulse" : "bg-base-content/40"
                }`}
              />
              {socketConnected ? "Live Telemetry" : "Snapshot Mode"}
            </span>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadOverview();
                if (activeTab === "quotas") loadUsers();
                if (activeTab === "logs") loadLogs();
                if (activeTab === "audit") loadAuditLogs();
              }}
              className="btn btn-sm btn-ghost border border-base-300 gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>

            {isSuperAdmin && (
              <button
                type="button"
                disabled={testingProvider}
                onClick={handleTestGemini}
                className="btn btn-sm btn-outline gap-1.5"
              >
                {testingProvider ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <Sparkles className="size-3.5 text-primary" />
                )}
                Test Gemini
              </button>
            )}

            {canManageFeatures && (
              <button
                type="button"
                onClick={() => setGlobalToggleConfirmOpen(true)}
                className={`btn btn-sm gap-1.5 ${
                  globalAiEnabled ? "btn-warning btn-outline" : "btn-success"
                }`}
              >
                {globalAiEnabled ? (
                  <>
                    <PauseCircle className="size-3.5" /> Global AI: Active
                  </>
                ) : (
                  <>
                    <PlayCircle className="size-3.5" /> Global AI: Paused
                  </>
                )}
              </button>
            )}
          </div>
        }
      />

      {/* Global Pause Warning */}
      {!globalAiEnabled && (
        <div className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-xs text-error flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              <strong>Global AI Kill-Switch Engaged:</strong> User-facing AI endpoints are currently returning disabled responses (`aiAssistantEnabled = false`). Existing monthly usage counters and feature policies remain preserved.
            </span>
          </div>
          {canManageFeatures && (
            <button
              type="button"
              onClick={() => setGlobalToggleConfirmOpen(true)}
              className="btn btn-xs btn-error"
            >
              Restore Global AI
            </button>
          )}
        </div>
      )}

      {/* 8 Symmetrical Enterprise KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Global AI Service"
          value={globalAiEnabled ? "Active" : "Paused"}
          subtitle={`Gemini: ${
            !provider.geminiConfigured
              ? "API Key Unset"
              : provider.geminiEnabled
                ? provider.primaryModel
                : "Paused by Policy"
          }`}
          icon={<Bot className="size-5" />}
          accent={globalAiEnabled ? "success" : "warning"}
          onClick={() => setActiveTab("providers")}
        />
        <AdminStatCard
          title="Monthly Requests"
          value={(
            Number(metrics.totalTextRequests || 0) +
            Number(metrics.totalAnalysisRequests || 0)
          ).toLocaleString()}
          subtitle={`${(metrics.totalTextRequests || 0).toLocaleString()} text • ${(metrics.totalAnalysisRequests || 0).toLocaleString()} analysis`}
          icon={<Zap className="size-5" />}
          accent="primary"
          onClick={() => setActiveTab("logs")}
        />
        <AdminStatCard
          title="Provider Health & Latency"
          value={
            metrics.averageLatencyMs !== null &&
            metrics.averageLatencyMs !== undefined
              ? `${metrics.averageLatencyMs} ms`
              : providerHealthStatus === "healthy" &&
                  provider?.health?.latencyMs !== null
                ? `${provider.health.latencyMs} ms`
                : "Not measured"
          }
          subtitle={`Status: ${providerHealthStatus} • P95: ${
            metrics.p95LatencyMs !== null ? `${metrics.p95LatencyMs}ms` : "—"
          }`}
          icon={<Gauge className="size-5" />}
          accent={
            providerHealthStatus === "healthy"
              ? "success"
              : providerHealthStatus === "error"
                ? "error"
                : "info"
          }
          onClick={() => setActiveTab("providers")}
        />
        <AdminStatCard
          title="Failure & Fallback Rate"
          value={`${metrics.errorRate ?? 0}%`}
          subtitle={`${metrics.failedRequests || 0} errors • ${metrics.fallbackRequests || 0} fallbacks`}
          icon={<AlertTriangle className="size-5" />}
          accent={(metrics.failedRequests || 0) > 0 ? "error" : "success"}
          onClick={() => {
            setLogsStatusFilter("error");
            setActiveTab("logs");
          }}
        />
        <AdminStatCard
          title="Tracked SDK Tokens"
          value={metrics.tokens?.total ?? null}
          unavailableReason={
            !metrics.tokens?.trackingSupported
              ? "No Gemini usageMetadata tokens recorded yet"
              : undefined
          }
          subtitle={
            metrics.tokens?.trackingSupported
              ? `In: ${(metrics.tokens.input || 0).toLocaleString()} • Out: ${(metrics.tokens.output || 0).toLocaleString()}`
              : "Cost tracking: Rate table unconfigured"
          }
          icon={<Coins className="size-5" />}
          accent="info"
          onClick={() => setActiveTab("overview")}
        />
        <AdminStatCard
          title="Quota Alerts (75%+)"
          value={(metrics.usersNearLimit || 0) + (metrics.usersExceededLimit || 0)}
          subtitle={`${metrics.usersExceededLimit || 0} exceeded • ${metrics.restrictedUsersCount || 0} restricted`}
          icon={<Sliders className="size-5" />}
          accent={
            (metrics.usersExceededLimit || 0) > 0
              ? "error"
              : (metrics.usersNearLimit || 0) > 0
                ? "warning"
                : "primary"
          }
          onClick={() => {
            setUsersQuotaFilter("near_limit");
            setActiveTab("quotas");
          }}
        />
        <AdminStatCard
          title="Media & Voice Studio"
          value={`${(metrics.totalImageGenerations || 0).toLocaleString()} / ${(metrics.totalVoiceMinutes || 0).toLocaleString()}m`}
          subtitle="Monthly images generated / voice mins"
          icon={<ImageIcon className="size-5" />}
          accent="secondary"
          onClick={() => setActiveTab("features")}
        />
        <AdminStatCard
          title="AI Moderation Reports"
          value={(overview?.moderationReportsCount || 0).toLocaleString()}
          subtitle={`${overview?.openModerationReportsCount || 0} pending flagged items`}
          icon={<ShieldAlert className="size-5" />}
          accent={(overview?.openModerationReportsCount || 0) > 0 ? "warning" : "info"}
          onClick={() => setActiveTab("logs")}
        />
      </div>

      {/* Navigation Tabs + Date / Month Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-base-300/70 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`btn btn-sm gap-1.5 ${
                  active
                    ? "btn-primary"
                    : "btn-ghost border border-transparent hover:border-base-300 text-base-content/75"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`badge badge-xs ${
                      active ? "bg-primary-content/20 border-0 text-primary-content" : "badge-ghost"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as AiTimeRange)}
            aria-label="Time Range"
            className="select select-bordered select-sm text-xs"
          >
            {AI_RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Quota Month"
            className="input input-bordered input-sm text-xs"
          />
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2">
              <AdminChart
                title="AI Operational Traffic & Error Trend"
                subtitle="Observed backend AI executions (successes vs errors + local fallbacks)"
                data={trends}
                primaryLabel="Total Requests"
                secondaryLabel="Errors & Fallbacks"
                height={220}
              />
            </div>

            {/* Honest Token & Cost Telemetry Card */}
            <div className="admin-surface p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-base-content">
                    Token & Billing Transparency
                  </h3>
                  <AdminStatusBadge
                    status={
                      metrics.tokens?.trackingSupported
                        ? "active"
                        : "not_configured"
                    }
                  />
                </div>
                <p className="text-xs text-base-content/65 leading-relaxed">
                  Chatty records exact input, output, and total token metrics whenever Gemini responses provide <span className="font-mono">usageMetadata</span>. Procedural SVG, DiceBear, internal moderation, and local linguistic engines consume zero LLM tokens.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-base-200/55 border border-base-300/70 p-3">
                  <div className="text-base-content/55 text-[11px]">Input Tokens</div>
                  <div className="font-bold text-sm tabular-nums mt-0.5">
                    {metrics.tokens?.input !== null && metrics.tokens?.input !== undefined
                      ? metrics.tokens.input.toLocaleString()
                      : "Unavailable"}
                  </div>
                </div>
                <div className="rounded-xl bg-base-200/55 border border-base-300/70 p-3">
                  <div className="text-base-content/55 text-[11px]">Output Tokens</div>
                  <div className="font-bold text-sm tabular-nums mt-0.5">
                    {metrics.tokens?.output !== null && metrics.tokens?.output !== undefined
                      ? metrics.tokens.output.toLocaleString()
                      : "Unavailable"}
                  </div>
                </div>
                <div className="rounded-xl bg-base-200/55 border border-base-300/70 p-3">
                  <div className="text-base-content/55 text-[11px]">Tracked Calls</div>
                  <div className="font-bold text-sm tabular-nums mt-0.5">
                    {(metrics.tokens?.trackedRequests || 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-base-200/55 border border-base-300/70 p-3">
                  <div className="text-base-content/55 text-[11px]">Est. USD Cost</div>
                  <div className="font-semibold text-xs text-base-content/70 mt-1">
                    Rate unconfigured
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-base-200/40 border border-base-300/60 px-3 py-2 text-[11px] text-base-content/60">
                {metrics.costEstimation?.note}
              </div>
            </div>
          </div>

          {/* Feature Traffic Snapshot & Diagnostics Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="admin-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-base-content flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" /> Top AI Capabilities ({range})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("features")}
                  className="btn btn-xs btn-ghost text-primary"
                >
                  Manage Policies →
                </button>
              </div>
              <div className="space-y-2">
                {[...features]
                  .sort((a, b) => (b.metrics?.requests || 0) - (a.metrics?.requests || 0))
                  .slice(0, 6)
                  .map((f) => (
                    <div
                      key={f.key}
                      className="flex items-center justify-between rounded-xl border border-base-300/70 bg-base-200/35 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-base-content truncate">
                          {f.label}
                        </div>
                        <div className="text-[11px] text-base-content/55">
                          Provider: {f.provider} • Latency:{" "}
                          {f.metrics?.avgLatencyMs !== null
                            ? `${f.metrics.avgLatencyMs}ms`
                            : "—"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold tabular-nums">
                          {(f.metrics?.requests || 0).toLocaleString()} req
                        </span>
                        <AdminStatusBadge
                          status={f.effectivelyEnabled ? "active" : "disabled"}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="admin-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-base-content flex items-center gap-2">
                  <Mic className="size-4 text-secondary" /> Governance Snapshot
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("quotas")}
                  className="btn btn-xs btn-ghost text-primary"
                >
                  User Quotas →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-base-300/70 bg-base-200/40 p-3">
                  <div className="text-base-content/60">Active AI Users ({month})</div>
                  <div className="text-lg font-bold tabular-nums mt-0.5">
                    {(metrics.activeUsers || 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-base-300/70 bg-base-200/40 p-3">
                  <div className="text-base-content/60">Quota Enforcement</div>
                  <div className="text-sm font-bold mt-1">
                    {overview?.enforceUserQuotas ? "Strict (Blocks 100%)" : "Soft Monitoring"}
                  </div>
                </div>
                <div className="rounded-xl border border-base-300/70 bg-base-200/40 p-3">
                  <div className="text-base-content/60">Blocked / Rate-Limited</div>
                  <div className="text-lg font-bold tabular-nums text-warning mt-0.5">
                    {(metrics.blockedRequests || 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-base-300/70 bg-base-200/40 p-3">
                  <div className="text-base-content/60">Last Provider Check</div>
                  <div className="text-xs font-semibold mt-1">
                    {provider?.health?.lastCheckedAt
                      ? formatDateTime(provider.health.lastCheckedAt)
                      : "Not tested yet"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "providers" && (
        <AiProvidersTab
          provider={provider}
          providerSummary={overview?.providerSummary || {}}
          isSuperAdmin={isSuperAdmin}
          testingProvider={testingProvider}
          savingConfig={saving}
          onTestGemini={handleTestGemini}
          onSaveGeminiConfig={handleSaveGeminiConfig}
          onAbortInFlight={handleAbortInFlight}
        />
      )}

      {activeTab === "features" && (
        <AiFeaturesTab
          features={features}
          globalAiEnabled={globalAiEnabled}
          canManageFeatures={canManageFeatures}
          saving={saving}
          onUpdateFeature={handleUpdateFeaturePolicy}
        />
      )}

      {activeTab === "quotas" && (
        <AiQuotasUsersTab
          month={month}
          defaultQuotas={defaultQuotas}
          enforceUserQuotas={Boolean(overview?.enforceUserQuotas)}
          quotaWarningThresholds={overview?.quotaWarningThresholds || [50, 75, 90, 100]}
          features={features}
          usersRows={usersRows}
          pagination={usersPagination}
          loading={usersLoading}
          search={usersSearch}
          quotaFilter={usersQuotaFilter}
          canUpdateQuotas={canUpdateQuotas}
          canManageFeatures={canManageFeatures}
          isSuperAdmin={isSuperAdmin}
          saving={saving}
          onSearchChange={(val) => {
            setUsersSearch(val);
            setUsersPage(1);
          }}
          onQuotaFilterChange={(val) => {
            setUsersQuotaFilter(val);
            setUsersPage(1);
          }}
          onPageChange={setUsersPage}
          onSaveUserQuota={handleSaveUserQuota}
          onSaveGlobalDefaults={handleSaveGlobalQuotaDefaults}
          onSaveUserRestriction={handleSaveUserRestriction}
          onFetchUserDetail={async (uid) => {
            try {
              return (await adminApi.getAiUserDetail(uid, month)) as any;
            } catch (err) {
              toast.error(getErrorMessage(err, "Failed to load user AI details."));
              return null;
            }
          }}
        />
      )}

      {activeTab === "logs" && (
        <AiLogsDiagnosticsTab
          logs={logs}
          diagnostics={diagnostics}
          features={features}
          pagination={logsPagination}
          loading={logsLoading}
          search={logsSearch}
          statusFilter={logsStatusFilter}
          providerFilter={logsProviderFilter}
          featureFilter={logsFeatureFilter}
          failureFilter={logsFailureFilter}
          onSearchChange={(val) => {
            setLogsSearch(val);
            setLogsPage(1);
          }}
          onStatusFilterChange={(val) => {
            setLogsStatusFilter(val);
            setLogsPage(1);
          }}
          onProviderFilterChange={(val) => {
            setLogsProviderFilter(val);
            setLogsPage(1);
          }}
          onFeatureFilterChange={(val) => {
            setLogsFeatureFilter(val);
            setLogsPage(1);
          }}
          onFailureFilterChange={(val) => {
            setLogsFailureFilter(val);
            setLogsPage(1);
          }}
          onPageChange={setLogsPage}
        />
      )}

      {activeTab === "audit" && (
        <AiAuditTab
          logs={auditLogs}
          pagination={auditPagination}
          loading={auditLoading}
          search={auditSearch}
          onSearchChange={(val) => {
            setAuditSearch(val);
            setAuditPage(1);
          }}
          onPageChange={setAuditPage}
        />
      )}

      {/* Audited Global AI Assistant Kill-Switch Confirmation */}
      <AdminConfirmDialog
        open={globalToggleConfirmOpen}
        title={
          globalAiEnabled
            ? "Pause Global AI Assistant"
            : "Enable Global AI Assistant"
        }
        description={
          globalAiEnabled
            ? "Temporarily disables all user-facing AI capabilities across Chatty (`aiAssistantEnabled = false`). Quotas, conversation history, and feature policies are preserved."
            : "Re-enables Chatty AI capabilities globally according to active per-feature and provider policies."
        }
        confirmLabel={globalAiEnabled ? "Pause Global AI" : "Enable Global AI"}
        confirmVariant={globalAiEnabled ? "warning" : "primary"}
        requireReason
        loading={saving}
        onCancel={() => setGlobalToggleConfirmOpen(false)}
        onConfirm={handleToggleGlobalAi}
      />
    </div>
  );
};
