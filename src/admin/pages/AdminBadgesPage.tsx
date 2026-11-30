import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  Award,
  CheckCircle2,
  Crown,
  Eye,
  FileText,
  Gift,
  LayoutGrid,
  List,
  MoreVertical,
  PauseCircle,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminMarketplacePagination } from "../components/AdminMarketplacePagination";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminEmptyState } from "../components/AdminEmptyState";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { BadgeVisual } from "../components/badges/BadgeVisual";
import { BadgeFormModal } from "../components/badges/BadgeFormModal";
import { BadgeAwardModal } from "../components/badges/BadgeAwardModal";
import { BadgeDetailDrawer } from "../components/badges/BadgeDetailDrawer";
import { BadgeDeleteModal } from "../components/badges/BadgeDeleteModal";
import { BadgeUserAwardsTab } from "../components/badges/BadgeUserAwardsTab";
import { BadgeAutomationTab } from "../components/badges/BadgeAutomationTab";
import { BadgeAuditLogsTab } from "../components/badges/BadgeAuditLogsTab";
import {
  BADGE_CATEGORIES,
  BADGE_RARITIES,
  BADGE_STATUSES,
  RARITY_PILL_STYLES,
} from "../components/badges/badgeConstants";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";
import type { PaginationMeta } from "../types/admin.types";

type GovernanceTab = "catalog" | "awards" | "automation" | "audit";
type ViewMode = "grid" | "table";

export const AdminBadgesPage: React.FC = () => {
  const { isSuperAdmin, hasPermission } = useAdminPermission();
  const canManageBadges = hasPermission("badges.manage");

  const [activeTab, setActiveTab] = useState<GovernanceTab>("catalog");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  // Overview stats
  const [overview, setOverview] = useState<any | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  // Catalog state
  const [badges, setBadges] = useState<any[]>([]);
  const [allActiveBadges, setAllActiveBadges] = useState<any[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Catalog filters & pagination
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [rarityFilter, setRarityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [awardFilter, setAwardFilter] = useState("all");
  const [sortBy, setSortBy] = useState("order");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);

  // User Awards tab initial filter when jumping from KPI cards
  const [awardsTabFilter, setAwardsTabFilter] = useState<
    "all" | "active" | "revoked"
  >("all");

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkConfirm, setBulkConfirm] = useState<{
    action: "activate" | "disable" | "archive" | "restore";
    title: string;
    description: string;
    variant: "primary" | "warning" | "error";
  } | null>(null);

  // Single badge status transition dialog
  const [statusTarget, setStatusTarget] = useState<{
    badge: any;
    nextStatus: "active" | "disabled" | "archived" | "draft";
    title: string;
    description: string;
    variant: "primary" | "warning" | "error";
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Modals & Drawers
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingBadge, setEditingBadge] = useState<any | null>(null);
  const [awardModalOpen, setAwardModalOpen] = useState(false);
  const [awardPreselectBadge, setAwardPreselectBadge] = useState<any | null>(
    null,
  );
  const [awardPreselectUser, setAwardPreselectUser] = useState<any | null>(
    null,
  );
  const [detailBadgeId, setDetailBadgeId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const [refreshSignal, setRefreshSignal] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [search]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const [ov, activeCat] = await Promise.all([
        adminApi.getBadgesOverview(),
        adminApi.listAdminBadges({ status: "active", limit: 100 }),
      ]);
      setOverview(ov);
      setAllActiveBadges(activeCat.badges || []);
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Failed to load badge overview statistics."),
      );
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadBadges = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listAdminBadges(
        {
          page,
          limit,
          search: debouncedSearch || undefined,
          category: categoryFilter !== "all" ? categoryFilter : undefined,
          rarity: rarityFilter !== "all" ? rarityFilter : undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          visibility: visibilityFilter !== "all" ? visibilityFilter : undefined,
          awardFilter: awardFilter !== "all" ? awardFilter : undefined,
          sortBy,
          sortOrder,
        },
        ctrl.signal,
      );
      setBadges(data.badges || []);
      setPagination(data.pagination);
      setSelectedIds([]);
    } catch (err: any) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      setError(getErrorMessage(err, "Failed to load badges catalog."));
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    debouncedSearch,
    categoryFilter,
    rarityFilter,
    statusFilter,
    visibilityFilter,
    awardFilter,
    sortBy,
    sortOrder,
  ]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadOverview(), loadBadges()]);
    setRefreshSignal((s) => s + 1);
  }, [loadOverview, loadBadges]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadBadges();
  }, [loadBadges]);

  useEffect(() => {
    const onBadgeEvent = () => {
      loadOverview();
      loadBadges();
      setRefreshSignal((s) => s + 1);
    };
    window.addEventListener("chatty:admin-badge-updated", onBadgeEvent);
    return () => {
      window.removeEventListener("chatty:admin-badge-updated", onBadgeEvent);
    };
  }, [loadOverview, loadBadges]);

  const stats = overview?.stats || {};

  const jumpToCatalogStatus = (nextStatus: string) => {
    setActiveTab("catalog");
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const jumpToAwards = (nextStatus: "all" | "active" | "revoked") => {
    setAwardsTabFilter(nextStatus);
    setActiveTab("awards");
  };

  const activeFilterCount = [
    search.trim() !== "",
    categoryFilter !== "all",
    rarityFilter !== "all",
    statusFilter !== "all",
    visibilityFilter !== "all",
    awardFilter !== "all",
  ].filter(Boolean).length;

  const resetCatalogFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setRarityFilter("all");
    setStatusFilter("all");
    setVisibilityFilter("all");
    setAwardFilter("all");
    setSortBy("order");
    setSortOrder("asc");
    setPage(1);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === badges.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(badges.map((b) => b._id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBulkConfirm = async (reason: string) => {
    if (!bulkConfirm || selectedIds.length === 0) return;
    setActionBusy(true);
    try {
      const res = await adminApi.bulkBadgeAction({
        badgeIds: selectedIds,
        action: bulkConfirm.action,
        reason,
      });
      toast.success(
        `Bulk ${bulkConfirm.action} complete: ${res.updated?.length || 0} updated` +
          (res.skipped?.length ? `, ${res.skipped.length} skipped` : ""),
      );
      setBulkConfirm(null);
      await refreshAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Bulk action failed."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleStatusConfirm = async (reason: string) => {
    if (!statusTarget) return;
    setActionBusy(true);
    try {
      await adminApi.updateBadgeStatus(statusTarget.badge._id, {
        status: statusTarget.nextStatus,
        reason,
      });
      toast.success(
        `Badge "${statusTarget.badge.name}" is now ${statusTarget.nextStatus}`,
      );
      setStatusTarget(null);
      await refreshAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update badge status."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSortColumn = (key: string) => {
    const mapped =
      key === "awards"
        ? "awardCount"
        : key === "name"
          ? "name"
          : key === "updated"
            ? "updatedAt"
            : key;
    if (sortBy === mapped) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(mapped);
      setSortOrder("desc");
    }
  };

  const renderBadgeActionMenu = (b: any) => (
    <div className="dropdown dropdown-end shrink-0">
      <button
        type="button"
        tabIndex={0}
        className="btn btn-xs btn-ghost btn-circle"
        aria-label={`More actions for ${b.name}`}
      >
        <MoreVertical className="size-3.5" />
      </button>
      <ul
        tabIndex={0}
        className="dropdown-content menu p-1.5 shadow-xl bg-base-100 border border-base-300 rounded-xl w-44 z-30 text-xs"
      >
        <li>
          <button type="button" onClick={() => setDetailBadgeId(b._id)}>
            <Eye className="size-3.5" />
            View Details
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={() => {
              setEditingBadge(b);
              setFormModalOpen(true);
            }}
          >
            <Pencil className="size-3.5" />
            Edit Configuration
          </button>
        </li>
        {b.status === "active" && b.allowManualAward !== false && (
          <li>
            <button
              type="button"
              onClick={() => {
                setAwardPreselectBadge(b);
                setAwardPreselectUser(null);
                setAwardModalOpen(true);
              }}
            >
              <Gift className="size-3.5 text-primary" />
              Award to User
            </button>
          </li>
        )}
        {b.status !== "active" ? (
          <li>
            <button
              type="button"
              onClick={() =>
                setStatusTarget({
                  badge: b,
                  nextStatus: "active",
                  title: `Activate "${b.name}"`,
                  description: "Make this badge active and eligible for awards.",
                  variant: "primary",
                })
              }
            >
              <Power className="size-3.5 text-success" />
              {b.status === "archived" ? "Restore Active" : "Activate Badge"}
            </button>
          </li>
        ) : (
          <li>
            <button
              type="button"
              onClick={() =>
                setStatusTarget({
                  badge: b,
                  nextStatus: "disabled",
                  title: `Disable "${b.name}"`,
                  description:
                    "Disabling pauses new awards while keeping existing user awards intact.",
                  variant: "warning",
                })
              }
            >
              <PauseCircle className="size-3.5 text-warning" />
              Disable Badge
            </button>
          </li>
        )}
        {b.status !== "archived" && (
          <li>
            <button
              type="button"
              onClick={() =>
                setStatusTarget({
                  badge: b,
                  nextStatus: "archived",
                  title: `Archive "${b.name}"`,
                  description:
                    "Archiving retires this badge while preserving historical user awards.",
                  variant: "warning",
                })
              }
            >
              <Archive className="size-3.5" />
              Archive Badge
            </button>
          </li>
        )}
        {isSuperAdmin && (
          <li>
            <button
              type="button"
              onClick={() => setDeleteTarget(b)}
              className="text-error"
            >
              <Trash2 className="size-3.5" />
              Safe Delete
            </button>
          </li>
        )}
      </ul>
    </div>
  );

  const tableColumns: TableColumn<any>[] = [
    {
      key: "select",
      header: "",
      className: "w-10",
      render: (b) => (
        <input
          type="checkbox"
          className="checkbox checkbox-xs checkbox-primary"
          checked={selectedIds.includes(b._id)}
          onChange={() => toggleSelectOne(b._id)}
          aria-label={`Select ${b.name}`}
        />
      ),
    },
    {
      key: "name",
      header: "Badge",
      sortable: true,
      render: (b) => (
        <button
          type="button"
          onClick={() => setDetailBadgeId(b._id)}
          className="flex items-center gap-3 text-left group min-w-48"
        >
          <div className="size-10 rounded-xl bg-base-200/70 border border-base-300/75 flex items-center justify-center shrink-0">
            <BadgeVisual badge={b} size="xs" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-sm text-base-content group-hover:text-primary transition-colors truncate">
              {b.name}
            </p>
            <p className="text-xs font-mono text-base-content/55 truncate">
              {b.slug}
            </p>
          </div>
        </button>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (b) => (
        <span className="text-xs capitalize text-base-content/80 whitespace-nowrap">
          {String(b.category).replace(/_/g, " ")}
        </span>
      ),
    },
    {
      key: "rarity",
      header: "Rarity",
      sortable: true,
      render: (b) => (
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide border ${
            RARITY_PILL_STYLES[b.rarity] || RARITY_PILL_STYLES.common
          }`}
        >
          {b.rarity}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (b) => <AdminStatusBadge status={b.status} />,
    },
    {
      key: "config",
      header: "Config",
      render: (b) => (
        <div className="text-xs text-base-content/70 whitespace-nowrap">
          <span className="font-medium">
            {b.autoAwardEnabled ? "Auto" : "Manual"}
          </span>
          {" • "}
          <span className="capitalize">{b.visibility || "public"}</span>
        </div>
      ),
    },
    {
      key: "awards",
      header: "Awards",
      sortable: true,
      render: (b) => (
        <div className="text-xs tabular-nums whitespace-nowrap">
          <span className="font-semibold">{b.activeAwardCount ?? 0}</span>
          {(b.revokedAwardCount ?? 0) > 0 && (
            <span className="text-[11px] text-error ml-1">
              ({b.revokedAwardCount} rev)
            </span>
          )}
        </div>
      ),
    },
    {
      key: "updated",
      header: "Updated",
      sortable: true,
      render: (b) => (
        <div className="text-xs text-base-content/65 whitespace-nowrap">
          <p className="tabular-nums">{formatDateTime(b.updatedAt)}</p>
          <p className="text-[11px] text-base-content/55 truncate max-w-32">
            {b.createdByUser?.fullName || "System"}
          </p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (b) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => setDetailBadgeId(b._id)}
            className="btn btn-xs btn-ghost rounded-lg"
            title="Inspect Details"
          >
            <Eye className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingBadge(b);
              setFormModalOpen(true);
            }}
            className="btn btn-xs btn-ghost rounded-lg"
            title="Edit Badge"
          >
            <Pencil className="size-3.5" />
          </button>
          {renderBadgeActionMenu(b)}
        </div>
      ),
    },
  ];

  if (overviewLoading && loading && badges.length === 0) {
    return <AdminLoadingSkeleton cards={8} rows={6} />;
  }

  if (error && badges.length === 0) {
    return <AdminErrorState message={error} onRetry={refreshAll} />;
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Badge & Achievement Governance"
        description="Manage badge definitions, lifecycle states, manual and automated awards, user achievements, and immutable audit trails."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-sm badge-ghost tabular-nums">
              {stats.totalBadges ?? badges.length} badges
            </span>
            {isSuperAdmin && <AdminRoleBadge role="super_admin" />}
          </div>
        }
        actions={
          canManageBadges && (
            <>
              <button
                type="button"
                onClick={refreshAll}
                disabled={loading || overviewLoading}
                className="btn btn-sm btn-outline border-base-300 rounded-xl"
              >
                <RefreshCw
                  className={`size-3.5 ${loading || overviewLoading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => {
                  setAwardPreselectBadge(null);
                  setAwardPreselectUser(null);
                  setAwardModalOpen(true);
                }}
                className="btn btn-sm btn-outline border-base-300 rounded-xl"
              >
                <Gift className="size-3.5" />
                Award Badge
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingBadge(null);
                  setFormModalOpen(true);
                }}
                className="btn btn-sm btn-primary rounded-xl"
              >
                <Plus className="size-3.5" />
                Create Badge
              </button>
            </>
          )
        }
      />

      {/* 8-Card Database-Driven KPI Grid (matches AdminDashboardPage & AdminStickersPage) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Total Badges"
          value={stats.totalBadges ?? 0}
          subtitle={`${stats.archivedBadges ?? 0} archived • catalog definitions`}
          icon={<Award className="size-5" />}
          accent="primary"
          onClick={() => jumpToCatalogStatus("all")}
        />
        <AdminStatCard
          title="Active Badges"
          value={stats.activeBadges ?? 0}
          subtitle="Live and eligible for earning"
          icon={<CheckCircle2 className="size-5" />}
          accent="success"
          onClick={() => jumpToCatalogStatus("active")}
        />
        <AdminStatCard
          title="Disabled Badges"
          value={stats.disabledBadges ?? 0}
          subtitle="New awards paused safely"
          icon={<PauseCircle className="size-5" />}
          accent="warning"
          onClick={() => jumpToCatalogStatus("disabled")}
        />
        <AdminStatCard
          title="Draft Badges"
          value={stats.draftBadges ?? 0}
          subtitle="Unpublished configurations"
          icon={<FileText className="size-5" />}
          accent="info"
          onClick={() => jumpToCatalogStatus("draft")}
        />
        <AdminStatCard
          title="Total Awarded"
          value={stats.totalAwarded ?? 0}
          subtitle={`${stats.manualAwards ?? 0} manual • ${stats.automaticAwards ?? 0} auto`}
          icon={<Gift className="size-5" />}
          accent="primary"
          onClick={() => jumpToAwards("active")}
        />
        <AdminStatCard
          title="Unique Recipients"
          value={stats.uniqueRecipients ?? 0}
          subtitle="Users holding active badges"
          icon={<Users className="size-5" />}
          accent="info"
          onClick={() => jumpToAwards("active")}
        />
        <AdminStatCard
          title="Revoked Awards"
          value={stats.revokedAwards ?? 0}
          subtitle="Preserved restorable history"
          icon={<XCircle className="size-5" />}
          accent="error"
          onClick={() => jumpToAwards("revoked")}
        />
        <AdminStatCard
          title="Most Popular"
          value={stats.mostPopularBadge?.name || "None yet"}
          subtitle={
            stats.mostPopularBadge
              ? `${stats.mostPopularBadge.activeAwardCount} active awards`
              : "No awards granted yet"
          }
          icon={<Crown className="size-5" />}
          accent="warning"
          onClick={
            stats.mostPopularBadge?._id
              ? () => setDetailBadgeId(stats.mostPopularBadge._id)
              : undefined
          }
        />
      </div>

      {/* Workspace Tabs & View Switcher (matches AdminStickersPage tab bar) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Badge governance sections"
        >
          {[
            { id: "catalog" as const, label: "Badge Catalog", icon: Award },
            { id: "awards" as const, label: "User Awards", icon: Users },
            { id: "automation" as const, label: "Automation & Rules", icon: Sparkles },
            { id: "audit" as const, label: "Audit History", icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`btn btn-xs sm:btn-sm rounded-xl gap-1.5 ${
                  active
                    ? "btn-primary"
                    : "btn-ghost bg-base-100 border border-base-300/80 text-base-content/75 hover:bg-base-200"
                }`}
              >
                <Icon className="size-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === "catalog" && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`btn btn-xs sm:btn-sm rounded-xl gap-1.5 ${
                viewMode === "grid"
                  ? "btn-primary"
                  : "btn-ghost bg-base-100 border border-base-300/80 text-base-content/75 hover:bg-base-200"
              }`}
              aria-label="Grid view"
            >
              <LayoutGrid className="size-3.5" />
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`btn btn-xs sm:btn-sm rounded-xl gap-1.5 ${
                viewMode === "table"
                  ? "btn-primary"
                  : "btn-ghost bg-base-100 border border-base-300/80 text-base-content/75 hover:bg-base-200"
              }`}
              aria-label="Table view"
            >
              <List className="size-3.5" />
              Table
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: BADGE CATALOG */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          <AdminTableToolbar
            search={
              <AdminSearch
                value={search}
                onChange={setSearch}
                placeholder="Search badge name or slug..."
              />
            }
            filters={
              <>
                <AdminFilter
                  label="Category"
                  value={categoryFilter}
                  onChange={(v) => {
                    setCategoryFilter(v);
                    setPage(1);
                  }}
                  options={BADGE_CATEGORIES}
                />
                <AdminFilter
                  label="Rarity"
                  value={rarityFilter}
                  onChange={(v) => {
                    setRarityFilter(v);
                    setPage(1);
                  }}
                  options={BADGE_RARITIES}
                />
                <AdminFilter
                  label="Status"
                  value={statusFilter}
                  onChange={(v) => {
                    setStatusFilter(v);
                    setPage(1);
                  }}
                  options={BADGE_STATUSES}
                />
                <AdminFilter
                  label="Visibility"
                  value={visibilityFilter}
                  onChange={(v) => {
                    setVisibilityFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: "all", label: "All Visibility" },
                    { value: "public", label: "Public" },
                    { value: "secret", label: "Secret" },
                    { value: "hidden", label: "Hidden" },
                  ]}
                />
                <AdminFilter
                  label="Awards"
                  value={awardFilter}
                  onChange={(v) => {
                    setAwardFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: "all", label: "Any Award Count" },
                    { value: "awarded", label: "Awarded (>0)" },
                    { value: "unawarded", label: "Unawarded (0)" },
                    { value: "min_10", label: "10+ Recipients" },
                    { value: "has_revoked", label: "Has Revocations" },
                  ]}
                />
                <AdminFilter
                  label="Sort"
                  value={`${sortBy}:${sortOrder}`}
                  onChange={(v) => {
                    const [f, o] = v.split(":");
                    setSortBy(f);
                    setSortOrder((o as "asc" | "desc") || "asc");
                    setPage(1);
                  }}
                  options={[
                    { value: "order:asc", label: "Display Order" },
                    { value: "awardCount:desc", label: "Most Awarded" },
                    { value: "awardCount:asc", label: "Least Awarded" },
                    { value: "rarity:desc", label: "Highest Rarity" },
                    { value: "name:asc", label: "Name (A–Z)" },
                    { value: "createdAt:desc", label: "Newest Created" },
                    { value: "updatedAt:desc", label: "Recently Updated" },
                  ]}
                />
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetCatalogFilters}
                    className="btn btn-sm btn-ghost border border-base-300 rounded-xl gap-1.5"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset ({activeFilterCount})
                  </button>
                )}
              </>
            }
            actions={
              <button
                type="button"
                onClick={loadBadges}
                className="btn btn-sm btn-outline border-base-300 rounded-xl"
              >
                <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            }
          />

          {/* Bulk Selection Toolbar */}
          {badges.length > 0 && (
            <div className="admin-surface-subtle px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  className="checkbox checkbox-xs checkbox-primary"
                  checked={
                    selectedIds.length > 0 &&
                    selectedIds.length === badges.length
                  }
                  onChange={toggleSelectAll}
                />
                <span>
                  {selectedIds.length > 0
                    ? `${selectedIds.length} badge(s) selected`
                    : "Select all on page"}
                </span>
              </label>

              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setBulkConfirm({
                        action: "activate",
                        title: `Activate ${selectedIds.length} Badge(s)`,
                        description:
                          "Activate all selected badges so they become live and earnable.",
                        variant: "primary",
                      })
                    }
                    className="btn btn-xs btn-success btn-outline rounded-lg"
                  >
                    <Power className="size-3" />
                    Activate
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBulkConfirm({
                        action: "disable",
                        title: `Disable ${selectedIds.length} Badge(s)`,
                        description:
                          "Disable selected badges without deleting existing user awards.",
                        variant: "warning",
                      })
                    }
                    className="btn btn-xs btn-warning btn-outline rounded-lg"
                  >
                    <PauseCircle className="size-3" />
                    Disable
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBulkConfirm({
                        action: "archive",
                        title: `Archive ${selectedIds.length} Badge(s)`,
                        description:
                          "Archive selected badges while preserving all historical achievement records.",
                        variant: "warning",
                      })
                    }
                    className="btn btn-xs btn-ghost border border-base-300 rounded-lg"
                  >
                    <Archive className="size-3" />
                    Archive
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBulkConfirm({
                        action: "restore",
                        title: `Restore ${selectedIds.length} Badge(s)`,
                        description:
                          "Restore disabled or archived badges back to Active status.",
                        variant: "primary",
                      })
                    }
                    className="btn btn-xs btn-primary btn-outline rounded-lg"
                  >
                    <RotateCcw className="size-3" />
                    Restore
                  </button>
                </div>
              )}
            </div>
          )}

          {loading ? (
            <AdminLoadingSkeleton cards={6} rows={6} />
          ) : badges.length === 0 ? (
            <AdminEmptyState
              title="No badges match your filters"
              description="Try adjusting your search or filter criteria, or create a new badge."
              action={
                <button
                  type="button"
                  onClick={resetCatalogFilters}
                  className="btn btn-sm btn-outline rounded-xl"
                >
                  Reset Filters
                </button>
              }
            />
          ) : viewMode === "table" ? (
            <AdminDataTable
              columns={tableColumns}
              data={badges}
              rowKey={(b) => b._id}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={handleSortColumn}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {badges.map((b) => {
                const isSelected = selectedIds.includes(b._id);
                return (
                  <article
                    key={b._id}
                    className={`admin-surface h-full p-4 flex flex-col justify-between gap-3 hover:border-primary/45 transition-all group ${
                      isSelected ? "ring-2 ring-primary/45 border-primary/50" : ""
                    }`}
                  >
                    <div className="space-y-3">
                      {/* TOP SECTION: Checkbox, Artwork, Name/Slug, Action Menu */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-3 min-w-0">
                          <input
                            type="checkbox"
                            className="checkbox checkbox-xs checkbox-primary mt-1 shrink-0"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(b._id)}
                            aria-label={`Select ${b.name}`}
                          />
                          <button
                            type="button"
                            onClick={() => setDetailBadgeId(b._id)}
                            className="size-14 rounded-xl bg-base-200/70 border border-base-300/75 flex items-center justify-center shrink-0 hover:border-primary/40 transition-colors"
                          >
                            <BadgeVisual badge={b} size="sm" />
                          </button>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setDetailBadgeId(b._id)}
                              className="font-bold text-sm text-base-content hover:text-primary transition-colors text-left truncate block w-full"
                              title={b.name}
                            >
                              {b.name}
                            </button>
                            <p
                              className="text-[11px] font-mono text-base-content/55 truncate mt-0.5"
                              title={b.slug}
                            >
                              {b.slug}
                            </p>
                          </div>
                        </div>

                        {renderBadgeActionMenu(b)}
                      </div>

                      {/* STATUS SECTION: Status, Rarity, Category */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <AdminStatusBadge status={b.status} />
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide border ${
                            RARITY_PILL_STYLES[b.rarity] || RARITY_PILL_STYLES.common
                          }`}
                        >
                          {b.rarity}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-base-200/75 border border-base-300/75 text-base-content/75 capitalize">
                          {String(b.category).replace(/_/g, " ")}
                        </span>
                      </div>

                      {/* DESCRIPTION */}
                      <p className="text-xs text-base-content/75 line-clamp-2 min-h-8 leading-relaxed">
                        {b.description || "No description provided."}
                      </p>

                      {/* METADATA */}
                      <div className="admin-surface-subtle p-2.5 grid grid-cols-3 gap-2 text-[11px]">
                        <div>
                          <span className="text-base-content/55 block">Awards</span>
                          <span className="font-bold tabular-nums text-base-content">
                            {b.activeAwardCount ?? 0}
                            {(b.revokedAwardCount ?? 0) > 0 && (
                              <span className="text-error font-normal ml-1">
                                (-{b.revokedAwardCount})
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-base-content/55 block">Rule</span>
                          <span className="font-semibold truncate block text-base-content">
                            {b.autoAwardEnabled
                              ? `${b.criteria?.type} (${b.criteria?.threshold || 1})`
                              : "Manual"}
                          </span>
                        </div>
                        <div>
                          <span className="text-base-content/55 block">Visibility</span>
                          <span className="font-semibold capitalize text-base-content">
                            {b.visibility || "public"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* FOOTER */}
                    <div className="pt-3 border-t border-base-300/60 flex items-center justify-between gap-2 text-[11px] text-base-content/60">
                      <span className="truncate">
                        {b.createdByUser?.fullName || "System"} •{" "}
                        {formatDateTime(b.updatedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDetailBadgeId(b._id)}
                        className="btn btn-xs btn-ghost border border-base-300/80 rounded-lg text-primary hover:bg-primary/10 shrink-0"
                      >
                        Manage
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {pagination && pagination.total > 0 && (
            <AdminMarketplacePagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={limit}
              itemLabel="badges"
              pageSizeOptions={[12, 24, 48, 100]}
              onPageChange={setPage}
              onLimitChange={(next) => {
                setLimit(next);
                setPage(1);
              }}
            />
          )}
        </div>
      )}

      {/* TAB 2: USER-WISE BADGE MANAGEMENT */}
      {activeTab === "awards" && (
        <BadgeUserAwardsTab
          initialStatusFilter={awardsTabFilter}
          onOpenAwardModal={(user) => {
            setAwardPreselectBadge(null);
            setAwardPreselectUser(user || null);
            setAwardModalOpen(true);
          }}
          onDataChanged={refreshAll}
          refreshSignal={refreshSignal}
        />
      )}

      {/* TAB 3: AUTOMATION & ELIGIBILITY */}
      {activeTab === "automation" && (
        <BadgeAutomationTab
          isSuperAdmin={isSuperAdmin}
          onDataChanged={refreshAll}
          refreshSignal={refreshSignal}
        />
      )}

      {/* TAB 4: ENTERPRISE AUDIT LOGS */}
      {activeTab === "audit" && <BadgeAuditLogsTab refreshSignal={refreshSignal} />}

      {/* Modals & Drawers */}
      <BadgeFormModal
        open={formModalOpen}
        editingBadge={editingBadge}
        onClose={() => {
          setFormModalOpen(false);
          setEditingBadge(null);
        }}
        onSaved={refreshAll}
      />

      <BadgeAwardModal
        open={awardModalOpen}
        badges={allActiveBadges.length > 0 ? allActiveBadges : badges}
        preselectedBadge={awardPreselectBadge}
        preselectedUser={awardPreselectUser}
        onClose={() => {
          setAwardModalOpen(false);
          setAwardPreselectBadge(null);
          setAwardPreselectUser(null);
        }}
        onAwarded={refreshAll}
      />

      <BadgeDetailDrawer
        badgeId={detailBadgeId}
        isSuperAdmin={isSuperAdmin}
        onClose={() => setDetailBadgeId(null)}
        onEdit={(b) => {
          setEditingBadge(b);
          setFormModalOpen(true);
        }}
        onAward={(b) => {
          setAwardPreselectBadge(b);
          setAwardPreselectUser(null);
          setAwardModalOpen(true);
        }}
        onRequestDelete={(b) => setDeleteTarget(b)}
        onChanged={refreshAll}
      />

      <BadgeDeleteModal
        badge={deleteTarget}
        isSuperAdmin={isSuperAdmin}
        onClose={() => setDeleteTarget(null)}
        onCompleted={async () => {
          setDetailBadgeId(null);
          await refreshAll();
        }}
      />

      <AdminConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.title || "Change Badge Status"}
        description={statusTarget?.description || ""}
        confirmLabel="Confirm Status Change"
        confirmVariant={statusTarget?.variant || "warning"}
        requireReason
        loading={actionBusy}
        onCancel={() => setStatusTarget(null)}
        onConfirm={handleStatusConfirm}
      />

      <AdminConfirmDialog
        open={Boolean(bulkConfirm)}
        title={bulkConfirm?.title || "Bulk Badge Action"}
        description={bulkConfirm?.description || ""}
        confirmLabel={`Confirm (${selectedIds.length})`}
        confirmVariant={bulkConfirm?.variant || "warning"}
        requireReason
        loading={actionBusy}
        onCancel={() => setBulkConfirm(null)}
        onConfirm={handleBulkConfirm}
      />
    </div>
  );
};
