import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Eye, ShieldOff, Ban, RotateCcw, UserMinus, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { AdminUserItem, PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminUsersPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState<AdminUserItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get("status") || "");
  const [roleFilter, setRoleFilter] = useState("");
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const handleStatusChange = (nextStatus: string) => {
    setStatusFilter(nextStatus);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (nextStatus) next.set("status", nextStatus);
    else next.delete("status");
    setSearchParams(next, { replace: true });
  };

  const [actionTarget, setActionTarget] = useState<{
    user: AdminUserItem;
    action: "suspend" | "ban" | "deactivate" | "reactivate";
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listUsers({
        page,
        limit: 20,
        search: search || undefined,
        status: statusFilter || undefined,
        role: roleFilter || undefined,
        sortBy,
        sortOrder,
      });
      setItems(data.items || []);
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load users."));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, roleFilter, sortBy, sortOrder]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const handleSort = (key: string) => {
    if (sortBy === key) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("desc");
    }
    setPage(1);
  };

  const handleConfirmAction = async (reason: string) => {
    if (!actionTarget) return;
    setActionLoading(true);
    try {
      const { user, action } = actionTarget;
      if (action === "suspend") {
        await adminApi.suspendUser(user.id, reason, true);
        toast.success(`Suspended ${user.fullName}`);
      } else if (action === "ban") {
        await adminApi.banUser(user.id, reason);
        toast.success(`Banned ${user.fullName}`);
      } else if (action === "deactivate") {
        await adminApi.deactivateUser(user.id, reason);
        toast.success(`Deactivated ${user.fullName}`);
      } else {
        await adminApi.reactivateUser(user.id, reason || "Reactivated by admin");
        toast.success(`Reactivated ${user.fullName}`);
      }
      setActionTarget(null);
      await loadUsers();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const columns: TableColumn<AdminUserItem>[] = [
    {
      key: "fullName",
      header: "Account",
      sortable: true,
      render: (u) => (
        <div className="flex items-center gap-3 min-w-48">
          <div className="size-9 rounded-full bg-primary/12 text-primary flex items-center justify-center font-bold text-xs uppercase overflow-hidden shrink-0 border border-primary/20">
            {u.avatar?.url ? (
              <img
                src={u.avatar.url}
                alt={u.fullName}
                className="size-9 object-cover"
              />
            ) : (
              u.fullName.slice(0, 2)
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Link
                to={`/admin/users/${u.id}`}
                className="font-semibold text-sm text-base-content hover:text-primary truncate transition-colors"
              >
                {u.fullName}
              </Link>
              {u.isOnline && (
                <span
                  className="size-2 rounded-full bg-success inline-block shrink-0"
                  title="Online"
                />
              )}
            </div>
            <p className="text-xs text-base-content/55 truncate">
              @{u.username || "—"} • {u.email}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      render: (u) => <AdminStatusBadge status={u.status} />,
    },
    {
      key: "role",
      header: "Identity",
      render: (u) =>
        u.effectiveAdminRole ? (
          <AdminRoleBadge role={u.effectiveAdminRole} />
        ) : (
          <span className="badge badge-xs badge-ghost font-medium">User</span>
        ),
    },
    {
      key: "twoFactor",
      header: "Security",
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
              u.twoFactorEnabled
                ? "bg-success/10 text-success border-success/25"
                : "bg-base-200 text-base-content/60 border-base-300"
            }`}
          >
            2FA {u.twoFactorEnabled ? "On" : "Off"}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
              u.e2eeKeyConfigured
                ? "bg-info/10 text-info border-info/25"
                : "bg-base-200 text-base-content/60 border-base-300"
            }`}
          >
            E2EE {u.e2eeKeyConfigured ? "Keys" : "None"}
          </span>
        </div>
      ),
    },
    {
      key: "lastSeen",
      header: "Last Seen",
      sortable: true,
      render: (u) => (
        <span className="text-xs text-base-content/65 tabular-nums">
          {formatRelativeTime(u.lastSeen)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (u) => (
        <div className="inline-flex items-center justify-end gap-1">
          <Link
            to={`/admin/users/${u.id}`}
            className="btn btn-ghost btn-xs rounded-lg"
            title="Inspect User"
          >
            <Eye className="size-3.5" />
          </Link>
          {u.status === "active" && hasPermission("users.suspend") && (
            <button
              type="button"
              onClick={() => setActionTarget({ user: u, action: "suspend" })}
              className="btn btn-ghost btn-xs text-warning rounded-lg"
              title="Suspend User"
            >
              <ShieldOff className="size-3.5" />
            </button>
          )}
          {u.status === "active" && hasPermission("users.ban") && (
            <button
              type="button"
              onClick={() => setActionTarget({ user: u, action: "ban" })}
              className="btn btn-ghost btn-xs text-error rounded-lg"
              title="Ban User"
            >
              <Ban className="size-3.5" />
            </button>
          )}
          {u.status === "active" && hasPermission("users.deactivate") && (
            <button
              type="button"
              onClick={() => setActionTarget({ user: u, action: "deactivate" })}
              className="btn btn-ghost btn-xs text-warning rounded-lg"
              title="Deactivate User"
            >
              <UserMinus className="size-3.5" />
            </button>
          )}
          {u.status !== "active" && hasPermission("users.suspend") && (
            <button
              type="button"
              onClick={() => setActionTarget({ user: u, action: "reactivate" })}
              className="btn btn-ghost btn-xs text-success rounded-lg"
              title="Reactivate User"
            >
              <RotateCcw className="size-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page-stack">
      <AdminPageHeader
        title="User Directory"
        description="Search, filter, inspect, suspend, deactivate, or reactivate user accounts under strict E2EE zero-knowledge rules."
        badge={
          pagination && (
            <span className="badge badge-sm badge-ghost tabular-nums">
              {pagination.total} accounts
            </span>
          )
        }
        actions={
          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter users by account status">
        {[
          { label: "All Accounts", value: "" },
          { label: "Active", value: "active" },
          { label: "Suspended", value: "suspended" },
          { label: "Banned", value: "banned" },
          { label: "Deactivated", value: "deactivated" },
        ].map((tab) => (
          <button
            key={tab.value || "all"}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.value}
            onClick={() => handleStatusChange(tab.value)}
            className={`btn btn-xs rounded-xl transition-all ${
              statusFilter === tab.value
                ? "btn-primary shadow-2xs"
                : "btn-ghost bg-base-100 border border-base-300/80 text-base-content/75 hover:bg-base-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search name, email, or username..."
          />
        }
        filters={
          <>
            <AdminFilter
              label="Status"
              value={statusFilter}
              onChange={handleStatusChange}
              options={[
                { label: "All Statuses", value: "" },
                { label: "Active", value: "active" },
                { label: "Suspended", value: "suspended" },
                { label: "Banned", value: "banned" },
                { label: "Deactivated", value: "deactivated" },
              ]}
            />
            <AdminFilter
              label="Role"
              value={roleFilter}
              onChange={(v) => {
                setRoleFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Roles", value: "" },
                { label: "Admins Only", value: "admin" },
                { label: "Standard Users", value: "user" },
              ]}
            />
          </>
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadUsers} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={items}
          rowKey={(u) => u.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          emptyTitle="No matching users"
          emptyDescription="No registered Chatty accounts matched your search criteria."
        />
      )}

      <AdminConfirmDialog
        open={Boolean(actionTarget)}
        title={
          actionTarget?.action === "ban"
            ? `Ban ${actionTarget.user.fullName}?`
            : actionTarget?.action === "suspend"
              ? `Suspend ${actionTarget.user.fullName}?`
              : actionTarget?.action === "deactivate"
                ? `Deactivate ${actionTarget.user.fullName}?`
                : `Reactivate ${actionTarget?.user.fullName}?`
        }
        description={
          actionTarget?.action === "reactivate"
            ? "This restores active account access."
            : "Active sessions will be revoked, JWT tokenVersion incremented, and live sockets disconnected immediately."
        }
        confirmLabel={
          actionTarget?.action === "ban"
            ? "Ban Account"
            : actionTarget?.action === "suspend"
              ? "Suspend Account"
              : actionTarget?.action === "deactivate"
                ? "Deactivate Account"
                : "Reactivate Account"
        }
        confirmVariant={
          actionTarget?.action === "ban"
            ? "error"
            : actionTarget?.action === "suspend" || actionTarget?.action === "deactivate"
              ? "warning"
              : "primary"
        }
        requireReason={actionTarget?.action !== "reactivate"}
        loading={actionLoading}
        onCancel={() => setActionTarget(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
};
