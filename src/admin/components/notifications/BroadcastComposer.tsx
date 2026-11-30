import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  Eye,
  Search,
  Send,
  Users,
} from "lucide-react";
import { AdminFormField } from "../AdminFormField";
import { AdminConfirmDialog } from "../AdminConfirmDialog";
import { adminApi } from "../../services/adminApi";
import {
  AUDIENCE_SCOPE_OPTIONS,
  BROADCAST_PRIORITY_OPTIONS,
  BROADCAST_TYPE_OPTIONS,
  type BroadcastPriorityValue,
  type BroadcastScopeValue,
  type BroadcastTypeValue,
} from "./notificationConstants";
import { customToast as toast } from "../../../components/toast";
import { getErrorMessage } from "../../utils/formatters";

interface BroadcastComposerProps {
  policy: {
    maxBatchRecipients?: number;
    allowScheduledBroadcasts?: boolean;
    criticalBypassQuietHours?: boolean;
    requireConfirmAboveRecipients?: number;
  };
  onDispatched: () => Promise<void>;
}

const makeIdempotencyKey = () =>
  `bcast_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export const BroadcastComposer: React.FC<BroadcastComposerProps> = ({
  policy,
  onDispatched,
}) => {
  const browserTz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    [],
  );

  const [type, setType] = useState<BroadcastTypeValue>("system_announcement");
  const [priority, setPriority] = useState<BroadcastPriorityValue>("high");
  const [targetScope, setTargetScope] =
    useState<BroadcastScopeValue>("all_active");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const [deliveryMode, setDeliveryMode] = useState<"now" | "schedule">("now");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [timezone, setTimezone] = useState(browserTz);

  // Audience picker state
  const [audienceSearch, setAudienceSearch] = useState("");
  const [userOptions, setUserOptions] = useState<any[]>([]);
  const [groupOptions, setGroupOptions] = useState<any[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [manualIdsText, setManualIdsText] = useState("");
  const [estimatedRecipients, setEstimatedRecipients] = useState<number | null>(
    null,
  );
  const [estimating, setEstimating] = useState(false);

  const [showPreview, setShowPreview] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(makeIdempotencyKey);

  const effectiveUserIds = useMemo(() => {
    const manual = manualIdsText
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set([...selectedUserIds, ...manual]));
  }, [selectedUserIds, manualIdsText]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setEstimating(true);
      try {
        const res = await adminApi.previewNotificationAudience({
          targetScope,
          search: audienceSearch.trim() || undefined,
          userIds:
            targetScope === "specific_users" && effectiveUserIds.length > 0
              ? effectiveUserIds.join(",")
              : undefined,
          groupIds:
            targetScope === "specific_groups" && selectedGroupIds.length > 0
              ? selectedGroupIds.join(",")
              : undefined,
        });
        if (!active) return;
        setEstimatedRecipients(res.estimatedRecipients ?? 0);
        setUserOptions(res.users || []);
        setGroupOptions(res.groups || []);
      } catch {
        if (active) setEstimatedRecipients(null);
      } finally {
        if (active) setEstimating(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [targetScope, audienceSearch, effectiveUserIds, selectedGroupIds]);

  const validateBeforeSubmit = () => {
    if (title.trim().length < 2 || title.trim().length > 120) {
      toast.error("Title must be between 2 and 120 characters.");
      return false;
    }
    if (body.trim().length < 2 || body.trim().length > 600) {
      toast.error("Message body must be between 2 and 600 characters.");
      return false;
    }
    if (targetScope === "specific_users" && effectiveUserIds.length === 0) {
      toast.error("Select at least one target user or enter valid ObjectIds.");
      return false;
    }
    if (targetScope === "specific_groups" && selectedGroupIds.length === 0) {
      toast.error("Select at least one target group.");
      return false;
    }
    if (deliveryMode === "schedule") {
      if (!scheduledLocal) {
        toast.error("Select a future schedule date and time.");
        return false;
      }
      const parsed = new Date(scheduledLocal);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now() + 10000) {
        toast.error("Scheduled time must be in the future.");
        return false;
      }
    }
    return true;
  };

  const executeDispatch = async () => {
    setSending(true);
    try {
      const scheduledIso =
        deliveryMode === "schedule" && scheduledLocal
          ? new Date(scheduledLocal).toISOString()
          : null;

      const res = await adminApi.broadcastNotification({
        title: title.trim(),
        body: body.trim(),
        type,
        priority,
        targetScope,
        userIds:
          targetScope === "specific_users" ? effectiveUserIds : undefined,
        groupIds:
          targetScope === "specific_groups" ? selectedGroupIds : undefined,
        scheduledFor: scheduledIso,
        timezone: deliveryMode === "schedule" ? timezone : "UTC",
        idempotencyKey,
      });

      if (res.scheduled) {
        toast.success(
          `Scheduled broadcast queued (${res.recipientCount ?? 0} estimated recipients).`,
        );
      } else {
        toast.success(
          `Dispatched to ${res.dispatchedCount ?? 0} / ${res.recipientCount ?? 0} recipients (${res.suppressedCount ?? 0} suppressed, ${res.failedCount ?? 0} failed).`,
        );
      }

      setTitle("");
      setBody("");
      setSelectedUserIds([]);
      setSelectedGroupIds([]);
      setManualIdsText("");
      setScheduledLocal("");
      setDeliveryMode("now");
      setConfirmOpen(false);
      setIdempotencyKey(makeIdempotencyKey());
      await onDispatched();
    } catch (err) {
      toast.error(getErrorMessage(err, "Broadcast dispatch failed."));
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBeforeSubmit()) return;

    const threshold = policy.requireConfirmAboveRecipients ?? 10;
    const est = estimatedRecipients ?? 0;
    if (priority === "critical" || est >= threshold || deliveryMode === "now") {
      setConfirmOpen(true);
      return;
    }

    await executeDispatch();
  };

  const selectedTypeMeta = BROADCAST_TYPE_OPTIONS.find((t) => t.value === type);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-2 admin-surface p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-base-300/70">
          <div>
            <h3 className="text-sm font-bold text-base-content">
              Compose System Announcement or Scheduled Broadcast
            </h3>
            <p className="text-xs text-base-content/60 mt-0.5">
              Idempotent batched dispatch with delivery tracking and audit logging.
            </p>
          </div>
          <span className="badge badge-sm badge-ghost border-base-300 tabular-nums">
            Batch cap: {(policy.maxBatchRecipients ?? 2000).toLocaleString()} users
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <AdminFormField label="Announcement Type">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as BroadcastTypeValue)}
              className="select select-bordered select-sm w-full rounded-xl"
            >
              {BROADCAST_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {selectedTypeMeta && (
              <span className="text-[11px] text-base-content/55 mt-1 block">
                {selectedTypeMeta.desc}
              </span>
            )}
          </AdminFormField>

          <AdminFormField label="Priority Level">
            <select
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as BroadcastPriorityValue)
              }
              className="select select-bordered select-sm w-full rounded-xl"
            >
              {BROADCAST_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {priority === "critical" && policy.criticalBypassQuietHours !== false && (
              <span className="text-[11px] text-warning mt-1 block">
                Critical priority bypasses user DND / Quiet Hours.
              </span>
            )}
          </AdminFormField>

          <AdminFormField label="Target Audience">
            <select
              value={targetScope}
              onChange={(e) => {
                setTargetScope(e.target.value as BroadcastScopeValue);
                setAudienceSearch("");
              }}
              className="select select-bordered select-sm w-full rounded-xl"
            >
              {AUDIENCE_SCOPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-primary font-semibold mt-1 flex items-center gap-1">
              <Users className="size-3" />
              {estimating
                ? "Estimating reach..."
                : `Estimated reach: ${(estimatedRecipients ?? 0).toLocaleString()} recipient(s)`}
            </span>
          </AdminFormField>
        </div>

        {/* Specific Users / Groups Selector */}
        {(targetScope === "specific_users" ||
          targetScope === "specific_groups") && (
          <div className="rounded-xl border border-base-300 bg-base-200/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-base-content">
                {targetScope === "specific_users"
                  ? `Select Target Users (${effectiveUserIds.length} selected)`
                  : `Select Target Groups (${selectedGroupIds.length} selected)`}
              </span>
              <div className="relative w-full sm:w-64">
                <Search className="size-3.5 absolute left-2.5 top-2 text-base-content/45" />
                <input
                  type="text"
                  value={audienceSearch}
                  onChange={(e) => setAudienceSearch(e.target.value)}
                  placeholder={
                    targetScope === "specific_users"
                      ? "Search user name or email..."
                      : "Search group name..."
                  }
                  className="input input-bordered input-xs w-full pl-8 rounded-lg"
                />
              </div>
            </div>

            {targetScope === "specific_users" ? (
              <>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                  {userOptions.map((u) => {
                    const selected = selectedUserIds.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setSelectedUserIds((prev) =>
                            prev.includes(u.id)
                              ? prev.filter((id) => id !== u.id)
                              : [...prev, u.id],
                          )
                        }
                        className={`btn btn-xs rounded-lg gap-1 ${
                          selected
                            ? "btn-primary"
                            : "btn-ghost border border-base-300"
                        }`}
                      >
                        {selected && <Check className="size-3" />}
                        {u.fullName} ({u.email})
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={manualIdsText}
                  onChange={(e) => setManualIdsText(e.target.value)}
                  placeholder="Optional: paste comma/space-separated user ObjectIds..."
                  className="input input-bordered input-xs w-full font-mono rounded-lg"
                />
              </>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {groupOptions.length === 0 ? (
                  <span className="text-xs text-base-content/55">
                    No active groups found matching your search.
                  </span>
                ) : (
                  groupOptions.map((g) => {
                    const selected = selectedGroupIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          setSelectedGroupIds((prev) =>
                            prev.includes(g.id)
                              ? prev.filter((id) => id !== g.id)
                              : [...prev, g.id],
                          )
                        }
                        className={`btn btn-xs rounded-lg gap-1 ${
                          selected
                            ? "btn-primary"
                              : "btn-ghost border border-base-300"
                        }`}
                      >
                        {selected && <Check className="size-3" />}
                        {g.name} ({g.memberCount} members)
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        <AdminFormField label={`Title (${title.length}/120)`} required>
          <input
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Scheduled Maintenance Window — Sunday 02:00 UTC"
            className="input input-bordered input-sm w-full rounded-xl"
          />
        </AdminFormField>

        <AdminFormField label={`Message Body (${body.length}/600)`} required>
          <textarea
            rows={4}
            required
            minLength={2}
            maxLength={600}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a clear, concise announcement that recipients will see inside Chatty..."
            className="textarea textarea-bordered w-full rounded-xl text-sm"
          />
        </AdminFormField>

        {/* Immediate vs Scheduled Dispatch */}
        {policy.allowScheduledBroadcasts !== false && (
          <div className="rounded-xl border border-base-300 bg-base-200/35 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <CalendarClock className="size-4 text-primary" />
                Dispatch Timing
              </span>
              <div className="join">
                <button
                  type="button"
                  onClick={() => setDeliveryMode("now")}
                  className={`btn btn-xs join-item ${
                    deliveryMode === "now" ? "btn-primary" : "btn-ghost border-base-300"
                  }`}
                >
                  Send Immediately
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMode("schedule")}
                  className={`btn btn-xs join-item ${
                    deliveryMode === "schedule"
                      ? "btn-primary"
                      : "btn-ghost border-base-300"
                  }`}
                >
                  Schedule for Later
                </button>
              </div>
            </div>

            {deliveryMode === "schedule" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold block mb-1">
                    Scheduled Local Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledLocal}
                    onChange={(e) => setScheduledLocal(e.target.value)}
                    className="input input-bordered input-sm w-full rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1">
                    Timezone Metadata
                  </label>
                  <input
                    type="text"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="input input-bordered input-sm w-full rounded-xl text-xs font-mono"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="btn btn-sm btn-ghost border border-base-300 rounded-xl gap-1.5"
          >
            <Eye className="size-3.5" />
            {showPreview ? "Hide Preview" : "Show Preview"}
          </button>

          <button
            type="submit"
            disabled={sending}
            className="btn btn-primary btn-sm rounded-xl gap-1.5"
          >
            {sending && <span className="loading loading-spinner loading-xs" />}
            {deliveryMode === "schedule" ? (
              <>
                <CalendarClock className="size-3.5" /> Schedule Broadcast
              </>
            ) : (
              <>
                <Send className="size-3.5" /> Review & Dispatch Broadcast
              </>
            )}
          </button>
        </div>
      </form>

      {/* Live Recipient Preview Column */}
      {showPreview && (
        <div className="admin-surface p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between pb-2 border-b border-base-300/60">
            <h3 className="text-sm font-bold text-base-content">
              Recipient Notification Preview
            </h3>
            <span className="badge badge-xs badge-primary">Live</span>
          </div>

          <div className="rounded-2xl border border-base-300 bg-base-100 p-4 space-y-2 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="size-7 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                  <Bell className="size-3.5" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-base-content/60">
                  {selectedTypeMeta?.label || type}
                </span>
              </div>
              <span
                className={`badge badge-xs capitalize ${
                  priority === "critical"
                    ? "badge-error"
                    : priority === "high"
                      ? "badge-warning"
                      : "badge-ghost"
                }`}
              >
                {priority}
              </span>
            </div>

            <div className="font-bold text-sm text-base-content break-words">
              {title.trim() || "Announcement title appears here"}
            </div>
            <p className="text-xs text-base-content/75 leading-relaxed break-words whitespace-pre-line">
              {body.trim() ||
                "Your announcement message body will appear inside users' Chatty Notification Bell & Notification Center."}
            </p>
            <div className="text-[10px] text-base-content/45 pt-1 flex justify-between">
              <span>Just now</span>
              <span>Channel: In-App + Socket.IO</span>
            </div>
          </div>

          <div className="rounded-xl bg-base-200/50 border border-base-300 p-3 text-[11px] text-base-content/70 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-base-content">
              <AlertTriangle className="size-3.5 text-warning" /> Delivery Behavior
            </div>
            <p>
              Non-critical broadcasts honor each user&apos;s Master Switch, DND, Quiet Hours, and System category preferences, logging suppressed recipients separately from delivery failures.
            </p>
          </div>
        </div>
      )}

      {/* Confirm Dispatch Dialog */}
      <AdminConfirmDialog
        open={confirmOpen}
        title={
          deliveryMode === "schedule"
            ? "Confirm Scheduled Broadcast"
            : "Confirm System Broadcast Dispatch"
        }
        description={`Ready to ${
          deliveryMode === "schedule" ? "schedule" : "dispatch"
        } "${title.trim()}" (${priority.toUpperCase()}) to ~${(
          estimatedRecipients ?? 0
        ).toLocaleString()} recipient(s) via "${targetScope.replace(/_/g, " ")}".`}
        confirmLabel={
          deliveryMode === "schedule" ? "Schedule Now" : "Dispatch Broadcast"
        }
        confirmVariant={priority === "critical" ? "error" : "primary"}
        loading={sending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={executeDispatch}
      />
    </div>
  );
};
