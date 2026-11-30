import React, { useCallback, useEffect, useState } from "react";
import {
  Gift,
  Plus,
  Coins,
  Trash2,
  Pencil,
  RefreshCw,
  Layers,
  ShieldCheck,
  ArchiveX,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminFormField } from "../components/AdminFormField";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminMarketplaceAsset } from "../components/AdminMarketplaceAsset";
import { AdminMarketplacePagination } from "../components/AdminMarketplacePagination";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminEmptyState } from "../components/AdminEmptyState";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminModal } from "../components/AdminModal";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import {
  validateGiftForm,
  validateWalletCreditForm,
} from "../utils/marketplaceValidation";
import { getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

const EMPTY_GIFT_FORM = {
  name: "",
  slug: "",
  category: "Premium",
  coinPrice: "50",
  icon: "🎁",
  image: "/gifts/default.svg",
  description: "",
  rarity: "common",
  isPremium: false,
  isAnimated: false,
};

export const AdminGiftsPage: React.FC = () => {
  const [gifts, setGifts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [catalogTotalBaseline, setCatalogTotalBaseline] = useState<number | null>(
    null,
  );

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [rarityFilter, setRarityFilter] = useState("");
  const [sortBy, setSortBy] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingGift, setEditingGift] = useState<any | null>(null);
  const [form, setForm] = useState(EMPTY_GIFT_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [creditOpen, setCreditOpen] = useState(false);
  const [creditForm, setCreditForm] = useState({
    userId: "",
    amount: "100",
    reason: "",
  });
  const [creditErrors, setCreditErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    adminApi
      .getGiftCategories()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res as any)?.categories || [];
        setCategories(list);
      })
      .catch(() => {});
  }, []);

  const loadGifts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getGiftsCatalog({
        page,
        limit,
        search: debouncedSearch || undefined,
        category: categoryFilter || undefined,
        rarity: rarityFilter || undefined,
        sortBy: sortBy || undefined,
      });
      const list = data.items || data.gifts || [];
      const pag = data.pagination || {};
      const nextTotal = Number(pag.total ?? list.length);
      const nextPages = Math.max(1, Number(pag.totalPages ?? Math.ceil(nextTotal / limit)));

      if (page > nextPages && nextPages >= 1) {
        setPage(nextPages);
        return;
      }

      setGifts(list);
      setTotalCount(nextTotal);
      setTotalPages(nextPages);

      if (!debouncedSearch && !categoryFilter && !rarityFilter) {
        setCatalogTotalBaseline(nextTotal);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load gifts catalog."));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, categoryFilter, rarityFilter, sortBy]);

  useEffect(() => {
    loadGifts();
  }, [loadGifts]);

  const openCreateModal = () => {
    setEditingGift(null);
    setForm(EMPTY_GIFT_FORM);
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (gift: any) => {
    setEditingGift(gift);
    setForm({
      name: gift.name || "",
      slug: gift.slug || "",
      category: gift.category || "Premium",
      coinPrice: String(gift.coinPrice ?? 50),
      icon: gift.icon || "🎁",
      image: gift.image || "/gifts/default.svg",
      description: gift.description || "",
      rarity: gift.rarity || "common",
      isPremium: Boolean(gift.isPremium),
      isAnimated: Boolean(gift.isAnimated),
    });
    setFormErrors({});
    setFormOpen(true);
  };

  const handleSaveGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const isEdit = Boolean(editingGift);
    const errors = validateGiftForm(form, isEdit);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim(),
        coinPrice: Number(form.coinPrice.trim()),
        icon: form.icon.trim() || "🎁",
        image: form.image.trim(),
        description: form.description.trim(),
        rarity: form.rarity,
        isPremium: form.isPremium,
        isAnimated: form.isAnimated,
      };
      if (isEdit) {
        await adminApi.updateGift(editingGift._id || editingGift.id, payload);
        toast.success(`Updated "${payload.name}" (audit logged)`);
      } else {
        await adminApi.createGift({
          ...payload,
          slug: form.slug.trim(),
        });
        toast.success(`Created "${payload.name}" (audit logged)`);
      }
      setFormOpen(false);
      await loadGifts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreditCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const errors = validateWalletCreditForm(creditForm);
    if (Object.keys(errors).length > 0) {
      setCreditErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const amount = Number(creditForm.amount.trim());
      await adminApi.creditWalletCoins({
        userId: creditForm.userId.trim(),
        amount,
        reason: creditForm.reason.trim() || "Admin coin adjustment",
      });
      toast.success(`Credited ${amount} coins (audit logged)`);
      setCreditOpen(false);
      setCreditForm({ userId: "", amount: "100", reason: "" });
      setCreditErrors({});
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteGift = async () => {
    if (!deleteTarget || submitting) return;
    setSubmitting(true);
    try {
      await adminApi.deleteGift(deleteTarget._id || deleteTarget.id);
      toast.success(`Deactivated "${deleteTarget.name}" (audit logged)`);
      setDeleteTarget(null);
      await loadGifts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const hasActiveFilters = Boolean(
    search.trim() || categoryFilter || rarityFilter || sortBy,
  );

  const pageCoinValue = gifts.reduce(
    (sum, g) => sum + (Number(g.coinPrice) || 0),
    0,
  );

  if (loading && gifts.length === 0 && catalogTotalBaseline === null) {
    return <AdminLoadingSkeleton cards={4} rows={6} />;
  }
  if (error && gifts.length === 0) {
    return <AdminErrorState message={error} onRetry={loadGifts} />;
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Gifts & Coin Economy"
        description="Manage virtual gifts, coin values, marketplace availability, and platform gift inventory."
        badge={
          <span className="badge badge-sm badge-ghost tabular-nums">
            {catalogTotalBaseline ?? totalCount} active gifts
          </span>
        }
        actions={
          <>
            <button
              type="button"
              onClick={loadGifts}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setCreditErrors({});
                setCreditOpen(true);
              }}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <Coins className="size-3.5" />
              Credit User Wallet
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="btn btn-sm btn-primary rounded-xl"
            >
              <Plus className="size-3.5" />
              Add Gift
            </button>
          </>
        }
      />

      {/* Real Catalog KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Active Catalog Gifts"
          value={catalogTotalBaseline ?? totalCount}
          subtitle={`${totalCount} matching current filter`}
          icon={<Gift className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Gift Categories"
          value={categories.length}
          subtitle="Live from /gifts/categories"
          icon={<Layers className="size-5" />}
          accent="secondary"
        />
        <AdminStatCard
          title="Visible Page Coin Value"
          value={`${new Intl.NumberFormat("en-US").format(pageCoinValue)} coins`}
          subtitle={`Sum across ${gifts.length} gifts on page ${page}`}
          icon={<Coins className="size-5" />}
          accent="warning"
        />
        <AdminStatCard
          title="Inactive Catalog Count"
          value={null}
          unavailableReason="GET /gifts filters isActive: true; deactivated gifts are hidden"
          icon={<ArchiveX className="size-5" />}
          accent="info"
        />
      </div>

      {/* Filters & Server-Side Search */}
      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search gifts by name, description, or tags..."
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
                  label: `${c.name}${c.count !== undefined ? ` (${c.count})` : ""}`,
                  value: c.name,
                })),
              ]}
            />
            <AdminFilter
              label="Rarity"
              value={rarityFilter}
              onChange={(v) => {
                setRarityFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Rarities", value: "" },
                { label: "Common", value: "common" },
                { label: "Rare", value: "rare" },
                { label: "Epic", value: "epic" },
                { label: "Legendary", value: "legendary" },
              ]}
            />
            <AdminFilter
              label="Sort"
              value={sortBy}
              onChange={(v) => {
                setSortBy(v);
                setPage(1);
              }}
              options={[
                { label: "Default Order", value: "" },
                { label: "Price: Low to High", value: "price_asc" },
                { label: "Price: High to Low", value: "price_desc" },
                { label: "Newest First", value: "newest" },
                { label: "Popular", value: "popular" },
                { label: "Trending", value: "trending" },
              ]}
            />
          </>
        }
        actions={
          hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setDebouncedSearch("");
                setCategoryFilter("");
                setRarityFilter("");
                setSortBy("");
                setPage(1);
              }}
              className="btn btn-xs btn-ghost border border-base-300 rounded-xl"
            >
              Clear Filters
            </button>
          ) : undefined
        }
      />

      {/* Marketplace Cards */}
      {loading && gifts.length === 0 ? (
        <AdminLoadingSkeleton cards={4} rows={4} />
      ) : gifts.length === 0 ? (
        <AdminEmptyState
          title="No matching gifts"
          description="Try adjusting your search keyword, category, or rarity filter."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {gifts.map((g) => (
            <article
              key={g._id || g.id}
              className="admin-surface p-4 flex flex-col justify-between gap-3 hover:border-primary/45 transition-all group"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <AdminMarketplaceAsset
                    src={g.thumbnail || g.image}
                    alt={g.name}
                    fallbackIcon={g.icon || <Gift className="size-6" />}
                    className="size-16"
                  />

                  <div className="flex flex-col items-end gap-1.5 min-w-0">
                    <AdminStatusBadge status={g.isActive === false ? "inactive" : "active"} />
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide border border-base-300 bg-base-200/75 text-base-content/75">
                      {g.rarity || "common"}
                    </span>
                  </div>
                </div>

                <div className="min-w-0 space-y-1">
                  <h3 className="font-bold text-sm text-base-content truncate" title={g.name}>
                    {g.name}
                  </h3>
                  <p className="text-xs text-base-content/60 truncate">{g.category}</p>
                  <p className="text-xs text-base-content/75 line-clamp-2 min-h-8">
                    {g.description || "No description provided."}
                  </p>
                </div>

                {(g.isAnimated || g.isPremium || g.isLimitedEdition) && (
                  <div className="flex flex-wrap gap-1">
                    {g.isAnimated && (
                      <span className="px-2 py-0.5 rounded-md bg-info/10 text-info border border-info/20 text-[10px] font-semibold">
                        Animated
                      </span>
                    )}
                    {g.isPremium && (
                      <span className="px-2 py-0.5 rounded-md bg-warning/10 text-warning border border-warning/20 text-[10px] font-semibold">
                        Premium
                      </span>
                    )}
                    {g.isLimitedEdition && (
                      <span className="px-2 py-0.5 rounded-md bg-error/10 text-error border border-error/20 text-[10px] font-semibold">
                        Limited
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-base-300/60 flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-warning/10 border border-warning/25 text-warning font-bold text-xs tabular-nums">
                  <Coins className="size-3.5 shrink-0" />
                  <span>{new Intl.NumberFormat("en-US").format(g.coinPrice)} coins</span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(g)}
                    className="btn btn-ghost btn-xs rounded-lg"
                    title="Edit Gift"
                    aria-label={`Edit ${g.name}`}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(g)}
                    className="btn btn-ghost btn-xs text-error rounded-lg"
                    title="Deactivate Gift"
                    aria-label={`Deactivate ${g.name}`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Server-Side Pagination */}
      <AdminMarketplacePagination
        page={page}
        limit={limit}
        total={totalCount}
        totalPages={totalPages}
        itemLabel="gifts"
        pageSizeOptions={[12, 24, 48, 100]}
        onPageChange={(nextPage) => setPage(nextPage)}
        onLimitChange={(nextLimit) => {
          setLimit(nextLimit);
          setPage(1);
        }}
      />

      {/* Create / Edit Gift Modal */}
      <AdminModal
        open={formOpen}
        onClose={() => !submitting && setFormOpen(false)}
        title={editingGift ? `Edit Gift: ${editingGift.name}` : "Create Marketplace Gift"}
        subtitle={
          editingGift
            ? "Updates gift catalog attributes and records an AdminAuditLog entry."
            : "Creates an active catalog item and records an AdminAuditLog entry."
        }
      >
        <form onSubmit={handleSaveGift} noValidate className="space-y-3 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminFormField label="Gift Name" required error={formErrors.name}>
              <input
                type="text"
                value={form.name}
                onChange={(e) => {
                  setForm((f) => ({ ...f, name: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, name: "" }));
                }}
                className="input input-bordered input-sm w-full rounded-xl"
              />
            </AdminFormField>

            <AdminFormField
              label="Slug"
              required={!editingGift}
              error={formErrors.slug}
              hint={editingGift ? "Slug is immutable after creation" : undefined}
            >
              <input
                type="text"
                disabled={Boolean(editingGift)}
                value={form.slug}
                onChange={(e) => {
                  setForm((f) => ({ ...f, slug: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, slug: "" }));
                }}
                className="input input-bordered input-sm w-full rounded-xl font-mono"
              />
            </AdminFormField>

            <AdminFormField label="Category" required error={formErrors.category}>
              <input
                type="text"
                list="gift-category-suggestions"
                value={form.category}
                onChange={(e) => {
                  setForm((f) => ({ ...f, category: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, category: "" }));
                }}
                className="input input-bordered input-sm w-full rounded-xl"
              />
              <datalist id="gift-category-suggestions">
                {categories.map((c) => (
                  <option key={c.id || c.name} value={c.name} />
                ))}
              </datalist>
            </AdminFormField>

            <AdminFormField
              label="Coin Price (Positive Integer)"
              required
              error={formErrors.coinPrice}
            >
              <input
                type="text"
                inputMode="numeric"
                value={form.coinPrice}
                onChange={(e) => {
                  setForm((f) => ({ ...f, coinPrice: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, coinPrice: "" }));
                }}
                className="input input-bordered input-sm w-full rounded-xl tabular-nums"
              />
            </AdminFormField>

            <AdminFormField label="Rarity">
              <select
                value={form.rarity}
                onChange={(e) => setForm((f) => ({ ...f, rarity: e.target.value }))}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="common">Common</option>
                <option value="rare">Rare</option>
                <option value="epic">Epic</option>
                <option value="legendary">Legendary</option>
              </select>
            </AdminFormField>

            <AdminFormField label="Fallback Emoji Icon">
              <input
                type="text"
                value={form.icon}
                onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
                className="input input-bordered input-sm w-full rounded-xl"
              />
            </AdminFormField>
          </div>

          <AdminFormField label="Image URL / Path" required error={formErrors.image}>
            <input
              type="text"
              value={form.image}
              onChange={(e) => {
                setForm((f) => ({ ...f, image: e.target.value }));
                setFormErrors((prev) => ({ ...prev, image: "" }));
              }}
              className="input input-bordered input-sm w-full rounded-xl font-mono"
            />
          </AdminFormField>

          <AdminFormField label="Description">
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="textarea textarea-bordered w-full rounded-xl text-sm"
            />
          </AdminFormField>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPremium}
                onChange={(e) => setForm((f) => ({ ...f, isPremium: e.target.checked }))}
                className="checkbox checkbox-xs checkbox-primary"
              />
              <span>Premium Flag</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.isAnimated}
                onChange={(e) => setForm((f) => ({ ...f, isAnimated: e.target.checked }))}
                className="checkbox checkbox-xs checkbox-primary"
              />
              <span>Animated Asset</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-base-300/60">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setFormOpen(false)}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn btn-primary btn-sm rounded-xl">
              {submitting ? "Saving..." : editingGift ? "Save Changes" : "Create Gift"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Credit User Wallet Modal */}
      <AdminModal
        open={creditOpen}
        onClose={() => !submitting && setCreditOpen(false)}
        title="Credit User Wallet Coins"
        subtitle="Backend enforces positive whole-integer amounts and logs AdminAuditLog."
      >
        <form onSubmit={handleCreditCoins} noValidate className="space-y-3 text-sm">
          <div className="rounded-xl border border-base-300/80 bg-base-200/40 px-3 py-2 flex items-center gap-2 text-xs text-base-content/75">
            <ShieldCheck className="size-4 text-success shrink-0" />
            <span>Audited action (`wallet.credit`) verified server-side.</span>
          </div>

          <AdminFormField label="Recipient User ID" required error={creditErrors.userId}>
            <input
              type="text"
              value={creditForm.userId}
              onChange={(e) => {
                setCreditForm((f) => ({ ...f, userId: e.target.value }));
                setCreditErrors((prev) => ({ ...prev, userId: "" }));
              }}
              placeholder="24-character MongoDB ObjectId..."
              className="input input-bordered input-sm w-full rounded-xl font-mono"
            />
          </AdminFormField>

          <AdminFormField
            label="Whole Coins Amount (> 0)"
            required
            error={creditErrors.amount}
          >
            <input
              type="text"
              inputMode="numeric"
              value={creditForm.amount}
              onChange={(e) => {
                setCreditForm((f) => ({ ...f, amount: e.target.value }));
                setCreditErrors((prev) => ({ ...prev, amount: "" }));
              }}
              className="input input-bordered input-sm w-full rounded-xl tabular-nums"
            />
          </AdminFormField>

          <AdminFormField label="Audit Reason">
            <input
              type="text"
              value={creditForm.reason}
              onChange={(e) => setCreditForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Promotional grant / refund..."
              className="input input-bordered input-sm w-full rounded-xl"
            />
          </AdminFormField>

          <div className="flex justify-end gap-2 pt-2 border-t border-base-300/60">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setCreditOpen(false)}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn btn-primary btn-sm rounded-xl">
              {submitting ? "Crediting..." : "Credit Wallet"}
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Deactivate Gift "${deleteTarget?.name}"?`}
        description="Marks this gift inactive (isActive = false), removing it from active marketplace listings and recording gift.delete in AdminAuditLog."
        confirmLabel="Deactivate Gift"
        confirmVariant="error"
        loading={submitting}
        onCancel={() => !submitting && setDeleteTarget(null)}
        onConfirm={handleDeleteGift}
      />
    </div>
  );
};
