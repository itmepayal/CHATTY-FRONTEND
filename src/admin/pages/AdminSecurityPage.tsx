import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Clock,
  Download,
  Info,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { customToast as toast } from "../../components/toast";
import { adminApi } from "../services/adminApi";
import { useAdminStore } from "../stores/useAdminStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
import type {
  PaginationMeta,
  SecurityEventItem,
  SecuritySummaryResponse,
} from "../types/admin.types";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminDetailsDrawer } from "../components/AdminDetailsDrawer";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { formatDateTime, getErrorMessage } from "../utils/formatters";

const EVENT_TYPE_OPTIONS = [
  { value: "", label: "All Event Types" },
  { value: "admin_login_success", label: "Admin Login Success" },
  { value: "admin_login_failed", label: "Admin Login Failed" },
  { value: "admin_2fa_failed", label: "Admin 2FA Failed" },
  { value: "admin_2fa_lockout", label: "Admin 2FA Lockout" },
  { value: "admin_2fa_recovery_used", label: "Admin 2FA Recovery Code Used" },
  { value: "unauthorized_admin_attempt", label: "Unauthorized Admin Access Attempt" },
  { value: "privilege_escalation_attempt", label: "Privilege Escalation Attempt" },
  { value: "role_assignment_changed", label: "Role Assignment Changed" },
  { value: "permission_assignment_changed", label: "Permission Assignment Changed" },
  { value: "session_revoked", label: "Session Revoked" },
  { value: "admin_policy_changed", label: "Admin Policy Changed" },
  { value: "admin_account_locked", label: "Admin Account Locked" },
  { value: "admin_invitation_sent", label: "Admin Invitation Sent" },
  { value: "admin_invitation_accepted", label: "Admin Invitation Accepted" },
  { value: "admin_invitation_email_failed", label: "Admin Invitation Email Failed" },
  { value: "rate_limit_triggered", label: "Rate Limit Triggered" },
  { value: "session_anomaly", label: "Session Anomaly Detected" },
];

const CATEGORY_OPTIONS = [
  { value: "", label: "All Categories" },
  { value: "auth", label: "Authentication" },
  { value: "2fa", label: "2FA / MFA" },
  { value: "privilege", label: "Privilege & RBAC" },
  { value: "session", label: "Sessions" },
  { value: "policy", label: "Policies" },
  { value: "rate-limit", label: "Rate Limits" },
  { value: "account", label: "Accounts" },
  { value: "email", label: "Email Delivery" },
];

function SeverityIcon({ severity }: { severity: string }) {
  if (severity === "critical" || severity === "high") {
    return <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />;
  }
  if (severity === "info") {
    return <Info className="size-3.5 shrink-0" aria-hidden="true" />;
  }
  return <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />;
}

function renderContextChips(e: SecurityEventItem) {
  const details = (e.details || {}) as Record<string, unknown>;
  const chips: Array<{ key: string; label: string; tone?: string }> = [];

  if (e.method && e.path) {
    chips.push({ key: "ep", label: `${e.method} ${e.path}` });
  } else if (e.path) {
    chips.push({ key: "path", label: e.path });
  }

  if (Array.isArray(details.adminRoles) && details.adminRoles.length > 0) {
    chips.push({
      key: "roles",
      label: `Roles: ${details.adminRoles.join(", ")}`,
      tone: "bg-primary/10 text-primary border-primary/20",
    });
  }

  if (typeof details.authenticationMethod === "string" && details.authenticationMethod) {
    chips.push({
      key: "auth",
      label: `Auth: ${details.authenticationMethod}`,
    });
  }

  if (typeof details.reason === "string" && details.reason) {
    chips.push({
      key: "reason",
      label: details.reason,
      tone: "bg-warning/10 text-warning border-warning/25",
    });
  }

  if (typeof details.settingKey === "string") {
    chips.push({
      key: "setting",
      label: `${details.settingKey}: ${String(details.previousValue)} → ${String(details.newValue)}`,
    });
  }

  if (chips.length === 0) {
    return <span className="text-xs text-base-content/45">No extra context</span>;
  }

  return (
    <div className="flex flex-wrap gap-1 max-w-xs">
      {chips.slice(0, 3).map((c) => (
        <span
          key={c.key}
          className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium border truncate max-w-[200px] ${
            c.tone || "bg-base-200/80 text-base-content/75 border-base-300/80"
          }`}
          title={c.label}
        >
          {c.label}
        </span>
      ))}
    </div>
  );
}

export const AdminSecurityPage: React.FC = () => {
  const navigate = useNavigate();
  const { hasPermission } = useAdminPermission();
  const socketConnected = useAdminStore((s) => s.socketConnected);
  const realtimeEvents = useAdminStore((s) => s.realtimeEvents);

  const canExport = hasPermission("security.export");
  const canRevokeSessions = hasPermission("sessions.revoke");

  const [period, setPeriod] = useState<"24h" | "7d">("24h");
  const [summary, setSummary] = useState<SecuritySummaryResponse | null>(null);
  const [items, setItems] = useState<SecurityEventItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [redactPiiOnExport, setRedactPiiOnExport] = useState(true);

  // Filters
  const [severity, setSeverity] = useState("");
  const [category, setCategory] = useState("");
  const [eventType, setEventType] = useState("");
  const [actor, setActor] = useState("");
  const [ip, setIp] = useState("");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest" | "severity" | "occurrences">("newest");
  const [page, setPage] = useState(1);

  // Drawer & revocation confirm
  const [selectedEvent, setSelectedEvent] = useState<SecurityEventItem | null>(null);
  const [confirmRevokeUserId, setConfirmRevokeUserId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const lastSeenRealtimeIdRef = useRef<string | null>(null);

  const loadSecurity = useCallback(
    async ({ silent = false } = {}) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++requestSeqRef.current;

      if (!silent) setLoading(true);
      setError(null);

      try {
        const [summaryRes, eventsRes] = await Promise.all([
          adminApi.getSecuritySummary(period, controller.signal),
          adminApi.getSecurityEvents(
            {
              page,
              limit: 25,
              severity: severity || undefined,
              category: category || undefined,
              type: eventType || undefined,
              actor: actor.trim() || undefined,
              ip: ip.trim() || undefined,
              search: search.trim() || undefined,
              from: fromDate ? new Date(fromDate).toISOString() : undefined,
              to: toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined,
              sort,
            },
            controller.signal,
          ),
        ]);

        if (seq !== requestSeqRef.current) return;
        setSummary(summaryRes as SecuritySummaryResponse);
        setItems((eventsRes?.items || []) as SecurityEventItem[]);
        setPagination(eventsRes?.pagination);
      } catch (err: any) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
        if (seq !== requestSeqRef.current) return;
        setError(getErrorMessage(err, "Failed to load security telemetry."));
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [period, page, severity, category, eventType, actor, ip, search, fromDate, toDate, sort],
  );

  useEffect(() => {
    loadSecurity();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadSecurity]);

  // Realtime security event reactivity
  useEffect(() => {
    const latest = realtimeEvents[0];
    if (!latest || latest.event !== "security:event:new") return;
    if (lastSeenRealtimeIdRef.current === latest.id) return;
    lastSeenRealtimeIdRef.current = latest.id;
    loadSecurity({ silent: true });
  }, [realtimeEvents, loadSecurity]);

  const resetFilters = () => {
    setSeverity("");
    setCategory("");
    setEventType("");
    setActor("");
    setIp("");
    setSearch("");
    setFromDate("");
    setToDate("");
    setSort("newest");
    setPage(1);
  };

  const handleExport = async (format: "csv" | "json") => {
    setExporting(true);
    try {
      const blob = await adminApi.exportSecurityEvents({
        format,
        redactPii: redactPiiOnExport,
        severity: severity || undefined,
        category: category || undefined,
        type: eventType || undefined,
        actor: actor.trim() || undefined,
        ip: ip.trim() || undefined,
        search: search.trim() || undefined,
        from: fromDate ? new Date(fromDate).toISOString() : undefined,
        to: toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined,
        sort,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chatty-security-events-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported security events as ${format.toUpperCase()}.`);
    } catch (err: any) {
      toast.error(getErrorMessage(err, "Failed to export security events."));
    } finally {
      setExporting(false);
    }
  };

  const handleRevokeUserSessions = async () => {
    if (!confirmRevokeUserId) return;
    setRevoking(true);
    try {
      await adminApi.revokeAllUserSessions(
        confirmRevokeUserId,
        "Revoked from Security Operations incident drawer",
      );
      toast.success("All active sessions revoked for actor.");
      setConfirmRevokeUserId(null);
      loadSecurity({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to revoke sessions."));
    } finally {
      setRevoking(false);
    }
  };

  const twoFa = summary?.adminTwoFactor;
  const policyOn = Boolean(summary?.requireAdmin2FA);
  const hasPolicyAttention = policyOn && (twoFa?.without2faCount ?? 0) > 0;

  const columns: TableColumn<SecurityEventItem>[] = [
    {
      key: "event",
      header: "Event",
      render: (e) => (
        <button
          type="button"
          onClick={() => setSelectedEvent(e)}
          className="text-left space-y-0.5 min-w-[170px] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
        >
          <p className="font-semibold text-xs text-base-content">
            {e.label || e.type}
          </p>
          <span className="inline-block text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-base-200 text-base-content/65">
            {e.category || "auth"}
          </span>
        </button>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      render: (e) => (
        <div className="inline-flex items-center gap-1.5">
          <SeverityIcon severity={e.severity} />
          <AdminStatusBadge status={e.severity} />
        </div>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (e) => (
        <div className="text-xs min-w-[140px]">
          <p className="font-medium truncate max-w-[180px]">
            {e.email || e.userId || "Anonymous"}
          </p>
          <p className="text-[11px] text-base-content/55 capitalize">
            {e.actorType || "anonymous"}
          </p>
        </div>
      ),
    },
    {
      key: "ip",
      header: "IP Address",
      render: (e) => (
        <div className="text-xs min-w-[120px]">
          <p className="font-mono text-base-content/85">{e.ip || "—"}</p>
          {e.userAgentSummary && (
            <p className="text-[11px] text-base-content/55 truncate max-w-[160px]">
              {e.userAgentSummary}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "context",
      header: "Context",
      render: (e) => renderContextChips(e),
    },
    {
      key: "count",
      header: "Occurrences",
      render: (e) => (
        <span className="badge badge-sm badge-ghost font-mono tabular-nums">
          {e.count ?? 1}×
        </span>
      ),
    },
    {
      key: "firstSeen",
      header: "First Seen",
      render: (e) => (
        <span className="text-xs text-base-content/65 tabular-nums whitespace-nowrap">
          {formatDateTime(e.firstSeen || e.createdAt)}
        </span>
      ),
    },
    {
      key: "lastSeen",
      header: "Last Seen",
      render: (e) => (
        <span className="text-xs text-base-content/80 tabular-nums whitespace-nowrap">
          {formatDateTime(e.lastSeen || e.createdAt)}
        </span>
      ),
    },
  ];

  if (loading && !summary) {
    return <AdminLoadingSkeleton cards={4} rows={6} />;
  }

  if (error && !summary) {
    return <AdminErrorState message={error} onRetry={() => loadSecurity()} />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 pb-5 border-b border-base-300/70 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-base-content">
              Security Operations
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                socketConnected
                  ? "bg-success/12 text-success border-success/25"
                  : "bg-base-200 text-base-content/65 border-base-300"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  socketConnected ? "bg-success animate-pulse" : "bg-base-content/40"
                }`}
              />
              {socketConnected ? "Live Stream" : "Polling"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-base-content/65 max-w-2xl">
            Monitor authentication activity, administrative access, policy violations and security incidents.
          </p>
          <div className="flex items-center gap-2 text-[11px] text-base-content/55">
            <Clock className="size-3" />
            <span>
              Last updated:{" "}
              {summary?.generatedAt ? formatDateTime(summary.generatedAt) : "—"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="join border border-base-300 rounded-xl overflow-hidden">
            {(["24h", "7d"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`btn btn-xs join-item ${
                  period === p ? "btn-primary" : "btn-ghost"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadSecurity()}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {canExport && (
            <div className="flex items-center gap-1.5">
              <label
                className="inline-flex items-center gap-1.5 text-xs text-base-content/70 px-2 cursor-pointer"
                title="Mask email addresses and IP octets in exported files"
              >
                <input
                  type="checkbox"
                  className="checkbox checkbox-xs checkbox-primary"
                  checked={redactPiiOnExport}
                  onChange={(e) => setRedactPiiOnExport(e.target.checked)}
                />
                Redact PII
              </label>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExport("csv")}
                className="btn btn-sm btn-outline border-base-300 rounded-xl"
              >
                <Download className="size-3.5" />
                CSV
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExport("json")}
                className="btn btn-sm btn-outline border-base-300 rounded-xl"
              >
                <Download className="size-3.5" />
                JSON
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={resetFilters}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
        >
          <AdminStatCard
            title={`Security Events (${period})`}
            value={summary?.securityEvents ?? 0}
            subtitle="Click to view all events"
            icon={<ShieldAlert className="size-5" />}
            accent="primary"
          />
        </button>

        <button
          type="button"
          onClick={() => {
            setSeverity((prev) => (prev === "critical" ? "high" : "critical"));
            setPage(1);
          }}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
        >
          <AdminStatCard
            title={`High / Critical (${period})`}
            value={summary?.highCriticalEvents ?? 0}
            subtitle="Click to filter critical/high"
            icon={<AlertTriangle className="size-5" />}
            accent={(summary?.highCriticalEvents ?? 0) > 0 ? "error" : "success"}
          />
        </button>

        <button
          type="button"
          onClick={() => navigate("/admin/admins")}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
        >
          <AdminStatCard
            title="Admins Without 2FA"
            value={twoFa?.without2faCount ?? 0}
            subtitle={`Of ${twoFa?.totalActiveAdmins ?? 0} active admins`}
            icon={<Lock className="size-5" />}
            accent={(twoFa?.without2faCount ?? 0) > 0 ? "warning" : "success"}
          />
        </button>

        <button
          type="button"
          onClick={() => navigate("/admin/sessions")}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
        >
          <AdminStatCard
            title={`Revoked Sessions (${period})`}
            value={summary?.revokedSessions ?? 0}
            subtitle="Click to inspect sessions"
            icon={<KeyRound className="size-5" />}
            accent="info"
          />
        </button>
      </div>

      {/* 2FA Policy Banner */}
      <section
        aria-label="Admin Two-Factor Posture"
        className={`admin-surface p-4 border ${
          hasPolicyAttention
            ? "border-warning/40 bg-warning/5"
            : "border-base-300/80"
        }`}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`p-2 rounded-xl border ${
                policyOn
                  ? "bg-success/10 text-success border-success/25"
                  : "bg-warning/10 text-warning border-warning/25"
              }`}
            >
              {policyOn ? (
                <ShieldCheck className="size-5" />
              ) : (
                <ShieldOff className="size-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-base-content">
                  Require Admin 2FA: {policyOn ? "ON" : "OFF"}
                </h2>
                <span
                  className={`badge badge-xs font-semibold ${
                    policyOn ? "badge-success" : "badge-warning"
                  }`}
                >
                  Persisted Policy
                </span>
              </div>
              <p className="text-xs text-base-content/65 mt-0.5">
                {hasPolicyAttention
                  ? `Attention: ${twoFa?.without2faCount} active administrator account(s) are not yet enrolled in 2FA while mandatory policy is ON.`
                  : "All active administrator accounts comply with current 2FA enrollment posture."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-base-200/70">
              <p className="text-base-content/55">Active Admins</p>
              <p className="font-bold text-sm tabular-nums">
                {twoFa?.totalActiveAdmins ?? 0}
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-base-200/70">
              <p className="text-base-content/55">Enrolled</p>
              <p className="font-bold text-sm text-success tabular-nums">
                {twoFa?.enrolledCount ?? 0}
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-base-200/70">
              <p className="text-base-content/55">Not Enrolled</p>
              <p className="font-bold text-sm text-warning tabular-nums">
                {twoFa?.without2faCount ?? 0}
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-base-200/70">
              <p className="text-base-content/55">Pending Invites</p>
              <p className="font-bold text-sm tabular-nums">
                {twoFa?.pendingInvitationsCount ?? 0}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Filters */}
      <section aria-label="Security Event Filters" className="admin-surface p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter by severity"
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
            className="select select-sm select-bordered rounded-xl bg-base-100"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="info">Info</option>
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="select select-sm select-bordered rounded-xl bg-base-100"
          >
            {CATEGORY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by event type"
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
            className="select select-sm select-bordered rounded-xl bg-base-100"
          >
            {EVENT_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort security events"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as any);
              setPage(1);
            }}
            className="select select-sm select-bordered rounded-xl bg-base-100"
          >
            <option value="newest">Sort: Last Seen (Newest)</option>
            <option value="oldest">Sort: Last Seen (Oldest)</option>
            <option value="occurrences">Sort: Most Occurrences</option>
            <option value="severity">Sort: Severity</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="text"
            aria-label="Search actor email or user ID"
            placeholder="Actor email / ID…"
            value={actor}
            onChange={(e) => {
              setActor(e.target.value);
              setPage(1);
            }}
            className="input input-sm input-bordered rounded-xl bg-base-100"
          />
          <input
            type="text"
            aria-label="Filter by IP address"
            placeholder="IP address…"
            value={ip}
            onChange={(e) => {
              setIp(e.target.value);
              setPage(1);
            }}
            className="input input-sm input-bordered rounded-xl bg-base-100 font-mono"
          />
          <input
            type="text"
            aria-label="Free text search"
            placeholder="Search path, reason, label…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="input input-sm input-bordered rounded-xl bg-base-100"
          />
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="input input-sm input-bordered rounded-xl bg-base-100"
          />
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="input input-sm input-bordered rounded-xl bg-base-100"
          />
          <button
            type="button"
            onClick={resetFilters}
            className="btn btn-sm btn-ghost border border-base-300 rounded-xl"
          >
            <RotateCcw className="size-3.5" />
            Reset Filters
          </button>
        </div>
      </section>

      {/* Events Table */}
      {error ? (
        <AdminErrorState message={error} onRetry={() => loadSecurity()} />
      ) : (
        <AdminDataTable<SecurityEventItem>
          columns={columns}
          data={items}
          rowKey={(e) => e.id || e._id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No security events match these filters"
          emptyDescription="Security telemetry events will appear here when authentication, RBAC, session, or policy activity occurs."
        />
      )}

      {/* Event Details Drawer */}
      <AdminDetailsDrawer
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.label || selectedEvent?.type || "Security Event"}
        subtitle={selectedEvent?.description}
      >
        {selectedEvent && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <AdminStatusBadge status={selectedEvent.severity} />
              <span className="badge badge-sm badge-ghost uppercase">
                {selectedEvent.category || "auth"}
              </span>
              <span className="badge badge-sm badge-outline font-mono">
                {selectedEvent.count ?? 1}× occurrences
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-base-200/60 border border-base-300/60">
              <div>
                <p className="text-base-content/55">Actor</p>
                <p className="font-semibold break-all">
                  {selectedEvent.email || selectedEvent.userId || "Anonymous"}
                </p>
              </div>
              <div>
                <p className="text-base-content/55">Actor Type</p>
                <p className="font-semibold capitalize">
                  {selectedEvent.actorType || "anonymous"}
                </p>
              </div>
              <div>
                <p className="text-base-content/55">IP Address</p>
                <p className="font-mono">{selectedEvent.ip || "—"}</p>
              </div>
              <div>
                <p className="text-base-content/55">Device / UA</p>
                <p>{selectedEvent.userAgentSummary || "—"}</p>
              </div>
              <div>
                <p className="text-base-content/55">Endpoint</p>
                <p className="font-mono break-all">
                  {selectedEvent.method ? `${selectedEvent.method} ` : ""}
                  {selectedEvent.path || "—"}
                </p>
              </div>
              <div>
                <p className="text-base-content/55">Event Key</p>
                <p className="font-mono">{selectedEvent.type}</p>
              </div>
              <div>
                <p className="text-base-content/55">First Seen</p>
                <p>{formatDateTime(selectedEvent.firstSeen || selectedEvent.createdAt)}</p>
              </div>
              <div>
                <p className="text-base-content/55">Last Seen</p>
                <p>{formatDateTime(selectedEvent.lastSeen || selectedEvent.createdAt)}</p>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base-content mb-2">
                Structured Metadata
              </h3>
              {Object.keys(selectedEvent.details || {}).length === 0 ? (
                <p className="text-base-content/55">No additional metadata recorded.</p>
              ) : (
                <dl className="divide-y divide-base-300/60 rounded-xl border border-base-300/60 overflow-hidden">
                  {Object.entries(selectedEvent.details || {}).map(([k, v]) => (
                    <div
                      key={k}
                      className="grid grid-cols-3 gap-2 px-3 py-2 bg-base-100"
                    >
                      <dt className="font-mono text-base-content/65 truncate">{k}</dt>
                      <dd className="col-span-2 font-mono break-all text-base-content">
                        {Array.isArray(v)
                          ? v.join(", ")
                          : typeof v === "object" && v !== null
                            ? Object.entries(v)
                                .map(([sk, sv]) => `${sk}: ${String(sv)}`)
                                .join(" · ")
                            : String(v)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            {canRevokeSessions && selectedEvent.userId && (
              <div className="pt-2 border-t border-base-300/70">
                <button
                  type="button"
                  onClick={() => setConfirmRevokeUserId(selectedEvent.userId || null)}
                  className="btn btn-sm btn-error btn-outline w-full rounded-xl"
                >
                  Revoke All Active Sessions for Actor
                </button>
              </div>
            )}
          </div>
        )}
      </AdminDetailsDrawer>

      <AdminConfirmDialog
        open={Boolean(confirmRevokeUserId)}
        onCancel={() => setConfirmRevokeUserId(null)}
        onConfirm={handleRevokeUserSessions}
        loading={revoking}
        title="Revoke All Sessions"
        description="This will immediately terminate all active user and admin sessions for this account."
        confirmLabel="Revoke Sessions"
        confirmVariant="error"
      />
    </div>
  );
};
