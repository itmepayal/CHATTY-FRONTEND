import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Zap,
} from "lucide-react";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminConfirmDialog } from "../AdminConfirmDialog";
import { BadgeVisual } from "./BadgeVisual";
import { adminApi } from "../../services/adminApi";
import { formatDateTime, getErrorMessage } from "../../utils/formatters";
import { customToast as toast } from "../../../components/toast";

interface BadgeAutomationTabProps {
  isSuperAdmin: boolean;
  onDataChanged: () => Promise<void> | void;
  refreshSignal: number;
}

export const BadgeAutomationTab: React.FC<BadgeAutomationTabProps> = ({
  isSuperAdmin,
  onDataChanged,
  refreshSignal,
}) => {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    description: string;
    payload: {
      globalEnabled?: boolean;
      toggleRule?: { criteriaType: string; enabled: boolean };
    };
    variant: "primary" | "warning";
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAutomation = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getBadgeAutomation();
      setData(res);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load achievement automation config."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAutomation();
  }, [loadAutomation, refreshSignal]);

  const handleConfirmAutomation = async (reason: string) => {
    if (!pendingAction) return;
    setSubmitting(true);
    try {
      await adminApi.updateBadgeAutomation({
        ...pendingAction.payload,
        reason,
      });
      toast.success("Automation governance setting updated");
      setPendingAction(null);
      await loadAutomation();
      await onDataChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update automation setting."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBadgeAuto = async (badge: any) => {
    try {
      await adminApi.updateBadge(badge._id, {
        autoAwardEnabled: !badge.autoAwardEnabled,
        reason: `${badge.autoAwardEnabled ? "Disabled" : "Enabled"} automatic awarding for ${badge.slug}`,
      });
      toast.success(
        `Auto-award ${badge.autoAwardEnabled ? "disabled" : "enabled"} for "${badge.name}"`,
      );
      await loadAutomation();
      await onDataChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update badge auto-award setting."));
    }
  };

  if (loading && !data) return <AdminLoadingSkeleton cards={2} rows={6} />;

  const config = data?.config || {};
  const rules = data?.rules || [];
  const badges = data?.badges || [];
  const globalEnabled = Boolean(config.globalEnabled ?? true);

  const badgesByRule = badges.reduce((acc: Record<string, any[]>, b: any) => {
    const key = b.criteria?.type === "admin_grant" ? "manual" : b.criteria?.type || "manual";
    if (!acc[key]) acc[key] = [];
    acc[key].push(b);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      {/* Global Automation Governance Card */}
      <div className="admin-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Zap
              className={`size-5 ${globalEnabled ? "text-success" : "text-warning"}`}
            />
            <h3 className="text-base font-bold text-base-content">
              Global Achievement Automation Engine
            </h3>
            <AdminStatusBadge status={globalEnabled ? "active" : "disabled"} />
          </div>
          <p className="text-xs text-base-content/65 max-w-2xl leading-relaxed">
            Controls event-driven automatic badge evaluation across Messaging, Replies,
            Stickers, Stories, Groups, Gifts, and Contacts. Pausing halts automatic
            grants while preserving manual administrative awarding.
          </p>
          {config.updatedBy && (
            <p className="text-[11px] text-base-content/55">
              Last updated by {config.updatedBy.fullName || config.updatedBy.email} •{" "}
              {formatDateTime(config.updatedAt)}
              {config.updatedReason && ` — "${config.updatedReason}"`}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAutomation}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() =>
                setPendingAction({
                  title: globalEnabled
                    ? "Pause Global Achievement Automation"
                    : "Enable Global Achievement Automation",
                  description: globalEnabled
                    ? "Pausing global automation stops all automatic badge awards immediately while keeping manual awards operational."
                    : "Enabling restores automatic badge evaluation for all active supported rules.",
                  payload: { globalEnabled: !globalEnabled },
                  variant: globalEnabled ? "warning" : "primary",
                })
              }
              className={`btn btn-sm rounded-xl ${
                globalEnabled ? "btn-warning btn-outline" : "btn-primary"
              }`}
            >
              {globalEnabled ? "Pause Global Engine" : "Enable Global Engine"}
            </button>
          )}
        </div>
      </div>

      {/* Achievement Rule Management Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2 text-base-content">
              <Sparkles className="size-4 text-primary" />
              Achievement Rule Triggers ({rules.length})
            </h3>
            <p className="text-xs text-base-content/60">
              Live mapping between backend event triggers, thresholds, and associated badges.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rules.map((r: any) => {
            const canToggleRule =
              isSuperAdmin && r.backendSupported && r.evaluationMode !== "manual";
            const associated = badgesByRule[r.type] || [];
            const thresholdsSummary =
              associated.length > 0
                ? associated
                    .map((b: any) => `${b.criteria?.threshold ?? 1}`)
                    .slice(0, 4)
                    .join(", ")
                : "—";

            return (
              <div
                key={r.type}
                className="admin-surface p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-base-content">{r.label}</h4>
                        <code className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-base-200 border border-base-300/80 text-base-content/75">
                          {r.type}
                        </code>
                      </div>
                      <p className="text-xs text-base-content/70 mt-1">
                        {r.description}
                      </p>
                    </div>

                    {r.evaluationMode === "manual" ? (
                      <AdminStatusBadge status="manual" />
                    ) : !r.backendSupported ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-warning/12 text-warning border border-warning/30 shrink-0">
                        <ShieldAlert className="size-3" /> Unwired
                      </span>
                    ) : r.isAutomated ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-success/12 text-success border border-success/25 shrink-0">
                        <CheckCircle2 className="size-3" /> Live
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-warning/12 text-warning border border-warning/30 shrink-0">
                        <PauseCircle className="size-3" /> Paused
                      </span>
                    )}
                  </div>

                  {/* Rule Trigger, Threshold, Award Count, Last Executed */}
                  <div className="admin-surface-subtle p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div>
                      <span className="text-base-content/55 block">Trigger</span>
                      <span className="font-semibold text-base-content truncate block">
                        {r.triggerSources?.length
                          ? r.triggerSources[0]
                          : r.evaluationMode === "manual"
                            ? "Admin Grant"
                            : "Not Wired"}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Thresholds</span>
                      <span className="font-semibold tabular-nums truncate block">
                        {thresholdsSummary}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Completed</span>
                      <span className="font-bold tabular-nums">
                        {r.completedCount ?? 0} / {r.totalProgressRecords ?? 0}
                      </span>
                    </div>
                    <div>
                      <span className="text-base-content/55 block">Last Updated</span>
                      <span className="font-medium tabular-nums truncate block">
                        {config.updatedAt ? formatDateTime(config.updatedAt) : "Live"}
                      </span>
                    </div>
                  </div>

                  {/* Associated Badges Chips */}
                  {associated.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {associated.map((b: any) => (
                        <span
                          key={b._id}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-base-200/60 border border-base-300/70 text-[11px] font-medium"
                        >
                          <BadgeVisual badge={b} size="xs" />
                          <span className="truncate max-w-32">{b.name}</span>
                          <span className="text-base-content/55 tabular-nums">
                            ({b.criteria?.threshold ?? 1})
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-[11px] text-base-content/65 leading-relaxed">
                    {r.statusNote}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-base-300/60 text-[11px]">
                  <span className="text-base-content/60 tabular-nums">
                    {r.totalBadges} badge(s) • {r.activeBadges} active
                  </span>

                  {canToggleRule && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAction({
                          title: r.isRulePaused
                            ? `Enable "${r.label}" Automation`
                            : `Pause "${r.label}" Automation`,
                          description: r.isRulePaused
                            ? `Re-enable automatic evaluation for "${r.type}" events.`
                            : `Pause automatic evaluation for "${r.type}" without disabling the badges themselves.`,
                          payload: {
                            toggleRule: {
                              criteriaType: r.type,
                              enabled: Boolean(r.isRulePaused),
                            },
                          },
                          variant: r.isRulePaused ? "primary" : "warning",
                        })
                      }
                      className={`btn btn-xs rounded-xl ${
                        r.isRulePaused
                          ? "btn-primary btn-outline"
                          : "btn-warning btn-outline"
                      }`}
                    >
                      {r.isRulePaused ? "Re-enable Rule" : "Pause Rule"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Badge Auto-Award Controls */}
      <div className="admin-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-base-300/70 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-base-content">
              Per-Badge Automatic Awarding
            </h3>
            <p className="text-xs text-base-content/60">
              Enable or disable automatic evaluation individually per badge definition.
            </p>
          </div>
        </div>
        <div className="divide-y divide-base-300/55">
          {badges
            .filter((b: any) => b.criteria?.type !== "manual")
            .map((b: any) => (
              <div
                key={b._id}
                className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-base-200/35 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-lg bg-base-200/70 border border-base-300/70 flex items-center justify-center shrink-0">
                    <BadgeVisual badge={b} size="xs" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold truncate text-base-content">{b.name}</p>
                    <p className="text-[11px] text-base-content/55 font-mono truncate">
                      {b.criteria?.type} &ge; {b.criteria?.threshold} •{" "}
                      {b.ruleInfo?.backendSupported ? "Auto-capable" : "Manual only"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <AdminStatusBadge status={b.status} />
                  <input
                    type="checkbox"
                    className="toggle toggle-primary toggle-sm"
                    checked={b.autoAwardEnabled !== false}
                    onChange={() => handleToggleBadgeAuto(b)}
                    aria-label={`Toggle auto-award for ${b.name}`}
                  />
                </div>
              </div>
            ))}
        </div>
      </div>

      <AdminConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title || "Update Automation"}
        description={pendingAction?.description || ""}
        confirmLabel="Apply Setting"
        confirmVariant={pendingAction?.variant || "primary"}
        requireReason
        loading={submitting}
        onCancel={() => setPendingAction(null)}
        onConfirm={handleConfirmAutomation}
      />
    </div>
  );
};
