import React, { useState } from "react";
import {
  CalendarClock,
  Eye,
  Pencil,
  RotateCw,
  XCircle,
} from "lucide-react";
import { AdminDataTable, type TableColumn } from "../AdminDataTable";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminFilter } from "../AdminFilter";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { AdminModal } from "../AdminModal";
import { AdminConfirmDialog } from "../AdminConfirmDialog";
import { AdminFormField } from "../AdminFormField";
import { formatDateTime } from "../../utils/formatters";
import {
  BROADCAST_PRIORITY_OPTIONS,
  BROADCAST_TYPE_OPTIONS,
} from "./notificationConstants";
import type { PaginationMeta } from "../../types/admin.types";

interface BroadcastHistoryTabProps {
  mode: "history" | "scheduled";
  items: any[];
  pagination?: PaginationMeta;
  loading: boolean;
  search: string;
  statusFilter: string;
  typeFilter: string;
  priorityFilter: string;
  canBroadcast: boolean;
  isSuperAdmin: boolean;
  actionBusy: boolean;
  onSearchChange: (v: string) => void;
  onStatusFilterChange: (v: string) => void;
  onTypeFilterChange: (v: string) => void;
  onPriorityFilterChange: (v: string) => void;
  onPageChange: (page: number) => void;
  onInspectBroadcast: (broadcastId: string) => Promise<Record<string, any> | null>;
  onUpdateScheduled: (
    broadcastId: string,
    payload: Record<string, any>,
  ) => Promise<void>;
  onCancelBroadcast: (broadcastId: string, reason: string) => Promise<void>;
  onRetryFailedBroadcast: (broadcastId: string) => Promise<void>;
}

export const BroadcastHistoryTab: React.FC<BroadcastHistoryTabProps> = ({
  mode,
  items,
  pagination,
  loading,
  search,
  statusFilter,
  typeFilter,
  priorityFilter,
  canBroadcast,
  isSuperAdmin,
  actionBusy,
  onSearchChange,
  onStatusFilterChange,
  onTypeFilterChange,
  onPriorityFilterChange,
  onPageChange,
  onInspectBroadcast,
  onUpdateScheduled,
  onCancelBroadcast,
  onRetryFailedBroadcast,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<Record<string, any> | null>(null);

  const [editing, setEditing] = useState<any | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editPriority, setEditPriority] = useState("high");
  const [editScheduleLocal, setEditScheduleLocal] = useState("");

  const [cancelTarget, setCancelTarget] = useState<any | null>(null);

  const handleOpenInspect = async (b: any) => {
    if (b.isLegacyAuditEntry) return;
    setDrawerOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    const res = await onInspectBroadcast(b.id);
    setDetailData(res);
    setDetailLoading(false);
  };

  const openEditModal = (b: any) => {
    setEditing(b);
    setEditTitle(b.title || "");
    setEditBody(b.body || "");
    setEditPriority(b.priority || "high");
    setEditScheduleLocal(
      b.scheduledFor
        ? new Date(
            new Date(b.scheduledFor).getTime() -
              new Date().getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 16)
        : "",
    );
  };

  const columns: TableColumn<any>[] = [
    {
      key: "title",
      header: "Announcement",
      render: (b) => (
        <div className="min-w-0 max-w-xs">
          <p className="font-semibold text-xs text-base-content truncate">
            {b.title || b.reason}
          </p>
          <p className="text-[11px] text-base-content/55 truncate">
            {String(b.type || "system_announcement").replace(/_/g, " ")} • Scope:{" "}
            {String(b.targetScope || "all_active").replace(/_/g, " ")}
          </p>
        </div>
      ),
    },
    {
      key: "priority",
      header: "Priority",
      render: (b) => (
        <span
          className={`badge badge-xs capitalize font-semibold ${
            b.priority === "critical"
              ? "badge-error"
              : b.priority === "high"
                ? "badge-warning"
                : "badge-ghost border-base-300"
          }`}
        >
          {b.priority || "normal"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (b) => <AdminStatusBadge status={b.status || "completed"} />,
    },
    {
      key: "delivery",
      header: mode === "scheduled" ? "Scheduled Time" : "Delivery Summary",
      render: (b) =>
        mode === "scheduled" ? (
          <div className="text-xs tabular-nums">
            <div className="font-semibold text-base-content">
              {b.scheduledFor ? formatDateTime(b.scheduledFor) : "—"}
            </div>
            <div className="text-[11px] text-base-content/55">
              {b.timezone || "UTC"} • ~{b.metrics?.targetCount ?? 0} users
            </div>
          </div>
        ) : (
          <div className="text-xs tabular-nums">
            <span className="font-semibold text-base-content">
              {b.metrics?.sentCount ?? 0} / {b.metrics?.targetCount ?? 0} sent
            </span>
            <div className="text-[11px] text-base-content/55">
              Socket: {b.metrics?.socketDeliveredCount ?? 0} • Supp:{" "}
              {b.metrics?.suppressedCount ?? 0} • Fail:{" "}
              <span
                className={
                  (b.metrics?.failedCount ?? 0) > 0 ? "text-error font-semibold" : ""
                }
              >
                {b.metrics?.failedCount ?? 0}
              </span>
            </div>
          </div>
        ),
    },
    {
      key: "actor",
      header: "Sent By",
      render: (b) => (
        <span className="text-xs text-base-content/75">
          {b.actorEmail || "Admin"}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      render: (b) => (
        <span className="text-xs text-base-content/65 tabular-nums whitespace-nowrap">
          {formatDateTime(b.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (b) => (
        <div className="inline-flex items-center justify-end gap-1">
          {!b.isLegacyAuditEntry && (
            <button
              type="button"
              onClick={() => handleOpenInspect(b)}
              className="btn btn-xs btn-ghost border border-base-300 gap-1"
            >
              <Eye className="size-3" /> Details
            </button>
          )}
          {b.status === "scheduled" && canBroadcast && (
            <>
              <button
                type="button"
                onClick={() => openEditModal(b)}
                className="btn btn-xs btn-ghost text-primary gap-1"
              >
                <Pencil className="size-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => setCancelTarget(b)}
                className="btn btn-xs btn-ghost text-error gap-1"
              >
                <XCircle className="size-3" /> Cancel
              </button>
            </>
          )}
          {(b.metrics?.failedCount ?? 0) > 0 && isSuperAdmin && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onRetryFailedBroadcast(b.id)}
              className="btn btn-xs btn-warning btn-outline gap-1"
            >
              <RotateCw className="size-3" /> Retry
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
            placeholder="Search announcement title, message, or sender..."
          />
        }
        filters={
          <>
            {mode === "history" && (
              <AdminFilter
                label="Status"
                value={statusFilter}
                onChange={onStatusFilterChange}
                options={[
                  { label: "All Statuses", value: "all" },
                  { label: "Completed", value: "completed" },
                  { label: "Scheduled", value: "scheduled" },
                  { label: "Processing", value: "processing" },
                  { label: "Partial Failure", value: "partial_failure" },
                  { label: "Failed", value: "failed" },
                  { label: "Cancelled", value: "cancelled" },
                ]}
              />
            )}
            <AdminFilter
              label="Type"
              value={typeFilter}
              onChange={onTypeFilterChange}
              options={[
                { label: "All Types", value: "all" },
                ...BROADCAST_TYPE_OPTIONS.map((t) => ({
                  label: t.label,
                  value: t.value,
                })),
              ]}
            />
            <AdminFilter
              label="Priority"
              value={priorityFilter}
              onChange={onPriorityFilterChange}
              options={[
                { label: "All Priorities", value: "all" },
                ...BROADCAST_PRIORITY_OPTIONS.map((p) => ({
                  label: p.label,
                  value: p.value,
                })),
              ]}
            />
          </>
        }
        actions={
          pagination ? (
            <span className="text-xs text-base-content/60 font-medium">
              {pagination.total} broadcast(s)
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
        rowKey={(b) => String(b.id || b._id)}
        emptyTitle={
          mode === "scheduled"
            ? "No scheduled broadcasts queued"
            : "No broadcasts match current filters"
        }
        emptyDescription={
          mode === "scheduled"
            ? "Use the Send / Schedule Broadcast tab to queue upcoming announcements with timezone metadata."
            : "Dispatched and scheduled system announcements appear here with delivery breakdowns."
        }
      />

      {/* Broadcast Delivery Breakdown Drawer */}
      <AdminDetailsDrawer
        open={drawerOpen}
        title={detailData?.broadcast?.title || "Broadcast Details"}
        subtitle={
          detailData?.broadcast
            ? `Broadcast ID: ${detailData.broadcast.id}`
            : undefined
        }
        onClose={() => {
          setDrawerOpen(false);
          setDetailData(null);
        }}
      >
        {detailLoading ? (
          <div className="flex items-center justify-center py-12">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        ) : (
          detailData?.broadcast && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-base-300 bg-base-200/45 p-3.5 space-y-2">
                <div className="flex justify-between">
                  <span className="text-base-content/60">Status</span>
                  <AdminStatusBadge status={detailData.broadcast.status} />
                </div>
                <div className="flex justify-between">
                  <span className="text-base-content/60">Type / Priority</span>
                  <span className="font-semibold capitalize">
                    {String(detailData.broadcast.type).replace(/_/g, " ")} •{" "}
                    {detailData.broadcast.priority}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-base-content/60">Target Scope</span>
                  <span className="font-mono">
                    {detailData.broadcast.targetScope}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-base-content/60">Live Read Count</span>
                  <span className="font-bold tabular-nums text-success">
                    {detailData.broadcast.liveReadCount ?? 0} read
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="font-bold uppercase text-base-content/60">
                  Announcement Body
                </div>
                <p className="rounded-xl border border-base-300 bg-base-100 p-3 leading-relaxed">
                  {detailData.broadcast.body}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="rounded-lg border border-base-300 p-2">
                  <div className="text-[10px] text-base-content/55">Targeted</div>
                  <div className="font-bold tabular-nums">
                    {detailData.broadcast.metrics?.targetCount ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-base-300 p-2">
                  <div className="text-[10px] text-base-content/55">In-App Sent</div>
                  <div className="font-bold tabular-nums text-primary">
                    {detailData.broadcast.metrics?.sentCount ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-base-300 p-2">
                  <div className="text-[10px] text-base-content/55">Suppressed</div>
                  <div className="font-bold tabular-nums text-warning">
                    {detailData.broadcast.metrics?.suppressedCount ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-base-300 p-2">
                  <div className="text-[10px] text-base-content/55">Failed</div>
                  <div className="font-bold tabular-nums text-error">
                    {detailData.broadcast.metrics?.failedCount ?? 0}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold uppercase text-base-content/60">
                  Recent Recipient Delivery Telemetry
                </div>
                {!detailData.deliveries?.items?.length ? (
                  <p className="text-base-content/55">
                    No recipient delivery logs recorded yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {detailData.deliveries.items.map((d: any) => (
                      <div
                        key={d.id}
                        className="rounded-lg border border-base-300/80 bg-base-200/35 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">
                            {d.recipientId?.fullName ||
                              d.recipientId?.email ||
                              "User"}
                          </div>
                          <div className="text-[11px] text-base-content/55">
                            {d.suppressionReason
                              ? `Suppressed: ${d.suppressionReason}`
                              : d.failureReason || `Channel: ${d.channel}`}
                          </div>
                        </div>
                        <AdminStatusBadge status={d.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </AdminDetailsDrawer>

      {/* Edit Scheduled Broadcast Modal */}
      <AdminModal
        open={Boolean(editing)}
        title="Edit Scheduled Broadcast"
        subtitle="Update message content or schedule timestamp prior to dispatch"
        onClose={() => setEditing(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="btn btn-sm btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-scheduled-broadcast-form"
              disabled={actionBusy}
              className="btn btn-sm btn-primary gap-1.5"
            >
              <CalendarClock className="size-3.5" /> Save Changes
            </button>
          </>
        }
      >
        <form
          id="edit-scheduled-broadcast-form"
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editing) return;
            await onUpdateScheduled(editing.id, {
              title: editTitle.trim(),
              body: editBody.trim(),
              priority: editPriority,
              scheduledFor: editScheduleLocal
                ? new Date(editScheduleLocal).toISOString()
                : undefined,
            });
            setEditing(null);
          }}
        >
          <AdminFormField label="Title" required>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="input input-bordered input-sm w-full"
            />
          </AdminFormField>
          <AdminFormField label="Body" required>
            <textarea
              rows={3}
              required
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className="textarea textarea-bordered w-full text-sm"
            />
          </AdminFormField>
          <div className="grid grid-cols-2 gap-3">
            <AdminFormField label="Priority">
              <select
                value={editPriority}
                onChange={(e) => setEditPriority(e.target.value)}
                className="select select-bordered select-sm w-full"
              >
                {BROADCAST_PRIORITY_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </AdminFormField>
            <AdminFormField label="Scheduled Date & Time">
              <input
                type="datetime-local"
                value={editScheduleLocal}
                onChange={(e) => setEditScheduleLocal(e.target.value)}
                className="input input-bordered input-sm w-full text-xs"
              />
            </AdminFormField>
          </div>
        </form>
      </AdminModal>

      {/* Cancel Scheduled Broadcast Dialog */}
      <AdminConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Scheduled Broadcast"
        description={`Cancels "${cancelTarget?.title || ""}" so it will not dispatch to recipients. Recorded cleanly in the audit trail.`}
        confirmLabel="Cancel Broadcast"
        confirmVariant="error"
        requireReason
        loading={actionBusy}
        onCancel={() => setCancelTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          await onCancelBroadcast(cancelTarget.id, reason);
          setCancelTarget(null);
        }}
      />
    </div>
  );
};
