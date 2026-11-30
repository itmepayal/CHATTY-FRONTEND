import React, { useState } from "react";
import { Eye, RotateCw } from "lucide-react";
import { AdminDataTable, type TableColumn } from "../AdminDataTable";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminFilter } from "../AdminFilter";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { formatDateTime } from "../../utils/formatters";
import type { PaginationMeta } from "../../types/admin.types";

interface DeliveryFailuresTabProps {
  items: any[];
  pagination?: PaginationMeta;
  loading: boolean;
  search: string;
  statusFilter: string;
  isSuperAdmin: boolean;
  retryingId: string | null;
  onSearchChange: (v: string) => void;
  onStatusFilterChange: (v: string) => void;
  onPageChange: (page: number) => void;
  onRetrySingle: (logId: string) => Promise<void>;
}

export const DeliveryFailuresTab: React.FC<DeliveryFailuresTabProps> = ({
  items,
  pagination,
  loading,
  search,
  statusFilter,
  isSuperAdmin,
  retryingId,
  onSearchChange,
  onStatusFilterChange,
  onPageChange,
  onRetrySingle,
}) => {
  const [selected, setSelected] = useState<any | null>(null);

  const columns: TableColumn<any>[] = [
    {
      key: "recipient",
      header: "Recipient",
      render: (row) => (
        <div className="min-w-0">
          <div className="font-semibold text-xs truncate">
            {row.recipientId?.fullName || row.recipientId?.email || "Unknown User"}
          </div>
          <div className="text-[11px] text-base-content/55 truncate">
            {row.recipientId?.email || "—"}
          </div>
        </div>
      ),
    },
    {
      key: "broadcast",
      header: "Broadcast / Type",
      render: (row) => (
        <div className="max-w-xs">
          <div className="font-semibold text-xs truncate">
            {row.broadcastId?.title || row.type}
          </div>
          <div className="text-[11px] text-base-content/55 capitalize">
            {row.channel?.replace(/_/g, " ")} • Priority: {row.priority}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Delivery State",
      render: (row) => (
        <div className="space-y-0.5">
          <AdminStatusBadge status={row.status} />
          {row.permanentFailure && (
            <div className="text-[10px] text-error font-semibold">
              Permanent Failure
            </div>
          )}
        </div>
      ),
    },
    {
      key: "reason",
      header: "Diagnostic / Suppression",
      render: (row) => (
        <span className="text-xs text-base-content/75 line-clamp-2 max-w-xs">
          {row.failureReason ||
            (row.suppressionReason
              ? `Suppressed (${row.suppressionReason.replace(/_/g, " ")})`
              : "Delivered in-app")}
        </span>
      ),
    },
    {
      key: "attempts",
      header: "Attempts",
      render: (row) => (
        <div className="text-xs tabular-nums">
          <span className="font-bold">
            {row.attemptCount} / {row.maxAttempts}
          </span>
          {row.nextRetryAt && (
            <div className="text-[10px] text-base-content/55">
              Next: {formatDateTime(row.nextRetryAt)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (row) => (
        <div className="inline-flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => setSelected(row)}
            className="btn btn-xs btn-ghost border border-base-300 gap-1"
          >
            <Eye className="size-3" /> Inspect
          </button>
          {isSuperAdmin &&
            !row.permanentFailure &&
            ["failed", "retrying"].includes(row.status) && (
              <button
                type="button"
                disabled={retryingId === row.id}
                onClick={() => onRetrySingle(row.id)}
                className="btn btn-xs btn-warning btn-outline gap-1"
              >
                <RotateCw
                  className={`size-3 ${retryingId === row.id ? "animate-spin" : ""}`}
                />
                Retry
              </button>
            )}
        </div>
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
            placeholder="Search recipient, failure reason, or suppression note..."
          />
        }
        filters={
          <AdminFilter
            label="Delivery State"
            value={statusFilter}
            onChange={onStatusFilterChange}
            options={[
              { label: "All States", value: "all" },
              { label: "Failed", value: "failed" },
              { label: "Retrying", value: "retrying" },
              { label: "Suppressed (DND/Prefs)", value: "suppressed" },
              { label: "Sent (In-App)", value: "sent" },
              { label: "Delivered (Socket)", value: "delivered" },
              { label: "Read", value: "read" },
              { label: "Cancelled", value: "cancelled" },
            ]}
          />
        }
        actions={
          pagination ? (
            <span className="text-xs text-base-content/60 font-medium">
              {pagination.total} delivery log(s)
            </span>
          ) : null
        }
      />

      <AdminDataTable
        columns={columns}
        data={items}
        loading={loading}
        pagination={pagination}
        onPageChange={onPageChange}
        rowKey={(row) => String(row.id || row._id)}
        emptyTitle="No notification delivery records match filter"
        emptyDescription="Broadcast deliveries, preference suppressions, failures, and exponential-backoff retries are tracked here."
      />

      <AdminDetailsDrawer
        open={Boolean(selected)}
        title="Notification Delivery Inspection"
        subtitle={selected ? `Delivery ID: ${selected.id}` : undefined}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-base-300 bg-base-200/45 p-3.5 space-y-2">
              <div className="flex justify-between">
                <span className="text-base-content/60">Status</span>
                <AdminStatusBadge status={selected.status} />
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/60">Attempts</span>
                <span className="font-bold tabular-nums">
                  {selected.attemptCount} of {selected.maxAttempts}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/60">Permanent Failure</span>
                <span className="font-semibold">
                  {selected.permanentFailure ? "Yes (Retries Halted)" : "No"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-base-content/60">Last Attempt</span>
                <span>{formatDateTime(selected.lastAttemptAt)}</span>
              </div>
            </div>

            {selected.failureReason && (
              <div className="rounded-xl border border-error/30 bg-error/10 p-3 text-error">
                <strong>Failure Diagnostic:</strong> {selected.failureReason}
              </div>
            )}

            {Array.isArray(selected.retryHistory) &&
              selected.retryHistory.length > 0 && (
                <div className="space-y-2">
                  <div className="font-bold uppercase text-base-content/60">
                    Attempt History
                  </div>
                  <div className="space-y-1.5">
                    {selected.retryHistory.map((h: any, idx: number) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-base-300/75 bg-base-200/35 p-2.5 flex justify-between items-center"
                      >
                        <div>
                          <span className="font-bold">Attempt #{h.attempt}</span>
                          {h.reason && (
                            <div className="text-[11px] text-base-content/60">
                              {h.reason}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <AdminStatusBadge status={h.status} />
                          <div className="text-[10px] text-base-content/45 mt-0.5">
                            {formatDateTime(h.timestamp)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}
      </AdminDetailsDrawer>
    </div>
  );
};
