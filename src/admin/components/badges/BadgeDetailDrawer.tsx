import React, { useCallback, useEffect, useState } from "react";
import {
  Archive,
  Coins,
  Gift,
  Info,
  Pencil,
  Power,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { AdminEmptyState } from "../AdminEmptyState";
import { AdminConfirmDialog } from "../AdminConfirmDialog";
import { BadgeVisual } from "./BadgeVisual";
import {
  CRITERIA_TYPE_OPTIONS,
  RARITY_PILL_STYLES,
  formatActionLabel,
} from "./badgeConstants";
import { adminApi } from "../../services/adminApi";
import { formatDateTime, getErrorMessage } from "../../utils/formatters";
import { customToast as toast } from "../../../components/toast";

interface BadgeDetailDrawerProps {
  badgeId: string | null;
  isSuperAdmin: boolean;
  onClose: () => void;
  onEdit: (badge: any) => void;
  onAward: (badge: any) => void;
  onRequestDelete: (badge: any) => void;
  onChanged: () => Promise<void> | void;
}

type DetailTab =
  | "overview"
  | "configuration"
  | "eligibility"
  | "awarded"
  | "revoked"
  | "activity"
  | "audit";

export const BadgeDetailDrawer: React.FC<BadgeDetailDrawerProps> = ({
  badgeId,
  isSuperAdmin,
  onClose,
  onEdit,
  onAward,
  onRequestDelete,
  onChanged,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [detail, setDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  const [statusDialog, setStatusDialog] = useState<{
    status: "active" | "disabled" | "archived" | "draft";
    title: string;
    description: string;
    variant: "primary" | "warning" | "error";
  } | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<any | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<any | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [eligForm, setEligForm] = useState({
    type: "manual",
    threshold: "1",
    description: "",
    autoAwardEnabled: true,
    allowManualAward: true,
    coins: "0",
    title: "",
    reason: "",
  });
  const [savingElig, setSavingElig] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!badgeId) return;
    setLoading(true);
    try {
      const data = await adminApi.getAdminBadgeDetail(badgeId);
      setDetail(data);
      const b = data.badge;
      setEligForm({
        type:
          b?.criteria?.type === "admin_grant"
            ? "manual"
            : b?.criteria?.type || "manual",
        threshold: String(b?.criteria?.threshold ?? 1),
        description: b?.criteria?.description || "",
        autoAwardEnabled: b?.autoAwardEnabled !== false,
        allowManualAward: b?.allowManualAward !== false,
        coins: String(b?.rewards?.coins ?? 0),
        title: b?.rewards?.title || "",
        reason: "",
      });
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load badge details."));
    } finally {
      setLoading(false);
    }
  }, [badgeId]);

  useEffect(() => {
    if (badgeId) {
      setActiveTab("overview");
      loadDetail();
    } else {
      setDetail(null);
    }
  }, [badgeId, loadDetail]);

  const badge = detail?.badge;
  const stats = detail?.stats || {};
  const recentRecipients = detail?.recentRecipients || [];
  const revokedAwards = detail?.revokedAwards || [];
  const auditLogs = detail?.auditLogs || [];

  const handleStatusConfirm = async (reason: string) => {
    if (!badge || !statusDialog) return;
    setActionBusy(true);
    try {
      await adminApi.updateBadgeStatus(badge._id, {
        status: statusDialog.status,
        reason,
      });
      toast.success(`Badge status changed to ${statusDialog.status}`);
      setStatusDialog(null);
      await loadDetail();
      await onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update badge status."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveEligibility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!badge) return;
    setSavingElig(true);
    try {
      await adminApi.updateBadgeEligibility(badge._id, {
        criteria: {
          type: eligForm.type,
          threshold: Number(eligForm.threshold) || 1,
          description: eligForm.description.trim(),
        },
        autoAwardEnabled:
          eligForm.type === "manual" ? false : eligForm.autoAwardEnabled,
        allowManualAward: eligForm.allowManualAward,
        rewards: {
          coins: Number(eligForm.coins) || 0,
          title: eligForm.title.trim(),
        },
        reason: eligForm.reason.trim() || "Eligibility rule updated",
      });
      toast.success("Eligibility rules updated");
      await loadDetail();
      await onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update eligibility rules."));
    } finally {
      setSavingElig(false);
    }
  };

  const handleRevokeConfirm = async (reason: string) => {
    if (!revokeTarget || !badge) return;
    setActionBusy(true);
    try {
      await adminApi.revokeBadge({
        userId: revokeTarget.userId?._id || revokeTarget.userId,
        badgeId: badge._id,
        badgeSlug: badge.slug,
        reason,
      });
      toast.success("Badge award revoked");
      setRevokeTarget(null);
      await loadDetail();
      await onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to revoke award."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRestoreConfirm = async (reason: string) => {
    if (!restoreTarget) return;
    setActionBusy(true);
    try {
      await adminApi.restoreBadgeAward(restoreTarget._id, { reason });
      toast.success("Revoked badge award restored");
      setRestoreTarget(null);
      await loadDetail();
      await onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to restore award."));
    } finally {
      setActionBusy(false);
    }
  };

  const tabs: { id: DetailTab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "configuration", label: "Configuration" },
    { id: "eligibility", label: "Eligibility Rules" },
    { id: "awarded", label: "Awarded Users", count: stats.activeAwardsCount },
    { id: "revoked", label: "Revoked Awards", count: stats.revokedAwardsCount },
    { id: "activity", label: "Activity History" },
    { id: "audit", label: "Audit Logs", count: auditLogs.length },
  ];

  const activityFeed = [...recentRecipients, ...revokedAwards]
    .flatMap((ub: any) =>
      ub.history && ub.history.length > 0
        ? ub.history.map((h: any) => ({
            ...h,
            user: ub.userId,
            userBadgeId: ub._id,
          }))
        : [
            {
              action: ub.isRevoked ? "revoked" : "awarded",
              source: ub.awardSource || "automatic",
              at: ub.isRevoked ? ub.revokedAt : ub.unlockedAt,
              reason: ub.isRevoked ? ub.revokedReason : ub.awardReason,
              user: ub.userId,
              userBadgeId: ub._id,
            },
          ],
    )
    .sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime());

  return (
    <>
      <AdminDetailsDrawer
        open={Boolean(badgeId)}
        onClose={onClose}
        title={badge ? badge.name : "Badge Details"}
        subtitle={
          badge
            ? `${badge.slug} • ${String(badge.category).replace(/_/g, " ")}`
            : "Loading badge details..."
        }
        maxWidthClass="max-w-full sm:max-w-xl lg:max-w-2xl"
        footer={
          badge && (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onEdit(badge)}
                  className="btn btn-xs sm:btn-sm btn-outline border-base-300 rounded-xl"
                >
                  <Pencil className="size-3.5" />
                  Edit
                </button>
                {badge.status !== "active" ? (
                  <button
                    type="button"
                    onClick={() =>
                      setStatusDialog({
                        status: "active",
                        title: `Activate "${badge.name}"`,
                        description:
                          "Activating makes this badge eligible for earning and manual awarding again.",
                        variant: "primary",
                      })
                    }
                    className="btn btn-xs sm:btn-sm btn-success btn-outline rounded-xl"
                  >
                    <Power className="size-3.5" />
                    {badge.status === "archived" ? "Restore" : "Enable"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setStatusDialog({
                        status: "disabled",
                        title: `Disable "${badge.name}"`,
                        description:
                          "Disabling pauses new awards without deleting any existing user achievements.",
                        variant: "warning",
                      })
                    }
                    className="btn btn-xs sm:btn-sm btn-warning btn-outline rounded-xl"
                  >
                    <Power className="size-3.5" />
                    Disable
                  </button>
                )}
                {badge.status !== "archived" && (
                  <button
                    type="button"
                    onClick={() =>
                      setStatusDialog({
                        status: "archived",
                        title: `Archive "${badge.name}"`,
                        description:
                          "Archiving retires this badge from active use while preserving all historical user awards.",
                        variant: "warning",
                      })
                    }
                    className="btn btn-xs sm:btn-sm btn-ghost border border-base-300 rounded-xl"
                  >
                    <Archive className="size-3.5" />
                    Archive
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {badge.status === "active" && badge.allowManualAward !== false && (
                  <button
                    type="button"
                    onClick={() => onAward(badge)}
                    className="btn btn-xs sm:btn-sm btn-primary rounded-xl"
                  >
                    <Gift className="size-3.5" />
                    Award User
                  </button>
                )}
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestDelete({
                        ...badge,
                        activeAwardCount: stats.activeAwardsCount ?? 0,
                        revokedAwardCount: stats.revokedAwardsCount ?? 0,
                        totalAwardCount: stats.totalAwardsCount ?? 0,
                      })
                    }
                    className="btn btn-xs sm:btn-sm btn-error btn-outline rounded-xl"
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </button>
                )}
              </div>
            </div>
          )
        }
      >
        {loading || !badge ? (
          <AdminLoadingSkeleton cards={2} rows={5} />
        ) : (
          <div className="space-y-4">
            {/* Badge Summary Card */}
            <div className="admin-surface-subtle p-4 flex items-start gap-3.5">
              <div className="size-16 rounded-xl bg-base-100 border border-base-300/80 flex items-center justify-center shrink-0">
                <BadgeVisual badge={badge} size="md" />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-base-content truncate">
                    {badge.name}
                  </h3>
                  <AdminStatusBadge status={badge.status} />
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                      RARITY_PILL_STYLES[badge.rarity] || RARITY_PILL_STYLES.common
                    }`}
                  >
                    {badge.rarity}
                  </span>
                </div>
                <p className="text-xs text-base-content/75 leading-relaxed">
                  {badge.description || "No description provided."}
                </p>
              </div>
            </div>

            {/* Clean Wrapping Tab Navigation (zero clipping / zero overflow) */}
            <div
              className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-base-300/75"
              role="tablist"
              aria-label="Badge governance sections"
            >
              {tabs.map((t) => {
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(t.id)}
                    className={`btn btn-xs rounded-xl gap-1.5 ${
                      isActive
                        ? "btn-primary"
                        : "btn-ghost bg-base-100 border border-base-300/80 text-base-content/75 hover:bg-base-200"
                    }`}
                  >
                    <span>{t.label}</span>
                    {t.count !== undefined && (
                      <span
                        className={`px-1.5 py-0 rounded-full text-[10px] tabular-nums ${
                          isActive
                            ? "bg-black/20 text-white"
                            : "bg-base-200 text-base-content/75"
                        }`}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* 1. OVERVIEW */}
            {activeTab === "overview" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="admin-surface-subtle p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
                      Active Recipients
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-1 text-success">
                      {stats.activeAwardsCount ?? 0}
                    </p>
                  </div>
                  <div className="admin-surface-subtle p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
                      Revoked Awards
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-1 text-error">
                      {stats.revokedAwardsCount ?? 0}
                    </p>
                  </div>
                  <div className="admin-surface-subtle p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
                      Manual / Auto
                    </p>
                    <p className="text-base font-bold tabular-nums mt-1.5">
                      {stats.manualAwardsCount ?? 0} / {stats.automaticAwardsCount ?? 0}
                    </p>
                  </div>
                  <div className="admin-surface-subtle p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
                      Users Tracking
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-1">
                      {stats.progressCount ?? 0}
                    </p>
                  </div>
                </div>

                {(badge.status === "disabled" ||
                  badge.status === "archived" ||
                  badge.statusReason) && (
                  <div className="rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-xs space-y-1">
                    <p className="font-bold flex items-center gap-1.5 text-base-content">
                      <ShieldAlert className="size-4 text-warning shrink-0" />
                      Status Governance Record ({badge.status.toUpperCase()})
                    </p>
                    {badge.statusReason && (
                      <p className="text-base-content/80">
                        <span className="text-base-content/60">Reason:</span>{" "}
                        {badge.statusReason}
                      </p>
                    )}
                    {badge.statusUpdatedBy && (
                      <p className="text-base-content/80">
                        <span className="text-base-content/60">Changed By:</span>{" "}
                        {badge.statusUpdatedBy.fullName || badge.statusUpdatedBy.email}
                      </p>
                    )}
                    {badge.statusUpdatedAt && (
                      <p className="text-base-content/80">
                        <span className="text-base-content/60">Changed At:</span>{" "}
                        {formatDateTime(badge.statusUpdatedAt)}
                      </p>
                    )}
                  </div>
                )}

                <div className="rounded-xl border border-base-300/75 bg-base-100 overflow-hidden text-xs">
                  <div className="px-4 py-2.5 bg-base-200/45 border-b border-base-300/60 font-bold text-base-content">
                    Lifecycle &amp; Attribution Metadata
                  </div>
                  <dl className="divide-y divide-base-300/50">
                    <div className="grid grid-cols-1 sm:grid-cols-2">
                      <div className="px-4 py-2.5 flex justify-between gap-2 border-b sm:border-b-0 sm:border-r border-base-300/50">
                        <dt className="text-base-content/55">Category</dt>
                        <dd className="font-semibold capitalize">
                          {String(badge.category).replace(/_/g, " ")}
                        </dd>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between gap-2">
                        <dt className="text-base-content/55">Visibility</dt>
                        <dd className="font-semibold capitalize">
                          {badge.visibility || "public"}
                        </dd>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2">
                      <div className="px-4 py-2.5 flex justify-between gap-2 border-b sm:border-b-0 sm:border-r border-base-300/50">
                        <dt className="text-base-content/55">Created</dt>
                        <dd className="font-semibold tabular-nums">
                          {formatDateTime(badge.createdAt)}
                        </dd>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between gap-2">
                        <dt className="text-base-content/55">Last Updated</dt>
                        <dd className="font-semibold tabular-nums">
                          {formatDateTime(badge.updatedAt)}
                        </dd>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2">
                      <div className="px-4 py-2.5 flex justify-between gap-2 border-b sm:border-b-0 sm:border-r border-base-300/50">
                        <dt className="text-base-content/55">Created By</dt>
                        <dd className="font-semibold truncate">
                          {badge.createdBy?.fullName ||
                            badge.createdBy?.email ||
                            "System Seed"}
                        </dd>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between gap-2">
                        <dt className="text-base-content/55">Updated By</dt>
                        <dd className="font-semibold truncate">
                          {badge.updatedBy?.fullName ||
                            badge.updatedBy?.email ||
                            "—"}
                        </dd>
                      </div>
                    </div>
                  </dl>
                </div>
              </div>
            )}

            {/* 2. CONFIGURATION */}
            {activeTab === "configuration" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="admin-surface-subtle p-3.5">
                  <p className="text-base-content/55">Automatic Awarding</p>
                  <p className="font-bold mt-1 text-sm">
                    {badge.autoAwardEnabled ? "Enabled" : "Disabled"}
                  </p>
                </div>
                <div className="admin-surface-subtle p-3.5">
                  <p className="text-base-content/55">Manual Awarding</p>
                  <p className="font-bold mt-1 text-sm">
                    {badge.allowManualAward !== false ? "Allowed" : "Restricted"}
                  </p>
                </div>
                <div className="admin-surface-subtle p-3.5">
                  <p className="text-base-content/55">Bonus Coin Reward</p>
                  <p className="font-bold mt-1 text-sm flex items-center gap-1.5 tabular-nums">
                    <Coins className="size-4 text-warning" />
                    {badge.rewards?.coins || 0} coins
                  </p>
                </div>
                <div className="admin-surface-subtle p-3.5">
                  <p className="text-base-content/55">Profile Title Reward</p>
                  <p className="font-bold mt-1 text-sm">
                    {badge.rewards?.title || "None"}
                  </p>
                </div>
                <div className="admin-surface-subtle p-3.5">
                  <p className="text-base-content/55">Expiration Policy</p>
                  <p className="font-bold mt-1 text-sm">
                    {badge.isTemporary
                      ? `Expires after ${badge.durationDays} day(s)`
                      : "Permanent"}
                  </p>
                </div>
                <div className="admin-surface-subtle p-3.5">
                  <p className="text-base-content/55">Display Order &amp; Icon</p>
                  <p className="font-bold mt-1 text-sm font-mono">
                    #{badge.order ?? 0} • {badge.icon}
                  </p>
                </div>
              </div>
            )}

            {/* 3. ELIGIBILITY RULES */}
            {activeTab === "eligibility" && (
              <form onSubmit={handleSaveEligibility} className="space-y-4">
                <div className="rounded-xl border border-base-300/80 bg-base-200/40 px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
                  <Info className="size-4 text-info shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold flex items-center gap-1.5">
                      <span>Backend Automation:</span>
                      {badge.automationEffective ? (
                        <span className="text-success">Live &amp; Automated</span>
                      ) : (
                        <span className="text-warning">
                          {badge.ruleInfo?.evaluationMode === "manual"
                            ? "Manual Only"
                            : !badge.ruleInfo?.backendSupported
                              ? "Not Auto-Triggered"
                              : badge.isRulePaused
                                ? "Rule Paused Globally"
                                : !badge.globalAutomationEnabled
                                  ? "Global Automation Paused"
                                  : badge.status !== "active"
                                    ? `Badge ${badge.status}`
                                    : "Auto-Award Disabled on Badge"}
                        </span>
                      )}
                    </p>
                    <p className="text-base-content/70">{badge.ruleInfo?.statusNote}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-semibold block mb-1">Criteria Rule</label>
                    <select
                      value={eligForm.type}
                      onChange={(e) =>
                        setEligForm((f) => ({ ...f, type: e.target.value }))
                      }
                      className="select select-bordered select-sm w-full rounded-xl bg-base-100"
                    >
                      {CRITERIA_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Threshold</label>
                    <input
                      type="number"
                      min={1}
                      value={eligForm.threshold}
                      onChange={(e) =>
                        setEligForm((f) => ({ ...f, threshold: e.target.value }))
                      }
                      className="input input-bordered input-sm w-full rounded-xl bg-base-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Bonus Coins</label>
                    <input
                      type="number"
                      min={0}
                      value={eligForm.coins}
                      onChange={(e) =>
                        setEligForm((f) => ({ ...f, coins: e.target.value }))
                      }
                      className="input input-bordered input-sm w-full rounded-xl bg-base-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="font-semibold block mb-1">Reward Title</label>
                    <input
                      type="text"
                      value={eligForm.title}
                      onChange={(e) =>
                        setEligForm((f) => ({ ...f, title: e.target.value }))
                      }
                      className="input input-bordered input-sm w-full rounded-xl bg-base-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="admin-surface-subtle p-3 flex items-center justify-between cursor-pointer">
                    <span className="font-semibold">Auto-Award Enabled</span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary toggle-sm"
                      disabled={eligForm.type === "manual"}
                      checked={eligForm.type !== "manual" && eligForm.autoAwardEnabled}
                      onChange={(e) =>
                        setEligForm((f) => ({
                          ...f,
                          autoAwardEnabled: e.target.checked,
                        }))
                      }
                    />
                  </label>
                  <label className="admin-surface-subtle p-3 flex items-center justify-between cursor-pointer">
                    <span className="font-semibold">Allow Manual Award</span>
                    <input
                      type="checkbox"
                      className="toggle toggle-primary toggle-sm"
                      checked={eligForm.allowManualAward}
                      onChange={(e) =>
                        setEligForm((f) => ({
                          ...f,
                          allowManualAward: e.target.checked,
                        }))
                      }
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingElig}
                    className="btn btn-primary btn-sm rounded-xl"
                  >
                    {savingElig && <span className="loading loading-spinner loading-xs" />}
                    <Sparkles className="size-3.5" />
                    Save Eligibility Rules
                  </button>
                </div>
              </form>
            )}

            {/* 4. AWARDED USERS */}
            {activeTab === "awarded" && (
              <div className="space-y-2.5">
                {recentRecipients.length === 0 ? (
                  <AdminEmptyState
                    title="No active recipients"
                    description="No users currently hold an active award for this badge."
                  />
                ) : (
                  <div className="divide-y divide-base-300/60 rounded-xl border border-base-300/75 bg-base-100">
                    {recentRecipients.map((ub: any) => (
                      <div
                        key={ub._id}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs font-semibold truncate">
                              {ub.userId?.fullName || "Unknown User"}
                            </p>
                            <AdminStatusBadge status={ub.awardSource || "automatic"} />
                          </div>
                          <p className="text-[11px] text-base-content/60 truncate">
                            @{ub.userId?.username || "—"} • Unlocked{" "}
                            {formatDateTime(ub.unlockedAt)}
                            {ub.awardedBy &&
                              ` • By ${ub.awardedBy.fullName || ub.awardedBy.email}`}
                          </p>
                          {ub.awardReason && (
                            <p className="text-[11px] text-base-content/75">
                              {ub.awardReason}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(ub)}
                          className="btn btn-xs btn-warning btn-outline rounded-lg shrink-0"
                        >
                          <UserX className="size-3" />
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 5. REVOKED AWARDS */}
            {activeTab === "revoked" && (
              <div className="space-y-2.5">
                {revokedAwards.length === 0 ? (
                  <AdminEmptyState
                    title="No revoked awards"
                    description="No revoked award records exist for this badge."
                  />
                ) : (
                  <div className="divide-y divide-base-300/60 rounded-xl border border-base-300/75 bg-base-100">
                    {revokedAwards.map((ub: any) => (
                      <div
                        key={ub._id}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs font-semibold truncate">
                              {ub.userId?.fullName || "Unknown User"}
                            </p>
                            <AdminStatusBadge status="revoked" />
                          </div>
                          <p className="text-[11px] text-base-content/60">
                            Revoked {formatDateTime(ub.revokedAt)}
                            {ub.revokedBy &&
                              ` by ${ub.revokedBy.fullName || ub.revokedBy.email}`}
                          </p>
                          {ub.revokedReason && (
                            <p className="text-[11px] text-error/85">
                              Reason: {ub.revokedReason}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setRestoreTarget(ub)}
                          disabled={badge.status !== "active"}
                          title={
                            badge.status !== "active"
                              ? "Activate badge first to restore awards"
                              : "Restore revoked award"
                          }
                          className="btn btn-xs btn-success btn-outline rounded-lg shrink-0"
                        >
                          <RotateCcw className="size-3" />
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 6. ACTIVITY HISTORY */}
            {activeTab === "activity" && (
              <div className="space-y-2.5">
                {activityFeed.length === 0 ? (
                  <AdminEmptyState
                    title="No activity recorded"
                    description="Award, revocation, and restoration events will appear here."
                  />
                ) : (
                  <div className="divide-y divide-base-300/60 rounded-xl border border-base-300/75 bg-base-100">
                    {activityFeed.map((ev: any, idx: number) => (
                      <div
                        key={`${ev.userBadgeId}-${idx}`}
                        className="p-3.5 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5 shrink-0">
                            {ev.action === "revoked" ? (
                              <UserX className="size-4 text-error" />
                            ) : ev.action === "restored" ? (
                              <RotateCcw className="size-4 text-success" />
                            ) : (
                              <UserCheck className="size-4 text-primary" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold capitalize">
                              {ev.action} • {ev.user?.fullName || "User"} (
                              {ev.source || "manual"})
                            </p>
                            {ev.reason && (
                              <p className="text-base-content/70 text-[11px] mt-0.5">
                                {ev.reason}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] text-base-content/55 shrink-0 tabular-nums">
                          {formatDateTime(ev.at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 7. AUDIT LOGS */}
            {activeTab === "audit" && (
              <div className="space-y-2.5">
                {auditLogs.length === 0 ? (
                  <AdminEmptyState
                    title="No audit history"
                    description="No server-side audit entries exist for this badge yet."
                  />
                ) : (
                  <div className="divide-y divide-base-300/60 rounded-xl border border-base-300/75 bg-base-100">
                    {auditLogs.map((l: any) => (
                      <div key={l._id} className="p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-primary">
                            {formatActionLabel(l.action)}
                          </span>
                          <span className="text-[11px] text-base-content/55 tabular-nums">
                            {formatDateTime(l.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-base-content/70">
                          Admin: {l.adminId?.fullName || l.adminId?.email || "System"} (
                          {l.adminRole || "admin"})
                          {l.userId &&
                            ` • Target: ${l.userId.fullName || l.userId.email}`}
                        </p>
                        {l.reason && (
                          <p className="text-[11px] text-base-content/85">
                            Reason: {l.reason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </AdminDetailsDrawer>

      <AdminConfirmDialog
        open={Boolean(statusDialog)}
        title={statusDialog?.title || "Change Badge Status"}
        description={statusDialog?.description || ""}
        confirmLabel="Confirm Status Change"
        confirmVariant={statusDialog?.variant || "warning"}
        requireReason
        loading={actionBusy}
        onCancel={() => setStatusDialog(null)}
        onConfirm={handleStatusConfirm}
      />

      <AdminConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke User Badge Award"
        description={`Revoke "${badge?.name}" from ${revokeTarget?.userId?.fullName || "this user"}? Historical audit records are preserved and the award can be restored later if eligible.`}
        confirmLabel="Revoke Award"
        confirmVariant="warning"
        requireReason
        loading={actionBusy}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleRevokeConfirm}
      />

      <AdminConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore Revoked Badge Award"
        description={`Restore "${badge?.name}" for ${restoreTarget?.userId?.fullName || "this user"}? Previous revocation details will be preserved in history.`}
        confirmLabel="Restore Award"
        confirmVariant="primary"
        requireReason
        reasonLabel="Restoration Reason"
        loading={actionBusy}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={handleRestoreConfirm}
      />
    </>
  );
};
