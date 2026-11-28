import React, { useCallback, useEffect, useState } from "react";
import { Bell, Send, CheckCircle2, Info, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminFormField } from "../components/AdminFormField";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminErrorState } from "../components/AdminErrorState";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminNotificationsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();

  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [type, setType] = useState<"system_announcement" | "system_maintenance">(
    "system_announcement",
  );
  const [priority, setPriority] = useState<"normal" | "high" | "critical">("high");
  const [targetScope, setTargetScope] = useState<
    "all_active" | "admins_only" | "specific_users"
  >("all_active");
  const [userIdsText, setUserIdsText] = useState("");
  const [sending, setSending] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getNotificationsOverview({ page, limit: 15 });
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load notification analytics."));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const userIds =
        targetScope === "specific_users"
          ? userIdsText
              .split(/[\s,]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined;
      const res = await adminApi.broadcastNotification({
        title: title.trim(),
        body: body.trim(),
        type,
        priority,
        targetScope,
        userIds,
      });
      toast.success(`Dispatched announcement to ${res.dispatchedCount ?? 0} users`);
      setTitle("");
      setBody("");
      setUserIdsText("");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const summary = data?.summary || {};
  const broadcasts = data?.broadcasts?.items || [];

  const columns: TableColumn<any>[] = [
    {
      key: "reason",
      header: "Announcement",
      render: (b) => (
        <div className="text-xs">
          <p className="font-semibold">{b.reason || b.targetId}</p>
          <p className="text-base-content/55">
            Scope: {b.metadata?.targetScope || "—"} • Priority: {b.metadata?.priority || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "delivered",
      header: "Delivered (In-App)",
      render: (b) => (
        <span className="tabular-nums text-xs font-semibold">
          {b.metadata?.deliveredCount ?? 0} / {b.metadata?.recipientCount ?? 0}
        </span>
      ),
    },
    {
      key: "actor",
      header: "Sent By",
      render: (b) => <span className="text-xs">{b.actorEmail || "Admin"}</span>,
    },
    {
      key: "createdAt",
      header: "Timestamp",
      render: (b) => (
        <span className="text-xs text-base-content/65 tabular-nums">
          {formatDateTime(b.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Notifications & Broadcasts"
        description="In-app notification delivery analytics and audited system announcement dispatch."
        actions={
          <button
            type="button"
            onClick={loadData}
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
          title="Total In-App Notifications"
          value={summary.totalInApp ?? 0}
          subtitle={`${summary.sent24h ?? 0} sent in 24h`}
          icon={<Bell className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Read Rate"
          value={`${summary.readRatePercent ?? 0}%`}
          subtitle={`${summary.readCount ?? 0} read • ${summary.unreadCount ?? 0} unread`}
          icon={<CheckCircle2 className="size-5" />}
          accent="success"
        />
        <AdminStatCard
          title="Web Push Delivery"
          value={summary.pushDeliveryCount ?? null}
          unavailableReason="Push receipts are not tracked by backend"
          icon={<Info className="size-5" />}
          accent="warning"
        />
        <AdminStatCard
          title="Push Failures"
          value={summary.pushFailureCount ?? null}
          unavailableReason="Web Push provider logs are external"
          icon={<Info className="size-5" />}
          accent="info"
        />
      </div>

      {hasPermission("notifications.broadcast") && (
        <form onSubmit={handleBroadcast} className="admin-surface p-5 space-y-4">
          <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
            Send System Announcement
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <AdminFormField label="Type">
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="system_announcement">System Announcement</option>
                <option value="system_maintenance">Scheduled Maintenance</option>
              </select>
            </AdminFormField>
            <AdminFormField label="Priority">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </AdminFormField>
            <AdminFormField label="Audience">
              <select
                value={targetScope}
                onChange={(e) => setTargetScope(e.target.value as any)}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="all_active">All Active Users (batched up to 2,000)</option>
                <option value="admins_only">Administrators Only</option>
                <option value="specific_users">Specific User IDs</option>
              </select>
            </AdminFormField>
          </div>

          {targetScope === "specific_users" && (
            <AdminFormField label="User ObjectIds (comma or space separated)">
              <input
                type="text"
                value={userIdsText}
                onChange={(e) => setUserIdsText(e.target.value)}
                placeholder="6650..., 6651..."
                className="input input-bordered input-sm w-full rounded-xl font-mono"
              />
            </AdminFormField>
          )}

          <AdminFormField label="Title" required>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Scheduled Maintenance Window..."
              className="input input-bordered input-sm w-full rounded-xl"
            />
          </AdminFormField>

          <AdminFormField label="Message Body" required>
            <textarea
              rows={2}
              required
              minLength={2}
              maxLength={600}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write the announcement shown to recipients..."
              className="textarea textarea-bordered w-full rounded-xl text-sm"
            />
          </AdminFormField>

          <button
            type="submit"
            disabled={sending}
            className="btn btn-primary btn-sm rounded-xl"
          >
            {sending && <span className="loading loading-spinner loading-xs" />}
            <Send className="size-3.5" />
            Dispatch Broadcast
          </button>
        </form>
      )}

      {error ? (
        <AdminErrorState message={error} onRetry={loadData} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={broadcasts}
          rowKey={(b) => b.id || b._id}
          loading={loading}
          pagination={data?.broadcasts?.pagination}
          onPageChange={setPage}
          emptyTitle="No broadcasts dispatched yet"
        />
      )}
    </div>
  );
};
