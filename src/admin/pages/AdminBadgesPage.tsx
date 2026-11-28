import React, { useCallback, useEffect, useState } from "react";
import { Award, Plus, Gift as GiftIcon, RotateCcw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminFormField } from "../components/AdminFormField";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminModal } from "../components/AdminModal";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminBadgesPage: React.FC = () => {
  const [badges, setBadges] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [awardMode, setAwardMode] = useState<"award" | "revoke" | null>(null);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    description: "",
    category: "admin_awarded",
    rarity: "rare",
    icon: "award",
  });
  const [targetUserId, setTargetUserId] = useState("");
  const [targetBadgeSlug, setTargetBadgeSlug] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cat, audit] = await Promise.all([
        adminApi.getBadgesCatalog(),
        adminApi.getBadgeAuditLogs().catch(() => ({ logs: [] })),
      ]);
      setBadges(cat.badges || []);
      setLogs(audit.logs || []);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load badges catalog."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminApi.createBadge(form);
      toast.success("Badge created");
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAwardOrRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!awardMode) return;
    setSubmitting(true);
    try {
      const payload = {
        userId: targetUserId.trim(),
        badgeSlug: targetBadgeSlug.trim(),
        reason: reason.trim() || undefined,
      };
      if (awardMode === "award") {
        await adminApi.awardBadge(payload);
        toast.success("Badge awarded to user");
      } else {
        await adminApi.revokeBadge(payload);
        toast.success("Badge revoked from user");
      }
      setAwardMode(null);
      setTargetUserId("");
      setReason("");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && badges.length === 0) return <AdminLoadingSkeleton cards={3} rows={6} />;
  if (error && badges.length === 0) return <AdminErrorState message={error} onRetry={loadData} />;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Badges & Achievements"
        description="Reuses existing `/badges/admin/*` APIs with unified AdminAuditLog recording."
        badge={
          <span className="badge badge-sm badge-ghost tabular-nums">
            {badges.length} badges
          </span>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => setAwardMode("award")}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <GiftIcon className="size-3.5" />
              Award Badge
            </button>
            <button
              type="button"
              onClick={() => setAwardMode("revoke")}
              className="btn btn-sm btn-outline btn-warning rounded-xl"
            >
              <RotateCcw className="size-3.5" />
              Revoke Badge
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="btn btn-sm btn-primary rounded-xl"
            >
              <Plus className="size-3.5" />
              Create Badge
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {badges.map((b) => (
          <div
            key={b._id}
            className="admin-surface p-4 flex items-start gap-3 hover:border-primary/40 transition-colors"
          >
            <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
              <Award className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-sm truncate">{b.name}</p>
                <span className="badge badge-xs badge-ghost capitalize font-medium">{b.rarity}</span>
              </div>
              <p className="text-[11px] font-mono text-base-content/55 truncate">{b.slug}</p>
              <p className="text-xs text-base-content/75 mt-1 line-clamp-2">
                {b.description || "—"}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="admin-surface p-5 space-y-3">
        <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
          Badge Module Audit Logs
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-base-content/55 py-4">No badge audit history found.</p>
        ) : (
          <div className="divide-y divide-base-300/60 text-xs">
            {logs.map((l) => (
              <div key={l._id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-semibold uppercase">{l.action}</span> —{" "}
                  <span>{l.badgeId?.name || "Badge"}</span> →{" "}
                  <span>{l.userId?.fullName || l.userId?.username || "User"}</span>
                  {l.reason && <p className="text-base-content/60">{l.reason}</p>}
                </div>
                <span className="text-[11px] text-base-content/55 shrink-0 tabular-nums">
                  {formatDateTime(l.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Platform Badge"
      >
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <AdminFormField label="Name" required>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="input input-bordered input-sm w-full rounded-xl"
              />
            </AdminFormField>
            <AdminFormField label="Slug" required>
              <input
                type="text"
                required
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                className="input input-bordered input-sm w-full rounded-xl font-mono"
              />
            </AdminFormField>
            <AdminFormField label="Category">
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="admin_awarded">admin_awarded</option>
                <option value="official">official</option>
                <option value="special_event">special_event</option>
                <option value="community">community</option>
              </select>
            </AdminFormField>
            <AdminFormField label="Rarity">
              <select
                value={form.rarity}
                onChange={(e) => setForm((f) => ({ ...f, rarity: e.target.value }))}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="common">common</option>
                <option value="uncommon">uncommon</option>
                <option value="rare">rare</option>
                <option value="epic">epic</option>
                <option value="legendary">legendary</option>
                <option value="mythic">mythic</option>
              </select>
            </AdminFormField>
          </div>
          <AdminFormField label="Description" required>
            <textarea
              rows={2}
              required
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="textarea textarea-bordered w-full rounded-xl text-sm"
            />
          </AdminFormField>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn btn-primary btn-sm rounded-xl">
              Create
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal
        open={Boolean(awardMode)}
        onClose={() => setAwardMode(null)}
        title={awardMode === "award" ? "Award Badge to User" : "Revoke Badge from User"}
      >
        <form onSubmit={handleAwardOrRevoke} className="space-y-3 text-sm">
          <AdminFormField label="User ID" required>
            <input
              type="text"
              required
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              placeholder="MongoDB ObjectId..."
              className="input input-bordered input-sm w-full rounded-xl font-mono"
            />
          </AdminFormField>
          <AdminFormField label="Badge Slug" required>
            <input
              type="text"
              required
              value={targetBadgeSlug}
              onChange={(e) => setTargetBadgeSlug(e.target.value)}
              placeholder="e.g. verified-creator"
              className="input input-bordered input-sm w-full rounded-xl font-mono"
            />
          </AdminFormField>
          <AdminFormField label="Audit Reason">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input input-bordered input-sm w-full rounded-xl"
            />
          </AdminFormField>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAwardMode(null)}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`btn btn-sm rounded-xl ${
                awardMode === "revoke" ? "btn-warning" : "btn-primary"
              }`}
            >
              {awardMode === "award" ? "Award" : "Revoke"}
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
