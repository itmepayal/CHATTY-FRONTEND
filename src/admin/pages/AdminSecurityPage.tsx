import React, { useCallback, useEffect, useState } from "react";
import { ShieldAlert, Lock, KeyRound, AlertTriangle, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { PaginationMeta, SecurityEventItem } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { formatDateTime, getErrorMessage } from "../utils/formatters";

export const AdminSecurityPage: React.FC = () => {
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [severity, setSeverity] = useState("");
  const [page, setPage] = useState(1);

  const loadSecurity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getSecurityOverview({
        page,
        limit: 25,
        severity: severity || undefined,
      });
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load security overview."));
    } finally {
      setLoading(false);
    }
  }, [page, severity]);

  useEffect(() => {
    loadSecurity();
  }, [loadSecurity]);

  const summary = data?.summary || {};
  const items: SecurityEventItem[] = data?.items || [];
  const pagination: PaginationMeta | undefined = data?.pagination;

  const columns: TableColumn<SecurityEventItem>[] = [
    {
      key: "type",
      header: "Event Type",
      render: (e) => (
        <span className="font-semibold text-xs capitalize">
          {e.type.replace(/_/g, " ")}
        </span>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      render: (e) => <AdminStatusBadge status={e.severity} />,
    },
    {
      key: "subject",
      header: "Actor / IP",
      render: (e) => (
        <div className="text-xs">
          <p className="font-medium">{e.email || e.userId || "Anonymous"}</p>
          <p className="text-base-content/55 font-mono">{e.ip || "—"}</p>
        </div>
      ),
    },
    {
      key: "path",
      header: "Endpoint / Context",
      render: (e) => (
        <p className="text-xs max-w-xs truncate font-mono text-base-content/75">
          {e.path || JSON.stringify(e.details || {})}
        </p>
      ),
    },
    {
      key: "createdAt",
      header: "Detected",
      render: (e) => (
        <span className="text-xs text-base-content/65 tabular-nums">
          {formatDateTime(e.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Security Operations"
        description="Monitor failed logins, privilege escalation attempts, session revocations, and admin 2FA posture."
        actions={
          <button
            type="button"
            onClick={loadSecurity}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Security Events (24h)"
          value={summary.events24h ?? 0}
          icon={<ShieldAlert className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="High / Critical (24h)"
          value={summary.highSeverity24h ?? 0}
          icon={<AlertTriangle className="size-5" />}
          accent={(summary.highSeverity24h ?? 0) > 0 ? "error" : "success"}
        />
        <AdminStatCard
          title="Admins Without 2FA"
          value={summary.adminsWithout2fa ?? 0}
          subtitle={`Out of ${summary.totalAdmins ?? 0} admin accounts`}
          icon={<Lock className="size-5" />}
          accent={(summary.adminsWithout2fa ?? 0) > 0 ? "warning" : "success"}
        />
        <AdminStatCard
          title="Revoked Sessions (24h)"
          value={summary.revokedSessions24h ?? 0}
          subtitle={`ADMIN_REQUIRE_2FA: ${
            summary.mandatoryAdmin2faEnv ? "true" : "false"
          }`}
          icon={<KeyRound className="size-5" />}
          accent="info"
        />
      </div>

      <AdminTableToolbar
        filters={
          <AdminFilter
            label="Severity"
            value={severity}
            onChange={(v) => {
              setSeverity(v);
              setPage(1);
            }}
            options={[
              { label: "All Severities", value: "" },
              { label: "Critical", value: "critical" },
              { label: "High", value: "high" },
              { label: "Medium", value: "medium" },
              { label: "Low", value: "low" },
            ]}
          />
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadSecurity} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={items}
          rowKey={(e) => e.id || e._id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No security events logged"
        />
      )}
    </div>
  );
};
