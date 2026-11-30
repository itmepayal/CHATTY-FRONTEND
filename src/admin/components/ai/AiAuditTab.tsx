import React, { useState } from "react";
import { Eye } from "lucide-react";
import { AdminDataTable, type TableColumn } from "../AdminDataTable";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { formatDateTime } from "../../utils/formatters";
import type { PaginationMeta } from "../../types/admin.types";

interface AiAuditLogRow {
  _id: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  status?: string;
  reason?: string | null;
  description?: string | null;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

interface AiAuditTabProps {
  logs: AiAuditLogRow[];
  pagination: PaginationMeta;
  loading: boolean;
  search: string;
  onSearchChange: (v: string) => void;
  onPageChange: (page: number) => void;
}

export const AiAuditTab: React.FC<AiAuditTabProps> = ({
  logs,
  pagination,
  loading,
  search,
  onSearchChange,
  onPageChange,
}) => {
  const [selected, setSelected] = useState<AiAuditLogRow | null>(null);

  const columns: TableColumn<AiAuditLogRow>[] = [
    {
      key: "createdAt",
      header: "Timestamp",
      render: (row) => (
        <span className="text-xs text-base-content/75 whitespace-nowrap tabular-nums">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "actor",
      header: "Administrator",
      render: (row) => (
        <div className="text-xs">
          <div className="font-semibold text-base-content">
            {row.actorEmail || "system"}
          </div>
          <div className="text-[11px] text-base-content/50">
            {row.actorRole || "admin"}
          </div>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (row) => (
        <div>
          <span className="font-mono text-xs font-semibold text-base-content">
            {row.action}
          </span>
          <div className="text-[11px] text-base-content/55">
            {row.targetType}
            {row.targetId ? ` • ${row.targetId}` : ""}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <AdminStatusBadge status={row.status || "success"} />,
    },
    {
      key: "reason",
      header: "Reason / Summary",
      render: (row) => (
        <span className="text-xs text-base-content/75 line-clamp-2 max-w-[260px]">
          {row.reason || row.description || "—"}
        </span>
      ),
    },
    {
      key: "inspect",
      header: "Details",
      className: "text-right",
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelected(row)}
          className="btn btn-xs btn-ghost border border-base-300 gap-1"
        >
          <Eye className="size-3" /> Inspect
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={onSearchChange}
            placeholder="Search AI audit actions, admin email, or reasons..."
          />
        }
        actions={
          <span className="text-xs text-base-content/60 font-medium">
            {pagination.total} audit entries
          </span>
        }
      />

      <AdminDataTable
        columns={columns}
        data={logs}
        loading={loading}
        pagination={pagination}
        onPageChange={onPageChange}
        rowKey={(row) => String(row._id)}
        emptyTitle="No AI governance audit entries yet"
        emptyDescription="Configuration changes, quota adjustments, provider tests, feature toggles, and restrictions are recorded automatically here."
      />

      <AdminDetailsDrawer
        open={Boolean(selected)}
        title="AI Governance Audit Entry"
        subtitle={selected?.action}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-base-200/50 border border-base-300 p-3.5 space-y-2">
              <div className="flex justify-between">
                <span className="text-base-content/60">Actor</span>
                <span className="font-semibold">{selected.actorEmail}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/60">Target</span>
                <span className="font-mono">
                  {selected.targetType} / {selected.targetId || "global"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/60">Status</span>
                <AdminStatusBadge status={selected.status || "success"} />
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/60">Recorded At</span>
                <span>{formatDateTime(selected.createdAt)}</span>
              </div>
              {selected.reason && (
                <div>
                  <span className="text-base-content/60 block mb-1">Reason</span>
                  <p className="font-medium text-base-content">{selected.reason}</p>
                </div>
              )}
            </div>

            {selected.previousState && (
              <div>
                <h4 className="font-bold text-[11px] uppercase text-base-content/60 mb-1">
                  Previous State
                </h4>
                <pre className="rounded-xl bg-base-200/70 border border-base-300 p-3 text-[11px] overflow-x-auto">
                  {JSON.stringify(selected.previousState, null, 2)}
                </pre>
              </div>
            )}

            {selected.newState && (
              <div>
                <h4 className="font-bold text-[11px] uppercase text-base-content/60 mb-1">
                  New State
                </h4>
                <pre className="rounded-xl bg-base-200/70 border border-base-300 p-3 text-[11px] overflow-x-auto">
                  {JSON.stringify(selected.newState, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </AdminDetailsDrawer>
    </div>
  );
};
