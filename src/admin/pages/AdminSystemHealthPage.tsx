import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  HardDrive,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
  Wifi,
  XCircle,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { useAdminStore } from "../stores/useAdminStore";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { formatDateTime, formatDurationSec, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

interface HealthSample {
  timestamp: string;
  overallStatus: string;
  dbLatencyMs: number | null;
  cpuPercent: number;
  heapUsagePct: number;
  heapUsedMb: number;
}

interface HealthIncident {
  id: string;
  component: string;
  componentKey: string;
  previousStatus: string;
  currentStatus: string;
  severity: string;
  message: string;
  timestamp: string;
}

interface HealthComponent {
  key: string;
  name: string;
  status: "healthy" | "degraded" | "down" | "not_configured";
  critical: boolean;
  enabled: boolean;
  latencyMs: number | null;
  checkedAt: string;
  message: string;
  requiredEnvVars?: string[];
  guidance?: string | null;
}

const Sparkline: React.FC<{
  title: string;
  unit: string;
  values: number[];
  strokeClass: string;
  timestamps: string[];
}> = ({ title, unit, values, strokeClass, timestamps }) => {
  const latest = values.length ? values[values.length - 1] : null;
  const maxVal = Math.max(1, ...values);
  const minVal = Math.min(0, ...values);
  const range = Math.max(1, maxVal - minVal);

  const points = useMemo(() => {
    if (values.length < 2) return "";
    return values
      .map((v, i) => {
        const x = (i / (values.length - 1)) * 220;
        const y = 46 - ((v - minVal) / range) * 38;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [values, minVal, range]);

  return (
    <div className="admin-surface-subtle p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-base-content">{title}</p>
        <span className="text-xs font-bold tabular-nums text-base-content">
          {latest !== null ? `${latest} ${unit}` : "—"}
        </span>
      </div>

      {values.length < 2 ? (
        <div className="h-12 flex items-center justify-center rounded-lg border border-dashed border-base-300 text-[11px] text-base-content/50">
          Collecting trend samples ({values.length}/2 needed)
        </div>
      ) : (
        <svg
          viewBox="0 0 220 50"
          className="w-full h-12 overflow-visible"
          role="img"
          aria-label={`${title} trend`}
        >
          <polyline
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={strokeClass}
            points={points}
          />
        </svg>
      )}

      <div className="flex items-center justify-between text-[10px] text-base-content/50">
        <span>{timestamps[0] ? formatDateTime(timestamps[0]) : "—"}</span>
        <span>{values.length} samples</span>
      </div>
    </div>
  );
};

export const AdminSystemHealthPage: React.FC = () => {
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastProbeAt, setLastProbeAt] = useState<string | null>(null);

  const realtimeEvents = useAdminStore((s) => s.realtimeEvents);
  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const fetchHealth = useCallback(async ({ silent = false } = {}) => {
    const seq = ++requestSeqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getSystemHealth(controller.signal);
      if (seq !== requestSeqRef.current) return;
      setData(res);
    } catch (err: any) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      if (seq !== requestSeqRef.current) return;
      setError(getErrorMessage(err, "Failed to inspect system health."));
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const handleProbeNow = async () => {
    if (probing) return;
    const seq = ++requestSeqRef.current;
    setProbing(true);
    try {
      const res = await adminApi.probeSystemHealth();
      if (seq !== requestSeqRef.current) return;
      setData(res);
      setLastProbeAt(res.timestamp || new Date().toISOString());
      setError(null);
      toast.success("Live infrastructure probe completed");
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 429) {
        toast.warning("Rate limit: wait 10 seconds between manual probes.");
      } else {
        toast.error(getErrorMessage(err, "Live health probe failed."));
      }
    } finally {
      setProbing(false);
    }
  };

  useEffect(() => {
    fetchHealth();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchHealth]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = setInterval(() => {
      fetchHealth({ silent: true });
    }, 15_000);
    return () => clearInterval(id);
  }, [autoRefresh, fetchHealth]);

  // Apply live Socket.IO heartbeat updates
  useEffect(() => {
    const latest = realtimeEvents[0];
    if (!latest) return;
    if (latest.event === "system:health:heartbeat" && latest.payload) {
      setData((prev) => {
        if (!prev) return prev;
        const p = latest.payload;
        return {
          ...prev,
          timestamp: p.timestamp || prev.timestamp,
          process: {
            ...prev.process,
            uptimeSec: p.uptimeSec ?? prev.process?.uptimeSec,
            cpu: {
              ...prev.process?.cpu,
              utilizationPct: p.cpuPercent ?? prev.process?.cpu?.utilizationPct,
              loadAvg1m: p.loadAvg1m ?? prev.process?.cpu?.loadAvg1m,
            },
            memory: {
              ...prev.process?.memory,
              heapUsedMb: p.heapUsedMb ?? prev.process?.memory?.heapUsedMb,
              heapLimitMb: p.heapLimitMb ?? prev.process?.memory?.heapLimitMb,
              heapUsagePct: p.heapUsagePct ?? prev.process?.memory?.heapUsagePct,
              rssMb: p.rssMb ?? prev.process?.memory?.rssMb,
            },
            eventLoop: {
              ...prev.process?.eventLoop,
              meanMs: p.eventLoopMeanMs ?? prev.process?.eventLoop?.meanMs,
            },
          },
          socketIo: {
            ...prev.socketIo,
            onlineUniqueUsers: p.onlineUsersCount ?? prev.socketIo?.onlineUniqueUsers,
          },
        };
      });
    } else if (latest.event === "system:health:status-changed") {
      fetchHealth({ silent: true });
    }
  }, [realtimeEvents, fetchHealth]);

  if (loading && !data) return <AdminLoadingSkeleton cards={6} rows={5} />;
  if (error && !data) return <AdminErrorState message={error} onRetry={() => fetchHealth()} />;
  if (!data) return null;

  const overallStatus: string = data.status || "healthy";
  const reasons: string[] = Array.isArray(data.reasons) ? data.reasons : [];
  const proc = data.process || {};
  const cpu = proc.cpu || {};
  const mem = proc.memory || {};
  const el = proc.eventLoop || {};
  const db = data.database || {};
  const sock = data.socketIo || {};
  const components: HealthComponent[] = Array.isArray(data.components) ? data.components : [];
  const history: HealthSample[] = Array.isArray(data.history) ? data.history : [];
  const incidents: HealthIncident[] = Array.isArray(data.incidents) ? data.incidents : [];

  const redisComp = components.find((c) => c.key === "redis");
  const integrations = components.filter((c) => c.key !== "mongodb");

  const heapPct = Number(mem.heapUsagePct ?? 0);
  const heapBarColor =
    heapPct >= 85 ? "progress-error" : heapPct >= 70 ? "progress-warning" : "progress-primary";

  return (
    <div className="space-y-6">
      {/* 8.1 Page Header */}
      <header className="flex flex-col gap-4 pb-5 border-b border-base-300/70 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-base-content">
              System Health &amp; Observability
            </h1>
            <AdminStatusBadge status={overallStatus} />
          </div>
          <p className="text-xs sm:text-sm text-base-content/65 max-w-2xl">
            Real-time infrastructure monitoring, service availability and application performance.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-base-content/55">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" />
              Last updated: {data.timestamp ? formatDateTime(data.timestamp) : "—"}
            </span>
            {lastProbeAt && (
              <span>Last manual probe: {formatDateTime(lastProbeAt)}</span>
            )}
            <span>Node {proc.nodeVersion || "—"}</span>
            <span>Uptime {formatDurationSec(proc.uptimeSec || 0)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-2 rounded-xl border border-base-300 bg-base-100 px-3 py-1.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              className="toggle toggle-xs toggle-primary"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            <span>Auto-refresh (15s)</span>
          </label>
          <button
            type="button"
            onClick={() => fetchHealth()}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleProbeNow}
            disabled={probing}
            className="btn btn-sm btn-primary rounded-xl gap-1.5"
          >
            {probing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Play className="size-3.5" />
            )}
            {probing ? "Probing..." : "Probe Now"}
          </button>
        </div>
      </header>

      {/* 8.2 Overall Health Banner */}
      <section
        aria-label="Overall System Health"
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
          overallStatus === "healthy"
            ? "border-success/35 bg-success/10"
            : overallStatus === "down"
              ? "border-error/40 bg-error/10"
              : "border-warning/40 bg-warning/10"
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          {overallStatus === "healthy" ? (
            <CheckCircle2 className="size-5 text-success shrink-0 mt-0.5" />
          ) : overallStatus === "down" ? (
            <XCircle className="size-5 text-error shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="size-5 text-warning shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0">
            <p className="text-sm font-bold text-base-content">
              {overallStatus === "healthy"
                ? "All Critical Systems Operational"
                : overallStatus === "down"
                  ? "Critical System Outage Detected"
                  : "System Running in Degraded Mode"}
            </p>
            <p className="text-xs text-base-content/75">
              {reasons.length > 0
                ? reasons[0]
                : "All critical infrastructure and enabled feature dependencies passed verification."}
            </p>
            {reasons.length > 1 && (
              <p className="text-[11px] text-base-content/60">
                +{reasons.length - 1} additional dependency notice{reasons.length - 1 === 1 ? "" : "s"} below.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-xs tabular-nums">
          <span className="badge badge-sm badge-ghost">
            {data.affectedCount ?? 0} affected
          </span>
        </div>
      </section>

      {/* 8.3 Infrastructure Overview Cards */}
      <section aria-label="Infrastructure Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <AdminStatCard
          title="MongoDB"
          value={db.pingOk ? `${db.latencyMs ?? 0} ms` : "Offline"}
          subtitle={`State: ${db.status} • Threshold < 500 ms`}
          icon={<Database className="size-5" />}
          accent={db.pingOk ? "success" : "error"}
        />
        <AdminStatCard
          title="Redis"
          value={
            redisComp?.status === "healthy"
              ? `${redisComp.latencyMs ?? 0} ms`
              : redisComp?.status === "not_configured"
                ? "Not Configured"
                : "Offline"
          }
          subtitle={redisComp?.message || "Optional caching layer"}
          icon={<Server className="size-5" />}
          accent={
            redisComp?.status === "healthy"
              ? "success"
              : redisComp?.status === "down"
                ? "error"
                : "info"
          }
        />
        <AdminStatCard
          title="CPU (Load Estimate)"
          value={`${cpu.utilizationPct ?? 0}%`}
          subtitle={`${cpu.cores ?? 1} cores • 1m load: ${cpu.loadAvg1m ?? 0}`}
          icon={<Cpu className="size-5" />}
          accent="secondary"
        />
        <AdminStatCard
          title="V8 Heap Memory"
          value={`${mem.heapUsedMb ?? 0} MB`}
          subtitle={`${mem.heapUsagePct ?? 0}% of ${mem.heapLimitMb ?? 0} MB limit`}
          icon={<HardDrive className="size-5" />}
          accent={heapPct >= 85 ? "error" : heapPct >= 70 ? "warning" : "primary"}
        />
        <AdminStatCard
          title="Event Loop Lag"
          value={`${el.meanMs ?? 0} ms`}
          subtitle={`P95: ${el.p95Ms ?? 0} ms • Max: ${el.maxMs ?? 0} ms`}
          icon={<Activity className="size-5" />}
          accent={Number(el.p95Ms ?? 0) > 100 ? "warning" : "info"}
        />
        <AdminStatCard
          title="Socket.IO Connections"
          value={sock.connectedSockets ?? 0}
          subtitle={`${sock.onlineUniqueUsers ?? 0} users • ${sock.adminNamespaceSockets ?? 0} /admin`}
          icon={<Wifi className="size-5" />}
          accent="info"
        />
      </section>

      {/* 8.4, 8.5, 8.6 Detailed Memory, CPU & Socket.IO Panels */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Memory Monitoring */}
        <div className="admin-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Memory Monitoring</h3>
            <span className="text-xs font-semibold tabular-nums">{heapPct}%</span>
          </div>
          <progress
            className={`progress w-full h-2 ${heapBarColor}`}
            value={Math.min(100, heapPct)}
            max={100}
          />
          <p className="text-xs font-medium tabular-nums text-base-content">
            {mem.heapUsedMb ?? 0} MB / {mem.heapLimitMb ?? 0} MB Heap Limit
          </p>
          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-base-content/70">
            <div>Allocated Heap: <strong className="text-base-content">{mem.heapTotalMb ?? 0} MB</strong></div>
            <div>RSS: <strong className="text-base-content">{mem.rssMb ?? 0} MB</strong></div>
            <div>External: <strong className="text-base-content">{mem.externalMb ?? 0} MB</strong></div>
            <div>System RAM: <strong className="text-base-content">{mem.systemUsedMb ?? 0}/{mem.systemTotalMb ?? 0} MB</strong></div>
          </div>
        </div>

        {/* CPU Monitoring */}
        <div className="admin-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">CPU &amp; Load Average</h3>
            <span className="badge badge-xs badge-ghost">{cpu.cores ?? 1} cores</span>
          </div>
          <p className="text-2xl font-bold tabular-nums">{cpu.utilizationPct ?? 0}%</p>
          <p className="text-[11px] text-base-content/60">
            Load-derived estimate (1m load ÷ CPU cores), not exact per-process CPU sampling.
          </p>
          <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
            <div className="admin-surface-subtle p-2 text-center">
              <p className="text-[10px] text-base-content/55">1m Load</p>
              <p className="font-bold">{cpu.loadAvg1m ?? 0}</p>
            </div>
            <div className="admin-surface-subtle p-2 text-center">
              <p className="text-[10px] text-base-content/55">5m Load</p>
              <p className="font-bold">{cpu.loadAvg5m ?? 0}</p>
            </div>
            <div className="admin-surface-subtle p-2 text-center">
              <p className="text-[10px] text-base-content/55">15m Load</p>
              <p className="font-bold">{cpu.loadAvg15m ?? 0}</p>
            </div>
          </div>
        </div>

        {/* Socket.IO Monitoring */}
        <div className="admin-surface p-5 space-y-3">
          <h3 className="text-sm font-bold">Socket.IO Transport</h3>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="admin-surface-subtle p-2.5">
              <p className="text-[10px] text-base-content/55">Total Sockets</p>
              <p className="text-lg font-bold tabular-nums">{sock.connectedSockets ?? 0}</p>
            </div>
            <div className="admin-surface-subtle p-2.5">
              <p className="text-[10px] text-base-content/55">Online Users</p>
              <p className="text-lg font-bold tabular-nums">{sock.onlineUniqueUsers ?? 0}</p>
            </div>
            <div className="admin-surface-subtle p-2.5">
              <p className="text-[10px] text-base-content/55">Chat Namespace</p>
              <p className="text-lg font-bold tabular-nums">{sock.chatNamespaceSockets ?? 0}</p>
            </div>
            <div className="admin-surface-subtle p-2.5">
              <p className="text-[10px] text-base-content/55">/admin Namespace</p>
              <p className="text-lg font-bold tabular-nums">{sock.adminNamespaceSockets ?? 0}</p>
            </div>
          </div>
          <p className="text-[11px] text-base-content/55">
            Tracks unique connected sockets without double counting across namespaces.
          </p>
        </div>
      </section>

      {/* 8.7 External Integrations */}
      <section aria-label="External Integrations" className="admin-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-base-300/60">
          <div>
            <h3 className="text-sm font-bold">External Integrations &amp; Providers</h3>
            <p className="text-xs text-base-content/55">
              Authenticated live verification checks (secrets redacted).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {integrations.map((comp) => (
            <div
              key={comp.key}
              className="admin-surface-subtle p-4 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-base-content">{comp.name}</span>
                  <AdminStatusBadge status={comp.status} />
                </div>
                <p className="text-xs text-base-content/75 leading-relaxed">{comp.message}</p>
                {comp.guidance && (
                  <p className="text-[11px] text-warning flex items-start gap-1">
                    <Info className="size-3 shrink-0 mt-0.5" />
                    <span>{comp.guidance}</span>
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-base-300/50 space-y-1 text-[10px] text-base-content/55">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Latency: <strong className="text-base-content">{comp.latencyMs !== null ? `${comp.latencyMs} ms` : "—"}</strong>
                  </span>
                  <span>{comp.enabled ? "Feature enabled" : "Feature disabled"}</span>
                </div>
                {Array.isArray(comp.requiredEnvVars) && comp.requiredEnvVars.length > 0 && (
                  <p className="font-mono truncate" title={comp.requiredEnvVars.join(", ")}>
                    Env: {comp.requiredEnvVars.join(", ")}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 8.8 Performance Trends */}
      <section aria-label="Performance Trends" className="admin-surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold">Performance Trends (Last 60 Samples)</h3>
          <span className="text-[11px] text-base-content/55 tabular-nums">
            {history.length} / 60 samples
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <Sparkline
            title="MongoDB Latency"
            unit="ms"
            values={history.map((s) => Number(s.dbLatencyMs ?? 0))}
            timestamps={history.map((s) => s.timestamp)}
            strokeClass="stroke-success"
          />
          <Sparkline
            title="CPU Utilization"
            unit="%"
            values={history.map((s) => Number(s.cpuPercent ?? 0))}
            timestamps={history.map((s) => s.timestamp)}
            strokeClass="stroke-secondary"
          />
          <Sparkline
            title="Heap Usage"
            unit="%"
            values={history.map((s) => Number(s.heapUsagePct ?? 0))}
            timestamps={history.map((s) => s.timestamp)}
            strokeClass="stroke-primary"
          />
        </div>
      </section>

      {/* 8.9 Incidents & Events Table */}
      <section aria-label="Incidents & Status Transitions" className="admin-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-base-300/70 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Incidents &amp; Status Transitions</h3>
            <p className="text-xs text-base-content/55">
              Deduplicated component state changes recorded by the health monitor.
            </p>
          </div>
          <span className="badge badge-xs badge-ghost tabular-nums">
            {incidents.length} recorded
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead className="bg-base-200/55 text-[11px] uppercase tracking-wider text-base-content/65">
              <tr>
                <th className="py-2.5">Component</th>
                <th className="py-2.5">Previous</th>
                <th className="py-2.5">Current</th>
                <th className="py-2.5">Severity</th>
                <th className="py-2.5">Time</th>
                <th className="py-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-base-300/55 text-xs">
              {incidents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-base-content/55">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldAlert className="size-4 text-success" />
                      No component status transitions recorded yet.
                    </span>
                  </td>
                </tr>
              ) : (
                incidents.map((inc) => (
                  <tr key={inc.id}>
                    <td className="font-semibold">{inc.component}</td>
                    <td><AdminStatusBadge status={inc.previousStatus} /></td>
                    <td><AdminStatusBadge status={inc.currentStatus} /></td>
                    <td><AdminStatusBadge status={inc.severity} /></td>
                    <td className="whitespace-nowrap text-base-content/65">
                      {formatDateTime(inc.timestamp)}
                    </td>
                    <td className="text-base-content/75">{inc.message}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
