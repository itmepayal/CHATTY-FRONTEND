import React, { useEffect, useState } from "react";
import { Info, ShieldCheck } from "lucide-react";
import { AdminDataTable, type TableColumn } from "../AdminDataTable";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminFormField } from "../AdminFormField";
import { formatDateTime } from "../../utils/formatters";
import type { PaginationMeta } from "../../types/admin.types";

interface NotificationPolicyAuditTabProps {
  policy: {
    maxBatchRecipients?: number;
    maxRetryAttempts?: number;
    allowScheduledBroadcasts?: boolean;
    criticalBypassQuietHours?: boolean;
    requireConfirmAboveRecipients?: number;
  };
  isSuperAdmin: boolean;
  savingPolicy: boolean;
  auditLogs: any[];
  auditPagination?: PaginationMeta;
  auditLoading: boolean;
  auditSearch: string;
  onAuditSearchChange: (v: string) => void;
  onAuditPageChange: (p: number) => void;
  onSavePolicy: (payload: Record<string, any>) => Promise<void>;
}

export const NotificationPolicyAuditTab: React.FC<
  NotificationPolicyAuditTabProps
> = ({
  policy,
  isSuperAdmin,
  savingPolicy,
  auditLogs,
  auditPagination,
  auditLoading,
  auditSearch,
  onAuditSearchChange,
  onAuditPageChange,
  onSavePolicy,
}) => {
  const [maxBatch, setMaxBatch] = useState(
    String(policy.maxBatchRecipients ?? 2000),
  );
  const [maxRetries, setMaxRetries] = useState(
    String(policy.maxRetryAttempts ?? 3),
  );
  const [confirmThreshold, setConfirmThreshold] = useState(
    String(policy.requireConfirmAboveRecipients ?? 10),
  );
  const [allowSchedule, setAllowSchedule] = useState(
    policy.allowScheduledBroadcasts !== false,
  );
  const [criticalBypass, setCriticalBypass] = useState(
    policy.criticalBypassQuietHours !== false,
  );
  const [reason, setReason] = useState("");

  useEffect(() => {
    setMaxBatch(String(policy.maxBatchRecipients ?? 2000));
    setMaxRetries(String(policy.maxRetryAttempts ?? 3));
    setConfirmThreshold(String(policy.requireConfirmAboveRecipients ?? 10));
    setAllowSchedule(policy.allowScheduledBroadcasts !== false);
    setCriticalBypass(policy.criticalBypassQuietHours !== false);
  }, [policy]);

  const columns: TableColumn<any>[] = [
    {
      key: "createdAt",
      header: "Timestamp",
      render: (row) => (
        <span className="text-xs text-base-content/75 tabular-nums whitespace-nowrap">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "actor",
      header: "Administrator",
      render: (row) => (
        <div className="text-xs">
          <div className="font-semibold">{row.actorEmail || "system"}</div>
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
        <span className="font-mono text-xs font-semibold text-base-content">
          {row.action}
        </span>
      ),
    },
    {
      key: "status",
      header: "Outcome",
      render: (row) => <AdminStatusBadge status={row.status || "success"} />,
    },
    {
      key: "reason",
      header: "Announcement / Justification",
      render: (row) => (
        <span className="text-xs text-base-content/75 line-clamp-2 max-w-sm">
          {row.reason || row.description || "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <form
          className="xl:col-span-2 admin-surface p-5 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            await onSavePolicy({
              maxBatchRecipients: Number(maxBatch),
              maxRetryAttempts: Number(maxRetries),
              requireConfirmAboveRecipients: Number(confirmThreshold),
              allowScheduledBroadcasts: allowSchedule,
              criticalBypassQuietHours: criticalBypass,
              reason:
                reason.trim() || "Updated Super Admin notification policy",
            });
            setReason("");
          }}
        >
          <div className="flex items-center justify-between pb-2 border-b border-base-300/60">
            <div>
              <h3 className="text-sm font-bold text-base-content">
                Broadcast & Retry Infrastructure Policy
              </h3>
              <p className="text-xs text-base-content/60">
                Server-enforced batch ceilings, retry backoff limits, and quiet-hours overrides.
              </p>
            </div>
            {!isSuperAdmin && (
              <span className="badge badge-sm badge-warning">
                Super Admin Edit Only
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <AdminFormField label="Max Batch Recipients (50-10000)">
              <input
                type="number"
                min={50}
                max={10000}
                disabled={!isSuperAdmin}
                value={maxBatch}
                onChange={(e) => setMaxBatch(e.target.value)}
                className="input input-bordered input-sm w-full"
              />
            </AdminFormField>
            <AdminFormField label="Max Delivery Retries (1-10)">
              <input
                type="number"
                min={1}
                max={10}
                disabled={!isSuperAdmin}
                value={maxRetries}
                onChange={(e) => setMaxRetries(e.target.value)}
                className="input input-bordered input-sm w-full"
              />
            </AdminFormField>
            <AdminFormField label="Confirm Threshold (users)">
              <input
                type="number"
                min={1}
                max={5000}
                disabled={!isSuperAdmin}
                value={confirmThreshold}
                onChange={(e) => setConfirmThreshold(e.target.value)}
                className="input input-bordered input-sm w-full"
              />
            </AdminFormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between rounded-xl border border-base-300 bg-base-200/40 p-3 text-xs cursor-pointer">
              <div>
                <div className="font-bold">Allow Scheduled Broadcasts</div>
                <div className="text-[11px] text-base-content/55">
                  Enables future queued dispatch via server worker
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                className="toggle toggle-primary toggle-sm"
                checked={allowSchedule}
                onChange={(e) => setAllowSchedule(e.target.checked)}
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-base-300 bg-base-200/40 p-3 text-xs cursor-pointer">
              <div>
                <div className="font-bold">Critical Bypasses Quiet Hours</div>
                <div className="text-[11px] text-base-content/55">
                  Allows urgent critical alerts through DND/Quiet windows
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                className="toggle toggle-primary toggle-sm"
                checked={criticalBypass}
                onChange={(e) => setCriticalBypass(e.target.checked)}
              />
            </label>
          </div>

          {isSuperAdmin && (
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Audit reason for policy adjustment..."
                className="input input-bordered input-sm flex-1 text-xs"
              />
              <button
                type="submit"
                disabled={savingPolicy}
                className="btn btn-primary btn-sm gap-1.5"
              >
                <ShieldCheck className="size-3.5" /> Save Policy
              </button>
            </div>
          )}
        </form>

        <div className="admin-surface p-5 space-y-3 h-fit">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Info className="size-4 text-info" /> Channel & Receipt Architecture
          </h3>
          <div className="space-y-2 text-xs text-base-content/75 leading-relaxed">
            <p>
              <strong>In-App + Socket.IO:</strong> Persisted in MongoDB `Notification` with unique deduplication keys, read synchronization (`readAt`), and immediate real-time push to active Socket.IO rooms.
            </p>
            <p>
              <strong>Browser Web Push:</strong> External browser push receipts are currently not tracked on the Chatty server, so Web Push metrics remain honestly marked unavailable rather than fabricated.
            </p>
          </div>
        </div>
      </div>

      {/* Audit History */}
      <div className="space-y-3">
        <AdminTableToolbar
          search={
            <AdminSearch
              value={auditSearch}
              onChange={onAuditSearchChange}
              placeholder="Search notification audit logs by admin, action, or reason..."
            />
          }
          actions={
            auditPagination ? (
              <span className="text-xs text-base-content/60 font-medium">
                {auditPagination.total} audit entry/entries
              </span>
            ) : null
          }
        />

        <AdminDataTable
          columns={columns}
          data={auditLogs}
          loading={auditLoading}
          pagination={auditPagination}
          onPageChange={onAuditPageChange}
          rowKey={(row) => String(row._id)}
          emptyTitle="No notification audit logs found"
        />
      </div>
    </div>
  );
};
