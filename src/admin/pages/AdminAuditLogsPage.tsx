import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { AdminAuditLogEntry, PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { formatDateTime, getErrorMessage } from "../utils/formatters";

export const AdminAuditLogsPage: React.FC = () => {
  const [items, setItems] = useState<AdminAuditLogEntry[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [targetTypeFilter, setTargetTypeFilter] = useState("");
  const [page, setPage] = useState(1);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listAuditLogs({
        page,
        limit: 25,
        search: search || undefined,
        action: actionFilter || undefined,
        targetType: targetTypeFilter || undefined,
      });
      setItems(data.items || []);
      setActions(data.availableActions || []);
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load audit logs."));
    } finally {
      setLoading(false);
    }
  }, [page, search, actionFilter, targetTypeFilter]);

  useEffect(() => {
    const t = setTimeout(() => loadLogs(), 200);
    return () => clearTimeout(t);
  }, [loadLogs]);

  const columns: TableColumn<AdminAuditLogEntry>[] = [
    {
      key: "action",
      header: "Action / Target",
      render: (l) => (
        <div className="text-xs">
          <p className="font-semibold font-mono text-base-content">{l.action}</p>
          <p className="text-base-content/55">
            {l.targetType}
            {l.targetId ? ` • ${l.targetId}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (l) => (
        <div className="text-xs">
          <p className="font-medium">{l.actorEmail || l.actorId}</p>
          <p className="text-[11px] text-base-content/55 uppercase">
            {l.actorRole || "admin"}
          </p>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason / Metadata",
      render: (l) => (
        <p className="text-xs max-w-xs truncate text-base-content/75">
          {l.reason || (l.metadata ? JSON.stringify(l.metadata) : "—")}
        </p>
      ),
    },
    {
      key: "status",
      header: "Outcome",
      render: (l) => <AdminStatusBadge status={l.status} />,
    },
    {
      key: "createdAt",
      header: "Recorded At",
      render: (l) => (
        <div className="text-xs text-base-content/65 tabular-nums">
          <p>{formatDateTime(l.createdAt)}</p>
          {l.ip && <p className="text-[10px] font-mono">IP: {l.ip}</p>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Immutable Audit Logs"
        description="Append-only administrative accountability trail (passwords, tokens, and E2EE keys are never recorded)."
        actions={
          <button
            type="button"
            onClick={loadLogs}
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
            placeholder="Search actor email, action, target ID..."
          />
        }
        filters={
          <>
            <AdminFilter
              label="Action"
              value={actionFilter}
              onChange={(v) => {
                setActionFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Actions", value: "" },
                ...actions.map((a) => ({ label: a, value: a })),
              ]}
            />
            <AdminFilter
              label="Target"
              value={targetTypeFilter}
              onChange={(v) => {
                setTargetTypeFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Targets", value: "" },
                { label: "Users", value: "user" },
                { label: "Sessions", value: "session" },
                { label: "Groups", value: "group" },
                { label: "Moderation", value: "report" },
                { label: "Gifts", value: "gift" },
                { label: "Badges", value: "badge" },
                { label: "Stickers", value: "sticker" },
                { label: "Settings", value: "settings" },
                { label: "Auth", value: "auth" },
              ]}
            />
          </>
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadLogs} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={items}
          rowKey={(l) => l.id || l._id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No audit events match filter"
        />
      )}
    </div>
  );
};
