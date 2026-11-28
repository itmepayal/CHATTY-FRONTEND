import React, { useCallback, useEffect, useState } from "react";
import { PhoneCall, Video, Clock, PhoneOff, Info, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, formatDurationSec, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminCallsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();

  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [kind, setKind] = useState<"direct" | "group">("direct");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [terminateTarget, setTerminateTarget] = useState<{
    callId: string;
    kind: "direct" | "group";
  } | null>(null);
  const [terminating, setTerminating] = useState(false);

  const loadCalls = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getCallsOverview({
        kind,
        page,
        limit: 20,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load calls analytics."));
    } finally {
      setLoading(false);
    }
  }, [kind, page, statusFilter]);

  useEffect(() => {
    loadCalls();
  }, [loadCalls]);

  const handleTerminate = async (reason: string) => {
    if (!terminateTarget) return;
    setTerminating(true);
    try {
      await adminApi.terminateCall(
        terminateTarget.callId,
        terminateTarget.kind,
        reason,
      );
      toast.success("Active call terminated");
      setTerminateTarget(null);
      await loadCalls();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setTerminating(false);
    }
  };

  const summary = data?.summary || {};
  const activeDirect = data?.activeCalls?.direct || [];
  const activeGroup = data?.activeCalls?.group || [];
  const historyItems = data?.history?.items || [];

  const columns: TableColumn<any>[] = [
    {
      key: "parties",
      header: kind === "group" ? "Group & Host" : "Caller -> Receiver",
      render: (c) =>
        kind === "group" ? (
          <div className="text-xs">
            <p className="font-semibold">{c.groupId?.name || "Group"}</p>
            <p className="text-base-content/55">Started by {c.startedBy?.fullName || "—"}</p>
          </div>
        ) : (
          <div className="text-xs">
            <p className="font-semibold">
              {c.callerId?.fullName || "—"} → {c.receiverId?.fullName || "—"}
            </p>
            <p className="text-base-content/55 font-mono">{c.callId || c._id}</p>
          </div>
        ),
    },
    {
      key: "type",
      header: "Media",
      render: (c) => (
        <span className="badge badge-sm badge-ghost capitalize font-medium">{c.type}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (c) => <AdminStatusBadge status={c.status} />,
    },
    {
      key: "duration",
      header: "Duration",
      render: (c) => (
        <span className="tabular-nums text-xs font-medium">{formatDurationSec(c.duration)}</span>
      ),
    },
    {
      key: "startedAt",
      header: "Started At",
      render: (c) => (
        <span className="text-xs text-base-content/65 tabular-nums">{formatDateTime(c.startedAt)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Calls & Signaling Operations"
        description="Persisted call logs plus live Socket.IO signaling rooms."
        actions={
          <button
            type="button"
            onClick={loadCalls}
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
          title="Live Calls"
          value={(summary.activeDirectCallsCount || 0) + (summary.activeGroupCallsCount || 0)}
          subtitle={`${summary.activeDirectCallsCount || 0} 1:1 • ${
            summary.activeGroupCallsCount || 0
          } group`}
          icon={<PhoneCall className="size-5" />}
          accent="success"
        />
        <AdminStatCard
          title="Total Recorded Calls"
          value={(summary.totalDirectCalls || 0) + (summary.totalGroupCalls || 0)}
          subtitle={`Audio: ${summary.directByType?.audio || 0} • Video: ${
            summary.directByType?.video || 0
          }`}
          icon={<Video className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Avg Completed Duration"
          value={formatDurationSec(summary.avgCompletedDurationSec || 0)}
          subtitle={`Max: ${formatDurationSec(summary.maxCompletedDurationSec || 0)}`}
          icon={<Clock className="size-5" />}
          accent="info"
        />
        <AdminStatCard
          title="WebRTC Jitter / Loss"
          value={summary.avgPacketLossPercent ?? null}
          unavailableReason="Peer-to-peer RTP telemetry is not persisted on backend"
          icon={<Info className="size-5" />}
          accent="warning"
        />
      </div>

      {(activeDirect.length > 0 || activeGroup.length > 0) && (
        <div className="admin-surface p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-bold text-base-content pb-2 border-b border-base-300/60">
            Live Active Calls
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeDirect.map((c: any) => (
              <div
                key={c.callId}
                className="admin-surface-subtle p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold uppercase">
                    1:1 {c.type} ({c.state})
                  </p>
                  <p className="text-base-content/55 font-mono truncate">ID: {c.callId}</p>
                </div>
                {hasPermission("calls.terminate") && (
                  <button
                    type="button"
                    onClick={() => setTerminateTarget({ callId: c.callId, kind: "direct" })}
                    className="btn btn-xs btn-error btn-outline rounded-lg shrink-0"
                  >
                    <PhoneOff className="size-3.5" />
                    Terminate
                  </button>
                )}
              </div>
            ))}
            {activeGroup.map((c: any) => (
              <div
                key={c.callId}
                className="admin-surface-subtle p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold uppercase">
                    Group {c.type} • {c.participantCount} members
                  </p>
                  <p className="text-base-content/55 font-mono truncate">Group: {c.groupId}</p>
                </div>
                {hasPermission("calls.terminate") && (
                  <button
                    type="button"
                    onClick={() => setTerminateTarget({ callId: c.callId, kind: "group" })}
                    className="btn btn-xs btn-error btn-outline rounded-lg shrink-0"
                  >
                    <PhoneOff className="size-3.5" />
                    Terminate
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <AdminTableToolbar
        search={
          <div className="tabs tabs-boxed rounded-xl bg-base-200/70 p-1 w-fit">
            <button
              type="button"
              onClick={() => {
                setKind("direct");
                setPage(1);
              }}
              className={`tab tab-sm rounded-lg ${kind === "direct" ? "tab-active font-semibold" : ""}`}
            >
              1:1 Call History
            </button>
            <button
              type="button"
              onClick={() => {
                setKind("group");
                setPage(1);
              }}
              className={`tab tab-sm rounded-lg ${kind === "group" ? "tab-active font-semibold" : ""}`}
            >
              Group Call History
            </button>
          </div>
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
              { label: "All", value: "" },
              { label: "Completed", value: "completed" },
              { label: "Missed", value: "missed" },
              { label: "Rejected", value: "rejected" },
              { label: "Cancelled", value: "cancelled" },
              { label: "Failed", value: "failed" },
            ]}
          />
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadCalls} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={historyItems}
          rowKey={(c) => c.id || c._id}
          loading={loading}
          pagination={data?.history?.pagination}
          onPageChange={setPage}
          emptyTitle="No call history recorded"
        />
      )}

      <AdminConfirmDialog
        open={Boolean(terminateTarget)}
        title="Force Terminate Active Call?"
        description="Ends the live WebRTC call session immediately across connected signaling peers."
        confirmLabel="Terminate Call"
        confirmVariant="error"
        requireReason
        loading={terminating}
        onCancel={() => setTerminateTarget(null)}
        onConfirm={handleTerminate}
      />
    </div>
  );
};
