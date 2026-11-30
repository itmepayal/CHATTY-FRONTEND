import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Eye,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sticker,
  Trash2,
  X,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { useAdminStore } from "../stores/useAdminStore";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminFormField } from "../components/AdminFormField";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminMarketplaceAsset } from "../components/AdminMarketplaceAsset";
import { AdminMarketplacePagination } from "../components/AdminMarketplacePagination";
import { AdminDetailsDrawer } from "../components/AdminDetailsDrawer";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminEmptyState } from "../components/AdminEmptyState";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminModal } from "../components/AdminModal";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import {
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from "../utils/stickerCategoryIcons";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

const DISABLE_REASONS = [
  "Accidental disable",
  "Policy violation",
  "Inappropriate content",
  "Broken assets",
  "Duplicate pack",
  "Creator request",
  "Administrative review",
  "Other",
];

type StickerTab =
  | "marketplace"
  | "disabled"
  | "submissions"
  | "categories"
  | "integrity";

export const AdminStickersPage: React.FC = () => {
  const realtimeEvents = useAdminStore((s) => s.realtimeEvents);
  const [activeTab, setActiveTab] = useState<StickerTab>("marketplace");

  const [analytics, setAnalytics] = useState<Record<string, any>>({});
  const [pending, setPending] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [integrity, setIntegrity] = useState<Record<string, any> | null>(null);
  const [scanning, setScanning] = useState(false);

  const [packs, setPacks] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);
  const [totalPacksCount, setTotalPacksCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("published");
  const [sortOption, setSortOption] = useState("default");

  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingPacks, setLoadingPacks] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Category Create / Edit Modal
  const [catOpen, setCatOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<any | null>(null);
  const [catForm, setCatForm] = useState({
    name: "",
    slug: "",
    description: "",
    icon: "Sparkles",
    displayOrder: 0,
    isActive: true,
  });
  const [catErrors, setCatErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Category Delete Modal (with reassignment when packsCount > 0)
  const [deleteCatTarget, setDeleteCatTarget] = useState<any | null>(null);
  const [reassignSlug, setReassignSlug] = useState("");

  // Inspect Drawer
  const [inspectPackId, setInspectPackId] = useState<string | null>(null);
  const [inspectPack, setInspectPack] = useState<any | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Pack Status / Delete Confirms
  const [decisionTarget, setDecisionTarget] = useState<{
    pack: any;
    status: "published" | "rejected" | "disabled";
  } | null>(null);
  const [deletePackTarget, setDeletePackTarget] = useState<any | null>(null);

  // Disable Pack Modal (with predefined reasons + notes)
  const [disableTarget, setDisableTarget] = useState<any | null>(null);
  const [disableReason, setDisableReason] = useState("Accidental disable");
  const [disableNotes, setDisableNotes] = useState("");

  // Restore Pack Modal & Bulk Restore
  const [restoreTarget, setRestoreTarget] = useState<any | null>(null);
  const [restoreNotes, setRestoreNotes] = useState("");
  const [bulkRestoreOpen, setBulkRestoreOpen] = useState(false);
  const [bulkRestoreResult, setBulkRestoreResult] = useState<any | null>(null);

  // Disabled Packs Tab state
  const [disabledPacks, setDisabledPacks] = useState<any[]>([]);
  const [disabledPage, setDisabledPage] = useState(1);
  const [disabledLimit, setDisabledLimit] = useState(12);
  const [disabledTotal, setDisabledTotal] = useState(0);
  const [disabledTotalPages, setDisabledTotalPages] = useState(1);
  const [disabledLoading, setDisabledLoading] = useState(false);
  const [disabledSearch, setDisabledSearch] = useState("");
  const [debouncedDisabledSearch, setDebouncedDisabledSearch] = useState("");
  const [disabledCategoryFilter, setDisabledCategoryFilter] = useState("");
  const [disabledByFilter, setDisabledByFilter] = useState("");
  const [disabledReasonFilter, setDisabledReasonFilter] = useState("");
  const [disabledHealthFilter, setDisabledHealthFilter] = useState("");
  const [disabledOrigStatusFilter, setDisabledOrigStatusFilter] = useState("");
  const [disabledFromDate, setDisabledFromDate] = useState("");
  const [disabledToDate, setDisabledToDate] = useState("");
  const [disabledSort, setDisabledSort] = useState("disabled_newest");
  const [disabledOptions, setDisabledOptions] = useState<{
    disabledByList: string[];
    reasons: string[];
  }>({ disabledByList: [], reasons: [] });
  const [selectedDisabledIds, setSelectedDisabledIds] = useState<string[]>([]);

  const packsAbortRef = useRef<AbortController | null>(null);
  const packsSeqRef = useRef(0);
  const disabledAbortRef = useRef<AbortController | null>(null);
  const disabledSeqRef = useRef(0);
  const lastSeenRealtimeIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedDisabledSearch(disabledSearch.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [disabledSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [search]);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setError(null);
    try {
      const [an, pend, cats, integ] = await Promise.all([
        adminApi.getStickerAnalytics(),
        adminApi.getStickerPendingPacks(),
        adminApi.getStickerCategories(),
        adminApi.getStickerIntegrity().catch(() => null),
      ]);
      setAnalytics(an || {});
      setPending(Array.isArray(pend) ? pend : (pend as any)?.packs || []);
      setCategories(Array.isArray(cats) ? cats : (cats as any)?.categories || []);
      setIntegrity(integ);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load sticker marketplace admin data."));
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const loadMarketplacePacks = useCallback(async () => {
    packsAbortRef.current?.abort();
    const controller = new AbortController();
    packsAbortRef.current = controller;
    const seq = ++packsSeqRef.current;

    setLoadingPacks(true);
    try {
      const res = await adminApi.getStickerMarketplace(
        {
          page,
          limit,
          search: debouncedSearch || undefined,
          category: categoryFilter || undefined,
          status: statusFilter,
          includeAllStatuses: true,
          sort: sortOption === "default" ? undefined : sortOption,
        },
        controller.signal,
      );
      if (seq !== packsSeqRef.current) return;

      const list = res.packs || res.items || [];
      const pag = res.pagination || {};
      const nextTotal = Number(pag.total ?? list.length);
      const nextPages = Math.max(1, Number(pag.totalPages ?? pag.pages ?? 1));

      if (page > nextPages && nextPages >= 1) {
        setPage(nextPages);
        return;
      }

      setPacks(list);
      setTotalPacksCount(nextTotal);
      setTotalPages(nextPages);
    } catch (err: any) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      if (seq !== packsSeqRef.current) return;
      toast.error(getErrorMessage(err, "Failed to load sticker packs."));
    } finally {
      if (seq === packsSeqRef.current) {
        setLoadingPacks(false);
      }
    }
  }, [page, limit, debouncedSearch, categoryFilter, statusFilter, sortOption]);

  const loadDisabledPacks = useCallback(async () => {
    disabledAbortRef.current?.abort();
    const controller = new AbortController();
    disabledAbortRef.current = controller;
    const seq = ++disabledSeqRef.current;

    setDisabledLoading(true);
    try {
      const res = await adminApi.getDisabledStickerPacks(
        {
          page: disabledPage,
          limit: disabledLimit,
          search: debouncedDisabledSearch || undefined,
          category: disabledCategoryFilter || undefined,
          disabledBy: disabledByFilter || undefined,
          reason: disabledReasonFilter || undefined,
          assetHealth: disabledHealthFilter || undefined,
          originalStatus: disabledOrigStatusFilter || undefined,
          from: disabledFromDate ? new Date(disabledFromDate).toISOString() : undefined,
          to: disabledToDate
            ? new Date(`${disabledToDate}T23:59:59.999Z`).toISOString()
            : undefined,
          sort: disabledSort,
        },
        controller.signal,
      );
      if (seq !== disabledSeqRef.current) return;
      setDisabledPacks(res.items || []);
      setDisabledTotal(Number(res.pagination?.total ?? 0));
      setDisabledTotalPages(Math.max(1, Number(res.pagination?.totalPages ?? 1)));
      if (res.filterOptions) {
        setDisabledOptions({
          disabledByList: res.filterOptions.disabledByList || [],
          reasons: res.filterOptions.reasons || [],
        });
      }
      setSelectedDisabledIds([]);
    } catch (err: any) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      if (seq !== disabledSeqRef.current) return;
      toast.error(getErrorMessage(err, "Failed to load disabled packs."));
    } finally {
      if (seq === disabledSeqRef.current) {
        setDisabledLoading(false);
      }
    }
  }, [
    disabledPage,
    disabledLimit,
    debouncedDisabledSearch,
    disabledCategoryFilter,
    disabledByFilter,
    disabledReasonFilter,
    disabledHealthFilter,
    disabledOrigStatusFilter,
    disabledFromDate,
    disabledToDate,
    disabledSort,
  ]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadMarketplacePacks();
    return () => {
      packsAbortRef.current?.abort();
    };
  }, [loadMarketplacePacks]);

  useEffect(() => {
    loadDisabledPacks();
    return () => {
      disabledAbortRef.current?.abort();
    };
  }, [loadDisabledPacks]);

  // Real-time Socket.IO updates
  useEffect(() => {
    const latest = realtimeEvents[0];
    if (!latest) return;
    if (
      latest.event !== "sticker:pack:updated" &&
      latest.event !== "sticker:category:updated" &&
      latest.event !== "sticker:integrity:scanned"
    ) {
      return;
    }
    if (lastSeenRealtimeIdRef.current === latest.id) return;
    lastSeenRealtimeIdRef.current = latest.id;
    loadOverview();
    loadMarketplacePacks();
    loadDisabledPacks();
  }, [realtimeEvents, loadOverview, loadMarketplacePacks, loadDisabledPacks]);

  const handleOpenPackDrawer = async (packId: string) => {
    setInspectPackId(packId);
    setInspectPack(null);
    setInspectLoading(true);
    try {
      const detail = await adminApi.getStickerPackDetails(packId);
      setInspectPack(detail);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load pack details."));
      setInspectPackId(null);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleConfirmDisablePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disableTarget || saving) return;
    setSaving(true);
    try {
      await adminApi.disableStickerPack(disableTarget._id, {
        reason: disableReason,
        notes: disableNotes.trim(),
      });
      toast.success(`Disabled "${disableTarget.name}".`);
      setDisableTarget(null);
      setDisableNotes("");
      await Promise.all([loadOverview(), loadMarketplacePacks(), loadDisabledPacks()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to disable sticker pack."));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRestorePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreTarget || saving) return;
    setSaving(true);
    try {
      const res = await adminApi.restoreStickerPack(restoreTarget._id, {
        notes: restoreNotes.trim(),
      });
      toast.success(
        `Restored "${restoreTarget.name}" to ${res.restoredStatus || "original"} state.`,
      );
      setRestoreTarget(null);
      setRestoreNotes("");
      await Promise.all([loadOverview(), loadMarketplacePacks(), loadDisabledPacks()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to restore sticker pack."));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmBulkRestore = async () => {
    if (selectedDisabledIds.length === 0 || saving) return;
    setSaving(true);
    try {
      const res = await adminApi.bulkRestoreStickerPacks(
        selectedDisabledIds,
        "Bulk restore from Disabled Packs",
      );
      setBulkRestoreOpen(false);
      setBulkRestoreResult(res);
      if (res.failedCount === 0) {
        toast.success(`Restored ${res.succeededCount} pack(s).`);
      } else {
        toast.warning(
          `Restored ${res.succeededCount} pack(s), ${res.failedCount} failed validation.`,
        );
      }
      await Promise.all([loadOverview(), loadMarketplacePacks(), loadDisabledPacks()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Bulk restore failed."));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDecision = async (reason: string) => {
    if (!decisionTarget || saving) return;
    setSaving(true);
    try {
      await adminApi.updateStickerPackStatus(decisionTarget.pack._id, {
        status: decisionTarget.status,
        rejectionReason:
          decisionTarget.status !== "published"
            ? reason || "Updated during admin marketplace moderation"
            : undefined,
      });
      toast.success(`Pack marked as ${decisionTarget.status}`);
      setDecisionTarget(null);
      await Promise.all([loadOverview(), loadMarketplacePacks()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeletePack = async () => {
    if (!deletePackTarget || saving) return;
    setSaving(true);
    try {
      await adminApi.deleteStickerPack(deletePackTarget._id);
      toast.success(`Deleted sticker pack "${deletePackTarget.name}"`);
      setDeletePackTarget(null);
      if (inspectPackId === deletePackTarget._id) {
        setInspectPackId(null);
        setInspectPack(null);
      }
      await Promise.all([loadOverview(), loadMarketplacePacks()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete sticker pack."));
    } finally {
      setSaving(false);
    }
  };

  const openCreateCategory = () => {
    setEditingCat(null);
    setCatForm({
      name: "",
      slug: "",
      description: "",
      icon: "Sparkles",
      displayOrder: categories.length,
      isActive: true,
    });
    setCatErrors({});
    setCatOpen(true);
  };

  const openEditCategory = (cat: any) => {
    setEditingCat(cat);
    setCatForm({
      name: cat.name || "",
      slug: cat.slug || "",
      description: cat.description || "",
      icon: cat.icon || "Sparkles",
      displayOrder: Number(cat.displayOrder ?? 0),
      isActive: cat.isActive !== false,
    });
    setCatErrors({});
    setCatOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const errs: Record<string, string> = {};
    if (!catForm.name.trim()) errs.name = "Category name is required.";
    if (!catForm.slug.trim()) errs.slug = "Slug identifier is required.";
    if (Object.keys(errs).length > 0) {
      setCatErrors(errs);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: catForm.name.trim(),
        slug: catForm.slug.trim().toLowerCase(),
        description: catForm.description.trim(),
        icon: catForm.icon || "Sparkles",
        displayOrder: Number(catForm.displayOrder) || 0,
        isActive: catForm.isActive,
      };
      if (editingCat?._id) {
        await adminApi.updateStickerCategory(editingCat._id, payload);
        toast.success("Sticker category updated.");
      } else {
        await adminApi.createStickerCategory(payload);
        toast.success("Sticker category created.");
      }
      setCatOpen(false);
      setEditingCat(null);
      await Promise.all([loadOverview(), loadMarketplacePacks()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deleteCatTarget || saving) return;
    const count = deleteCatTarget.packsCount ?? deleteCatTarget.packCount ?? 0;
    if (count > 0 && !reassignSlug) {
      toast.error("Select a target category to reassign existing packs first.");
      return;
    }
    setSaving(true);
    try {
      await adminApi.deleteStickerCategory(
        deleteCatTarget._id,
        count > 0 ? reassignSlug : undefined,
      );
      toast.success(`Category "${deleteCatTarget.name}" deleted.`);
      setDeleteCatTarget(null);
      setReassignSlug("");
      await Promise.all([loadOverview(), loadMarketplacePacks()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete category."));
    } finally {
      setSaving(false);
    }
  };

  const handleRunIntegrityScan = async () => {
    if (scanning) return;
    setScanning(true);
    try {
      const report = await adminApi.scanStickerIntegrity();
      setIntegrity(report);
      toast.success("Asset integrity scan completed.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Asset integrity scan failed."));
    } finally {
      setScanning(false);
    }
  };

  const integrityPackMap = useMemo(() => {
    const m = new Map<string, any>();
    for (const p of integrity?.packs || []) {
      m.set(String(p.id), p);
    }
    return m;
  }, [integrity]);

  const categoryMap = useMemo(() => {
    const m = new Map<string, any>();
    for (const c of categories) {
      if (c.slug) m.set(String(c.slug).toLowerCase(), c);
    }
    return m;
  }, [categories]);

  const handleRefreshAll = () => {
    loadOverview();
    loadMarketplacePacks();
    loadDisabledPacks();
  };

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("");
    setStatusFilter("published");
    setSortOption("default");
    setPage(1);
  };

  const hasFilters = Boolean(
    search.trim() ||
      categoryFilter ||
      statusFilter !== "published" ||
      sortOption !== "default",
  );

  if (loadingOverview && !analytics.totalPacks && packs.length === 0) {
    return <AdminLoadingSkeleton cards={4} rows={6} />;
  }
  if (error && packs.length === 0 && pending.length === 0) {
    return <AdminErrorState message={error} onRetry={handleRefreshAll} />;
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Stickers Marketplace"
        description="Manage sticker collections, creator submissions, categories, and asset integrity."
        badge={
          <span className="badge badge-sm badge-ghost tabular-nums">
            {analytics.totalPacks ?? totalPacksCount} published packs
          </span>
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={loadingOverview || loadingPacks}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw
                className={`size-3.5 ${loadingOverview || loadingPacks ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateCategory}
              className="btn btn-sm btn-primary rounded-xl"
            >
              <Plus className="size-3.5" />
              New Category
            </button>
          </>
        }
      />

      {/* 4-Card KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Published Packs"
          value={analytics.totalPacks ?? 0}
          subtitle={`${analytics.totalInstalls ?? 0} installs • ${analytics.totalPurchases ?? 0} purchases`}
          icon={<Sticker className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Total Stickers"
          value={integrity?.totalStickers ?? analytics.totalStickers ?? 0}
          subtitle={
            integrity
              ? `${integrity.validStickerAssets ?? 0} verified • ${integrity.missingAssets ?? 0} missing • ${integrity.invalidFormats ?? 0} invalid`
              : "Asset count across marketplace"
          }
          icon={<CheckCircle2 className="size-5" />}
          accent="secondary"
        />
        <AdminStatCard
          title="Pending Submissions"
          value={pending.length}
          subtitle={
            pending.length > 0
              ? "Awaiting moderation decision"
              : "Creator review queue clear"
          }
          icon={<Clock className="size-5" />}
          accent={pending.length > 0 ? "warning" : "success"}
        />
        <AdminStatCard
          title="Categories"
          value={categories.length}
          subtitle={
            integrity
              ? `${integrity.packsWithIncompleteArtwork ?? 0} incomplete artwork packs`
              : "Configured sticker categories"
          }
          icon={<Layers className="size-5" />}
          accent="info"
        />
      </div>

      {/* Workspace Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="tablist"
        aria-label="Sticker marketplace sections"
      >
        {[
          { id: "marketplace" as const, label: `Published Packs (${totalPacksCount})` },
          {
            id: "disabled" as const,
            label: `Disabled Packs (${analytics.disabledPacks ?? disabledTotal})`,
          },
          { id: "submissions" as const, label: `Creator Submissions (${pending.length})` },
          { id: "categories" as const, label: `Categories (${categories.length})` },
          { id: "integrity" as const, label: "Asset Integrity" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`btn btn-xs sm:btn-sm rounded-xl ${
              activeTab === tab.id
                ? "btn-primary"
                : "btn-ghost bg-base-100 border border-base-300/80 text-base-content/75 hover:bg-base-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PACKS MARKETPLACE */}
      {activeTab === "marketplace" && (
        <div className="space-y-4">
          <AdminTableToolbar
            search={
              <AdminSearch
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                placeholder="Search pack name, slug, creator, or keywords…"
              />
            }
            filters={
              <div className="flex flex-wrap items-center gap-2">
                <AdminFilter
                  label="Category"
                  value={categoryFilter}
                  onChange={(v) => {
                    setCategoryFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "All Categories", value: "" },
                    ...categories.map((c) => ({
                      label: c.name,
                      value: c.slug,
                    })),
                  ]}
                />
                <AdminFilter
                  label="Status"
                  value={statusFilter}
                  onChange={(v) => {
                    setStatusFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "Published", value: "published" },
                    { label: "All Statuses", value: "all" },
                    { label: "Pending", value: "pending" },
                    { label: "Disabled", value: "disabled" },
                    { label: "Rejected", value: "rejected" },
                    { label: "Draft", value: "draft" },
                  ]}
                />
                <AdminFilter
                  label="Sort"
                  value={sortOption}
                  onChange={(v) => {
                    setSortOption(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "Default Order", value: "default" },
                    { label: "Newest", value: "newest" },
                    { label: "Oldest", value: "oldest" },
                    { label: "Name (A–Z)", value: "name" },
                    { label: "Most Stickers", value: "stickers_count" },
                    { label: "Most Installed", value: "popular" },
                  ]}
                />
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="btn btn-xs sm:btn-sm btn-ghost border border-base-300 rounded-xl gap-1"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset
                  </button>
                )}
              </div>
            }
          />

          {loadingPacks && packs.length === 0 ? (
            <AdminLoadingSkeleton cards={0} rows={6} />
          ) : packs.length === 0 ? (
            <AdminEmptyState
              title="No sticker packs found"
              description={
                hasFilters
                  ? "No sticker packs matched your current search or filters."
                  : "No sticker packs are available yet."
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {packs.map((pack) => {
                const integ = integrityPackMap.get(String(pack._id));
                const catObj = categoryMap.get(String(pack.category || "").toLowerCase());
                return (
                  <div
                    key={pack._id}
                    className="admin-surface p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <AdminMarketplaceAsset
                        src={pack.coverUrl}
                        alt={pack.name}
                        fallbackIcon={<Sticker className="size-6" />}
                        className="size-16"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-sm truncate">
                            {pack.name}
                          </h4>
                          <AdminStatusBadge status={pack.status} />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-base-content/65">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-base-200/80">
                            <CategoryIcon name={catObj?.icon} className="size-3" />
                            <span className="capitalize">{catObj?.name || pack.category}</span>
                          </span>
                          <span>•</span>
                          <span className="tabular-nums">{pack.stickersCount ?? 0} stickers</span>
                        </div>
                        <p className="text-[11px] text-base-content/55 truncate">
                          By {pack.creatorName || "Chatty Creator"} •{" "}
                          {pack.isPremium ? (
                            <span className="inline-flex items-center gap-0.5 text-warning font-semibold">
                              <Coins className="size-3" /> {pack.coinPrice} coins
                            </span>
                          ) : (
                            "Free"
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-base-300/60">
                      <div className="flex items-center gap-1.5">
                        {integ && (
                          <span
                            className={`badge badge-xs font-semibold ${
                              integ.isComplete ? "badge-success" : "badge-warning"
                            }`}
                          >
                            {integ.isComplete
                              ? "Assets Valid"
                              : `${integ.missingStickers ?? 0} missing`}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenPackDrawer(String(pack._id))}
                          className="btn btn-xs btn-ghost border border-base-300 rounded-xl gap-1"
                        >
                          <Eye className="size-3.5" />
                          Inspect
                        </button>
                        {pack.status === "disabled" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRestoreTarget(pack);
                              setRestoreNotes("");
                            }}
                            className="btn btn-xs btn-success btn-outline rounded-xl gap-1"
                          >
                            <RotateCcw className="size-3.5" />
                            Enable
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDisableTarget(pack);
                              setDisableReason("Accidental disable");
                              setDisableNotes("");
                            }}
                            className="btn btn-xs btn-warning btn-outline rounded-xl gap-1"
                          >
                            <Ban className="size-3.5" />
                            Disable
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Delete ${pack.name}`}
                          onClick={() => setDeletePackTarget(pack)}
                          className="btn btn-xs btn-error btn-ghost rounded-xl"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <AdminMarketplacePagination
            page={page}
            limit={limit}
            total={totalPacksCount}
            totalPages={totalPages}
            itemLabel="packs"
            onPageChange={setPage}
            onLimitChange={(next) => {
              setLimit(next);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* TAB 1B: DISABLED STICKER PACKS */}
      {activeTab === "disabled" && (
        <div className="space-y-4">
          <section aria-label="Disabled Packs Filters" className="admin-surface p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <AdminSearch
                value={disabledSearch}
                onChange={(v) => {
                  setDisabledSearch(v);
                  setDisabledPage(1);
                }}
                placeholder="Search pack name, ID, category, creator…"
              />
              <select
                aria-label="Filter disabled by category"
                value={disabledCategoryFilter}
                onChange={(e) => {
                  setDisabledCategoryFilter(e.target.value);
                  setDisabledPage(1);
                }}
                className="select select-sm select-bordered rounded-xl bg-base-100"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter disabled by admin"
                value={disabledByFilter}
                onChange={(e) => {
                  setDisabledByFilter(e.target.value);
                  setDisabledPage(1);
                }}
                className="select select-sm select-bordered rounded-xl bg-base-100"
              >
                <option value="">Disabled By (All)</option>
                {disabledOptions.disabledByList.map((email) => (
                  <option key={email} value={email}>
                    {email}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by disable reason"
                value={disabledReasonFilter}
                onChange={(e) => {
                  setDisabledReasonFilter(e.target.value);
                  setDisabledPage(1);
                }}
                className="select select-sm select-bordered rounded-xl bg-base-100"
              >
                <option value="">All Reasons</option>
                {Array.from(new Set([...DISABLE_REASONS, ...disabledOptions.reasons])).map(
                  (r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <select
                aria-label="Filter by asset health"
                value={disabledHealthFilter}
                onChange={(e) => {
                  setDisabledHealthFilter(e.target.value);
                  setDisabledPage(1);
                }}
                className="select select-sm select-bordered rounded-xl bg-base-100"
              >
                <option value="">All Asset Health</option>
                <option value="valid">Valid Assets</option>
                <option value="incomplete">Incomplete Assets</option>
              </select>
              <select
                aria-label="Filter by original status"
                value={disabledOrigStatusFilter}
                onChange={(e) => {
                  setDisabledOrigStatusFilter(e.target.value);
                  setDisabledPage(1);
                }}
                className="select select-sm select-bordered rounded-xl bg-base-100"
              >
                <option value="">Original Status (All)</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </select>
              <input
                type="date"
                aria-label="Disabled from date"
                value={disabledFromDate}
                onChange={(e) => {
                  setDisabledFromDate(e.target.value);
                  setDisabledPage(1);
                }}
                className="input input-sm input-bordered rounded-xl bg-base-100"
              />
              <input
                type="date"
                aria-label="Disabled to date"
                value={disabledToDate}
                onChange={(e) => {
                  setDisabledToDate(e.target.value);
                  setDisabledPage(1);
                }}
                className="input input-sm input-bordered rounded-xl bg-base-100"
              />
              <select
                aria-label="Sort disabled packs"
                value={disabledSort}
                onChange={(e) => {
                  setDisabledSort(e.target.value);
                  setDisabledPage(1);
                }}
                className="select select-sm select-bordered rounded-xl bg-base-100"
              >
                <option value="disabled_newest">Newest Disabled</option>
                <option value="disabled_oldest">Oldest Disabled</option>
                <option value="name">Name (A–Z)</option>
                <option value="stickers_count">Most Stickers</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setDisabledSearch("");
                  setDisabledCategoryFilter("");
                  setDisabledByFilter("");
                  setDisabledReasonFilter("");
                  setDisabledHealthFilter("");
                  setDisabledOrigStatusFilter("");
                  setDisabledFromDate("");
                  setDisabledToDate("");
                  setDisabledSort("disabled_newest");
                  setDisabledPage(1);
                }}
                className="btn btn-sm btn-ghost border border-base-300 rounded-xl gap-1"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </button>
            </div>
          </section>

          {bulkRestoreResult && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                bulkRestoreResult.failedCount > 0
                  ? "border-warning/40 bg-warning/10"
                  : "border-success/40 bg-success/10"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">
                  Bulk Restore Summary: {bulkRestoreResult.succeededCount} succeeded,{" "}
                  {bulkRestoreResult.failedCount} failed
                </span>
                <button
                  type="button"
                  onClick={() => setBulkRestoreResult(null)}
                  className="btn btn-xs btn-ghost"
                >
                  Dismiss
                </button>
              </div>
              {Array.isArray(bulkRestoreResult.failed) &&
                bulkRestoreResult.failed.length > 0 && (
                  <ul className="mt-1.5 list-disc list-inside text-error space-y-0.5">
                    {bulkRestoreResult.failed.map((f: any) => (
                      <li key={f.packId}>
                        <span className="font-semibold">{f.name}:</span> {f.error}
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          )}

          {disabledPacks.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  className="checkbox checkbox-xs checkbox-primary"
                  checked={
                    disabledPacks.length > 0 &&
                    selectedDisabledIds.length === disabledPacks.length
                  }
                  onChange={(e) =>
                    setSelectedDisabledIds(
                      e.target.checked ? disabledPacks.map((p) => String(p._id)) : [],
                    )
                  }
                />
                Select all on page ({disabledPacks.length})
              </label>

              {selectedDisabledIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkRestoreOpen(true)}
                  className="btn btn-xs sm:btn-sm btn-success rounded-xl gap-1.5"
                >
                  <RotateCcw className="size-3.5" />
                  Restore Selected ({selectedDisabledIds.length})
                </button>
              )}
            </div>
          )}

          {disabledLoading && disabledPacks.length === 0 ? (
            <AdminLoadingSkeleton cards={0} rows={5} />
          ) : disabledPacks.length === 0 ? (
            <AdminEmptyState
              title="No disabled sticker packs"
              description="Any disabled or deactivated sticker packs will appear here for inspection and safe restoration."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {disabledPacks.map((pack) => {
                const pid = String(pack._id);
                const checked = selectedDisabledIds.includes(pid);
                const catObj = categoryMap.get(String(pack.category || "").toLowerCase());
                return (
                  <div
                    key={pid}
                    className="admin-surface p-4 flex flex-col justify-between gap-3 border border-base-300/80"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${pack.name}`}
                        className="checkbox checkbox-xs checkbox-primary mt-1"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedDisabledIds((prev) =>
                            e.target.checked
                              ? [...prev, pid]
                              : prev.filter((id) => id !== pid),
                          )
                        }
                      />
                      <AdminMarketplaceAsset
                        src={pack.coverUrl}
                        alt={pack.name}
                        fallbackIcon={<Sticker className="size-6" />}
                        className="size-16"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-bold text-sm truncate">{pack.name}</h4>
                          <AdminStatusBadge status="disabled" />
                        </div>
                        <p className="text-[11px] font-mono text-base-content/55 truncate">
                          ID: {pid}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-base-content/65">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-base-200/80">
                            <CategoryIcon name={catObj?.icon} className="size-3" />
                            <span>{catObj?.name || pack.category}</span>
                          </span>
                          <span>•</span>
                          <span>{pack.stickersCount ?? 0} stickers</span>
                          <span>•</span>
                          <span>By {pack.creatorName || "Creator"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-base-200/50 text-[11px]">
                      <div>
                        <span className="text-base-content/55">Original Status: </span>
                        <span className="font-semibold capitalize">
                          {pack.originalStatus || "draft"}
                        </span>
                      </div>
                      <div>
                        <span className="text-base-content/55">Asset Health: </span>
                        <span
                          className={`font-semibold ${
                            pack.assetHealth?.isComplete ? "text-success" : "text-warning"
                          }`}
                        >
                          {pack.assetHealth?.isComplete
                            ? "Valid"
                            : `${pack.assetHealth?.missingStickers ?? 0} missing`}
                        </span>
                      </div>
                      <div className="truncate">
                        <span className="text-base-content/55">Disabled By: </span>
                        <span className="font-medium">
                          {pack.disabledByEmail || "Admin"}
                        </span>
                      </div>
                      <div>
                        <span className="text-base-content/55">Disabled At: </span>
                        <span>
                          {pack.disabledAt ? formatDateTime(pack.disabledAt) : "—"}
                        </span>
                      </div>
                      <div className="col-span-2 truncate">
                        <span className="text-base-content/55">Reason: </span>
                        <span className="font-medium text-warning">
                          {pack.disableReason || "No reason recorded"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-base-300/60">
                      <button
                        type="button"
                        onClick={() => handleOpenPackDrawer(pid)}
                        className="btn btn-xs btn-ghost border border-base-300 rounded-xl gap-1"
                      >
                        <Eye className="size-3.5" />
                        Inspect &amp; History
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRestoreTarget(pack);
                          setRestoreNotes("");
                        }}
                        className="btn btn-xs btn-success rounded-xl gap-1"
                      >
                        <RotateCcw className="size-3.5" />
                        Enable / Restore
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <AdminMarketplacePagination
            page={disabledPage}
            limit={disabledLimit}
            total={disabledTotal}
            totalPages={disabledTotalPages}
            itemLabel="disabled packs"
            onPageChange={setDisabledPage}
            onLimitChange={(next) => {
              setDisabledLimit(next);
              setDisabledPage(1);
            }}
          />
        </div>
      )}

      {/* TAB 2: CREATOR SUBMISSIONS */}
      {activeTab === "submissions" && (
        <div className="admin-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-base-300/80 flex items-center justify-between">
            <h3 className="text-sm font-bold">
              Pending Creator Submissions ({pending.length})
            </h3>
          </div>
          {pending.length === 0 ? (
            <div className="p-8">
              <AdminEmptyState
                title="No pending submissions"
                description="All creator sticker pack submissions have been reviewed."
              />
            </div>
          ) : (
            <div className="divide-y divide-base-300/60">
              {pending.map((pack) => (
                <div
                  key={pack._id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <AdminMarketplaceAsset
                      src={pack.coverUrl}
                      alt={pack.name || pack.title}
                      fallbackIcon={<Sticker className="size-5" />}
                      className="size-14"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm truncate">
                          {pack.title || pack.name}
                        </p>
                        <AdminStatusBadge status={pack.status || "pending"} />
                      </div>
                      <p className="text-xs text-base-content/60 truncate">
                        Category: <span className="capitalize">{pack.category || "custom"}</span> •{" "}
                        {pack.stickersCount ?? 0} stickers • Slug:{" "}
                        <code className="font-mono">{pack.slug}</code>
                      </p>
                      <p className="text-[11px] text-base-content/55 truncate">
                        Creator:{" "}
                        {pack.creatorId?.fullName || pack.creatorName || "Unknown Creator"}{" "}
                        {pack.creatorId?.email ? `(${pack.creatorId.email})` : ""} •{" "}
                        {formatDateTime(pack.updatedAt || pack.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenPackDrawer(String(pack._id))}
                      className="btn btn-xs btn-ghost border border-base-300 rounded-xl gap-1"
                    >
                      <Eye className="size-3.5" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDecisionTarget({ pack, status: "published" })
                      }
                      className="btn btn-xs btn-success btn-outline rounded-xl gap-1"
                    >
                      <Check className="size-3.5" />
                      Approve &amp; Publish
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDecisionTarget({ pack, status: "rejected" })
                      }
                      className="btn btn-xs btn-error btn-outline rounded-xl gap-1"
                    >
                      <X className="size-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STICKER CATEGORIES */}
      {activeTab === "categories" && (
        <div className="space-y-4">
          {categories.length === 0 ? (
            <AdminEmptyState title="No categories configured" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((cat) => {
                const count = cat.packsCount ?? cat.packCount ?? 0;
                return (
                  <div
                    key={cat._id || cat.slug}
                    className="admin-surface p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="size-10 rounded-xl bg-primary/12 border border-primary/25 text-primary flex items-center justify-center shrink-0">
                            <CategoryIcon name={cat.icon} className="size-5" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h4 className="font-bold text-sm truncate">{cat.name}</h4>
                              {cat.isActive === false && (
                                <span className="badge badge-xs badge-ghost">Hidden</span>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-base-content/55 truncate">
                              {cat.slug}
                            </p>
                          </div>
                        </div>
                        <span className="badge badge-xs badge-ghost tabular-nums shrink-0">
                          {count} packs
                        </span>
                      </div>
                      <p className="text-xs text-base-content/70 line-clamp-2 min-h-8">
                        {cat.description || "No description provided."}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-base-300/60">
                      <button
                        type="button"
                        onClick={() => openEditCategory(cat)}
                        className="btn btn-xs btn-ghost border border-base-300 rounded-xl gap-1"
                      >
                        <Pencil className="size-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteCatTarget(cat);
                          const alt = categories.find(
                            (c) => c.slug !== cat.slug,
                          );
                          setReassignSlug(alt?.slug || "");
                        }}
                        className="btn btn-xs btn-error btn-outline rounded-xl gap-1"
                      >
                        <Trash2 className="size-3" />
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STRUCTURED ASSET INTEGRITY */}
      {activeTab === "integrity" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-base-content/65">
              Last scan:{" "}
              <span className="font-medium text-base-content">
                {integrity?.timestamp ? formatDateTime(integrity.timestamp) : "—"}
              </span>
            </div>
            <button
              type="button"
              onClick={handleRunIntegrityScan}
              disabled={scanning}
              className="btn btn-sm btn-outline border-base-300 rounded-xl gap-1.5"
            >
              <ShieldCheck className={`size-4 ${scanning ? "animate-pulse" : ""}`} />
              {scanning ? "Scanning…" : "Re-scan Assets"}
            </button>
          </div>

          {!integrity ? (
            <AdminEmptyState
              title="Asset Integrity Report Unavailable"
              description="Could not retrieve integrity diagnostics from `/stickers/admin/integrity`."
            />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <AdminStatCard
                  title="Valid Assets"
                  value={integrity.validStickerAssets ?? 0}
                  subtitle={`${integrity.animatedStickers ?? 0} animated stickers`}
                  icon={<CheckCircle2 className="size-5" />}
                  accent="success"
                />
                <AdminStatCard
                  title="Missing Assets"
                  value={integrity.missingAssets ?? 0}
                  subtitle={`${integrity.missingThumbnails ?? 0} missing thumbnails`}
                  icon={<AlertTriangle className="size-5" />}
                  accent={(integrity.missingAssets ?? 0) > 0 ? "error" : "success"}
                />
                <AdminStatCard
                  title="Invalid Formats"
                  value={integrity.invalidFormats ?? 0}
                  subtitle={`Out of ${integrity.totalStickers ?? 0} total stickers`}
                  icon={<Ban className="size-5" />}
                  accent={(integrity.invalidFormats ?? 0) > 0 ? "warning" : "info"}
                />
                <AdminStatCard
                  title="Incomplete Packs"
                  value={integrity.packsWithIncompleteArtwork ?? 0}
                  subtitle={`Across ${integrity.totalPacks ?? 0} total packs`}
                  icon={<Layers className="size-5" />}
                  accent={(integrity.packsWithIncompleteArtwork ?? 0) > 0 ? "warning" : "success"}
                />
              </div>

              <div className="admin-table-shell overflow-x-auto">
                <table className="table table-sm admin-table w-full">
                  <thead>
                    <tr className="text-xs text-base-content/60 border-b border-base-300/70">
                      <th>Pack Name</th>
                      <th>Status</th>
                      <th>Cover</th>
                      <th>Stickers</th>
                      <th>Missing</th>
                      <th>Health</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(integrity.packs || []).map((p: any) => (
                      <tr key={p.id} className="border-b border-base-300/40 text-xs">
                        <td className="font-semibold">{p.name}</td>
                        <td>
                          <AdminStatusBadge status={p.status || "published"} />
                        </td>
                        <td>
                          <span
                            className={`badge badge-xs ${
                              p.coverValid ? "badge-success" : "badge-error"
                            }`}
                          >
                            {p.coverValid ? "Valid" : "Missing"}
                          </span>
                        </td>
                        <td className="tabular-nums">{p.stickersCount ?? 0}</td>
                        <td className="tabular-nums">{p.missingStickers ?? 0}</td>
                        <td>
                          <span
                            className={`badge badge-xs font-semibold ${
                              p.isComplete ? "badge-success" : "badge-warning"
                            }`}
                          >
                            {p.isComplete ? "Valid" : "Incomplete"}
                          </span>
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenPackDrawer(String(p.id))}
                            className="btn btn-xs btn-ghost border border-base-300 rounded-lg"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Pack Details Drawer */}
      <AdminDetailsDrawer
        open={Boolean(inspectPackId)}
        onClose={() => {
          setInspectPackId(null);
          setInspectPack(null);
        }}
        title={inspectPack?.name || "Sticker Pack Details"}
        subtitle={inspectPack ? `Slug: ${inspectPack.slug}` : undefined}
      >
        {inspectLoading ? (
          <AdminLoadingSkeleton cards={0} rows={5} />
        ) : inspectPack ? (
          <div className="space-y-5 text-xs">
            <div className="flex items-start gap-3">
              <AdminMarketplaceAsset
                src={inspectPack.coverUrl}
                alt={inspectPack.name}
                fallbackIcon={<Sticker className="size-6" />}
                className="size-16"
              />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <AdminStatusBadge status={inspectPack.status} />
                  <span className="badge badge-xs badge-ghost capitalize">
                    {inspectPack.category}
                  </span>
                </div>
                <p className="text-base-content/70">
                  {inspectPack.description || "No description provided."}
                </p>
                <p className="text-base-content/55">
                  Creator: {inspectPack.creatorName || "Chatty Creator"} •{" "}
                  {(inspectPack.stickers || []).length} stickers
                </p>
              </div>
            </div>

            <div>
              <h4 className="font-bold mb-2">
                Stickers ({(inspectPack.stickers || []).length})
              </h4>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {(inspectPack.stickers || []).map((s: any) => (
                  <div
                    key={s._id}
                    className="p-2 rounded-xl bg-base-200/60 border border-base-300/60 flex flex-col items-center gap-1.5 text-center"
                  >
                    <AdminMarketplaceAsset
                      src={s.url}
                      alt={s.name}
                      fallbackIcon={<Sticker className="size-5" />}
                      className="size-14"
                    />
                    <p className="text-[11px] font-medium truncate w-full" title={s.name}>
                      {s.name}
                    </p>
                    <span className="text-[10px] uppercase text-base-content/55">
                      {s.format || "webp"}
                      {s.isAnimated ? " · anim" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {Array.isArray(inspectPack.disableHistory) &&
              inspectPack.disableHistory.length > 0 && (
                <div>
                  <h4 className="font-bold mb-2">
                    Disable &amp; Restore History ({inspectPack.disableHistory.length})
                  </h4>
                  <div className="space-y-2">
                    {[...inspectPack.disableHistory].reverse().map((h: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-base-200/60 border border-base-300/60 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold uppercase text-[11px]">
                            {h.action} ({h.previousStatus} → {h.newStatus})
                          </span>
                          <span className="text-[10px] text-base-content/55">
                            {h.timestamp ? formatDateTime(h.timestamp) : "—"}
                          </span>
                        </div>
                        <p className="text-base-content/75">
                          By {h.adminEmail || "Admin"} • Reason: {h.reason || "—"}
                        </p>
                        {h.notes && (
                          <p className="text-[11px] text-base-content/60">Notes: {h.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        ) : null}
      </AdminDetailsDrawer>

      {/* Create / Edit Category Modal */}
      <AdminModal
        open={catOpen}
        onClose={() => {
          setCatOpen(false);
          setEditingCat(null);
        }}
        title={editingCat ? "Edit Sticker Category" : "New Sticker Category"}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <AdminFormField label="Category Name" error={catErrors.name} required>
            <input
              type="text"
              value={catForm.name}
              onChange={(e) => {
                const name = e.target.value;
                setCatForm((f) => ({
                  ...f,
                  name,
                  slug:
                    !editingCat && !f.slug
                      ? name
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/(^-|-$)/g, "")
                      : f.slug,
                }));
              }}
              className="input input-sm input-bordered w-full rounded-xl"
              placeholder="e.g. Gaming & Esports"
            />
          </AdminFormField>

          <AdminFormField label="Slug" error={catErrors.slug} required>
            <input
              type="text"
              value={catForm.slug}
              onChange={(e) =>
                setCatForm((f) => ({ ...f, slug: e.target.value.toLowerCase() }))
              }
              className="input input-sm input-bordered w-full rounded-xl font-mono"
              placeholder="e.g. gaming"
            />
          </AdminFormField>

          <AdminFormField label="Category Icon">
            <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 p-2 rounded-xl border border-base-300 bg-base-200/40 max-h-40 overflow-y-auto">
              {CATEGORY_ICON_OPTIONS.map(({ key, label, Icon }) => {
                const selected = catForm.icon.toLowerCase() === key.toLowerCase();
                return (
                  <button
                    key={key}
                    type="button"
                    title={label}
                    onClick={() => setCatForm((f) => ({ ...f, icon: key }))}
                    className={`size-9 rounded-lg flex items-center justify-center border transition-colors ${
                      selected
                        ? "bg-primary text-primary-content border-primary"
                        : "bg-base-100 border-base-300 text-base-content/75 hover:bg-base-200"
                    }`}
                  >
                    <Icon className="size-4" />
                  </button>
                );
              })}
            </div>
          </AdminFormField>

          <AdminFormField label="Description">
            <textarea
              rows={2}
              value={catForm.description}
              onChange={(e) =>
                setCatForm((f) => ({ ...f, description: e.target.value }))
              }
              className="textarea textarea-sm textarea-bordered w-full rounded-xl"
            />
          </AdminFormField>

          <div className="grid grid-cols-2 gap-3 items-center">
            <AdminFormField label="Display Order">
              <input
                type="number"
                min={0}
                value={catForm.displayOrder}
                onChange={(e) =>
                  setCatForm((f) => ({ ...f, displayOrder: Number(e.target.value) }))
                }
                className="input input-sm input-bordered w-full rounded-xl"
              />
            </AdminFormField>
            <label className="inline-flex items-center gap-2 text-xs pt-5 cursor-pointer">
              <input
                type="checkbox"
                className="checkbox checkbox-sm checkbox-primary"
                checked={catForm.isActive}
                onChange={(e) =>
                  setCatForm((f) => ({ ...f, isActive: e.target.checked }))
                }
              />
              Active in marketplace
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setCatOpen(false);
                setEditingCat(null);
              }}
              className="btn btn-sm btn-ghost rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-sm btn-primary rounded-xl"
            >
              {saving ? "Saving…" : editingCat ? "Save Changes" : "Create Category"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Delete Category Modal (with Reassignment when packs > 0) */}
      <AdminModal
        open={Boolean(deleteCatTarget)}
        onClose={() => setDeleteCatTarget(null)}
        title={`Delete Category "${deleteCatTarget?.name || ""}"`}
      >
        {deleteCatTarget && (
          <div className="space-y-4 text-xs">
            {(deleteCatTarget.packsCount ?? deleteCatTarget.packCount ?? 0) > 0 ? (
              <>
                <p className="text-warning font-medium">
                  This category currently contains{" "}
                  {deleteCatTarget.packsCount ?? deleteCatTarget.packCount} sticker
                  pack(s). Select another category to reassign them before deleting:
                </p>
                <select
                  value={reassignSlug}
                  onChange={(e) => setReassignSlug(e.target.value)}
                  className="select select-sm select-bordered w-full rounded-xl"
                >
                  <option value="">Select reassignment category…</option>
                  {categories
                    .filter((c) => c.slug !== deleteCatTarget.slug)
                    .map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name} ({c.slug})
                      </option>
                    ))}
                </select>
              </>
            ) : (
              <p className="text-base-content/75">
                Are you sure you want to delete this unused category? This action is
                recorded in the audit log.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteCatTarget(null)}
                className="btn btn-sm btn-ghost rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDeleteCategory}
                className="btn btn-sm btn-error rounded-xl"
              >
                {saving ? "Deleting…" : "Delete Category"}
              </button>
            </div>
          </div>
        )}
      </AdminModal>

      {/* Pack Status Decision Confirm */}
      <AdminConfirmDialog
        open={Boolean(decisionTarget)}
        onCancel={() => setDecisionTarget(null)}
        onConfirm={handleConfirmDecision}
        loading={saving}
        title={
          decisionTarget?.status === "published"
            ? "Approve & Publish Sticker Pack"
            : decisionTarget?.status === "rejected"
              ? "Reject Sticker Pack"
              : "Unpublish Sticker Pack"
        }
        description={`Confirm changing "${decisionTarget?.pack?.name || ""}" to ${decisionTarget?.status}.`}
        confirmLabel={
          decisionTarget?.status === "published"
            ? "Publish"
            : decisionTarget?.status === "rejected"
              ? "Reject"
              : "Unpublish"
        }
        confirmVariant={decisionTarget?.status === "published" ? "primary" : "warning"}
        requireReason={decisionTarget?.status !== "published"}
      />

      {/* Pack Delete Confirm */}
      <AdminConfirmDialog
        open={Boolean(deletePackTarget)}
        onCancel={() => setDeletePackTarget(null)}
        onConfirm={handleConfirmDeletePack}
        loading={saving}
        title="Delete Sticker Pack"
        description={`Permanently delete "${deletePackTarget?.name || ""}" and all its stickers?`}
        confirmLabel="Delete Pack"
        confirmVariant="error"
      />

      {/* Disable Sticker Pack Modal */}
      <AdminModal
        open={Boolean(disableTarget)}
        onClose={() => setDisableTarget(null)}
        title={`Disable "${disableTarget?.name || ""}"`}
      >
        {disableTarget && (
          <form onSubmit={handleConfirmDisablePack} className="space-y-4 text-xs">
            <p className="text-base-content/75">
              Disabling this pack hides it from the client marketplace and prevents new
              sticker selections, while preserving all sticker assets and previously sent
              messages.
            </p>
            <AdminFormField label="Disable Reason" required>
              <select
                value={disableReason}
                onChange={(e) => setDisableReason(e.target.value)}
                className="select select-sm select-bordered w-full rounded-xl"
              >
                {DISABLE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </AdminFormField>
            <AdminFormField label="Admin Notes (optional)">
              <textarea
                rows={2}
                value={disableNotes}
                onChange={(e) => setDisableNotes(e.target.value)}
                placeholder="Additional context for audit history…"
                className="textarea textarea-sm textarea-bordered w-full rounded-xl"
              />
            </AdminFormField>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisableTarget(null)}
                className="btn btn-sm btn-ghost rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn btn-sm btn-warning rounded-xl"
              >
                {saving ? "Disabling…" : "Confirm Disable"}
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Enable / Restore Sticker Pack Modal */}
      <AdminModal
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        title={`Enable / Restore "${restoreTarget?.name || ""}"`}
      >
        {restoreTarget && (
          <form onSubmit={handleConfirmRestorePack} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-base-200/60 border border-base-300/60 space-y-1">
              <p>
                Current status: <strong className="uppercase">{restoreTarget.status}</strong>
              </p>
              <p>
                Restores to original state:{" "}
                <strong className="uppercase">
                  {restoreTarget.originalStatus ||
                    restoreTarget.previousStatusBeforeDisable ||
                    "draft"}
                </strong>
              </p>
            </div>
            <p className="text-base-content/75">
              Enabling restores this pack to its original publication state (drafts remain
              unpublished; published packs require valid sticker assets to become visible
              again in the client marketplace).
            </p>
            <AdminFormField label="Restore Notes (optional)">
              <textarea
                rows={2}
                value={restoreNotes}
                onChange={(e) => setRestoreNotes(e.target.value)}
                placeholder="Reason for restoring this pack…"
                className="textarea textarea-sm textarea-bordered w-full rounded-xl"
              />
            </AdminFormField>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="btn btn-sm btn-ghost rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn btn-sm btn-success rounded-xl"
              >
                {saving ? "Restoring…" : "Confirm Enable"}
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Bulk Restore Confirm */}
      <AdminConfirmDialog
        open={bulkRestoreOpen}
        onCancel={() => setBulkRestoreOpen(false)}
        onConfirm={handleConfirmBulkRestore}
        loading={saving}
        title={`Restore ${selectedDisabledIds.length} Disabled Pack(s)`}
        description="Each selected pack will be validated individually and restored to its original publication state. Packs with missing assets will be skipped with an error summary."
        confirmLabel="Restore Selected"
        confirmVariant="primary"
      />
    </div>
  );
};
