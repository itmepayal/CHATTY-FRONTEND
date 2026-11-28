import React, { useCallback, useEffect, useState } from "react";
import { Activity, Database, Cpu, Wifi, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { formatDurationSec, getErrorMessage } from "../utils/formatters";

export const AdminSystemHealthPage: React.FC = () => {
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getSystemHealth();
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to inspect system health."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  if (loading && !data) return <AdminLoadingSkeleton cards={4} rows={4} />;
  if (error && !data) return <AdminErrorState message={error} onRetry={loadHealth} />;
  if (!data) return null;

  const proc = data.process || {};
  const db = data.database || {};
  const sock = data.socketIo || {};
  const integrations = data.integrations || {};

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="System Health"
        badge={<AdminStatusBadge status={data.status} />}
        description={`Node ${proc.nodeVersion} • PID ${proc.pid} • Uptime ${formatDurationSec(
          proc.uptimeSec,
        )}`}
        actions={
          <button
            type="button"
            onClick={loadHealth}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Probe Now
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="MongoDB"
          value={db.pingOk ? `${db.latencyMs ?? 0} ms` : "Offline"}
          subtitle={`State: ${db.status} • DB: ${db.name || "—"}`}
          icon={<Database className="size-5" />}
          accent={db.pingOk ? "success" : "error"}
        />
        <AdminStatCard
          title="Heap Memory Used"
          value={`${proc.memory?.heapUsedMb ?? 0} MB`}
          subtitle={`RSS: ${proc.memory?.rssMb ?? 0} MB / Heap: ${
            proc.memory?.heapTotalMb ?? 0
          } MB`}
          icon={<Cpu className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Socket.IO Clients"
          value={sock.connectedSockets ?? 0}
          subtitle={`${sock.onlineUniqueUsers ?? 0} online • ${
            sock.adminNamespaceSockets ?? 0
          } /admin clients`}
          icon={<Wifi className="size-5" />}
          accent="info"
        />
        <AdminStatCard
          title="CPU Load (1m / 5m / 15m)"
          value={(proc.cpuLoadAvg || [0, 0, 0]).join(" / ")}
          icon={<Activity className="size-5" />}
          accent="secondary"
        />
      </div>

      <div className="admin-surface p-5 space-y-3">
        <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
          Configured External Integrations
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {[
            { label: "Gemini AI", ok: integrations.geminiConfigured },
            { label: "Cloudinary Media", ok: integrations.cloudinaryConfigured },
            { label: "TURN ICE Server", ok: integrations.turnServerConfigured },
            { label: "Email / Resend", ok: integrations.resendConfigured },
            { label: "Redis Cluster", ok: integrations.redisConfigured },
          ].map((item) => (
            <div
              key={item.label}
              className="admin-surface-subtle p-3.5 flex items-center justify-between gap-2"
            >
              <span className="font-semibold">{item.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  item.ok
                    ? "bg-success/12 text-success border-success/25"
                    : "bg-base-200 text-base-content/55 border-base-300"
                }`}
              >
                {item.ok ? "Configured" : "Unset"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
