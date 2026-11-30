import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Archive,
  BarChart3,
  Check,
  Columns,
  Copy,
  Download,
  Eye,
  Flag,
  Lock,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { AdminChart } from "../components/AdminChart";
import { GroupDetailsDrawer } from "../components/groups/GroupDetailsDrawer";
import { GroupRestrictModal } from "../components/groups/GroupRestrictModal";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { useAdminStore } from "../stores/useAdminStore";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

type ControlTab = "workspace" | "moderation" | "security" | "analytics" | "audit";

const ALL_OPTIONAL_COLUMNS = [
  { key: "avatar", label: "Avatar" },
  { key: "id", label: "Group ID" },
  { key: "owner", label: "Owner" },
  { key: "members", label: "Members" },
  { key: "messages", label: "Messages" },
  { key: "type", label: "Type" },
  { key: "visibility", label: "Visibility" },
  { key: "status", label: "Status" },
  { key: "createdAt", label: "Created" },
  { key: "lastMessageAt", label: "Last Activity" },
  { key: "moderationStatus", label: "Moderation" },
  { key: "securityStatus", label: "Security" },
];

export const AdminGroupsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();
  const adminUser = useAdminStore((s) => s.adminUser);
  const canModerate = hasPermission("groups.moderate");
  const canDelete = hasPermission("groups.delete");
  const canReadModeration = hasPermission("reports.read");
  const canResolveModeration = hasPermission("reports.resolve");
  const canReadSecurity = hasPermission("security.read");
  const canReadAudit = hasPermission("audit.read");
  const canReadAnalytics = hasPermission("analytics.read");
  const isSuperAdmin =
    adminUser?.adminRole === "super_admin" ||
    Boolean(adminUser?.adminRoles?.includes("super_admin"));

  const [activeTab, setActiveTab] = useState<ControlTab>("workspace");

  // KPIs & directory state
  const [summary, setSummary] = useState<Record<string, any> | null>(null);
  const [items, setItems] = useState<Record<string, any>[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & table options
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [moderationFilter, setModerationFilter] = useState("");
  const [activityFilter, setActivityFilter] = useState("");
  const [minMembers, setMinMembers] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(ALL_OPTIONAL_COLUMNS.map((c) => [c.key, true])),
  );
  const [showColMenu, setShowColMenu] = useState(false);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<"suspend" | "restore" | "archive" | null>(null);

  // Drawers & Modals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<Record<string, any> | null>(null);
  const [restrictTarget, setRestrictTarget] = useState<Record<string, any> | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    group: Record<string, any>;
    action: "suspend" | "restore" | "archive" | "delete";
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Sub-workspaces
  const [moderationData, setModerationData] = useState<Record<string, any> | null>(null);
  const [securityEvents, setSecurityEvents] = useState<Record<string, any>[]>([]);
  const [auditLogs, setAuditLogs] = useState<Record<string, any>[]>([]);
  const [analyticsRange, setAnalyticsRange] = useState("30d");
  const [analyticsData, setAnalyticsData] = useState<Record<string, any> | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, listRes] = await Promise.all([
        adminApi.getGroupsSummary({ range: "30d" }),
        adminApi.listGroups({
          page,
          limit: pageSize,
          search: search || undefined,
          status: statusFilter || undefined,
          groupType: typeFilter || undefined,
          moderationStatus: moderationFilter || undefined,
          activity: activityFilter || undefined,
          minMembers: minMembers || undefined,
          createdFrom: createdFrom || undefined,
          sortBy,
          sortOrder,
        }),
      ]);
      setSummary(sumRes);
      setItems(listRes.items || []);
      setPagination(listRes.pagination);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load groups governance workspace."));
    } finally {
      setLoading(false);
    }
  }, [
    page,
    pageSize,
    search,
    statusFilter,
    typeFilter,
    moderationFilter,
    activityFilter,
    minMembers,
    createdFrom,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    const t = setTimeout(() => loadWorkspace(), 180);
    return () => clearTimeout(t);
  }, [loadWorkspace]);

  const loadSubTab = useCallback(async () => {
    try {
      if (activeTab === "moderation" && canReadModeration) {
        const res = await adminApi.getGroupModerationWorkspace();
        setModerationData(res);
      } else if (activeTab === "security" && canReadSecurity) {
        const res = await adminApi.getGroupSecurityEvents({ limit: 50 });
        setSecurityEvents(res.items || []);
      } else if (activeTab === "audit" && canReadAudit) {
        const res = await adminApi.getGroupAuditLogs({ limit: 50 });
        setAuditLogs(res.items || []);
      } else if (activeTab === "analytics" && canReadAnalytics) {
        const res = await adminApi.getGroupsAnalytics({ range: analyticsRange });
        setAnalyticsData(res);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, [activeTab, analyticsRange, canReadAnalytics, canReadAudit, canReadModeration, canReadSecurity]);

  useEffect(() => {
    if (activeTab !== "workspace") loadSubTab();
  }, [activeTab, loadSubTab]);

  // Real-time Socket.IO refreshes
  useEffect(() => {
    const onGroupUpdate = () => {
      loadWorkspace();
      if (activeTab !== "workspace") loadSubTab();
    };
    window.addEventListener("chatty:admin-groups-updated", onGroupUpdate);
    return () => window.removeEventListener("chatty:admin-groups-updated", onGroupUpdate);
  }, [activeTab, loadSubTab, loadWorkspace]);

  const openDetails = async (groupId: string) => {
    setDrawerOpen(true);
    setDetailLoading(true);
    try {
      const data = await adminApi.getGroupDetails(groupId);
      setSelectedDetail(data);
    } catch (err) {
      toast.error(getErrorMessage(err));
      setDrawerOpen(false);
    } finally {
      setDetailLoading(false);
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
      } else if (action === "restore") {
        await adminApi.reactivateGroup(group.id, reason);
        toast.success(`Group "${group.name}" restored`);
      } else if (action === "archive") {
        await adminApi.archiveGroup(group.id, reason);
        toast.success(`Group "${group.name}" archived`);
      } else {
        await adminApi.deleteGroup(group.id, reason, { confirmName: group.name });
        toast.success(`Group "${group.name}" soft-deleted`);
      }
      setConfirmAction(null);
      await loadWorkspace();
      if (drawerOpen && selectedDetail?.group?.id === group.id) {
        await openDetails(group.id);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkConfirm = async (reason: string) => {
    if (!bulkAction || selectedIds.length === 0) return;
    setActionLoading(true);
    try {
      const res = await adminApi.bulkGroupsAction({
        groupIds: selectedIds,
        action: bulkAction,
        reason,
      });
      toast.success(
        `Bulk ${bulkAction}: ${res.succeeded?.length || 0} succeeded, ${res.failed?.length || 0} failed`,
      );
      setBulkAction(null);
      setSelectedIds([]);
      await loadWorkspace();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const handleRestrictSubmit = async (payload: any) => {
    if (!restrictTarget?.id) return;
    setActionLoading(true);
    try {
      await adminApi.restrictGroup(restrictTarget.id, payload);
      toast.success("Group restrictions updated");
      setRestrictTarget(null);
      await loadWorkspace();
      if (drawerOpen && selectedDetail?.group?.id === restrictTarget.id) {
        await openDetails(restrictTarget.id);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await adminApi.exportGroupsCsv({
        search: search || undefined,
        status: statusFilter || undefined,
        groupType: typeFilter || undefined,
        moderationStatus: moderationFilter || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chatty-groups-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Groups metadata CSV exported");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to export groups."));
    } finally {
      setExporting(false);
    }
  };

  const handleSort = (key: string) => {
    if (sortBy === key) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("desc");
    }
    setPage(1);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((g) => g.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const columns: TableColumn<Record<string, any>>[] = useMemo(() => {
    const cols: TableColumn<Record<string, any>>[] = [
      {
        key: "select",
        header: "Sel",
        render: (g) => (
          <input
            type="checkbox"
            aria-label={`Select ${g.name}`}
            checked={selectedIds.includes(g.id)}
            onChange={() => toggleSelectOne(g.id)}
            className="checkbox checkbox-xs checkbox-primary"
          />
        ),
      },
    ];

    if (visibleCols.avatar) {
      cols.push({
        key: "avatar",
        header: "Avatar",
        render: (g) =>
          g.avatar?.url ? (
            <img
              src={g.avatar.url}
              alt={g.name}
              className="size-8 rounded-lg object-cover border border-base-300"
            />
          ) : (
            <div className="size-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center font-bold text-xs">
              {(g.name || "G").slice(0, 2).toUpperCase()}
            </div>
          ),
      });
    }

    cols.push({
      key: "name",
      header: "Group Name",
      sortable: true,
      render: (g) => (
        <div className="min-w-0">
          <p className="font-semibold text-xs truncate max-w-44">{g.name}</p>
          <p className="text-[11px] text-base-content/55">Key v{g.keyVersion ?? 0}</p>
        </div>
      ),
    });

    if (visibleCols.id) {
      cols.push({
        key: "id",
        header: "Group ID",
        render: (g) => (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(g.id);
              setCopiedId(g.id);
              setTimeout(() => setCopiedId(null), 1500);
            }}
            className="inline-flex items-center gap-1 font-mono text-[11px] px-1.5 py-0.5 rounded bg-base-200/70 hover:text-primary cursor-pointer"
            title={`Copy ID: ${g.id}`}
          >
            <span>{g.id.slice(-8)}</span>
            {copiedId === g.id ? (
              <Check className="size-3 text-success" />
            ) : (
              <Copy className="size-3 opacity-60" />
            )}
          </button>
        ),
      });
    }

    if (visibleCols.owner) {
      cols.push({
        key: "owner",
        header: "Owner",
        render: (g) => (
          <span className="text-xs truncate block max-w-36">
            {g.owner?.fullName || g.owner?.email || "—"}
          </span>
        ),
      });
    }

    if (visibleCols.members) {
      cols.push({
        key: "members",
        header: "Members",
        render: (g) => <span className="tabular-nums font-semibold text-xs">{g.memberCount}</span>,
      });
    }

    if (visibleCols.messages) {
      cols.push({
        key: "messages",
        header: "Messages",
        render: (g) => <span className="tabular-nums text-xs">{g.messageCount}</span>,
      });
    }

    if (visibleCols.type) {
      cols.push({
        key: "type",
        header: "Type",
        render: (g) => (
          <span className="badge badge-xs badge-outline capitalize">{g.groupType || "private"}</span>
        ),
      });
    }

    if (visibleCols.visibility) {
      cols.push({
        key: "visibility",
        header: "Visibility",
        render: (g) => (
          <span className="text-xs capitalize text-base-content/75">{g.visibility || "private"}</span>
        ),
      });
    }

    if (visibleCols.status) {
      cols.push({
        key: "status",
        header: "Status",
        sortable: true,
        render: (g) => <AdminStatusBadge status={g.status} />,
      });
    }

    if (visibleCols.createdAt) {
      cols.push({
        key: "createdAt",
        header: "Created",
        sortable: true,
        render: (g) => (
          <span className="text-xs text-base-content/60 whitespace-nowrap">
            {formatDateTime(g.createdAt)}
          </span>
        ),
      });
    }

    if (visibleCols.lastMessageAt) {
      cols.push({
        key: "lastMessageAt",
        header: "Last Activity",
        sortable: true,
        render: (g) => (
          <span className="text-xs text-base-content/65 whitespace-nowrap">
            {formatRelativeTime(g.lastMessageAt || g.createdAt)}
          </span>
        ),
      });
    }

    if (visibleCols.moderationStatus) {
      cols.push({
        key: "moderationStatus",
        header: "Moderation",
        render: (g) => (
          <span className="badge badge-xs badge-outline capitalize">
            {g.moderationStatus || "clear"}
          </span>
        ),
      });
    }

    if (visibleCols.securityStatus) {
      cols.push({
        key: "securityStatus",
        header: "Security",
        render: (g) => (
          <span
            className={`badge badge-xs capitalize ${
              g.securityStatus === "critical"
                ? "badge-error"
                : g.securityStatus === "elevated"
                  ? "badge-warning"
                  : "badge-ghost"
            }`}
          >
            {g.securityStatus || "normal"}
          </span>
        ),
      });
    }

    cols.push({
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (g) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => openDetails(g.id)}
            className="btn btn-ghost btn-xs rounded-lg"
            title="View Group Details"
          >
            <Eye className="size-3.5" />
          </button>
          {canModerate && (
            <>
              <button
                type="button"
                onClick={() => setRestrictTarget(g)}
                className="btn btn-ghost btn-xs text-warning rounded-lg"
                title="Restrict Group"
              >
                <ShieldAlert className="size-3.5" />
              </button>
              {g.status !== "suspended" ? (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ group: g, action: "suspend" })}
                  className="btn btn-ghost btn-xs text-warning rounded-lg"
                  title="Suspend Group"
                >
                  <ShieldOff className="size-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ group: g, action: "restore" })}
                  className="btn btn-ghost btn-xs text-success rounded-lg"
                  title="Restore Group"
                >
                  <RotateCcw className="size-3.5" />
                </button>
              )}
              {g.status !== "archived" && (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ group: g, action: "archive" })}
                  className="btn btn-ghost btn-xs rounded-lg"
                  title="Archive Group"
                >
                  <Archive className="size-3.5" />
                </button>
              )}
            </>
          )}
          {canDelete && (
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
    });

    return cols;
  }, [visibleCols, selectedIds, copiedId, canModerate, canDelete]);

  const deltas = summary?.deltas || {};

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Groups & Governance"
        description="Enterprise Group Administration & Security Operations"
        badge={
          <span className="badge badge-sm badge-outline gap-1">
            <Lock className="size-3 text-primary" />
            E2EE Zero-Knowledge Enforced
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="btn btn-sm btn-outline rounded-xl gap-1.5"
            >
              <Download className="size-3.5" />
              {exporting ? "Exporting..." : "Export CSV"}
            </button>
            <button
              type="button"
              onClick={() => {
                loadWorkspace();
                if (activeTab !== "workspace") loadSubTab();
              }}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        }
      />

      {/* 8 Top-Level Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Total Groups"
          value={summary?.totalGroups ?? 0}
          subtitle={`${deltas.totalGroupsPct >= 0 ? "+" : ""}${deltas.totalGroupsPct ?? 0}% vs prior 30d`}
          icon={<Users className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Active Groups"
          value={summary?.activeGroups ?? 0}
          subtitle={`Restricted: ${summary?.restrictedGroups ?? 0} · Archived: ${summary?.archivedGroups ?? 0}`}
          icon={<ShieldCheck className="size-5" />}
          accent="success"
        />
        <AdminStatCard
          title="Suspended Groups"
          value={summary?.suspendedGroups ?? 0}
          subtitle={`${deltas.suspendedGroupsPct >= 0 ? "+" : ""}${deltas.suspendedGroupsPct ?? 0}% vs prior 30d`}
          icon={<ShieldOff className="size-5" />}
          accent="warning"
        />
        <AdminStatCard
          title="Pending Moderation"
          value={summary?.pendingModeration ?? 0}
          subtitle="Reports & queued group reviews"
          icon={<Flag className="size-5" />}
          accent="error"
        />
        <AdminStatCard
          title="Total Group Members"
          value={summary?.totalGroupMembers ?? 0}
          subtitle="Aggregate memberships across groups"
          icon={<Users className="size-5" />}
          accent="info"
        />
        <AdminStatCard
          title="Total Group Messages"
          value={summary?.totalGroupMessages ?? 0}
          subtitle={`${deltas.totalGroupMessagesPct >= 0 ? "+" : ""}${deltas.totalGroupMessagesPct ?? 0}% volume delta (aggregate)`}
          icon={<MessageSquare className="size-5" />}
          accent="secondary"
        />
        <AdminStatCard
          title="Groups Created Today"
          value={summary?.groupsCreatedToday ?? 0}
          subtitle={`${deltas.groupsCreatedTodayPct >= 0 ? "+" : ""}${deltas.groupsCreatedTodayPct ?? 0}% vs yesterday`}
          icon={<TrendingUp className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Flagged Groups"
          value={summary?.flaggedGroups ?? 0}
          subtitle="Elevated security or moderation flags"
          icon={<ShieldAlert className="size-5" />}
          accent="warning"
        />
      </div>

      {/* Control Center Navigation Tabs */}
      <div className="tabs tabs-boxed bg-base-200/70 p-1 rounded-xl w-fit flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab("workspace")}
          className={`tab tab-sm rounded-lg ${activeTab === "workspace" ? "tab-active font-semibold" : ""}`}
        >
          Groups Directory
        </button>
        {canReadModeration && (
          <button
            type="button"
            onClick={() => setActiveTab("moderation")}
            className={`tab tab-sm rounded-lg ${activeTab === "moderation" ? "tab-active font-semibold" : ""}`}
          >
            Moderation & Safety
          </button>
        )}
        {canReadSecurity && (
          <button
            type="button"
            onClick={() => setActiveTab("security")}
            className={`tab tab-sm rounded-lg ${activeTab === "security" ? "tab-active font-semibold" : ""}`}
          >
            Security Operations
          </button>
        )}
        {canReadAnalytics && (
          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={`tab tab-sm rounded-lg gap-1 ${activeTab === "analytics" ? "tab-active font-semibold" : ""}`}
          >
            <BarChart3 className="size-3.5" />
            Analytics
          </button>
        )}
        {canReadAudit && (
          <button
            type="button"
            onClick={() => setActiveTab("audit")}
            className={`tab tab-sm rounded-lg ${activeTab === "audit" ? "tab-active font-semibold" : ""}`}
          >
            Audit History
          </button>
        )}
      </div>

      {activeTab === "workspace" && (
        <div className="space-y-4">
          <AdminTableToolbar
            search={
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <AdminSearch
                  value={search}
                  onChange={(v) => {
                    setSearch(v);
                    setPage(1);
                  }}
                  placeholder="Search group name, ID, or owner..."
                />
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="btn btn-xs btn-ghost rounded-lg"
                  >
                    {selectedIds.length === items.length ? "Clear Selection" : "Select Page"}
                  </button>
                )}
              </div>
            }
            filters={
              <div className="flex flex-wrap items-center gap-2">
                <AdminFilter
                  label="Status"
                  value={statusFilter}
                  onChange={(v) => {
                    setStatusFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "All", value: "" },
                    { label: "Active", value: "active" },
                    { label: "Suspended", value: "suspended" },
                    { label: "Restricted", value: "restricted" },
                    { label: "Archived", value: "archived" },
                    { label: "Deleted", value: "deleted" },
                  ]}
                />
                <AdminFilter
                  label="Type"
                  value={typeFilter}
                  onChange={(v) => {
                    setTypeFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "All", value: "" },
                    { label: "Private", value: "private" },
                    { label: "Public", value: "public" },
                  ]}
                />
                <AdminFilter
                  label="Moderation"
                  value={moderationFilter}
                  onChange={(v) => {
                    setModerationFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "All", value: "" },
                    { label: "Clear", value: "clear" },
                    { label: "Pending", value: "pending" },
                    { label: "Under Review", value: "under_review" },
                    { label: "Action Required", value: "action_required" },
                    { label: "Resolved", value: "resolved" },
                  ]}
                />
                <AdminFilter
                  label="Activity"
                  value={activityFilter}
                  onChange={(v) => {
                    setActivityFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "Any", value: "" },
                    { label: "Active 24h", value: "active_24h" },
                    { label: "Active 7d", value: "active_7d" },
                    { label: "Inactive 30d+", value: "inactive_30d" },
                  ]}
                />
                <input
                  type="number"
                  min={0}
                  value={minMembers}
                  onChange={(e) => {
                    setMinMembers(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Min members"
                  className="input input-xs input-bordered w-24 rounded-lg"
                />
                <input
                  type="date"
                  value={createdFrom}
                  onChange={(e) => {
                    setCreatedFrom(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Created after date"
                  className="input input-xs input-bordered rounded-lg"
                />
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="select select-xs select-bordered rounded-lg"
                >
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                  <option value={50}>50 / page</option>
                  <option value={100}>100 / page</option>
                </select>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowColMenu((v) => !v)}
                    className="btn btn-xs btn-outline rounded-lg gap-1"
                  >
                    <Columns className="size-3" />
                    Columns
                  </button>
                  {showColMenu && (
                    <div className="absolute right-0 mt-1 z-30 w-44 p-2 rounded-xl bg-base-100 border border-base-300 shadow-xl space-y-1">
                      {ALL_OPTIONAL_COLUMNS.map((c) => (
                        <label key={c.key} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={visibleCols[c.key]}
                            onChange={(e) =>
                              setVisibleCols((prev) => ({
                                ...prev,
                                [c.key]: e.target.checked,
                              }))
                            }
                            className="checkbox checkbox-xs"
                          />
                          <span>{c.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            }
          />

          {selectedIds.length > 0 && canModerate && (
            <div className="admin-surface p-3 flex flex-wrap items-center justify-between gap-2 border-primary/40">
              <span className="text-xs font-semibold">
                {selectedIds.length} group(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkAction("suspend")}
                  className="btn btn-xs btn-warning rounded-lg"
                >
                  Bulk Suspend
                </button>
                <button
                  type="button"
                  onClick={() => setBulkAction("restore")}
                  className="btn btn-xs btn-success rounded-lg"
                >
                  Bulk Restore
                </button>
                <button
                  type="button"
                  onClick={() => setBulkAction("archive")}
                  className="btn btn-xs btn-outline rounded-lg"
                >
                  Bulk Archive
                </button>
              </div>
            </div>
          )}

          {error ? (
            <AdminErrorState message={error} onRetry={loadWorkspace} />
          ) : (
            <AdminDataTable
              columns={columns}
              data={items}
              rowKey={(g) => g.id}
              loading={loading}
              pagination={pagination}
              onPageChange={setPage}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={handleSort}
              emptyTitle="No groups found"
              emptyDescription="Try adjusting search or governance filters."
            />
          )}
        </div>
      )}

      {activeTab === "moderation" && (
        <div className="space-y-4">
          <div className="admin-surface p-4 space-y-3">
            <h2 className="text-sm font-bold">Flagged Groups & Trust Safety Queue</h2>
            {(moderationData?.flaggedGroups || []).length === 0 ? (
              <p className="text-xs text-base-content/55">No flagged groups currently pending.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {moderationData?.flaggedGroups?.map((g: any) => (
                  <div
                    key={g.id}
                    className="p-3 rounded-xl bg-base-200/45 border border-base-300/70 flex items-center justify-between gap-2"
                  >
                    <div className="text-xs">
                      <p className="font-semibold">{g.name}</p>
                      <p className="text-base-content/60">
                        Moderation: {g.moderationStatus} · Security: {g.securityStatus} · {g.memberCount} members
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDetails(g.id)}
                      className="btn btn-xs btn-outline rounded-lg"
                    >
                      Inspect
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admin-surface p-4 space-y-3">
            <h2 className="text-sm font-bold">Group Abuse Reports</h2>
            {(moderationData?.reports || []).length === 0 ? (
              <p className="text-xs text-base-content/55">No group-targeted reports recorded.</p>
            ) : (
              <div className="space-y-2">
                {moderationData?.reports?.map((r: any) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-base-200/40 border border-base-300/70 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold">
                        {r.groupId?.name || "Group"} — {r.reason}
                      </p>
                      <p className="text-base-content/60">
                        Status: {r.status} · Reported {formatDateTime(r.createdAt)}
                      </p>
                    </div>
                    {canResolveModeration && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateGroupModerationReport(r.id, {
                              status: "under_review",
                            });
                            loadSubTab();
                          }}
                          className="btn btn-xs btn-ghost rounded-lg"
                        >
                          Mark Review
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateGroupModerationReport(r.id, {
                              status: "reviewed",
                              actionTaken: "none",
                              resolutionNote: "Reviewed via Groups Governance Console",
                            });
                            loadSubTab();
                          }}
                          className="btn btn-xs btn-success btn-outline rounded-lg"
                        >
                          Resolve
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "security" && (
        <div className="admin-surface p-4 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShieldAlert className="size-4 text-warning" />
            Group Security Operations Log
          </h2>
          {securityEvents.length === 0 ? (
            <p className="text-xs text-base-content/55">No group security events recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {securityEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-xl bg-base-200/40 border border-base-300/70 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-semibold">{ev.label || ev.type}</span>
                    <span className="badge badge-xs badge-outline ml-2">{ev.severity}</span>
                    <span className="text-base-content/60 ml-2">
                      Actor: {ev.userId?.fullName || ev.email || "System"}
                    </span>
                  </div>
                  <span className="text-[11px] text-base-content/55">
                    {formatDateTime(ev.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "analytics" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <select
              value={analyticsRange}
              onChange={(e) => setAnalyticsRange(e.target.value)}
              className="select select-sm select-bordered rounded-xl"
            >
              <option value="24h">Last 24 hours</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
            </select>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <AdminChart
              title="Group Creation Trends"
              data={analyticsData?.creationTrends || []}
              primaryLabel="Created"
            />
            <AdminChart
              title="Active Groups Over Time"
              data={analyticsData?.activeGroupsOverTime || []}
              primaryLabel="Active Groups"
            />
            <AdminChart
              title="Group Membership Growth"
              data={analyticsData?.membershipGrowth || []}
              primaryLabel="New Members"
            />
            <AdminChart
              title="Messages Per Day (Aggregate Only)"
              data={analyticsData?.messagesPerDay || []}
              primaryLabel="Messages"
            />
            <AdminChart
              title="Most Active Groups"
              data={analyticsData?.mostActiveGroups || []}
              primaryLabel="Messages"
            />
            <AdminChart
              title="Group Suspension Trends"
              data={analyticsData?.suspensionTrends || []}
              primaryLabel="Suspensions"
            />
            <AdminChart
              title="Group Moderation Trends"
              data={analyticsData?.moderationTrends || []}
              primaryLabel="Reports"
            />
            <div className="admin-surface p-4 space-y-3">
              <h3 className="text-sm font-bold">Group Type Distribution</h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span>Private Groups</span>
                  <span className="font-bold tabular-nums">
                    {analyticsData?.typeDistribution?.private ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Public Groups</span>
                  <span className="font-bold tabular-nums">
                    {analyticsData?.typeDistribution?.public ?? 0}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "audit" && (
        <div className="admin-surface p-4 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            Immutable Group Governance Audit Trail
          </h2>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-base-content/55">No group audit events recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-base-200/40 border border-base-300/70 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-mono font-semibold">{log.action}</span>
                    <span className="text-base-content/65 ml-2">
                      Group {String(log.targetId).slice(-8)} · {log.actorId?.fullName || "Admin"} — {log.reason}
                    </span>
                  </div>
                  <span className="text-[11px] text-base-content/55">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <GroupDetailsDrawer
        open={drawerOpen}
        detail={selectedDetail}
        loading={detailLoading}
        canModerate={canModerate}
        isSuperAdmin={isSuperAdmin}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedDetail(null);
        }}
        onRefresh={openDetails}
        onOpenRestrict={(g) => setRestrictTarget(g)}
      />

      <GroupRestrictModal
        open={Boolean(restrictTarget)}
        group={restrictTarget}
        loading={actionLoading}
        onClose={() => setRestrictTarget(null)}
        onSubmit={handleRestrictSubmit}
      />

      <AdminConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.action === "delete"
            ? `Delete Group "${confirmAction.group.name}"?`
            : confirmAction?.action === "suspend"
              ? `Suspend Group "${confirmAction.group.name}"?`
              : confirmAction?.action === "archive"
                ? `Archive Group "${confirmAction.group.name}"?`
                : `Restore Group "${confirmAction?.group.name}"?`
        }
        description={
          confirmAction?.action === "delete"
            ? "Soft-deletes the group workspace, terminates active group calls, and logs an immutable audit event."
            : confirmAction?.action === "suspend"
              ? "Terminates active group calls and blocks all messaging, invitations, and edits."
              : confirmAction?.action === "archive"
                ? "Marks the group archived and read-only."
                : "Restores the group to active status and clears administrative restrictions."
        }
        confirmVariant={
          confirmAction?.action === "delete"
            ? "error"
            : confirmAction?.action === "suspend" || confirmAction?.action === "archive"
              ? "warning"
              : "primary"
        }
        requireReason
        loading={actionLoading}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirm}
      />

      <AdminConfirmDialog
        open={Boolean(bulkAction)}
        title={`Bulk ${bulkAction || ""} ${selectedIds.length} group(s)?`}
        description="Applies the governance action in a safe batch with per-group audit logging."
        confirmVariant={bulkAction === "restore" ? "primary" : "warning"}
        requireReason
        loading={actionLoading}
        onCancel={() => setBulkAction(null)}
        onConfirm={handleBulkConfirm}
      />
    </div>
  );
};
