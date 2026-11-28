import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sticker,
  Check,
  X,
  Plus,
  ShieldCheck,
  RefreshCw,
  Layers,
  Clock,
  Eye,
  AlertTriangle,
  Ban,
  Coins,
  CheckCircle2,
  Info,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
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
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

type StickerTab = "marketplace" | "submissions" | "categories" | "integrity";

export const AdminStickersPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<StickerTab>("marketplace");

  const [analytics, setAnalytics] = useState<Record<string, any>>({});
  const [pending, setPending] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [integrity, setIntegrity] = useState<Record<string, any> | null>(null);

  const [packs, setPacks] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);
  const [totalPacksCount, setTotalPacksCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [collectionFilter, setCollectionFilter] = useState("all");

  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingPacks, setLoadingPacks] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [catOpen, setCatOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: "", slug: "", description: "", icon: "✨" });
  const [catErrors, setCatErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [inspectPackId, setInspectPackId] = useState<string | null>(null);
  const [inspectPack, setInspectPack] = useState<any | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const [decisionTarget, setDecisionTarget] = useState<{
    pack: any;
    status: "published" | "rejected" | "disabled";
  } | null>(null);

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
    setLoadingPacks(true);
    try {
      const res = await adminApi.getStickerMarketplace({
        page,
        limit,
        search: debouncedSearch || undefined,
        category: categoryFilter || undefined,
        filter: collectionFilter || "all",
      });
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
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load sticker packs."));
    } finally {
      setLoadingPacks(false);
    }
  }, [page, limit, debouncedSearch, categoryFilter, collectionFilter]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadMarketplacePacks();
  }, [loadMarketplacePacks]);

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

  const handleCreateCategory = async (e: React.FormEvent) => {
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
      await adminApi.createStickerCategory({
        name: catForm.name.trim(),
        slug: catForm.slug.trim(),
        description: catForm.description.trim(),
        icon: catForm.icon.trim() || "✨",
      });
      toast.success("Sticker category created (audit logged)");
      setCatOpen(false);
      setCatForm({ name: "", slug: "", description: "", icon: "✨" });
      setCatErrors({});
      await loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const integrityPackMap = useMemo(() => {
    const m = new Map<string, any>();
    for (const p of integrity?.packs || []) {
      m.set(String(p.id), p);
    }
    return m;
  }, [integrity]);

  const handleRefreshAll = () => {
    loadOverview();
    loadMarketplacePacks();
  };

  const hasFilters = Boolean(
    search.trim() || categoryFilter || collectionFilter !== "all",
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
              onClick={() => {
                setCatErrors({});
                setCatOpen(true);
              }}
              className="btn btn-sm btn-primary rounded-xl"
            >
              <Plus className="size-3.5" />
              New Category
            </button>
          </>
        }
      />

      {/* Matched 4-Card KPI Row */}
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
          value={analytics.totalStickers ?? 0}
          subtitle={
            integrity
              ? `${integrity.validStickerAssets ?? 0} verified • ${integrity.missingAssets ?? 0} missing`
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
              : "Active sticker categories"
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

      {/* TAB 1: PUBLISHED MARKETPLACE GRID (Identical visual pattern to Gifts) */}
      {activeTab === "marketplace" && (
        <div className="space-y-5">
          <AdminTableToolbar
            search={
              <AdminSearch
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                placeholder="Search packs or sticker keywords..."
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
                  options={[
                    { label: "All Categories", value: "" },
                    ...categories.map((c) => ({
                      label: `${c.name}${c.packsCount !== undefined ? ` (${c.packsCount})` : ""}`,
                      value: c.slug,
                    })),
                  ]}
                />
                <AdminFilter
                  label="Sort & Type"
                  value={collectionFilter}
                  onChange={(v) => {
                    setCollectionFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "Default Order", value: "all" },
                    { label: "Featured", value: "featured" },
                    { label: "Trending", value: "trending" },
                    { label: "Popular", value: "popular" },
                    { label: "Newest First", value: "newest" },
                    { label: "Free Packs", value: "free" },
                    { label: "Premium Packs", value: "premium" },
                  ]}
                />
              </>
            }
            actions={
              hasFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setDebouncedSearch("");
                    setCategoryFilter("");
                    setCollectionFilter("all");
                    setPage(1);
                  }}
                  className="btn btn-xs btn-ghost border border-base-300 rounded-xl"
                >
                  Clear Filters
                </button>
              ) : undefined
            }
          />

          {loadingPacks && packs.length === 0 ? (
            <AdminLoadingSkeleton cards={4} rows={4} />
          ) : packs.length === 0 ? (
            <AdminEmptyState
              title="No matching sticker packs"
              description="No published sticker packs matched your active search or category filter."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {packs.map((pack) => {
                const integPack = integrityPackMap.get(String(pack._id));
                const assetStatus = integPack
                  ? integPack.isComplete
                    ? "Valid"
                    : "Missing"
                  : "Unknown";
                return (
                  <article
                    key={pack._id}
                    className="admin-surface p-4 flex flex-col justify-between gap-3 hover:border-primary/45 transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <AdminMarketplaceAsset
                          src={pack.coverUrl || pack.coverImage}
                          alt={pack.name}
                          fallbackIcon={<Sticker className="size-6" />}
                          className="size-16"
                        />

                        <div className="flex flex-col items-end gap-1.5 min-w-0">
                          <AdminStatusBadge status={pack.status || "published"} />
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              assetStatus === "Valid"
                                ? "bg-success/10 text-success border-success/25"
                                : assetStatus === "Missing"
                                  ? "bg-error/10 text-error border-error/25"
                                  : "bg-base-200 text-base-content/65 border-base-300"
                            }`}
                          >
                            Assets: {assetStatus}
                          </span>
                        </div>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <h3 className="font-bold text-sm text-base-content truncate" title={pack.name}>
                          {pack.name}
                        </h3>
                        <p className="text-xs text-base-content/60 truncate capitalize">
                          {pack.category} • {pack.stickersCount ?? 0} stickers
                        </p>
                        <p className="text-[11px] text-base-content/55 truncate">
                          Creator: {pack.creatorName || "Platform Studio"}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-base-300/60 flex items-center justify-between gap-2">
                      {pack.isPremium && (pack.coinPrice || 0) > 0 ? (
                        <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-warning/10 border border-warning/25 text-warning font-bold text-xs tabular-nums">
                          <Coins className="size-3.5 shrink-0" />
                          <span>{pack.coinPrice}</span>
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 rounded-lg bg-base-200/80 border border-base-300 text-[11px] font-semibold text-base-content/75">
                          Free
                        </span>
                      )}

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenPackDrawer(String(pack._id))}
                          className="btn btn-ghost btn-xs rounded-lg gap-1"
                          title="Inspect Stickers"
                        >
                          <Eye className="size-3.5" />
                          <span>Inspect</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDecisionTarget({ pack, status: "disabled" })
                          }
                          className="btn btn-ghost btn-xs text-error rounded-lg"
                          title="Disable Pack"
                          aria-label={`Disable ${pack.name}`}
                        >
                          <Ban className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <AdminMarketplacePagination
            page={page}
            limit={limit}
            total={totalPacksCount}
            totalPages={totalPages}
            itemLabel="sticker packs"
            pageSizeOptions={[12, 24, 48, 100]}
            onPageChange={(nextPage) => setPage(nextPage)}
            onLimitChange={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* TAB 2: PENDING CREATOR SUBMISSIONS */}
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
                      Approve & Publish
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
          <div className="rounded-xl border border-base-300/80 bg-base-200/40 px-4 py-2.5 flex items-center gap-2 text-xs text-base-content/75">
            <Info className="size-4 text-info shrink-0" />
            <span>
              Backed by <code>GET /stickers/categories</code> and{" "}
              <code>POST /stickers/admin/categories</code>. Category edit and delete
              endpoints are not exposed by the current backend API.
            </span>
          </div>

          {categories.length === 0 ? (
            <AdminEmptyState title="No categories configured" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((cat) => (
                <div
                  key={cat._id || cat.slug}
                  className="admin-surface p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="size-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-lg shrink-0">
                        {cat.icon || "✨"}
                      </span>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm truncate">{cat.name}</h4>
                        <p className="font-mono text-[11px] text-base-content/55 truncate">
                          {cat.slug}
                        </p>
                      </div>
                    </div>
                    <span className="badge badge-xs badge-ghost tabular-nums shrink-0">
                      {cat.packsCount ?? cat.packCount ?? 0} packs
                    </span>
                  </div>
                  <p className="text-xs text-base-content/70 line-clamp-2 min-h-8">
                    {cat.description || "No description provided."}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STRUCTURED ASSET INTEGRITY */}
      {activeTab === "integrity" && (
        <div className="space-y-5">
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
                  subtitle="Checked against png, webp, gif, svg"
                  icon={<ShieldCheck className="size-5" />}
                  accent={(integrity.invalidFormats ?? 0) > 0 ? "warning" : "info"}
                />
                <AdminStatCard
                  title="Incomplete Packs"
                  value={integrity.packsWithIncompleteArtwork ?? 0}
                  subtitle={`Scanned ${formatDateTime(integrity.timestamp)}`}
                  icon={<Sticker className="size-5" />}
                  accent={
                    (integrity.packsWithIncompleteArtwork ?? 0) > 0
                      ? "warning"
                      : "primary"
                  }
                />
              </div>

              <div className="admin-surface overflow-hidden">
                <div className="px-5 py-3.5 border-b border-base-300/80 flex items-center justify-between">
                  <h3 className="text-sm font-bold">
                    Per-Pack Integrity Status ({(integrity.packs || []).length})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="table table-sm w-full">
                    <thead className="bg-base-200/55 text-[11px] uppercase tracking-wider text-base-content/65">
                      <tr>
                        <th className="py-3">Pack Name</th>
                        <th className="py-3">Cover</th>
                        <th className="py-3">Stickers</th>
                        <th className="py-3">Missing</th>
                        <th className="py-3 text-right">Health</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-base-300/55 text-xs">
                      {(integrity.packs || []).map((p: any) => (
                        <tr key={p.id} className="hover:bg-base-200/35">
                          <td className="py-2.5">
                            <p className="font-semibold">{p.name}</p>
                            <p className="font-mono text-[11px] text-base-content/55">
                              {p.slug}
                            </p>
                          </td>
                          <td className="py-2.5">
                            <span
                              className={`badge badge-xs ${
                                p.coverValid ? "badge-success badge-outline" : "badge-error"
                              }`}
                            >
                              {p.coverValid ? "Valid" : "Missing"}
                            </span>
                          </td>
                          <td className="py-2.5 tabular-nums">{p.stickersCount}</td>
                          <td className="py-2.5 tabular-nums">{p.missingStickers}</td>
                          <td className="py-2.5 text-right">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                p.isComplete
                                  ? "bg-success/10 text-success border-success/25"
                                  : "bg-warning/15 text-warning border-warning/30"
                              }`}
                            >
                              {p.isComplete ? "Valid" : "Incomplete"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Pack Stickers Preview Drawer */}
      <AdminDetailsDrawer
        open={Boolean(inspectPackId)}
        onClose={() => setInspectPackId(null)}
        title={inspectPack?.name || "Sticker Pack Preview"}
        subtitle={
          inspectPack
            ? `${inspectPack.category} • ${inspectPack.stickersCount || inspectPack.stickers?.length || 0} stickers`
            : "Loading pack details..."
        }
      >
        {inspectLoading ? (
          <AdminLoadingSkeleton cards={2} rows={4} />
        ) : !inspectPack ? null : (
          <div className="space-y-4">
            <div className="admin-surface-subtle p-3.5 flex items-center gap-3">
              <AdminMarketplaceAsset
                src={inspectPack.coverUrl}
                alt={inspectPack.name}
                fallbackIcon={<Sticker className="size-6" />}
                className="size-16"
              />
              <div className="min-w-0 space-y-1">
                <p className="font-bold text-sm">{inspectPack.name}</p>
                <p className="text-xs text-base-content/65">
                  {inspectPack.description || "No pack description."}
                </p>
                <p className="font-mono text-[11px] text-base-content/55">
                  {inspectPack.slug}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {(inspectPack.stickers || []).map((stk: any) => (
                <div
                  key={stk.id || stk._id}
                  className="admin-surface-subtle p-2 flex flex-col items-center gap-1.5 text-center"
                >
                  <AdminMarketplaceAsset
                    src={stk.thumbnailUrl || stk.url}
                    alt={stk.name}
                    fallbackIcon={<Sticker className="size-5" />}
                    className="size-16"
                  />
                  <span className="text-[11px] font-medium truncate w-full">
                    {stk.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </AdminDetailsDrawer>

      {/* New Category Modal */}
      <AdminModal
        open={catOpen}
        onClose={() => !saving && setCatOpen(false)}
        title="Create Sticker Category"
        subtitle="Creates a marketplace category via `/stickers/admin/categories`."
      >
        <form onSubmit={handleCreateCategory} noValidate className="space-y-3 text-sm">
          <AdminFormField label="Category Name" required error={catErrors.name}>
            <input
              type="text"
              value={catForm.name}
              onChange={(e) => {
                setCatForm((f) => ({ ...f, name: e.target.value }));
                setCatErrors((prev) => ({ ...prev, name: "" }));
              }}
              className="input input-bordered input-sm w-full rounded-xl"
            />
          </AdminFormField>
          <AdminFormField label="Slug" required error={catErrors.slug}>
            <input
              type="text"
              value={catForm.slug}
              onChange={(e) => {
                setCatForm((f) => ({ ...f, slug: e.target.value }));
                setCatErrors((prev) => ({ ...prev, slug: "" }));
              }}
              className="input input-bordered input-sm w-full rounded-xl font-mono"
            />
          </AdminFormField>
          <AdminFormField label="Emoji Icon">
            <input
              type="text"
              value={catForm.icon}
              onChange={(e) => setCatForm((f) => ({ ...f, icon: e.target.value }))}
              className="input input-bordered input-sm w-full rounded-xl"
            />
          </AdminFormField>
          <AdminFormField label="Description">
            <input
              type="text"
              value={catForm.description}
              onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
              className="input input-bordered input-sm w-full rounded-xl"
            />
          </AdminFormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-base-300/60">
            <button
              type="button"
              disabled={saving}
              onClick={() => setCatOpen(false)}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary btn-sm rounded-xl">
              {saving ? "Creating..." : "Create Category"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Pack Moderation / Disable Confirmation Dialog */}
      <AdminConfirmDialog
        open={Boolean(decisionTarget)}
        title={
          decisionTarget?.status === "published"
            ? `Approve & Publish "${decisionTarget.pack?.name}"?`
            : decisionTarget?.status === "rejected"
              ? `Reject "${decisionTarget?.pack?.name}"?`
              : `Disable "${decisionTarget?.pack?.name}"?`
        }
        description={
          decisionTarget?.status === "published"
            ? "Publishes this creator submission directly into the live sticker marketplace."
            : "Removes or rejects this pack from active marketplace visibility and logs an audit entry."
        }
        confirmLabel={
          decisionTarget?.status === "published"
            ? "Publish Pack"
            : decisionTarget?.status === "rejected"
              ? "Reject Pack"
              : "Disable Pack"
        }
        confirmVariant={decisionTarget?.status === "published" ? "primary" : "error"}
        requireReason={decisionTarget?.status !== "published"}
        loading={saving}
        onCancel={() => !saving && setDecisionTarget(null)}
        onConfirm={handleConfirmDecision}
      />
    </div>
  );
};
