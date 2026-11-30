import React, { useEffect, useState } from "react";
import { Upload, Sparkles, Eye, AlertCircle, Image as ImageIcon } from "lucide-react";
import { AdminModal } from "../AdminModal";
import { AdminFormField } from "../AdminFormField";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { BadgeVisual } from "./BadgeVisual";
import {
  BADGE_CATEGORIES,
  BADGE_ICON_CHOICES,
  BADGE_RARITIES,
  CRITERIA_TYPE_OPTIONS,
  RARITY_PILL_STYLES,
  slugifyBadgeName,
} from "./badgeConstants";
import { adminApi } from "../../services/adminApi";
import { getErrorMessage } from "../../utils/formatters";
import { customToast as toast } from "../../../components/toast";

interface BadgeFormModalProps {
  open: boolean;
  editingBadge?: any | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

const DEFAULT_FORM = {
  name: "",
  slug: "",
  description: "",
  category: "admin_awarded",
  rarity: "rare",
  icon: "Award",
  imageUrl: "",
  imagePublicId: null as string | null,
  color: "#f97316",
  status: "active",
  visibility: "public",
  autoAwardEnabled: true,
  allowManualAward: true,
  isTemporary: false,
  durationDays: "30",
  order: "50",
  criteriaType: "manual",
  criteriaThreshold: "1",
  criteriaDescription: "",
  rewardCoins: "0",
  rewardTitle: "",
  reason: "",
};

export const BadgeFormModal: React.FC<BadgeFormModalProps> = ({
  open,
  editingBadge,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(editingBadge);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingBadge) {
      const cType =
        editingBadge.criteria?.type === "admin_grant"
          ? "manual"
          : editingBadge.criteria?.type || "manual";
      setForm({
        name: editingBadge.name || "",
        slug: editingBadge.slug || "",
        description: editingBadge.description || "",
        category: editingBadge.category || "admin_awarded",
        rarity: editingBadge.rarity || "rare",
        icon: editingBadge.icon || "Award",
        imageUrl: editingBadge.imageUrl || "",
        imagePublicId: editingBadge.imagePublicId || null,
        color: editingBadge.color || "#f97316",
        status: editingBadge.status || (editingBadge.isActive === false ? "disabled" : "active"),
        visibility: editingBadge.visibility || (editingBadge.isSecret ? "secret" : "public"),
        autoAwardEnabled:
          cType === "manual" ? false : editingBadge.autoAwardEnabled !== false,
        allowManualAward: editingBadge.allowManualAward !== false,
        isTemporary: Boolean(editingBadge.isTemporary),
        durationDays: String(editingBadge.durationDays || 30),
        order: String(editingBadge.order ?? 0),
        criteriaType: cType,
        criteriaThreshold: String(editingBadge.criteria?.threshold ?? 1),
        criteriaDescription: editingBadge.criteria?.description || "",
        rewardCoins: String(editingBadge.rewards?.coins ?? 0),
        rewardTitle: editingBadge.rewards?.title || "",
        reason: "",
      });
      setSlugTouched(true);
    } else {
      setForm(DEFAULT_FORM);
      setSlugTouched(false);
    }
    setErrors({});
  }, [open, editingBadge]);

  const selectedRule = CRITERIA_TYPE_OPTIONS.find(
    (c) => c.value === form.criteriaType,
  );

  const validate = () => {
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2 || form.name.trim().length > 100) {
      next.name = "Name must be 2–100 characters.";
    }
    if (!isEdit && !/^[a-z0-9][a-z0-9_-]{1,62}[a-z0-9]$/.test(form.slug.trim())) {
      next.slug =
        "Slug must be 3–64 characters using lowercase letters, numbers, underscores, or hyphens.";
    }
    if (form.description.trim().length < 5 || form.description.trim().length > 500) {
      next.description = "Description must be 5–500 characters.";
    }
    const thresholdNum = Number(form.criteriaThreshold);
    if (!Number.isInteger(thresholdNum) || thresholdNum < 1) {
      next.criteriaThreshold = "Threshold must be an integer >= 1.";
    }
    const coinsNum = Number(form.rewardCoins);
    if (!Number.isInteger(coinsNum) || coinsNum < 0) {
      next.rewardCoins = "Bonus coins must be 0 or greater.";
    }
    if (form.isTemporary) {
      const days = Number(form.durationDays);
      if (!Number.isInteger(days) || days < 1) {
        next.durationDays = "Temporary duration must be at least 1 day.";
      }
    }
    if (form.color && !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(form.color.trim())) {
      next.color = "Color must be a valid hex code (e.g. #f97316).";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleArtworkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminApi.uploadBadgeArtwork(file);
      setForm((f) => ({
        ...f,
        imageUrl: res.url,
        imagePublicId: res.publicId || null,
      }));
      toast.success("Badge artwork uploaded");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to upload artwork."));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const commonPayload: Record<string, unknown> = {
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category,
        rarity: form.rarity,
        icon: form.icon.trim() || "Award",
        imageUrl: form.imageUrl.trim(),
        imagePublicId: form.imagePublicId,
        color: form.color.trim(),
        visibility: form.visibility,
        isSecret: form.visibility === "secret",
        autoAwardEnabled:
          form.criteriaType === "manual" ? false : form.autoAwardEnabled,
        allowManualAward: form.allowManualAward,
        isTemporary: form.isTemporary,
        durationDays: form.isTemporary ? Number(form.durationDays) : null,
        order: Number(form.order) || 0,
        criteria: {
          type: form.criteriaType,
          threshold: Number(form.criteriaThreshold) || 1,
          description: form.criteriaDescription.trim(),
        },
        rewards: {
          coins: Number(form.rewardCoins) || 0,
          title: form.rewardTitle.trim(),
        },
      };

      if (isEdit) {
        if (form.reason.trim()) {
          commonPayload.reason = form.reason.trim();
        }
        await adminApi.updateBadge(editingBadge._id, commonPayload);
        toast.success(`Badge "${form.name.trim()}" updated`);
      } else {
        await adminApi.createBadge({
          ...commonPayload,
          slug: form.slug.trim().toLowerCase(),
          status: form.status,
        });
        toast.success(`Badge "${form.name.trim()}" created`);
      }

      await onSaved();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save badge."));
    } finally {
      setSubmitting(false);
    }
  };

  const previewBadge = {
    name: form.name || "Badge Preview",
    slug: form.slug || "preview_badge",
    description: form.description || "Preview how this badge appears to recipients.",
    rarity: form.rarity,
    category: form.category,
    icon: form.icon,
    imageUrl: form.imageUrl,
    color: form.color,
    status: form.status,
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit Badge — ${editingBadge?.name}` : "Create Enterprise Badge"}
      subtitle={
        isEdit
          ? "Updating configuration preserves all existing user award records."
          : "Configure identity, artwork, eligibility automation, and governance controls."
      }
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="btn btn-ghost btn-sm rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="badge-governance-form"
            disabled={submitting || uploading}
            className="btn btn-primary btn-sm rounded-xl"
          >
            {submitting && <span className="loading loading-spinner loading-xs" />}
            {isEdit ? "Save Changes" : "Create Badge"}
          </button>
        </>
      }
    >
      <form id="badge-governance-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Live Preview Banner */}
        <div className="admin-surface-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="size-16 rounded-xl bg-base-100 border border-base-300/80 flex items-center justify-center shrink-0">
              <BadgeVisual badge={previewBadge} size="md" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                  <Eye className="size-3" /> Live Preview
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                    RARITY_PILL_STYLES[form.rarity] || RARITY_PILL_STYLES.common
                  }`}
                >
                  {form.rarity}
                </span>
                <AdminStatusBadge status={isEdit ? editingBadge.status : form.status} />
              </div>
              <p className="text-sm font-bold text-base-content truncate mt-1">
                {previewBadge.name}
              </p>
              <p className="text-xs text-base-content/65 line-clamp-1">
                {previewBadge.description}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0 text-[11px] font-mono text-base-content/55">
            {form.slug || "slug_preview"}
          </div>
        </div>

        {/* Section 1: Core Identity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <AdminFormField label="Badge Name" required error={errors.name}>
            <input
              type="text"
              value={form.name}
              onChange={(e) => {
                const nextName = e.target.value;
                setForm((f) => ({
                  ...f,
                  name: nextName,
                  slug:
                    !isEdit && !slugTouched
                      ? slugifyBadgeName(nextName)
                      : f.slug,
                }));
              }}
              placeholder="e.g. Community Guardian"
              className="input input-bordered input-sm w-full rounded-xl bg-base-100"
            />
          </AdminFormField>

          <AdminFormField
            label="Unique Slug"
            required
            error={errors.slug}
            hint={isEdit ? "Slug is immutable to protect award links." : "Lowercase, digits, _ or -"}
          >
            <input
              type="text"
              value={form.slug}
              disabled={isEdit}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((f) => ({ ...f, slug: e.target.value.toLowerCase() }));
              }}
              placeholder="community_guardian"
              className="input input-bordered input-sm w-full rounded-xl font-mono bg-base-100 disabled:opacity-60"
            />
          </AdminFormField>

          <AdminFormField label="Category" required>
            <select
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              className="select select-bordered select-sm w-full rounded-xl bg-base-100"
            >
              {BADGE_CATEGORIES.filter((c) => c.value !== "all").map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </AdminFormField>

          <AdminFormField label="Rarity Tier" required>
            <select
              value={form.rarity}
              onChange={(e) => setForm((f) => ({ ...f, rarity: e.target.value }))}
              className="select select-bordered select-sm w-full rounded-xl bg-base-100"
            >
              {BADGE_RARITIES.filter((r) => r.value !== "all").map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </AdminFormField>
        </div>

        <AdminFormField label="Description" required error={errors.description}>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Describe what this badge recognizes..."
            className="textarea textarea-bordered w-full rounded-xl text-sm bg-base-100"
          />
        </AdminFormField>

        {/* Section 2: Artwork & Visuals */}
        <div className="admin-surface-subtle p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/75 flex items-center gap-1.5">
              <ImageIcon className="size-3.5 text-primary" /> Artwork & Iconography
            </h4>
            <label className="btn btn-xs btn-outline rounded-lg cursor-pointer">
              {uploading ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <Upload className="size-3" />
              )}
              {uploading ? "Uploading..." : "Upload Image"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={handleArtworkUpload}
                disabled={uploading}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <AdminFormField label="Built-in Icon">
              <select
                value={form.icon}
                onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
                className="select select-bordered select-sm w-full rounded-xl bg-base-100"
              >
                {BADGE_ICON_CHOICES.map((icon) => (
                  <option key={icon} value={icon}>
                    {icon}
                  </option>
                ))}
              </select>
            </AdminFormField>

            <AdminFormField label="Custom Artwork URL" hint="Optional override URL">
              <input
                type="text"
                value={form.imageUrl}
                onChange={(e) =>
                  setForm((f) => ({ ...f, imageUrl: e.target.value, imagePublicId: null }))
                }
                placeholder="https://... or upload"
                className="input input-bordered input-sm w-full rounded-xl bg-base-100 text-xs"
              />
            </AdminFormField>

            <AdminFormField label="Accent Color" error={errors.color}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.color || "#f97316"}
                  onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                  className="size-8 rounded-lg border border-base-300 bg-transparent cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  value={form.color}
                  onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                  placeholder="#f97316"
                  className="input input-bordered input-sm w-full rounded-xl font-mono text-xs bg-base-100"
                />
              </div>
            </AdminFormField>
          </div>
        </div>

        {/* Section 3: Eligibility & Automation */}
        <div className="admin-surface-subtle p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/75 flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-primary" /> Eligibility & Achievement Rule
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <AdminFormField label="Criteria Rule" required>
              <select
                value={form.criteriaType}
                onChange={(e) => {
                  const nextType = e.target.value;
                  setForm((f) => ({
                    ...f,
                    criteriaType: nextType,
                    autoAwardEnabled:
                      nextType === "manual" ? false : f.autoAwardEnabled,
                  }));
                }}
                className="select select-bordered select-sm w-full rounded-xl bg-base-100"
              >
                {CRITERIA_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </AdminFormField>

            <AdminFormField
              label="Target Threshold"
              required
              error={errors.criteriaThreshold}
            >
              <input
                type="number"
                min={1}
                value={form.criteriaThreshold}
                onChange={(e) =>
                  setForm((f) => ({ ...f, criteriaThreshold: e.target.value }))
                }
                className="input input-bordered input-sm w-full rounded-xl bg-base-100 tabular-nums"
              />
            </AdminFormField>

            <AdminFormField label="Display Order">
              <input
                type="number"
                min={0}
                value={form.order}
                onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))}
                className="input input-bordered input-sm w-full rounded-xl bg-base-100 tabular-nums"
              />
            </AdminFormField>
          </div>

          {selectedRule && (
            <div className="flex items-start gap-2 text-xs text-base-content/70 bg-base-100/70 border border-base-300/70 rounded-xl px-3 py-2">
              <AlertCircle className="size-3.5 text-primary shrink-0 mt-0.5" />
              <span>
                <strong>{selectedRule.label}:</strong> {selectedRule.note}.{" "}
                {selectedRule.automated
                  ? "Connected to real-time backend achievement evaluation."
                  : "Not auto-triggered; manual award or future scheduler required."}
              </span>
            </div>
          )}

          <AdminFormField label="Custom Unlock Requirement Text">
            <input
              type="text"
              value={form.criteriaDescription}
              onChange={(e) =>
                setForm((f) => ({ ...f, criteriaDescription: e.target.value }))
              }
              placeholder="Optional human-readable unlock instructions..."
              className="input input-bordered input-sm w-full rounded-xl bg-base-100"
            />
          </AdminFormField>
        </div>

        {/* Section 4: Governance, Visibility & Rewards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {!isEdit && (
            <AdminFormField label="Initial Status">
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="select select-bordered select-sm w-full rounded-xl bg-base-100"
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="disabled">Disabled</option>
              </select>
            </AdminFormField>
          )}

          <AdminFormField label="Catalog Visibility">
            <select
              value={form.visibility}
              onChange={(e) => setForm((f) => ({ ...f, visibility: e.target.value }))}
              className="select select-bordered select-sm w-full rounded-xl bg-base-100"
            >
              <option value="public">Public</option>
              <option value="secret">Secret (Reveal on Unlock)</option>
              <option value="hidden">Hidden from Catalog</option>
            </select>
          </AdminFormField>

          <AdminFormField label="Bonus Coins Reward" error={errors.rewardCoins}>
            <input
              type="number"
              min={0}
              value={form.rewardCoins}
              onChange={(e) => setForm((f) => ({ ...f, rewardCoins: e.target.value }))}
              className="input input-bordered input-sm w-full rounded-xl bg-base-100 tabular-nums"
            />
          </AdminFormField>

          <AdminFormField label="Unlock Title">
            <input
              type="text"
              value={form.rewardTitle}
              onChange={(e) => setForm((f) => ({ ...f, rewardTitle: e.target.value }))}
              placeholder="e.g. Guardian"
              className="input input-bordered input-sm w-full rounded-xl bg-base-100"
            />
          </AdminFormField>
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="admin-surface-subtle p-3 flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <p className="text-xs font-semibold">Auto-Awarding</p>
              <p className="text-[11px] text-base-content/55">
                {form.criteriaType === "manual" ? "Disabled for manual rule" : "Evaluate automatically"}
              </p>
            </div>
            <input
              type="checkbox"
              className="toggle toggle-primary toggle-sm"
              disabled={form.criteriaType === "manual"}
              checked={form.criteriaType !== "manual" && form.autoAwardEnabled}
              onChange={(e) =>
                setForm((f) => ({ ...f, autoAwardEnabled: e.target.checked }))
              }
            />
          </label>

          <label className="admin-surface-subtle p-3 flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <p className="text-xs font-semibold">Allow Manual Award</p>
              <p className="text-[11px] text-base-content/55">Admins can grant directly</p>
            </div>
            <input
              type="checkbox"
              className="toggle toggle-primary toggle-sm"
              checked={form.allowManualAward}
              onChange={(e) =>
                setForm((f) => ({ ...f, allowManualAward: e.target.checked }))
              }
            />
          </label>

          <label className="admin-surface-subtle p-3 flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <p className="text-xs font-semibold">Temporary Badge</p>
              <p className="text-[11px] text-base-content/55">Expires after duration</p>
            </div>
            <input
              type="checkbox"
              className="toggle toggle-primary toggle-sm"
              checked={form.isTemporary}
              onChange={(e) =>
                setForm((f) => ({ ...f, isTemporary: e.target.checked }))
              }
            />
          </label>
        </div>

        {form.isTemporary && (
          <AdminFormField label="Duration (Days)" required error={errors.durationDays}>
            <input
              type="number"
              min={1}
              max={3650}
              value={form.durationDays}
              onChange={(e) => setForm((f) => ({ ...f, durationDays: e.target.value }))}
              className="input input-bordered input-sm w-40 rounded-xl bg-base-100 tabular-nums"
            />
          </AdminFormField>
        )}

        {isEdit && (
          <AdminFormField label="Audit Note (Optional)">
            <input
              type="text"
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Reason for modifying this badge configuration..."
              className="input input-bordered input-sm w-full rounded-xl bg-base-100"
            />
          </AdminFormField>
        )}
      </form>
    </AdminModal>
  );
};
