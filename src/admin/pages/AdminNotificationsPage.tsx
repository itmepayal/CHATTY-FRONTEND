import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BellOff,
  CalendarClock,
  CheckCircle2,
  History,
  Info,
  Megaphone,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminChart } from "../components/AdminChart";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { BroadcastComposer } from "../components/notifications/BroadcastComposer";
import { BroadcastHistoryTab } from "../components/notifications/BroadcastHistoryTab";
import { DeliveryFailuresTab } from "../components/notifications/DeliveryFailuresTab";
import { NotificationPolicyAuditTab } from "../components/notifications/NotificationPolicyAuditTab";
import type { NotificationControlTab } from "../components/notifications/notificationConstants";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { useAdminStore } from "../stores/useAdminStore";
import { getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminNotificationsPage: React.FC = () => {
  const { adminRole, hasPermission, isSuperAdmin } = useAdminPermission();
  const socketConnected = useAdminStore((s) => s.socketConnected);

  const canBroadcast = hasPermission("notifications.broadcast");
  const canRead = hasPermission("notifications.read");

  const [tab, setTab] = useState<NotificationControlTab>("overview");
  const [range, setRange] = useState<"24h" | "7d" | "30d">("7d");

  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // History & scheduled state
  const [historySearch, setHistorySearch] = useState("");
  const [historyStatus, setHistoryStatus] = useState("all");
  const [historyType, setHistoryType] = useState("all");
  const [historyPriority, setHistoryPriority] = useState("all");
  const [historyPage, setHistoryPage] = useState(1);

  // Deliveries & failures state
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [deliveriesPagination, setDeliveriesPagination] = useState<any>();
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);
  const [deliveriesSearch, setDeliveriesSearch] = useState("");
  const [deliveriesStatus, setDeliveriesStatus] = useState("all");
  const [deliveriesPage, setDeliveriesPage] = useState(1);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditPagination, setAuditPagination] = useState<any>();
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditPage, setAuditPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const effectiveStatus =
        tab === "scheduled"
          ? "scheduled"
          : historyStatus !== "all"
            ? historyStatus
            : undefined;
      const res = await adminApi.getNotificationsOverview({
        range,
        page: historyPage,
        limit: 15,
        status: effectiveStatus,
        type: historyType !== "all" ? historyType : undefined,
        priority: historyPriority !== "all" ? historyPriority : undefined,
        search: historySearch.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load notification analytics."));
    } finally {
      setLoading(false);
    }
  }, [
    range,
    tab,
    historyPage,
    historyStatus,
    historyType,
    historyPriority,
    historySearch,
  ]);

  const loadDeliveries = useCallback(async () => {
    setDeliveriesLoading(true);
    try {
      const res = await adminApi.listNotificationDeliveries({
        page: deliveriesPage,
        limit: 20,
        status: deliveriesStatus !== "all" ? deliveriesStatus : undefined,
        search: deliveriesSearch.trim() || undefined,
      });
      setDeliveries(res.items || []);
      setDeliveriesPagination(res.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load delivery telemetry."));
    } finally {
      setDeliveriesLoading(false);
    }
  }, [deliveriesPage, deliveriesStatus, deliveriesSearch]);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await adminApi.listNotificationAuditLogs({
        page: auditPage,
        limit: 20,
        search: auditSearch.trim() || undefined,
      });
      setAuditLogs(res.items || []);
      setAuditPagination(res.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load notification audit trail."));
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage, auditSearch]);

  useEffect(() => {
    if (canRead) loadData();
  }, [canRead, loadData]);

  useEffect(() => {
    if (tab === "deliveries") loadDeliveries();
    if (tab === "policy") loadAuditLogs();
  }, [tab, loadDeliveries, loadAuditLogs]);

  // Live /admin Socket.IO notification updates
  useEffect(() => {
    const onRealtime = () => {
      loadData();
      if (tab === "deliveries") loadDeliveries();
      if (tab === "policy") loadAuditLogs();
    };
    window.addEventListener("chatty:admin-notifications-updated", onRealtime);
    return () => {
      window.removeEventListener(
        "chatty:admin-notifications-updated",
        onRealtime,
      );
    };
  }, [tab, loadData, loadDeliveries, loadAuditLogs]);

  const handleUpdateScheduled = async (
    broadcastId: string,
    payload: Record<string, any>,
  ) => {
    setBusy(true);
    try {
      await adminApi.updateScheduledBroadcast(broadcastId, payload);
      toast.success("Scheduled broadcast updated.");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update scheduled broadcast."));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelBroadcast = async (broadcastId: string, reason: string) => {
    setBusy(true);
    try {
      await adminApi.cancelNotificationBroadcast(broadcastId, reason);
      toast.success("Scheduled broadcast cancelled.");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to cancel broadcast."));
    } finally {
      setBusy(false);
    }
  };

  const handleRetryFailedBroadcast = async (broadcastId: string) => {
    setBusy(true);
    try {
      const res = await adminApi.retryBroadcastFailures(broadcastId);
      toast.success(
        `Retried ${res.retried || 0} delivery attempts (${res.succeeded || 0} succeeded).`,
      );
      await Promise.all([loadData(), loadDeliveries()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to retry failed deliveries."));
    } finally {
      setBusy(false);
    }
  };

  const handleRetrySingleDelivery = async (logId: string) => {
    setRetryingId(logId);
    try {
      const res = await adminApi.retryNotificationDelivery(logId);
      toast.success(`Delivery retry outcome: ${res.delivery?.status || "updated"}`);
      await Promise.all([loadData(), loadDeliveries()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Delivery retry failed."));
    } finally {
      setRetryingId(null);
    }
  };

  const handleSavePolicy = async (payload: Record<string, any>) => {
    setBusy(true);
    try {
      await adminApi.updateNotificationPolicy(payload);
      toast.success("Notification policy saved.");
      await Promise.all([loadData(), loadAuditLogs()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save notification policy."));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="Notifications & Broadcasts"
          description="Loading enterprise notification control center..."
        />
        <AdminLoadingSkeleton rows={6} />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="Notifications & Broadcasts"
          description="In-app notification delivery analytics and audited system announcement dispatch."
        />
        <AdminErrorState message={error} onRetry={loadData} />
      </div>
    );
  }

  const summary = data?.summary || {};
  const deliveryBreakdown = summary.deliveryBreakdown || {};
  const byCategoryEntries = Object.entries(summary.byCategory || {}).sort(
    (a: any, b: any) => Number(b[1]) - Number(a[1]),
  );
  const broadcasts = data?.broadcasts?.items || [];
  const policy = data?.policy || {};
  const trends = data?.trends || [];

  const tabs: {
    id: NotificationControlTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
    hidden?: boolean;
  }[] = [
    { id: "overview", label: "Overview & Analytics", icon: <Activity className="size-3.5" /> },
    {
      id: "compose",
      label: "Send / Schedule Broadcast",
      icon: <Send className="size-3.5" />,
      hidden: !canBroadcast,
    },
    {
      id: "history",
      label: "Broadcast History",
      icon: <Megaphone className="size-3.5" />,
      count: summary.broadcastCount || 0,
    },
    {
      id: "scheduled",
      label: "Scheduled Queue",
      icon: <CalendarClock className="size-3.5" />,
      count: summary.scheduledCount || 0,
    },
    {
      id: "deliveries",
      label: "Delivery & Failures",
      icon: <AlertTriangle className="size-3.5" />,
      count: (deliveryBreakdown.failed || 0) + (deliveryBreakdown.retrying || 0),
    },
    {
      id: "policy",
      label: "Configuration & Audit",
      icon: <History className="size-3.5" />,
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Notifications & Broadcasts"
        description="In-app notification delivery analytics, scheduled broadcasts, retry queues, and audited system announcement dispatch."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <AdminRoleBadge role={adminRole} />
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                socketConnected
                  ? "bg-success/10 text-success border-success/25"
                  : "bg-base-200 text-base-content/55 border-base-300"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  socketConnected ? "bg-success animate-pulse" : "bg-base-content/40"
                }`}
              />
              {socketConnected ? "Live Notification Bus" : "Snapshot Mode"}
            </span>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadData();
                if (tab === "deliveries") loadDeliveries();
                if (tab === "policy") loadAuditLogs();
              }}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {canBroadcast && (
              <button
                type="button"
                onClick={() => setTab("compose")}
                className="btn btn-sm btn-primary rounded-xl gap-1.5"
              >
                <Send className="size-3.5" />
                New Broadcast
              </button>
            )}
          </div>
        }
      />

      {/* 8 Symmetrical Server-Driven KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Total In-App Notifications"
          value={(summary.totalInApp ?? 0).toLocaleString()}
          subtitle={`${summary.sentToday ?? 0} today • ${summary.sentWeek ?? 0} 7d • ${summary.sentMonth ?? 0} month`}
          icon={<Bell className="size-5" />}
          accent="primary"
          onClick={() => setTab("overview")}
        />
        <AdminStatCard
          title="Read Rate"
          value={`${summary.readRatePercent ?? 0}%`}
          subtitle={`${summary.readCount ?? 0} read • ${summary.unreadCount ?? 0} unread`}
          icon={<CheckCircle2 className="size-5" />}
          accent="success"
          onClick={() => setTab("overview")}
        />
        <AdminStatCard
          title="Dispatched Broadcasts"
          value={(summary.broadcastCount ?? 0).toLocaleString()}
          subtitle={`Success rate: ${
            summary.deliverySuccessRate !== null &&
            summary.deliverySuccessRate !== undefined
              ? `${summary.deliverySuccessRate}%`
              : "No broadcast logs yet"
          }`}
          icon={<Megaphone className="size-5" />}
          accent="info"
          onClick={() => setTab("history")}
        />
        <AdminStatCard
          title="Scheduled Announcements"
          value={(summary.scheduledCount ?? 0).toLocaleString()}
          subtitle="Pending automated queue dispatch"
          icon={<CalendarClock className="size-5" />}
          accent="secondary"
          onClick={() => {
            setHistoryPage(1);
            setTab("scheduled");
          }}
        />
        <AdminStatCard
          title="Delivery Failures"
          value={(
            (deliveryBreakdown.failed ?? 0) + (deliveryBreakdown.retrying ?? 0)
          ).toLocaleString()}
          subtitle={`Failure rate: ${
            summary.failureRate !== null && summary.failureRate !== undefined
              ? `${summary.failureRate}%`
              : "No tracked failures"
          }`}
          icon={<AlertTriangle className="size-5" />}
          accent={
            (deliveryBreakdown.failed ?? 0) > 0 ? "error" : "success"
          }
          onClick={() => {
            setDeliveriesStatus("failed");
            setTab("deliveries");
          }}
        />
        <AdminStatCard
          title="Suppressed by User Prefs"
          value={(deliveryBreakdown.suppressed ?? 0).toLocaleString()}
          subtitle="Respecting DND, Quiet Hours & Mute"
          icon={<BellOff className="size-5" />}
          accent="warning"
          onClick={() => {
            setDeliveriesStatus("suppressed");
            setTab("deliveries");
          }}
        />
        <AdminStatCard
          title="Push Provider Accepted"
          value={summary.pushDeliveryCount ?? null}
          subtitle={
            summary.pushDeliveryCount !== null
              ? `${summary.openRatePercent ?? 0}% open rate`
              : undefined
          }
          unavailableReason="No push deliveries queued yet"
          icon={<Info className="size-5" />}
          accent="info"
        />
        <AdminStatCard
          title="Push Failures / Invalid"
          value={
            summary.pushFailureCount !== null
              ? `${summary.pushFailureCount} (${summary.invalidTokenCount ?? 0} invalid)`
              : null
          }
          unavailableReason="No failed push attempts recorded yet"
          icon={<Info className="size-5" />}
          accent="warning"
        />
      </div>

      {/* Tab Bar & Range Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-base-300/70 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs
            .filter((t) => !t.hidden)
            .map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (item.id === "scheduled" || item.id === "history") {
                      setHistoryPage(1);
                    }
                  }}
                  className={`btn btn-sm gap-1.5 ${
                    active
                      ? "btn-primary"
                      : "btn-ghost border border-transparent hover:border-base-300 text-base-content/75"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span
                      className={`badge badge-xs ${
                        active
                          ? "bg-primary-content/20 border-0 text-primary-content"
                          : "badge-ghost"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
        </div>

        <select
          value={range}
          onChange={(e) => setRange(e.target.value as "24h" | "7d" | "30d")}
          aria-label="Analytics Range"
          className="select select-bordered select-sm text-xs w-fit"
        >
          <option value="24h">Last 24 Hours</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>
      </div>

      {/* Tab Content */}
      {tab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2">
              <AdminChart
                title="In-App Notification Volume vs Read Engagement"
                subtitle="Observed persisted notifications created vs read over selected period"
                data={trends}
                primaryLabel="Created"
                secondaryLabel="Marked Read"
                height={220}
              />
            </div>

            <div className="admin-surface p-5 space-y-4">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Radio className="size-4 text-primary" />
                Broadcast Delivery Lifecycle
              </h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                <div className="rounded-xl bg-base-200/50 border border-base-300/70 p-3">
                  <div className="text-base-content/55">Socket Delivered</div>
                  <div className="text-base font-bold text-success">
                    {deliveryBreakdown.delivered ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-base-200/50 border border-base-300/70 p-3">
                  <div className="text-base-content/55">Sent (Offline In-App)</div>
                  <div className="text-base font-bold text-primary">
                    {deliveryBreakdown.sent ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-base-200/50 border border-base-300/70 p-3">
                  <div className="text-base-content/55">Broadcast Read</div>
                  <div className="text-base font-bold text-info">
                    {deliveryBreakdown.read ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-base-200/50 border border-base-300/70 p-3">
                  <div className="text-base-content/55">Suppressed (DND)</div>
                  <div className="text-base font-bold text-warning">
                    {deliveryBreakdown.suppressed ?? 0}
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-base-300/60 bg-base-200/35 p-3 text-[11px] text-base-content/65 flex items-start gap-2">
                <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
                <span>{data?.dataAvailability?.note}</span>
              </div>
            </div>
          </div>

          <div className="admin-surface p-5 space-y-3">
            <h3 className="text-sm font-bold">Notifications by Category</h3>
            {byCategoryEntries.length === 0 ? (
              <p className="text-xs text-base-content/55">
                No notifications recorded in database yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {byCategoryEntries.map(([cat, count]) => (
                  <div
                    key={cat}
                    className="rounded-xl border border-base-300/70 bg-base-200/35 p-3 text-xs"
                  >
                    <div className="capitalize text-base-content/60 font-semibold">
                      {cat}
                    </div>
                    <div className="text-lg font-bold tabular-nums mt-0.5">
                      {Number(count).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "compose" && canBroadcast && (
        <BroadcastComposer
          policy={policy}
          onDispatched={async () => {
            await loadData();
          }}
        />
      )}

      {(tab === "history" || tab === "scheduled") && (
        <BroadcastHistoryTab
          mode={tab === "scheduled" ? "scheduled" : "history"}
          items={broadcasts}
          pagination={data?.broadcasts?.pagination}
          loading={loading}
          search={historySearch}
          statusFilter={historyStatus}
          typeFilter={historyType}
          priorityFilter={historyPriority}
          canBroadcast={canBroadcast}
          isSuperAdmin={isSuperAdmin}
          actionBusy={busy}
          onSearchChange={(v) => {
            setHistorySearch(v);
            setHistoryPage(1);
          }}
          onStatusFilterChange={(v) => {
            setHistoryStatus(v);
            setHistoryPage(1);
          }}
          onTypeFilterChange={(v) => {
            setHistoryType(v);
            setHistoryPage(1);
          }}
          onPriorityFilterChange={(v) => {
            setHistoryPriority(v);
            setHistoryPage(1);
          }}
          onPageChange={setHistoryPage}
          onInspectBroadcast={async (id) => {
            try {
              return await adminApi.getNotificationBroadcastDetails(id);
            } catch (err) {
              toast.error(getErrorMessage(err, "Failed to load broadcast details."));
              return null;
            }
          }}
          onUpdateScheduled={handleUpdateScheduled}
          onCancelBroadcast={handleCancelBroadcast}
          onRetryFailedBroadcast={handleRetryFailedBroadcast}
        />
      )}

      {tab === "deliveries" && (
        <DeliveryFailuresTab
          items={deliveries}
          pagination={deliveriesPagination}
          loading={deliveriesLoading}
          search={deliveriesSearch}
          statusFilter={deliveriesStatus}
          isSuperAdmin={isSuperAdmin}
          retryingId={retryingId}
          onSearchChange={(v) => {
            setDeliveriesSearch(v);
            setDeliveriesPage(1);
          }}
          onStatusFilterChange={(v) => {
            setDeliveriesStatus(v);
            setDeliveriesPage(1);
          }}
          onPageChange={setDeliveriesPage}
          onRetrySingle={handleRetrySingleDelivery}
        />
      )}

      {tab === "policy" && (
        <NotificationPolicyAuditTab
          policy={policy}
          isSuperAdmin={isSuperAdmin}
          savingPolicy={busy}
          auditLogs={auditLogs}
          auditPagination={auditPagination}
          auditLoading={auditLoading}
          auditSearch={auditSearch}
          onAuditSearchChange={(v) => {
            setAuditSearch(v);
            setAuditPage(1);
          }}
          onAuditPageChange={setAuditPage}
          onSavePolicy={handleSavePolicy}
        />
      )}
    </div>
  );
};
