import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  PhoneCall,
  PhoneOff,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  Video,
  Wifi,
  WifiOff,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { AdminDetailsDrawer } from "../components/AdminDetailsDrawer";
import { AdminChart } from "../components/AdminChart";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { useAdminStore } from "../stores/useAdminStore";
import {
  formatDateTime,
  formatDurationSec,
  getErrorMessage,
} from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

type CallKind = "direct" | "group";
type TimeRange = "24h" | "7d" | "30d" | "90d" | "all";

const CALL_STATUS_META: Record<
  string,
  { label: string; badgeClass: string; prefix: string }
> = {
  completed: {
    label: "Completed",
    badgeClass: "badge-success",
    prefix: "OK",
  },
  accepted: {
    label: "Active",
    badgeClass: "badge-success",
    prefix: "LIVE",
  },
  active: {
    label: "Active",
    badgeClass: "badge-success",
    prefix: "LIVE",
  },
  ringing: {
    label: "Ringing",
    badgeClass: "badge-info",
    prefix: "RING",
  },
  initiated: {
    label: "Initiated",
    badgeClass: "badge-info",
    prefix: "INIT",
  },
  reconnecting: {
    label: "Reconnecting",
    badgeClass: "badge-warning",
    prefix: "SYNC",
  },
  missed: {
    label: "Missed",
    badgeClass: "badge-warning",
    prefix: "MISS",
  },
  rejected: {
    label: "Rejected",
    badgeClass: "badge-warning",
    prefix: "DECL",
  },
  busy: {
    label: "Busy",
    badgeClass: "badge-warning",
    prefix: "BUSY",
  },
  cancelled: {
    label: "Cancelled",
    badgeClass: "badge-ghost",
    prefix: "CANC",
  },
  failed: {
    label: "Failed",
    badgeClass: "badge-error",
    prefix: "FAIL",
  },
  ended_by_admin: {
    label: "Ended by Admin",
    badgeClass: "badge-error",
    prefix: "ADMIN",
  },
};

const renderCallStatusBadge = (row: Record<string, any>) => {
  const isAdminEnded =
    row?.endedByType === "admin" ||
    row?.reason === "terminated-by-admin" ||
    row?.endReason === "terminated-by-admin" ||
    row?.endReason === "calls-disabled-by-admin";
  const key = isAdminEnded
    ? "ended_by_admin"
    : String(row?.state || row?.status || "unknown").toLowerCase();
  const meta = CALL_STATUS_META[key] || {
    label: String(row?.status || row?.state || "Unknown"),
    badgeClass: "badge-ghost",
    prefix: "INFO",
  };
  return (
    <span
      className={`badge badge-sm ${meta.badgeClass} gap-1 font-medium whitespace-nowrap`}
    >
      <span className="text-[9px] font-bold opacity-75">{meta.prefix}</span>
      <span>{meta.label}</span>
    </span>
  );
};

const CopyCallIdButton: React.FC<{ callId: string }> = ({ callId }) => {
  const [copied, setCopied] = useState(false);
  const shortId =
    callId.length > 14 ? `${callId.slice(0, 8)}…${callId.slice(-4)}` : callId;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard?.writeText(callId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Unable to copy Call ID");
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Copy Call ID: ${callId}`}
      aria-label={`Copy Call ID ${callId}`}
      className="inline-flex items-center gap-1 font-mono text-[11px] text-base-content/75 hover:text-primary px-1.5 py-0.5 rounded bg-base-200/70 border border-base-300/70 transition-colors cursor-pointer"
    >
      <span>{shortId}</span>
      {copied ? (
        <Check className="size-3 text-success" />
      ) : (
        <Copy className="size-3 opacity-60" />
      )}
    </button>
  );
};

export const AdminCallsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();
  const canTerminate = hasPermission("calls.terminate");
  const socketConnected = useAdminStore((s) => s.socketConnected);

  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [kind, setKind] = useState<CallKind>("direct");
  const [range, setRange] = useState<TimeRange>("7d");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [sortBy, setSortBy] = useState("startedAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [tickNow, setTickNow] = useState(() => Date.now());
  const [exporting, setExporting] = useState(false);

  const [terminateTarget, setTerminateTarget] = useState<{
    callId: string;
    kind: CallKind;
    label: string;
  } | null>(null);
  const [terminating, setTerminating] = useState(false);

  const [detailCall, setDetailCall] = useState<Record<string, any> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Debounce search input cleanly
  useEffect(() => {
    const t = setTimeout(() => {
      setUserSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Live timer tick every second while active calls exist
  const activeDirect: any[] = data?.activeCalls?.direct || [];
  const activeGroup: any[] = data?.activeCalls?.group || [];
  const hasLiveCalls = activeDirect.length + activeGroup.length > 0;

  useEffect(() => {
    if (!hasLiveCalls) return;
    const timer = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasLiveCalls]);

  const loadCalls = useCallback(
    async (silent = false) => {
      if (!silent && !data) setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const res = await adminApi.getCallsOverview({
          kind,
          range,
          status: statusFilter || undefined,
          type: typeFilter || undefined,
          userSearch: userSearch || undefined,
          sortBy,
          sortOrder,
          page,
          limit: 20,
        });
        setData(res);
        setLastUpdatedAt(new Date());
      } catch (err) {
        setError(getErrorMessage(err, "Failed to load call operations console."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, range, statusFilter, typeFilter, userSearch, sortBy, sortOrder, page],
  );

  useEffect(() => {
    loadCalls();
  }, [loadCalls]);

  // Auto-refresh interval when enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadCalls(true);
    }, 10_000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadCalls]);

  // Real-time /admin/calls Socket.IO updates
  useEffect(() => {
    const onCallEvent = () => {
      loadCalls(true);
    };
    window.addEventListener("chatty:admin-calls-updated", onCallEvent);
    window.addEventListener("chatty:admin-settings-updated", onCallEvent);
    return () => {
      window.removeEventListener("chatty:admin-calls-updated", onCallEvent);
      window.removeEventListener("chatty:admin-settings-updated", onCallEvent);
    };
  }, [loadCalls]);

  const openDetails = useCallback(
    async (rowId: string, rowKind: CallKind) => {
      setDrawerOpen(true);
      setDetailLoading(true);
      setDetailCall(null);
      try {
        const details = await adminApi.getCallDetails(rowId, rowKind);
        setDetailCall(details);
      } catch (err) {
        toast.error(getErrorMessage(err, "Failed to fetch call details."));
        setDrawerOpen(false);
      } finally {
        setDetailLoading(false);
      }
    },
    [],
  );

  const handleTerminate = async (reason: string) => {
    if (!terminateTarget) return;
    setTerminating(true);
    try {
      await adminApi.endCallByAdmin(terminateTarget.callId, {
        kind: terminateTarget.kind,
        reason,
      });
      toast.success("Call terminated and participants notified.");
      setTerminateTarget(null);
      if (drawerOpen && detailCall?.callId === terminateTarget.callId) {
        openDetails(terminateTarget.callId, terminateTarget.kind);
      }
      await loadCalls(true);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to terminate active call."));
    } finally {
      setTerminating(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await adminApi.exportCallsCsv({
        kind,
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        userSearch: userSearch || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chatty-${kind}-calls-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Call history CSV exported.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to export call records."));
    } finally {
      setExporting(false);
    }
  };

  const handleSort = (columnKey: string) => {
    if (sortBy === columnKey) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(columnKey);
      setSortOrder("desc");
    }
    setPage(1);
  };

  const summary = useMemo(() => data?.summary || {}, [data?.summary]);
  const charts = useMemo(() => data?.charts || {}, [data?.charts]);
  const historyItems: any[] = data?.history?.items || [];

  const volumeChartSeries = useMemo(
    () =>
      (charts.callsOverTime || []).map((p: any) => ({
        label: p.label,
        value: p.completed || 0,
        secondaryValue: p.total || 0,
      })),
    [charts.callsOverTime],
  );

  const durationChartSeries = useMemo(
    () =>
      (charts.durationBuckets || []).map((b: any) => ({
        label: b.bucket,
        value: b.count || 0,
      })),
    [charts.durationBuckets],
  );

  const peakHoursSeries = useMemo(
    () =>
      (charts.peakCallHours || []).map((h: any) => ({
        label: h.hour,
        value: h.count || 0,
      })),
    [charts.peakCallHours],
  );

  const qualityTrendSeries = useMemo(
    () =>
      (charts.qualityTrend || []).map((q: any) => ({
        label: q.label,
        value: q.qualityScore ?? 0,
        secondaryValue: q.avgRttMs ?? undefined,
      })),
    [charts.qualityTrend],
  );

  const columns: TableColumn<any>[] = useMemo(() => {
    if (kind === "group") {
      return [
        {
          key: "callId",
          header: "Call ID",
          render: (c) => <CopyCallIdButton callId={String(c.callId || c._id)} />,
        },
        {
          key: "group",
          header: "Group & Host",
          render: (c) => (
            <div className="min-w-0">
              <p className="font-semibold text-xs text-base-content truncate max-w-44">
                {c.groupId?.name || "Unnamed Group"}
              </p>
              <p className="text-[11px] text-base-content/55 truncate max-w-44">
                Host: {c.hostId?.fullName || c.startedBy?.fullName || "Unknown"}
              </p>
            </div>
          ),
        },
        {
          key: "type",
          header: "Media",
          render: (c) => (
            <span className="inline-flex items-center gap-1 text-xs capitalize text-base-content/80">
              {c.type === "video" ? (
                <Video className="size-3.5 text-primary" />
              ) : (
                <PhoneCall className="size-3.5 text-info" />
              )}
              {c.type}
            </span>
          ),
        },
        {
          key: "participants",
          header: "Participants",
          render: (c) => (
            <span className="text-xs tabular-nums">
              {c.participants?.length || 0} (peak {c.maxParticipants || 1})
            </span>
          ),
        },
        {
          key: "status",
          header: "Status",
          sortable: true,
          render: (c) => renderCallStatusBadge(c),
        },
        {
          key: "duration",
          header: "Duration",
          sortable: true,
          render: (c) => (
            <span className="tabular-nums text-xs">
              {formatDurationSec(c.duration)}
            </span>
          ),
        },
        {
          key: "startedAt",
          header: "Started At",
          sortable: true,
          render: (c) => (
            <span className="text-xs text-base-content/65 whitespace-nowrap">
              {formatDateTime(c.startedAt)}
            </span>
          ),
        },
        {
          key: "actions",
          header: "",
          render: (c) => (
            <button
              type="button"
              onClick={() => openDetails(String(c.callId || c._id), "group")}
              className="btn btn-ghost btn-xs rounded-lg gap-1"
            >
              <Eye className="size-3.5" />
              Details
            </button>
          ),
        },
      ];
    }

    return [
      {
        key: "callId",
        header: "Call ID",
        render: (c) => <CopyCallIdButton callId={String(c.callId || c._id)} />,
      },
      {
        key: "participants",
        header: "Participants",
        render: (c) => (
          <div className="min-w-0">
            <p className="text-xs font-semibold text-base-content truncate max-w-52">
              {c.callerId?.fullName || "Unknown"} →{" "}
              {c.receiverId?.fullName || "Unknown"}
            </p>
            <p className="text-[11px] text-base-content/55 truncate max-w-52">
              {c.callerId?.username ? `@${c.callerId.username}` : ""}
              {c.callerId?.username && c.receiverId?.username ? " · " : ""}
              {c.receiverId?.username ? `@${c.receiverId.username}` : ""}
            </p>
          </div>
        ),
      },
      {
        key: "type",
        header: "Media",
        render: (c) => (
          <span className="inline-flex items-center gap-1 text-xs capitalize text-base-content/80">
            {c.type === "video" ? (
              <Video className="size-3.5 text-primary" />
            ) : (
              <PhoneCall className="size-3.5 text-info" />
            )}
            {c.type}
          </span>
        ),
      },
      {
        key: "status",
        header: "Status",
        sortable: true,
        render: (c) => renderCallStatusBadge(c),
      },
      {
        key: "connectionType",
        header: "Path & Quality",
        render: (c) => {
          const score = c.qualitySummary?.qualityScore;
          const mode = c.connectionType || c.qualitySummary?.candidateType || "unknown";
          return (
            <div className="text-xs flex items-center gap-1.5">
              <span className="badge badge-xs badge-outline capitalize">{mode}</span>
              {score !== null && score !== undefined ? (
                <span className="tabular-nums font-medium text-base-content/80">
                  {score}/100
                </span>
              ) : (
                <span className="text-base-content/40">—</span>
              )}
            </div>
          );
        },
      },
      {
        key: "duration",
        header: "Duration",
        sortable: true,
        render: (c) => (
          <span className="tabular-nums text-xs">
            {formatDurationSec(c.duration)}
          </span>
        ),
      },
      {
        key: "startedAt",
        header: "Started At",
        sortable: true,
        render: (c) => (
          <span className="text-xs text-base-content/65 whitespace-nowrap">
            {formatDateTime(c.startedAt)}
          </span>
        ),
      },
      {
        key: "actions",
        header: "",
        render: (c) => (
          <button
            type="button"
            onClick={() => openDetails(String(c.callId || c._id), "direct")}
            className="btn btn-ghost btn-xs rounded-lg gap-1"
          >
            <Eye className="size-3.5" />
            Details
          </button>
        ),
      },
    ];
  }, [kind, openDetails]);

  const computeElapsedSec = (iso?: string | null) => {
    if (!iso) return 0;
    const ms = new Date(iso).getTime();
    if (Number.isNaN(ms)) return 0;
    return Math.max(0, Math.floor((tickNow - ms) / 1000));
  };

  const successRateSubtitle =
    summary.successRateDeltaPercent !== null &&
    summary.successRateDeltaPercent !== undefined
      ? `${summary.successRateDeltaPercent >= 0 ? "+" : ""}${summary.successRateDeltaPercent}% vs prev (${summary.previousPeriodSuccessRatePercent ?? 0}%)`
      : `${summary.completedCount || 0} completed calls`;

  const durationValue =
    summary.avgCompletedDurationSec !== null &&
    summary.avgCompletedDurationSec !== undefined
      ? formatDurationSec(summary.avgCompletedDurationSec)
      : "No completed calls yet";

  const durationSubtitle =
    summary.avgCompletedDurationSec !== null &&
    summary.avgCompletedDurationSec !== undefined
      ? `P95: ${formatDurationSec(summary.p95CompletedDurationSec)} · Total: ${formatDurationSec(summary.totalCompletedDurationSec)}`
      : "Waiting for completed call duration data";

  const qualityBandLabel = (band?: string) => {
    if (band === "excellent") return "Excellent";
    if (band === "good") return "Good";
    if (band === "poor") return "Poor";
    return "Not Supported";
  };

  const qualityBandBadgeClass = (band?: string) => {
    if (band === "excellent") return "badge-success";
    if (band === "good") return "badge-info";
    if (band === "poor") return "badge-error";
    return "badge-ghost";
  };

  const telemetryState: string =
    summary.telemetryState ||
    ((summary.liveCount ?? 0) === 0 && !summary.qualitySummary
      ? "no_active_calls"
      : (summary.liveCount ?? 0) > 0 && !summary.qualitySummary
        ? "waiting_for_telemetry"
        : summary.telemetryStale
          ? "stale"
          : summary.qualitySummary
            ? "active"
            : "no_active_calls");

  const qualityValue =
    telemetryState === "stale"
      ? "Telemetry Stale"
      : telemetryState === "waiting_for_telemetry"
        ? "Waiting"
        : telemetryState === "no_active_calls"
          ? "Idle"
          : summary.avgQualityScore !== null && summary.avgQualityScore !== undefined
            ? `${qualityBandLabel(summary.overallQualityBand)} (${summary.avgQualityScore})`
            : "Waiting";

  const qualitySubtitle =
    telemetryState === "no_active_calls"
      ? "No active WebRTC calls"
      : telemetryState === "waiting_for_telemetry"
        ? "Waiting for WebRTC telemetry"
        : telemetryState === "stale"
          ? `Last received: ${summary.lastTelemetryAt ? formatDateTime(summary.lastTelemetryAt) : "unknown"}`
          : `RTT ${summary.avgRttMs !== null && summary.avgRttMs !== undefined ? `${summary.avgRttMs}ms` : "Not Supported"} · Jitter ${summary.avgJitterMs !== null && summary.avgJitterMs !== undefined ? `${summary.avgJitterMs}ms` : "Not Supported"} · Loss ${summary.avgPacketLossPercent !== null && summary.avgPacketLossPercent !== undefined ? `${summary.avgPacketLossPercent}%` : "Not Supported"}`;

  const totalMediaCount = (summary.audioCount || 0) + (summary.videoCount || 0);
  const audioPct = totalMediaCount
    ? Math.round(((summary.audioCount || 0) / totalMediaCount) * 100)
    : 0;
  const videoPct = totalMediaCount ? 100 - audioPct : 0;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Calls & WebRTC"
        description="Super Admin real-time voice/video call operations, TURN & signaling health, quality telemetry, and audited controls."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="badge badge-sm badge-primary badge-outline gap-1">
              <Radio className="size-3 animate-pulse" />
              {summary.liveCount ?? 0} Live
            </span>
            <span
              className={`badge badge-sm badge-outline gap-1 ${
                socketConnected ? "badge-success" : "badge-warning"
              }`}
            >
              {socketConnected ? (
                <Wifi className="size-3" />
              ) : (
                <WifiOff className="size-3" />
              )}
              {socketConnected ? "Live Stream" : "Reconnecting"}
            </span>
            <span
              className={`badge badge-sm badge-outline ${
                summary.turnOperational ? "badge-success" : "badge-warning"
              }`}
            >
              {summary.turnOperational
                ? "TURN Operational"
                : summary.turnConfigured
                  ? "TURN Misconfigured"
                  : "TURN Not Configured"}
            </span>
            <span
              className={`badge badge-sm badge-outline ${
                summary.signalingHealth?.sweeperRunning
                  ? "badge-success"
                  : "badge-warning"
              }`}
            >
              Signaling:{" "}
              {summary.signalingHealth?.sweeperRunning ? "Healthy" : "Degraded"}
            </span>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {lastUpdatedAt && (
              <span className="text-[11px] text-base-content/55 hidden sm:inline">
                Updated {lastUpdatedAt.toLocaleTimeString()}
              </span>
            )}
            <select
              aria-label="Analytics time range"
              value={range}
              onChange={(e) => {
                setRange(e.target.value as TimeRange);
                setPage(1);
              }}
              className="select select-sm select-bordered rounded-xl bg-base-100 text-xs"
            >
              <option value="24h">Last 24 hours</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="all">All time</option>
            </select>
            <label className="btn btn-sm btn-ghost rounded-xl gap-1.5 cursor-pointer border border-base-300/70">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="checkbox checkbox-xs checkbox-primary"
              />
              <span className="text-xs">Auto 10s</span>
            </label>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="btn btn-sm btn-outline rounded-xl gap-1.5"
            >
              <Download className="size-3.5" />
              {exporting ? "Exporting..." : "Export CSV"}
            </button>
            <button
              type="button"
              onClick={() => loadCalls(false)}
              className="btn btn-sm btn-outline rounded-xl gap-1.5"
            >
              <RefreshCw
                className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        }
      />

      {/* Operational Health & Security Alerts */}
      <div className="space-y-2.5">
        {summary.callsEnabled === false && (
          <div
            role="alert"
            className="alert alert-error rounded-xl text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 shrink-0" />
              <span>
                <strong>Audio & Video Calling is currently disabled</strong>{" "}
                platform-wide by administrator settings. New invites and media
                signaling are blocked.
              </span>
            </div>
            <Link to="/admin/settings" className="btn btn-xs btn-outline">
              Open Settings
            </Link>
          </div>
        )}

        {summary.turnWarning && (
          <div
            role="status"
            className="alert alert-warning rounded-xl text-xs flex items-center gap-2"
          >
            <AlertTriangle className="size-4 shrink-0" />
            <span>{summary.turnWarning}</span>
          </div>
        )}

        {data && summary.signalingHealth?.sweeperRunning === false && (
          <div
            role="status"
            className="alert alert-warning rounded-xl text-xs flex items-center gap-2"
          >
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              Background stale-call cleanup sweeper is currently inactive (
              {summary.signalingHealth?.coordinationMode || "unknown"}).
            </span>
          </div>
        )}
      </div>

      {/* 6 Enterprise KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <AdminStatCard
          title="Live Calls Now"
          value={summary.liveCount ?? 0}
          subtitle={`${summary.activeDirectCallsCount ?? 0} 1:1 · ${summary.activeGroupCallsCount ?? 0} group`}
          icon={<PhoneCall className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Total Calls"
          value={summary.totalCalls ?? 0}
          subtitle={`24h: ${summary.last24hCalls ?? 0} · 7d: ${summary.last7dCalls ?? 0}`}
          icon={<Users className="size-5" />}
          accent="info"
        />
        <AdminStatCard
          title="Success Rate"
          value={
            summary.successRatePercent !== null &&
            summary.successRatePercent !== undefined
              ? `${summary.successRatePercent}%`
              : "—"
          }
          subtitle={successRateSubtitle}
          icon={<Activity className="size-5" />}
          accent="success"
        />
        <AdminStatCard
          title="Avg & P95 Duration"
          value={durationValue}
          subtitle={durationSubtitle}
          icon={<Clock className="size-5" />}
          accent="secondary"
        />
        <AdminStatCard
          title="Unanswered / Failed"
          value={summary.failedAndDroppedCount ?? 0}
          subtitle={`Fail ${summary.failedCount ?? 0} · Miss ${summary.missedCount ?? 0} · Decl ${summary.rejectedCount ?? 0}`}
          icon={<PhoneOff className="size-5" />}
          accent="warning"
        />
        <AdminStatCard
          title="WebRTC Quality"
          value={qualityValue}
          subtitle={qualitySubtitle}
          icon={<Video className="size-5" />}
          accent={
            telemetryState === "stale"
              ? "warning"
              : summary.overallQualityBand === "poor"
                ? "error"
                : summary.overallQualityBand === "excellent"
                  ? "success"
                  : "info"
          }
        />
      </div>

      {/* Detailed WebRTC Quality & Telemetry Operations Panel */}
      <div className="admin-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-base-content flex items-center gap-2">
              <Activity className="size-4 text-primary" />
              WebRTC Quality & Telemetry
            </h2>
            <p className="text-xs text-base-content/55 mt-0.5">
              Real-time RTCPeerConnection.getStats() network, audio, video, and connection quality metrics.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`badge badge-sm ${
                telemetryState === "active"
                  ? "badge-success"
                  : telemetryState === "stale"
                    ? "badge-warning"
                    : telemetryState === "waiting_for_telemetry"
                      ? "badge-info"
                      : "badge-ghost"
              }`}
            >
              {telemetryState === "active"
                ? "Telemetry Active"
                : telemetryState === "stale"
                  ? "Telemetry Stale"
                  : telemetryState === "waiting_for_telemetry"
                    ? "Waiting for WebRTC telemetry"
                    : "No active WebRTC calls"}
            </span>
            {summary.lastTelemetryAt && (
              <span className="text-[11px] text-base-content/60">
                Last sample: {formatDateTime(summary.lastTelemetryAt)}
              </span>
            )}
          </div>
        </div>

        {loading && !data ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="skeleton h-16 rounded-xl" />
            ))}
          </div>
        ) : telemetryState === "no_active_calls" && !summary.qualitySummary ? (
          <div className="rounded-xl border border-dashed border-base-300 py-6 text-center text-xs text-base-content/60">
            No active WebRTC calls. Quality telemetry will stream automatically when a 1:1 or group call connects.
          </div>
        ) : telemetryState === "waiting_for_telemetry" ? (
          <div className="rounded-xl border border-dashed border-info/40 bg-info/5 py-6 text-center text-xs text-base-content/75">
            Waiting for WebRTC telemetry from connected peer(s)…
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-11 gap-2.5 text-xs tabular-nums">
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Avg RTT</span>
                <span className="font-bold">
                  {summary.avgRttMs !== null && summary.avgRttMs !== undefined
                    ? `${summary.avgRttMs} ms`
                    : "Not Supported"}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Avg Jitter</span>
                <span className="font-bold">
                  {summary.avgJitterMs !== null && summary.avgJitterMs !== undefined
                    ? `${summary.avgJitterMs} ms`
                    : "Not Supported"}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Packet Loss</span>
                <span className="font-bold">
                  {summary.avgPacketLossPercent !== null &&
                  summary.avgPacketLossPercent !== undefined
                    ? `${summary.avgPacketLossPercent}%`
                    : "Not Supported"}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Incoming Bitrate</span>
                <span className="font-bold">
                  {summary.incomingBitrateKbps !== null &&
                  summary.incomingBitrateKbps !== undefined
                    ? `${summary.incomingBitrateKbps} kbps`
                    : "Not Supported"}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Outgoing Bitrate</span>
                <span className="font-bold">
                  {summary.outgoingBitrateKbps !== null &&
                  summary.outgoingBitrateKbps !== undefined
                    ? `${summary.outgoingBitrateKbps} kbps`
                    : "Not Supported"}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Video FPS</span>
                <span className="font-bold">
                  {summary.avgFps !== null && summary.avgFps !== undefined
                    ? `${summary.avgFps} fps`
                    : "Not Supported"}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Audio Quality</span>
                <span className={`badge badge-xs mt-1 ${qualityBandBadgeClass(summary.audioQualityBand)}`}>
                  {qualityBandLabel(summary.audioQualityBand)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Video Quality</span>
                <span className={`badge badge-xs mt-1 ${qualityBandBadgeClass(summary.videoQualityBand)}`}>
                  {qualityBandLabel(summary.videoQualityBand)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Active Connections</span>
                <span className="font-bold">{summary.activeWebRtcConnections ?? 0}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Failed Connections</span>
                <span className="font-bold">{summary.failedConnections ?? 0}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-base-200/45 border border-base-300/70">
                <span className="text-[11px] text-base-content/55 block">Conn. Success Rate</span>
                <span className="font-bold">
                  {summary.connectionSuccessRatePercent !== null &&
                  summary.connectionSuccessRatePercent !== undefined
                    ? `${summary.connectionSuccessRatePercent}%`
                    : "—"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-base-content/55 pt-1">
              <span>
                Thresholds — Excellent: RTT &lt;{summary.qualityThresholds?.rttExcellentMaxMs ?? 100}ms,
                Jitter &lt;{summary.qualityThresholds?.jitterExcellentMaxMs ?? 20}ms,
                Loss &lt;{summary.qualityThresholds?.lossExcellentMaxPct ?? 1}% ·
                Good: RTT ≤{summary.qualityThresholds?.rttGoodMaxMs ?? 200}ms,
                Jitter ≤{summary.qualityThresholds?.jitterGoodMaxMs ?? 30}ms,
                Loss ≤{summary.qualityThresholds?.lossGoodMaxPct ?? 3}%
              </span>
              <span>
                Direct: {summary.qualitySummary?.directConnectionCount ?? 0} · Relayed:{" "}
                {summary.qualitySummary?.relayedConnectionCount ?? 0}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Live Now Operations Panel */}
      <div className="admin-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-base-content flex items-center gap-2">
              <Radio className="size-4 text-success" />
              Live Call Monitor
            </h2>
            <p className="text-xs text-base-content/55 mt-0.5">
              Real-time 1:1 and group signaling sessions with live duration timers
              and audited termination controls.
            </p>
          </div>
          <span className="badge badge-sm badge-outline tabular-nums">
            {activeDirect.length + activeGroup.length} active
          </span>
        </div>

        {!hasLiveCalls ? (
          <div className="rounded-xl border border-dashed border-base-300 py-8 text-center text-xs text-base-content/60">
            No active calls at this moment.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {activeDirect.map((c: any) => (
              <div
                key={c.callId}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-base-200/45 border border-base-300/70"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge badge-xs badge-primary">1:1 {c.type}</span>
                    {renderCallStatusBadge(c)}
                    <CopyCallIdButton callId={String(c.callId)} />
                  </div>
                  <p className="text-xs font-semibold text-base-content truncate">
                    {c.caller?.fullName || c.callerId} →{" "}
                    {c.receiver?.fullName || c.receiverId}
                  </p>
                  <p className="text-[11px] text-base-content/60 flex flex-wrap items-center gap-2 tabular-nums">
                    <span>
                      Elapsed:{" "}
                      {formatDurationSec(
                        computeElapsedSec(c.answeredAt || c.startedAt),
                      )}
                    </span>
                    <span>·</span>
                    <span className="capitalize">Path: {c.connectionType || "unknown"}</span>
                    {c.qualitySummary?.qualityScore != null && (
                      <>
                        <span>·</span>
                        <span>Quality {c.qualitySummary.qualityScore}/100</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openDetails(String(c.callId), "direct")}
                    className="btn btn-xs btn-ghost rounded-lg"
                    title="Inspect live call"
                  >
                    <Eye className="size-3.5" />
                  </button>
                  {canTerminate && (
                    <button
                      type="button"
                      onClick={() =>
                        setTerminateTarget({
                          callId: String(c.callId),
                          kind: "direct",
                          label: `${c.caller?.fullName || c.callerId} → ${c.receiver?.fullName || c.receiverId}`,
                        })
                      }
                      className="btn btn-xs btn-error btn-outline rounded-lg gap-1"
                    >
                      <PhoneOff className="size-3" />
                      Force End
                    </button>
                  )}
                </div>
              </div>
            ))}

            {activeGroup.map((g: any) => (
              <div
                key={g.callId}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-base-200/45 border border-base-300/70"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge badge-xs badge-secondary">
                      Group {g.type}
                    </span>
                    {renderCallStatusBadge(g)}
                    <CopyCallIdButton callId={String(g.callId)} />
                  </div>
                  <p className="text-xs font-semibold text-base-content truncate">
                    {g.groupName || g.group?.name || `Group ${g.groupId}`}
                  </p>
                  <p className="text-[11px] text-base-content/60 flex flex-wrap items-center gap-2 tabular-nums">
                    <span>{g.participantCount ?? 0} participants</span>
                    <span>·</span>
                    <span>
                      Elapsed:{" "}
                      {formatDurationSec(
                        computeElapsedSec(g.answeredAt || g.startedAt),
                      )}
                    </span>
                    {g.host?.fullName && (
                      <>
                        <span>·</span>
                        <span>Host: {g.host.fullName}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openDetails(String(g.callId), "group")}
                    className="btn btn-xs btn-ghost rounded-lg"
                    title="Inspect live group call"
                  >
                    <Eye className="size-3.5" />
                  </button>
                  {canTerminate && (
                    <button
                      type="button"
                      onClick={() =>
                        setTerminateTarget({
                          callId: String(g.callId),
                          kind: "group",
                          label: g.groupName || String(g.groupId),
                        })
                      }
                      className="btn btn-xs btn-error btn-outline rounded-lg gap-1"
                    >
                      <PhoneOff className="size-3" />
                      Force End
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Analytics Visualizations */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <AdminChart
          title="Call Volume & Completions Over Time"
          subtitle="Completed vs total calls across selected time window"
          data={volumeChartSeries}
          primaryLabel="Completed"
          secondaryLabel="Total"
          height={190}
        />
        <AdminChart
          title="Completed Call Duration Distribution"
          subtitle="Session length breakdown across completed calls"
          data={durationChartSeries}
          primaryLabel="Calls"
          height={190}
        />
        <AdminChart
          title="Peak Calling Hours (UTC)"
          subtitle="24-hour signaling demand distribution"
          data={peakHoursSeries}
          primaryLabel="Calls"
          height={180}
        />
        <AdminChart
          title="WebRTC Quality Score & Latency Trend"
          subtitle={
            qualityTrendSeries.length > 0
              ? "Aggregated session quality score (0–100) vs average RTT (ms)"
              : "Collecting data — quality telemetry chart populates once calls submit stats"
          }
          data={qualityTrendSeries}
          primaryLabel="Quality Score"
          secondaryLabel="Avg RTT (ms)"
          height={180}
        />
      </div>

      {/* Media Mix & Failure / End Reason Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="admin-surface p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-base-content">
              Audio vs Video Distribution
            </h3>
            <span className="text-xs text-base-content/55 tabular-nums">
              {totalMediaCount} total calls
            </span>
          </div>
          <div className="space-y-2.5">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <PhoneCall className="size-3.5 text-info" /> Audio Calls
                </span>
                <span className="tabular-nums font-semibold">
                  {summary.audioCount ?? 0} ({audioPct}%)
                </span>
              </div>
              <progress
                className="progress progress-info w-full h-2"
                value={audioPct}
                max={100}
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <Video className="size-3.5 text-primary" /> Video Calls
                </span>
                <span className="tabular-nums font-semibold">
                  {summary.videoCount ?? 0} ({videoPct}%)
                </span>
              </div>
              <progress
                className="progress progress-primary w-full h-2"
                value={videoPct}
                max={100}
              />
            </div>
          </div>
        </div>

        <div className="admin-surface p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-bold text-base-content">
            Top Non-Completed / End Reasons
          </h3>
          {(charts.endReasonBreakdown || []).length === 0 ? (
            <p className="text-xs text-base-content/55 py-3">
              No failed, missed, or rejected call reasons recorded in this range.
            </p>
          ) : (
            <div className="space-y-2">
              {(charts.endReasonBreakdown || []).map((item: any) => (
                <div
                  key={item.reason}
                  className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-base-200/50 border border-base-300/60"
                >
                  <span className="font-mono text-[11px] truncate max-w-64">
                    {item.reason}
                  </span>
                  <span className="badge badge-sm badge-ghost tabular-nums font-semibold">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* History Tabs & Filters */}
      <AdminTableToolbar
        search={
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="tabs tabs-boxed bg-base-200/70 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => {
                  setKind("direct");
                  setPage(1);
                }}
                className={`tab tab-sm rounded-lg ${
                  kind === "direct" ? "tab-active font-semibold" : ""
                }`}
              >
                1:1 Call History
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind("group");
                  setPage(1);
                }}
                className={`tab tab-sm rounded-lg ${
                  kind === "group" ? "tab-active font-semibold" : ""
                }`}
              >
                Group Call History
              </button>
            </div>

            <div className="relative flex-1 min-w-44 max-w-xs">
              <Search className="size-3.5 text-base-content/45 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search user, group, or Call ID..."
                aria-label="Search call history"
                className="input input-sm input-bordered w-full pl-8 rounded-xl bg-base-100 text-xs"
              />
            </div>
          </div>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <AdminFilter
              label="Media"
              value={typeFilter}
              onChange={(v) => {
                setTypeFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All", value: "" },
                { label: "Audio", value: "audio" },
                { label: "Video", value: "video" },
              ]}
            />
            <AdminFilter
              label="Status"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All", value: "" },
                { label: "Completed", value: "completed" },
                { label: "Missed", value: "missed" },
                { label: "Rejected", value: "rejected" },
                { label: "Busy", value: "busy" },
                { label: "Cancelled", value: "cancelled" },
                { label: "Failed", value: "failed" },
              ]}
            />
          </div>
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={() => loadCalls(false)} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={historyItems}
          rowKey={(c) => c.id || c._id || c.callId}
          loading={loading}
          pagination={data?.history?.pagination}
          onPageChange={setPage}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          emptyTitle="No call history recorded"
          emptyDescription="Adjust filters or time range to inspect older 1:1 or group call logs."
        />
      )}

      {/* Call Details Drawer */}
      <AdminDetailsDrawer
        open={drawerOpen}
        title={
          detailCall?.kind === "group"
            ? "Group Call Inspection"
            : "1:1 Call Inspection"
        }
        subtitle={detailCall?.callId ? `Call ID: ${detailCall.callId}` : undefined}
        onClose={() => setDrawerOpen(false)}
        footer={
          detailCall &&
          canTerminate &&
          ["initiated", "ringing", "accepted", "reconnecting"].includes(
            String(detailCall.status || ""),
          ) ? (
            <button
              type="button"
              onClick={() =>
                setTerminateTarget({
                  callId: String(detailCall.callId),
                  kind: detailCall.kind === "group" ? "group" : "direct",
                  label: String(detailCall.callId),
                })
              }
              className="btn btn-sm btn-error rounded-xl gap-1.5"
            >
              <PhoneOff className="size-4" />
              Force End Call
            </button>
          ) : undefined
        }
      >
        {detailLoading ? (
          <div className="space-y-3 py-6">
            <div className="skeleton h-16 w-full rounded-xl" />
            <div className="skeleton h-28 w-full rounded-xl" />
            <div className="skeleton h-32 w-full rounded-xl" />
          </div>
        ) : !detailCall ? (
          <p className="text-xs text-base-content/60">
            Select a call record to inspect timeline and telemetry.
          </p>
        ) : (
          <div className="space-y-5 text-xs">
            <div className="p-3.5 rounded-xl bg-base-200/50 border border-base-300/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {renderCallStatusBadge(detailCall)}
                <CopyCallIdButton
                  callId={String(detailCall.callId || detailCall.id)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>
                  <span className="text-base-content/55 block">Media Type</span>
                  <span className="font-semibold capitalize">{detailCall.type}</span>
                </div>
                <div>
                  <span className="text-base-content/55 block">Duration</span>
                  <span className="font-semibold tabular-nums">
                    {formatDurationSec(detailCall.duration)}
                  </span>
                </div>
                <div>
                  <span className="text-base-content/55 block">Started</span>
                  <span className="font-medium">
                    {formatDateTime(detailCall.startedAt)}
                  </span>
                </div>
                <div>
                  <span className="text-base-content/55 block">Ended</span>
                  <span className="font-medium">
                    {detailCall.endedAt ? formatDateTime(detailCall.endedAt) : "Live"}
                  </span>
                </div>
                <div>
                  <span className="text-base-content/55 block">Ended By</span>
                  <span className="font-medium capitalize">
                    {detailCall.endedByType || "—"}{" "}
                    {detailCall.endedBy?.fullName
                      ? `(${detailCall.endedBy.fullName})`
                      : ""}
                  </span>
                </div>
                <div>
                  <span className="text-base-content/55 block">End Reason</span>
                  <span className="font-mono">{detailCall.endReason || "—"}</span>
                </div>
              </div>
            </div>

            {detailCall.kind === "group" ? (
              <div className="space-y-2">
                <h4 className="font-bold text-base-content">
                  Group & Participants ({detailCall.participants?.length || 0} / peak{" "}
                  {detailCall.maxParticipants || 1})
                </h4>
                <div className="p-3 rounded-xl bg-base-200/40 border border-base-300/70 space-y-1.5">
                  <p className="font-semibold">
                    {detailCall.groupId?.name || "Unnamed Group"}
                  </p>
                  <p className="text-base-content/60">
                    Current Host:{" "}
                    {detailCall.hostId?.fullName ||
                      detailCall.startedBy?.fullName ||
                      "Unknown"}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(detailCall.participants || []).map((p: any) => (
                      <span
                        key={String(p._id || p)}
                        className="badge badge-xs badge-outline"
                      >
                        {p.fullName || p.username || String(p)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <h4 className="font-bold text-base-content">
                  Participants & Hold Metrics
                </h4>
                <div className="p-3 rounded-xl bg-base-200/40 border border-base-300/70 space-y-1.5">
                  <p>
                    <span className="text-base-content/55">Caller:</span>{" "}
                    <span className="font-semibold">
                      {detailCall.callerId?.fullName || "Unknown"}
                    </span>
                  </p>
                  <p>
                    <span className="text-base-content/55">Receiver:</span>{" "}
                    <span className="font-semibold">
                      {detailCall.receiverId?.fullName || "Unknown"}
                    </span>
                  </p>
                  <p className="text-base-content/60 tabular-nums">
                    Active: {formatDurationSec(detailCall.activeDuration)} · Hold:{" "}
                    {formatDurationSec(detailCall.holdDuration)} (
                    {detailCall.holdCycles || 0} cycles)
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="font-bold text-base-content">
                Privacy-Safe Quality Telemetry
              </h4>
              {!detailCall.qualitySummary?.sampleCount ? (
                <p className="p-3 rounded-xl bg-base-200/40 border border-base-300/70 text-base-content/60">
                  {["accepted", "reconnecting"].includes(String(detailCall.status || ""))
                    ? "Waiting for WebRTC telemetry from call participants."
                    : "No WebRTC telemetry samples were recorded for this call."}
                </p>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-base-200/40 border border-base-300/70 tabular-nums">
                    <div>
                      <span className="text-base-content/55 block">Overall Band / Score</span>
                      <span className="font-bold">
                        {qualityBandLabel(detailCall.qualitySummary.overallQualityBand)}{" "}
                        {detailCall.qualitySummary.qualityScore != null
                          ? `(${detailCall.qualitySummary.qualityScore}/100)`
                          : ""}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Avg / Max RTT</span>
                      <span className="font-semibold">
                        {detailCall.qualitySummary.avgRttMs != null
                          ? `${detailCall.qualitySummary.avgRttMs} / ${detailCall.qualitySummary.maxRttMs ?? detailCall.qualitySummary.avgRttMs} ms`
                          : "Not Supported"}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Avg Jitter</span>
                      <span className="font-semibold">
                        {detailCall.qualitySummary.avgJitterMs != null
                          ? `${detailCall.qualitySummary.avgJitterMs} ms`
                          : "Not Supported"}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Packet Loss</span>
                      <span className="font-semibold">
                        {detailCall.qualitySummary.packetLossPercent != null
                          ? `${detailCall.qualitySummary.packetLossPercent}%`
                          : "Not Supported"}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">In / Out Bitrate</span>
                      <span className="font-semibold">
                        {detailCall.qualitySummary.incomingBitrateKbps != null ||
                        detailCall.qualitySummary.outgoingBitrateKbps != null
                          ? `${detailCall.qualitySummary.incomingBitrateKbps ?? "—"} / ${detailCall.qualitySummary.outgoingBitrateKbps ?? "—"} kbps`
                          : detailCall.qualitySummary.bitrateKbps != null
                            ? `${detailCall.qualitySummary.bitrateKbps} kbps`
                            : "Not Supported"}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Candidate / Protocol</span>
                      <span className="font-semibold capitalize">
                        {detailCall.qualitySummary.candidateType || "unknown"}
                        {detailCall.qualitySummary.connection?.transportProtocol
                          ? ` (${detailCall.qualitySummary.connection.transportProtocol})`
                          : ""}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Audio Codec / Status</span>
                      <span className="font-semibold">
                        {detailCall.qualitySummary.audio?.codec || "Not Supported"}{" "}
                        ({detailCall.qualitySummary.audio?.status || "unknown"})
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Video FPS / Res</span>
                      <span className="font-semibold">
                        {detailCall.qualitySummary.video?.status === "audio-only"
                          ? "Audio-only"
                          : detailCall.qualitySummary.video?.fps != null
                            ? `${detailCall.qualitySummary.video.fps} fps (${detailCall.qualitySummary.video.frameWidth ?? "?"}x${detailCall.qualitySummary.video.frameHeight ?? "?"})`
                            : "Not Supported"}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Setup Time</span>
                      <span className="font-semibold">
                        {detailCall.qualitySummary.connection?.connectionEstablishmentMs != null
                          ? `${detailCall.qualitySummary.connection.connectionEstablishmentMs} ms`
                          : "Not Supported"}
                      </span>
                    </div>
                  </div>

                  {Array.isArray(detailCall.qualitySummary.perUserQuality) &&
                    detailCall.qualitySummary.perUserQuality.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-base-content/65 block">
                          Per-User Connection Quality
                        </span>
                        {detailCall.qualitySummary.perUserQuality.map((uq: any, i: number) => (
                          <div
                            key={`${String(uq.userId)}-${i}`}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-base-200/35 border border-base-300/60 tabular-nums text-[11px]"
                          >
                            <span className="font-mono">
                              User {String(uq.userId).slice(-6)}
                            </span>
                            <span>
                              {qualityBandLabel(uq.qualityBand)} · RTT{" "}
                              {uq.avgRttMs != null ? `${uq.avgRttMs}ms` : "Not Supported"} · Loss{" "}
                              {uq.packetLossPercent != null ? `${uq.packetLossPercent}%` : "Not Supported"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              )}
            </div>

            {Array.isArray(detailCall.timeline) && detailCall.timeline.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-bold text-base-content">State Timeline</h4>
                <div className="space-y-1.5">
                  {detailCall.timeline.map((step: any, idx: number) => (
                    <div
                      key={`${step.state}-${idx}`}
                      className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-base-200/35 border border-base-300/60"
                    >
                      <div>
                        <span className="font-semibold capitalize">
                          {step.state}
                        </span>
                        {step.reason && (
                          <span className="text-base-content/55 ml-2 font-mono text-[11px]">
                            ({step.reason})
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-base-content/55 tabular-nums">
                        {formatDateTime(step.at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(detailCall.participantEvents) &&
              detailCall.participantEvents.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-base-content">
                    Participant Join / Leave Log
                  </h4>
                  <div className="space-y-1.5">
                    {detailCall.participantEvents.map((ev: any, idx: number) => (
                      <div
                        key={`${ev.event}-${idx}`}
                        className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-base-200/35 border border-base-300/60"
                      >
                        <span className="truncate max-w-56">
                          <span className="font-semibold">
                            {ev.userId?.fullName || "Participant"}
                          </span>{" "}
                          <span className="text-base-content/70">{ev.event}</span>
                        </span>
                        <span className="text-[11px] text-base-content/55 tabular-nums">
                          {formatDateTime(ev.at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}
      </AdminDetailsDrawer>

      {/* Force Termination Confirmation Dialog */}
      <AdminConfirmDialog
        open={Boolean(terminateTarget)}
        title="Force End Active Call?"
        description={`Ends the active ${terminateTarget?.kind === "group" ? "group" : "1:1"} call (${terminateTarget?.label || terminateTarget?.callId || ""}) across all peers and records a security & audit log entry.`}
        confirmLabel="Force End Call"
        confirmVariant="error"
        requireReason
        reasonLabel="Mandatory Termination Reason"
        reasonPlaceholder="e.g., Policy abuse investigation, stuck signaling session..."
        loading={terminating}
        onCancel={() => setTerminateTarget(null)}
        onConfirm={handleTerminate}
      />
    </div>
  );
};
