import React, { useCallback, useEffect, useState } from "react";
import { Eye, ShieldOff, RotateCcw, Trash2, Lock, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { AdminGroupItem, PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminDetailsDrawer } from "../components/AdminDetailsDrawer";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminGroupsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();

  const [items, setItems] = useState<AdminGroupItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [selectedDetail, setSelectedDetail] = useState<Record<string, any> | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    group: AdminGroupItem;
    action: "suspend" | "reactivate" | "delete";
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listGroups({
        page,
        limit: 20,
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setItems(data.items || []);
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load groups."));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => loadGroups(), 200);
    return () => clearTimeout(t);
  }, [loadGroups]);

  const openDetails = async (groupId: string) => {
    try {
      const data = await adminApi.getGroupDetails(groupId);
      setSelectedDetail(data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleConfirm = async (reason: string) => {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      const { group, action } = confirmAction;
      if (action === "suspend") {
        await adminApi.suspendGroup(group.id, reason);
        toast.success(`Group "${group.name}" suspended`);
      } else if (action === "reactivate") {
        await adminApi.reactivateGroup(group.id);
        toast.success(`Group "${group.name}" reactivated`);
      } else {
        await adminApi.deleteGroup(group.id, reason);
        toast.success(`Group "${group.name}" deleted`);
      }
      setConfirmAction(null);
      await loadGroups();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const columns: TableColumn<AdminGroupItem>[] = [
    {
      key: "name",
      header: "Group Workspace",
      render: (g) => (
        <div>
          <p className="font-semibold text-sm">{g.name}</p>
          <p className="text-xs text-base-content/55">
            Owner: {g.owner?.fullName || "—"} • Key v{g.keyVersion ?? 0}
          </p>
        </div>
      ),
    },
    {
      key: "members",
      header: "Members",
      render: (g) => <span className="tabular-nums font-semibold">{g.memberCount}</span>,
    },
    {
      key: "messages",
      header: "Messages",
      render: (g) => <span className="tabular-nums">{g.messageCount}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (g) => <AdminStatusBadge status={g.status} />,
    },
    {
      key: "lastMessageAt",
      header: "Last Activity",
      render: (g) => (
        <span className="text-xs text-base-content/65 tabular-nums">
          {formatRelativeTime(g.lastMessageAt || g.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (g) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => openDetails(g.id)}
            className="btn btn-ghost btn-xs rounded-lg"
            title="Inspect Group Metadata"
          >
            <Eye className="size-3.5" />
          </button>
          {g.status !== "suspended" && hasPermission("groups.moderate") && (
            <button
              type="button"
              onClick={() => setConfirmAction({ group: g, action: "suspend" })}
              className="btn btn-ghost btn-xs text-warning rounded-lg"
              title="Suspend Group"
            >
              <ShieldOff className="size-3.5" />
            </button>
          )}
          {g.status === "suspended" && hasPermission("groups.moderate") && (
            <button
              type="button"
              onClick={() => setConfirmAction({ group: g, action: "reactivate" })}
              className="btn btn-ghost btn-xs text-success rounded-lg"
              title="Reactivate Group"
            >
              <RotateCcw className="size-3.5" />
            </button>
          )}
          {hasPermission("groups.delete") && (
            <button
              type="button"
              onClick={() => setConfirmAction({ group: g, action: "delete" })}
              className="btn btn-ghost btn-xs text-error rounded-lg"
              title="Delete Group"
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Groups & Governance"
        description="Manage group metadata, member counts, and moderation states without exposing wrapped group keys or encrypted chats."
        actions={
          <button
            type="button"
            onClick={loadGroups}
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
            placeholder="Search group name..."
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
              { label: "All Groups", value: "" },
              { label: "Active", value: "active" },
              { label: "Suspended", value: "suspended" },
            ]}
          />
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadGroups} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={items}
          rowKey={(g) => g.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No groups found"
        />
      )}

      <AdminDetailsDrawer
        open={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        title={selectedDetail?.group?.name || "Group Metadata"}
        subtitle={`Created ${formatDateTime(selectedDetail?.group?.createdAt)}`}
      >
        {selectedDetail && (
          <div className="space-y-4 text-xs">
            <div className="admin-surface-subtle p-3 flex items-center gap-2.5 text-base-content/80">
              <Lock className="size-4 text-primary shrink-0" />
              <span>{selectedDetail.e2eeNotice}</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="admin-surface p-3">
                <p className="text-base-content/60">Total Messages</p>
                <p className="text-lg font-bold tabular-nums mt-0.5">
                  {selectedDetail.metrics?.messageCount ?? 0}
                </p>
              </div>
              <div className="admin-surface p-3">
                <p className="text-base-content/60">Encrypted</p>
                <p className="text-lg font-bold tabular-nums mt-0.5">
                  {selectedDetail.metrics?.encryptedMessageCount ?? 0}
                </p>
              </div>
              <div className="admin-surface p-3">
                <p className="text-base-content/60">Active Invites</p>
                <p className="text-lg font-bold tabular-nums mt-0.5">
                  {selectedDetail.metrics?.activeInvitesCount ?? 0}
                </p>
              </div>
            </div>
            <div>
              <p className="font-bold text-sm mb-2">
                Members ({selectedDetail.group?.memberCount ?? 0})
              </p>
              <div className="max-h-80 overflow-y-auto divide-y divide-base-300/60 border border-base-300 rounded-xl px-3 bg-base-100">
                {(selectedDetail.group?.members || []).map((m: any, idx: number) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="truncate font-medium">
                      {m.userId?.fullName || m.userId?.email || String(m.userId)}
                    </span>
                    <span className="badge badge-xs badge-ghost uppercase">{m.role}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </AdminDetailsDrawer>

      <AdminConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.action === "delete"
            ? `Delete Group "${confirmAction.group.name}"?`
            : confirmAction?.action === "suspend"
              ? `Suspend Group "${confirmAction.group.name}"?`
              : `Reactivate Group "${confirmAction?.group.name}"?`
        }
        description={
          confirmAction?.action === "delete"
            ? "Deletes group metadata, wrapped keys, invites, and encrypted group messages permanently."
            : "Suspending terminates active group calls and marks the group restricted."
        }
        confirmVariant={
          confirmAction?.action === "delete"
            ? "error"
            : confirmAction?.action === "suspend"
              ? "warning"
              : "primary"
        }
        requireReason={confirmAction?.action !== "reactivate"}
        loading={actionLoading}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
};
