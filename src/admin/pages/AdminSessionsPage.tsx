import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Ban, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { AdminSessionItem, PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminSessionsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();

  const [items, setItems] = useState<AdminSessionItem[]>([]);
  const [summary, setSummary] = useState<{ activeCount?: number; revokedCount?: number }>({});
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [page, setPage] = useState(1);

  const [revokeTarget, setRevokeTarget] = useState<AdminSessionItem | null>(null);
  const [revoking, setRevoking] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listSessions({
        page,
        limit: 20,
        status: statusFilter,
        search: search || undefined,
      });
      setItems(data.items || []);
      setSummary(data.summary || {});
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load sessions."));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => loadSessions(), 200);
    return () => clearTimeout(timer);
  }, [loadSessions]);

  const handleRevoke = async (reason: string) => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await adminApi.revokeSession(revokeTarget.id, reason);
      toast.success("Session revoked and socket disconnected");
      setRevokeTarget(null);
      await loadSessions();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRevoking(false);
    }
  };

  const columns: TableColumn<AdminSessionItem>[] = [
    {
      key: "user",
      header: "Account",
      render: (s) => {
        const u = typeof s.userId === "object" ? s.userId : null;
        return u ? (
          <Link to={`/admin/users/${u._id}`} className="hover:text-primary transition-colors">
            <p className="font-semibold text-xs">{u.fullName}</p>
            <p className="text-[11px] text-base-content/55">{u.email}</p>
          </Link>
        ) : (
          <span className="text-xs text-base-content/55 font-mono">{String(s.userId)}</span>
        );
      },
    },
    {
      key: "device",
      header: "Client Device & IP",
      render: (s) => (
        <div className="text-xs">
          <p className="font-medium">{s.device?.label || "Unknown Device"}</p>
          <p className="text-[11px] text-base-content/55 font-mono">
            IP: {s.ip || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "State",
      render: (s) => (
        <AdminStatusBadge
          status={s.revoked ? "revoked" : s.isExpired ? "expired" : "active"}
        />
      ),
    },
    {
      key: "lastActivity",
      header: "Activity / Expiry",
      render: (s) => (
        <div className="text-xs tabular-nums">
          <p>{formatRelativeTime(s.lastActivity)}</p>
          <p className="text-[11px] text-base-content/55">
            Exp: {formatDateTime(s.expiresAt)}
          </p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (s) =>
        !s.revoked && hasPermission("sessions.revoke") ? (
          <button
            type="button"
            onClick={() => setRevokeTarget(s)}
            className="btn btn-ghost btn-xs text-error rounded-lg"
            title="Revoke Session"
          >
            <Ban className="size-3.5" />
            Revoke
          </button>
        ) : (
          <span className="text-xs text-base-content/40">—</span>
        ),
    },
  ];

  return (
    <div className="admin-page-stack">
      <AdminPageHeader
        title="Session Governance"
        description={`${summary.activeCount ?? 0} active sessions • ${summary.revokedCount ?? 0} revoked sessions across web & mobile clients.`}
        actions={
          <button
            type="button"
            onClick={loadSessions}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search user email, device, or IP..."
          />
        }
        filters={
          <AdminFilter
            label="Status"
            value={statusFilter}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={[
              { label: "Active Sessions", value: "active" },
              { label: "Revoked", value: "revoked" },
              { label: "Expired", value: "expired" },
              { label: "All", value: "all" },
            ]}
          />
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadSessions} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={items}
          rowKey={(s) => s.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No sessions found"
        />
      )}

      <AdminConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke Session?"
        description="The targeted user session will be marked revoked and immediately disconnected over Socket.IO."
        confirmLabel="Revoke Session"
        confirmVariant="error"
        requireReason
        loading={revoking}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
      />
    </div>
  );
};
