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
    direction: "credit" as "credit" | "debit",
  });
  const [creditErrors, setCreditErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [coinConfig, setCoinConfig] = useState<any | null>(null);
  const [coinCampaigns, setCoinCampaigns] = useState<any[]>([]);
  const [coinRewardMonitor, setCoinRewardMonitor] = useState<{ recentClaims: any[]; suspicious: any[] } | null>(null);
  const [walletLookupId, setWalletLookupId] = useState("");
  const [walletLookup, setWalletLookup] = useState<any | null>(null);
  const [coinCampaignForm, setCoinCampaignForm] = useState({ slug: "", title: "", description: "", rewardAmount: "100", startsAt: "", endsAt: "", maxClaims: "0", minAccountAgeDays: "0" });
  const [coinGroupGrant, setCoinGroupGrant] = useState({ target: "active_users" as "active_users" | "user_ids", userIds: "", amount: "100", reason: "" });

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

  const loadCoinEconomy = useCallback(async () => {
    try {
      const [config, campaigns, monitor] = await Promise.all([adminApi.getCoinEconomyConfig(), adminApi.getCoinCampaigns(), adminApi.getCoinRewardMonitor()]);
      setCoinConfig(config);
      setCoinCampaigns(campaigns || []);
      setCoinRewardMonitor(monitor);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not load coin economy settings."));
    }
  }, []);
  useEffect(() => { void loadCoinEconomy(); }, [loadCoinEconomy]);

  const saveCoinConfig = async () => {
    if (!coinConfig || submitting) return;
    setSubmitting(true);
    try {
      const saved = await adminApi.updateCoinEconomyConfig({ enabled: coinConfig.enabled, starterReward: Number(coinConfig.starterReward), dailyLogin: coinConfig.dailyLogin, dailyCheckIn: coinConfig.dailyCheckIn, referral: coinConfig.referral, policies: coinConfig.policies, reason: "Admin updated coin economy settings" });
      setCoinConfig(saved);
      toast.success("Coin economy settings saved and audited.");
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  const createCoinCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await adminApi.createCoinCampaign({ ...coinCampaignForm, rewardAmount: Number(coinCampaignForm.rewardAmount), maxClaims: Number(coinCampaignForm.maxClaims), minAccountAgeDays: Number(coinCampaignForm.minAccountAgeDays), startsAt: new Date(coinCampaignForm.startsAt).toISOString(), endsAt: new Date(coinCampaignForm.endsAt).toISOString(), enabled: true });
      setCoinCampaignForm({ slug: "", title: "", description: "", rewardAmount: "100", startsAt: "", endsAt: "", maxClaims: "0", minAccountAgeDays: "0" });
      await loadCoinEconomy();
      toast.success("Campaign created and audited.");
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  const grantCoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const userIds = coinGroupGrant.userIds.split(/[\s,]+/).map((id) => id.trim()).filter(Boolean);
      const result = await adminApi.grantCoinGroup({ target: coinGroupGrant.target, userIds: coinGroupGrant.target === "user_ids" ? userIds : undefined, amount: Number(coinGroupGrant.amount), reason: coinGroupGrant.reason.trim() });
      toast.success(`Coin grant completed for ${result.completed}/${result.requested} users.`);
      setCoinGroupGrant((current) => ({ ...current, userIds: "", reason: "" }));
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  const lookupCoinWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    try { setWalletLookup(await adminApi.getUserWalletHistory(walletLookupId.trim())); }
    catch (err) { setWalletLookup(null); toast.error(getErrorMessage(err, "Could not load wallet.")); }
  };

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
      await adminApi.adjustUserCoins({
        userId: creditForm.userId.trim(),
        amount,
        direction: creditForm.direction,
        reason: creditForm.reason.trim(),
      });
      toast.success(`${creditForm.direction === "credit" ? "Credited" : "Debited"} ${amount} coins (audit logged)`);
      setCreditOpen(false);
      setCreditForm({ userId: "", amount: "100", reason: "", direction: "credit" });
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
              Adjust User Wallet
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

      <section className="admin-surface p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div><h2 className="font-bold text-base">Coin earning controls</h2><p className="text-xs text-base-content/60">Configure server-backed rewards and promotional campaigns. Changes are audited.</p></div>
          <button type="button" disabled={!coinConfig || submitting} onClick={() => void saveCoinConfig()} className="btn btn-sm btn-primary rounded-xl">Save settings</button>
        </div>
        {!coinConfig ? <AdminLoadingSkeleton cards={1} rows={2} /> : <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="label cursor-pointer justify-start gap-2 rounded-xl border border-base-300 p-3"><input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={Boolean(coinConfig.enabled)} onChange={(e) => setCoinConfig((c: any) => ({ ...c, enabled: e.target.checked }))} /><span className="label-text">Coin rewards enabled</span></label>
            <label className="form-control"><span className="label-text text-xs">Starter reward</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.starterReward ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, starterReward: Number(e.target.value) }))} /></label>
            <label className="form-control"><span className="label-text text-xs">Daily login Coins</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.dailyLogin?.amount ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, dailyLogin: { ...c.dailyLogin, amount: Number(e.target.value) } }))} /></label>
            <label className="label cursor-pointer justify-start gap-2 rounded-xl border border-base-300 p-3"><input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={Boolean(coinConfig.dailyLogin?.enabled)} onChange={(e) => setCoinConfig((c: any) => ({ ...c, dailyLogin: { ...c.dailyLogin, enabled: e.target.checked } }))} /><span className="label-text">Daily login enabled</span></label>
            <label className="form-control"><span className="label-text text-xs">Check-in base Coins</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.dailyCheckIn?.baseAmount ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, dailyCheckIn: { ...c.dailyCheckIn, baseAmount: Number(e.target.value) } }))} /></label>
            <label className="label cursor-pointer justify-start gap-2 rounded-xl border border-base-300 p-3"><input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={Boolean(coinConfig.dailyCheckIn?.enabled)} onChange={(e) => setCoinConfig((c: any) => ({ ...c, dailyCheckIn: { ...c.dailyCheckIn, enabled: e.target.checked } }))} /><span className="label-text">Daily check-in enabled</span></label>
            {(coinConfig.dailyCheckIn?.streakRewards || []).map((reward: any, index: number) => <div key={`streak-${index}`} className="grid grid-cols-2 gap-2 rounded-xl border border-base-300 p-3"><label className="form-control"><span className="label-text text-xs">Streak day</span><input className="input input-bordered input-sm rounded-xl" type="number" min="1" value={reward.day} onChange={(e) => setCoinConfig((c: any) => ({ ...c, dailyCheckIn: { ...c.dailyCheckIn, streakRewards: c.dailyCheckIn.streakRewards.map((item: any, i: number) => i === index ? { ...item, day: Number(e.target.value) } : item) } }))} /></label><label className="form-control"><span className="label-text text-xs">Reward Coins</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={reward.amount} onChange={(e) => setCoinConfig((c: any) => ({ ...c, dailyCheckIn: { ...c.dailyCheckIn, streakRewards: c.dailyCheckIn.streakRewards.map((item: any, i: number) => i === index ? { ...item, amount: Number(e.target.value) } : item) } }))} /></label></div>)}
            <button type="button" className="btn btn-sm btn-outline rounded-xl" onClick={() => setCoinConfig((c: any) => ({ ...c, dailyCheckIn: { ...c.dailyCheckIn, streakRewards: [...(c.dailyCheckIn?.streakRewards || []), { day: 3, amount: 50 }] } }))}>Add streak milestone</button>
            <label className="label cursor-pointer justify-start gap-2 rounded-xl border border-base-300 p-3"><input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={Boolean(coinConfig.referral?.enabled)} onChange={(e) => setCoinConfig((c: any) => ({ ...c, referral: { ...c.referral, enabled: e.target.checked } }))} /><span className="label-text">Referral rewards enabled</span></label>
            <label className="form-control"><span className="label-text text-xs">Referral inviter reward</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.referral?.inviterAmount ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, referral: { ...c.referral, inviterAmount: Number(e.target.value) } }))} /></label>
            <label className="form-control"><span className="label-text text-xs">Referral invitee reward</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.referral?.inviteeAmount ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, referral: { ...c.referral, inviteeAmount: Number(e.target.value) } }))} /></label>
            <label className="form-control"><span className="label-text text-xs">Referral minimum account age (days)</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.referral?.minAccountAgeDays ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, referral: { ...c.referral, minAccountAgeDays: Number(e.target.value) } }))} /></label>
            <label className="form-control"><span className="label-text text-xs">Referral verified messages</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.referral?.minMessages ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, referral: { ...c.referral, minMessages: Number(e.target.value) } }))} /></label>
            <label className="form-control"><span className="label-text text-xs">Daily earning cap per user</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.policies?.maxRewardPerDay ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, policies: { ...c.policies, maxRewardPerDay: Number(e.target.value) } }))} /></label>
            <label className="form-control"><span className="label-text text-xs">Lifetime reward cap per user</span><input className="input input-bordered input-sm rounded-xl" type="number" min="0" value={coinConfig.policies?.maxRewardPerUser ?? 0} onChange={(e) => setCoinConfig((c: any) => ({ ...c, policies: { ...c.policies, maxRewardPerUser: Number(e.target.value) } }))} /></label>
          </div>
          <p className="text-[11px] text-base-content/60">Coin expiry and transfers remain disabled by the wallet policy; the current ledger cannot safely expire or transfer coin lots.</p>
        </>}
      </section>

      <section className="admin-surface p-4 sm:p-5 space-y-4">
        <div><h2 className="font-bold text-base">Promotional coin campaigns</h2><p className="text-xs text-base-content/60">Campaign claims enforce start/end time, account age, one claim per user, and optional maximum claims.</p></div>
        <form onSubmit={createCoinCampaign} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {([ ["slug", "Slug"], ["title", "Title"], ["description", "Description"], ["rewardAmount", "Reward Coins"], ["startsAt", "Starts at"], ["endsAt", "Ends at"], ["maxClaims", "Max claims (0 = unlimited)"], ["minAccountAgeDays", "Min account age (days)"] ] as const).map(([key, label]) => <label key={key} className="form-control"><span className="label-text text-xs">{label}</span><input required={key !== "maxClaims" && key !== "minAccountAgeDays"} type={key === "startsAt" || key === "endsAt" ? "datetime-local" : ["rewardAmount", "maxClaims", "minAccountAgeDays"].includes(key) ? "number" : "text"} min={["rewardAmount", "maxClaims", "minAccountAgeDays"].includes(key) ? 0 : undefined} value={coinCampaignForm[key]} onChange={(e) => setCoinCampaignForm((f) => ({ ...f, [key]: e.target.value }))} className="input input-bordered input-sm rounded-xl" /></label>)}
          <div className="flex items-end"><button type="submit" disabled={submitting} className="btn btn-sm btn-primary rounded-xl">Create campaign</button></div>
        </form>
        <div className="divide-y divide-base-300/70">{coinCampaigns.map((campaign) => <div key={campaign._id} className="flex items-center justify-between gap-3 py-2"><div><p className="text-sm font-semibold">{campaign.title} · {campaign.rewardAmount} Coins</p><p className="text-xs text-base-content/60">{new Date(campaign.startsAt).toLocaleString()} – {new Date(campaign.endsAt).toLocaleString()} · {campaign.claimedCount}/{campaign.maxClaims || "∞"} claims</p></div><button type="button" disabled={submitting} onClick={async () => { try { await adminApi.setCoinCampaignStatus(campaign._id, !campaign.enabled); await loadCoinEconomy(); } catch (err) { toast.error(getErrorMessage(err)); } }} className="btn btn-xs btn-outline rounded-lg">{campaign.enabled ? "Disable" : "Enable"}</button></div>)}{coinCampaigns.length === 0 && <p className="py-3 text-xs text-base-content/60">No coin campaigns created.</p>}</div>
      </section>

      <section className="admin-surface p-4 sm:p-5 space-y-3">
        <div><h2 className="font-bold text-base">Admin group reward</h2><p className="text-xs text-base-content/60">Distribute an audited reward to up to 500 active users or selected user IDs. Per-user earning caps still apply.</p></div>
        <form onSubmit={grantCoinGroup} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <label className="form-control"><span className="label-text text-xs">Recipients</span><select value={coinGroupGrant.target} onChange={(e) => setCoinGroupGrant((c) => ({ ...c, target: e.target.value as "active_users" | "user_ids" }))} className="select select-bordered select-sm rounded-xl"><option value="active_users">Active users (first 500)</option><option value="user_ids">User IDs</option></select></label>
          {coinGroupGrant.target === "user_ids" && <label className="form-control"><span className="label-text text-xs">User IDs (comma or space separated)</span><input value={coinGroupGrant.userIds} onChange={(e) => setCoinGroupGrant((c) => ({ ...c, userIds: e.target.value }))} className="input input-bordered input-sm rounded-xl font-mono" required /></label>}
          <label className="form-control"><span className="label-text text-xs">Coins per user</span><input type="number" min="1" value={coinGroupGrant.amount} onChange={(e) => setCoinGroupGrant((c) => ({ ...c, amount: e.target.value }))} className="input input-bordered input-sm rounded-xl" required /></label>
          <label className="form-control"><span className="label-text text-xs">Audit reason</span><input value={coinGroupGrant.reason} onChange={(e) => setCoinGroupGrant((c) => ({ ...c, reason: e.target.value }))} className="input input-bordered input-sm rounded-xl" required minLength={5} /></label>
          <div><button type="submit" disabled={submitting} className="btn btn-sm btn-primary rounded-xl">Grant coins</button></div>
        </form>
      </section>

      <section className="admin-surface p-4 sm:p-5 space-y-3">
        <div><h2 className="font-bold text-base">User wallet lookup</h2><p className="text-xs text-base-content/60">Review a user’s current balance and latest coin transactions.</p></div>
        <form onSubmit={lookupCoinWallet} className="flex flex-col sm:flex-row gap-2"><input value={walletLookupId} onChange={(e) => setWalletLookupId(e.target.value)} placeholder="User MongoDB ID" className="input input-bordered input-sm rounded-xl sm:max-w-md font-mono" required /><button className="btn btn-sm btn-outline rounded-xl">Load wallet</button></form>
        {walletLookup && <div className="rounded-xl border border-base-300 p-3 space-y-2"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold text-sm">{walletLookup.user.fullName || walletLookup.user.username} · {walletLookup.wallet.balance.toLocaleString()} Coins</p><p className="text-xs text-base-content/60">Earned {walletLookup.wallet.totalCredits?.toLocaleString() ?? 0} · Spent {walletLookup.wallet.totalSpent?.toLocaleString() ?? 0}</p></div><div className="divide-y divide-base-300/70">{walletLookup.transactions.items.map((tx: any) => <div key={tx._id} className="flex justify-between gap-2 py-1.5 text-xs"><span>{tx.type.replace(/_/g, " ")} · {new Date(tx.createdAt).toLocaleString()} · {tx.status}</span><span className="font-semibold">{tx.direction === "credit" ? "+" : "−"}{tx.amount}</span></div>)}</div></div>}
      </section>

      <section className="admin-surface p-4 sm:p-5 space-y-3">
        <div><h2 className="font-bold text-base">Reward activity monitor</h2><p className="text-xs text-base-content/60">Recent claims and referral patterns that may need review.</p></div>
        {!coinRewardMonitor ? <AdminLoadingSkeleton cards={1} rows={2} /> : <>
          <p className="text-xs">Suspicious referral clusters: <strong>{coinRewardMonitor.suspicious.length}</strong></p>
          <div className="divide-y divide-base-300/70">{coinRewardMonitor.recentClaims.slice(0, 8).map((claim) => <div key={claim._id} className="flex justify-between gap-2 py-1.5 text-xs"><span>{claim.userId?.username || claim.userId?._id || "User"} · {claim.category} · {claim.status}</span><span className="font-semibold">{claim.amount} Coins</span></div>)}{coinRewardMonitor.recentClaims.length === 0 && <p className="py-2 text-xs text-base-content/60">No reward claims recorded.</p>}</div>
        </>}
      </section>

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
        title="Adjust User Wallet Coins"
        subtitle="Credits and debits are recorded in the wallet ledger with a required audit reason."
      >
        <form onSubmit={handleCreditCoins} noValidate className="space-y-3 text-sm">
          <div className="rounded-xl border border-base-300/80 bg-base-200/40 px-3 py-2 flex items-center gap-2 text-xs text-base-content/75">
            <ShieldCheck className="size-4 text-success shrink-0" />
            <span>Permission checked server-side; adjustment is audited and recorded as a wallet transaction.</span>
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

          <AdminFormField label="Adjustment" required>
            <select value={creditForm.direction} onChange={(e) => setCreditForm((f) => ({ ...f, direction: e.target.value as "credit" | "debit" }))} className="select select-bordered select-sm w-full rounded-xl">
              <option value="credit">Credit Coins</option>
              <option value="debit">Debit Coins</option>
            </select>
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

          <AdminFormField label="Audit Reason" required error={creditErrors.reason}>
            <input
              type="text"
              value={creditForm.reason}
              onChange={(e) => setCreditForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Promotional grant / correction..."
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
              {submitting ? "Saving..." : "Apply Adjustment"}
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
