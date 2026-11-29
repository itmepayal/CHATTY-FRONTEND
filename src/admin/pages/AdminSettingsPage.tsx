import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Save,
  RefreshCw,
  RotateCcw,
  Wrench,
  UserPlus,
  Bot,
  Clock,
  PhoneCall,
  ShieldCheck,
  UsersRound,
  AlertTriangle,
  Eye,
  Info,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminFormField } from "../components/AdminFormField";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { usePlatformConfigStore } from "../../store/usePlatformConfigStore";
import {
  formatCountdown,
  formatScheduleTimestamps,
  getRemainingMs,
} from "../../utils/countdown";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

interface PlatformSettingsState {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  maintenanceEndAt: string | null;
  registrationEnabled: boolean;
  registrationReopenAt: string | null;
  aiAssistantEnabled: boolean;
  storiesEnabled: boolean;
  callsEnabled: boolean;
  requireAdmin2FA: boolean;
  maxGroupSize: number | string;
  configVersion?: number;
  updatedAt?: string;
  updatedBy?: { fullName?: string; email?: string } | null;
}

const BANNER_MAX_LEN = 300;
const CAP_MIN = 2;
const CAP_MAX = 1000;
const SCHEDULE_MAX_MS = 30 * 24 * 60 * 60 * 1000;

const SCHEDULE_PRESETS = [
  { label: "15 min", ms: 15 * 60 * 1000 },
  { label: "30 min", ms: 30 * 60 * 1000 },
  { label: "1 hour", ms: 60 * 60 * 1000 },
  { label: "6 hours", ms: 6 * 60 * 60 * 1000 },
  { label: "24 hours", ms: 24 * 60 * 60 * 1000 },
];

function toScheduleTimestamp(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function toLocalDateTimeInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function validateScheduleIso(
  iso: string | null | undefined,
  active: boolean,
  label: string,
): string | undefined {
  if (!active || !iso) return undefined;
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return `${label} must be a valid date.`;
  const now = Date.now();
  if (ms <= now) return `${label} must be in the future.`;
  if (ms > now + SCHEDULE_MAX_MS) {
    return `${label} cannot be more than 30 days in the future.`;
  }
  return undefined;
}

interface ScheduleControlProps {
  title: string;
  description: string;
  value: string | null;
  savedValue: string | null;
  activeInSaved: boolean;
  nowMs: number;
  disabled: boolean;
  error?: string;
  onChange: (nextIso: string | null) => void;
}

const ScheduleControlBlock: React.FC<ScheduleControlProps> = ({
  title,
  description,
  value,
  savedValue,
  activeInSaved,
  nowMs,
  disabled,
  error,
  onChange,
}) => {
  const inputValue = toLocalDateTimeInputValue(value);
  const minInput = toLocalDateTimeInputValue(new Date(Date.now() + 60_000).toISOString());
  const maxInput = toLocalDateTimeInputValue(
    new Date(Date.now() + SCHEDULE_MAX_MS).toISOString(),
  );
  const formatted = formatScheduleTimestamps(value);
  const savedCountdown = activeInSaved ? formatCountdown(savedValue, nowMs) : null;

  return (
    <div className="admin-surface-subtle p-4 space-y-2.5 border border-base-300/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="size-4 text-primary shrink-0" />
          <span className="text-xs font-semibold text-base-content">{title}</span>
        </div>
        {savedCountdown && (
          <span className="badge badge-xs badge-primary badge-outline font-semibold tabular-nums">
            Scheduled: {savedCountdown}
          </span>
        )}
      </div>

      <p className="text-[11px] text-base-content/60 leading-relaxed">{description}</p>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="datetime-local"
          min={minInput}
          max={maxInput}
          disabled={disabled}
          value={inputValue}
          onChange={(e) => {
            const raw = e.target.value;
            if (!raw) {
              onChange(null);
              return;
            }
            const parsed = new Date(raw);
            if (!Number.isNaN(parsed.getTime())) {
              onChange(parsed.toISOString());
            }
          }}
          className={`input input-bordered input-sm rounded-xl text-xs flex-1 min-w-[200px] ${
            error ? "input-error" : ""
          }`}
        />
        {value && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(null)}
            className="btn btn-xs btn-ghost border border-base-300 rounded-lg"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SCHEDULE_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={disabled}
            onClick={() => onChange(new Date(Date.now() + preset.ms).toISOString())}
            className="btn btn-xs btn-outline border-base-300 rounded-lg font-medium"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {formatted && !error && (
        <p className="text-[11px] text-base-content/70">
          Target: <span className="font-medium">{formatted.localLabel}</span>{" "}
          <span className="text-base-content/50">({formatted.utcLabel})</span>
        </p>
      )}
      {error && <p className="text-xs text-error font-medium">{error}</p>}
    </div>
  );
};

function validateCap(raw: string | number): { valid: boolean; value: number | null; error?: string } {
  const s = String(raw ?? "").trim();
  if (!s) return { valid: false, value: null, error: "Member cap is required." };
  if (!/^\d+$/.test(s)) {
    return { valid: false, value: null, error: "Must be a whole integer (no decimals or letters)." };
  }
  const n = Number(s);
  if (!Number.isInteger(n) || n < CAP_MIN || n > CAP_MAX) {
    return {
      valid: false,
      value: null,
      error: `Cap must be between ${CAP_MIN} and ${CAP_MAX}.`,
    };
  }
  return { valid: true, value: n };
}

export const AdminSettingsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();
  const canEdit = hasPermission("settings.update");

  const [saved, setSaved] = useState<PlatformSettingsState | null>(null);
  const [draft, setDraft] = useState<PlatformSettingsState | null>(null);
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [remoteUpdateNotice, setRemoteUpdateNotice] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const dirtyRef = React.useRef(false);
  const autoRefreshDeadlineRef = React.useRef<string | null>(null);

  const loadSettings = useCallback(async (preserveDraftIfDirty = false) => {
    setLoading(true);
    setError(null);
    try {
      const { settings } = await adminApi.getSettings();
      const normalized: PlatformSettingsState = {
        maintenanceMode: Boolean(settings.maintenanceMode),
        maintenanceMessage: String(settings.maintenanceMessage ?? ""),
        maintenanceEndAt: settings.maintenanceEndAt || null,
        registrationEnabled: settings.registrationEnabled !== false,
        registrationReopenAt: settings.registrationReopenAt || null,
        aiAssistantEnabled: settings.aiAssistantEnabled !== false,
        storiesEnabled: settings.storiesEnabled !== false,
        callsEnabled: settings.callsEnabled !== false,
        requireAdmin2FA: settings.requireAdmin2FA !== false,
        maxGroupSize: Number(settings.maxGroupSize ?? 256),
        configVersion: settings.configVersion ?? 1,
        updatedAt: settings.updatedAt,
        updatedBy: settings.updatedBy || null,
      };
      setSaved(normalized);
      usePlatformConfigStore.getState().applyPublicConfig({
        maintenanceMode: normalized.maintenanceMode,
        maintenanceMessage: normalized.maintenanceMessage,
        maintenanceEndAt: normalized.maintenanceEndAt,
        registrationEnabled: normalized.registrationEnabled,
        registrationReopenAt: normalized.registrationReopenAt,
        aiAssistantEnabled: normalized.aiAssistantEnabled,
        storiesEnabled: normalized.storiesEnabled,
        callsEnabled: normalized.callsEnabled,
        maxGroupSize: Number(normalized.maxGroupSize),
        configVersion: normalized.configVersion,
        updatedAt: normalized.updatedAt || null,
      });
      if (preserveDraftIfDirty && dirtyRef.current) {
        setRemoteUpdateNotice(true);
      } else {
        setDraft(normalized);
        setRemoteUpdateNotice(false);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load platform settings."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings(false);
  }, [loadSettings]);

  // Listen to live /admin Socket.IO invalidation notifications and sync without clobbering unsaved drafts
  useEffect(() => {
    const onRemoteUpdate = () => {
      loadSettings(true);
    };
    window.addEventListener("chatty:admin-settings-updated", onRemoteUpdate);
    return () =>
      window.removeEventListener("chatty:admin-settings-updated", onRemoteUpdate);
  }, [loadSettings]);

  const capValidation = useMemo(
    () => validateCap(draft?.maxGroupSize ?? ""),
    [draft?.maxGroupSize],
  );

  const bannerMessageTrimmed = String(draft?.maintenanceMessage ?? "").trim();
  const bannerError =
    bannerMessageTrimmed.length > BANNER_MAX_LEN
      ? `Banner cannot exceed ${BANNER_MAX_LEN} characters.`
      : undefined;
  const registrationScheduleError = validateScheduleIso(
    draft?.registrationReopenAt,
    Boolean(draft && !draft.registrationEnabled),
    "Reopen time",
  );
  const maintenanceScheduleError = validateScheduleIso(
    draft?.maintenanceEndAt,
    Boolean(draft?.maintenanceMode),
    "Maintenance end time",
  );

  const hasActiveSavedSchedule = Boolean(
    (saved?.maintenanceMode && saved?.maintenanceEndAt) ||
      (saved && !saved.registrationEnabled && saved.registrationReopenAt),
  );

  const shouldTickCountdown = Boolean(
    hasActiveSavedSchedule ||
      (draft?.maintenanceMode && draft?.maintenanceEndAt) ||
      (draft && !draft.registrationEnabled && draft.registrationReopenAt),
  );

  useEffect(() => {
    if (!shouldTickCountdown) return undefined;
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [shouldTickCountdown]);

  useEffect(() => {
    if (!saved) return;
    const dueTargets: string[] = [];
    if (saved.maintenanceMode && saved.maintenanceEndAt) {
      const rem = getRemainingMs(saved.maintenanceEndAt, nowMs);
      if (rem !== null && rem <= 0) dueTargets.push(saved.maintenanceEndAt);
    }
    if (!saved.registrationEnabled && saved.registrationReopenAt) {
      const rem = getRemainingMs(saved.registrationReopenAt, nowMs);
      if (rem !== null && rem <= 0) dueTargets.push(saved.registrationReopenAt);
    }
    if (dueTargets.length === 0) return;
    const signature = dueTargets.join("|");
    if (autoRefreshDeadlineRef.current === signature) return;
    autoRefreshDeadlineRef.current = signature;
    const timer = setTimeout(() => {
      loadSettings(true);
    }, 600);
    return () => clearTimeout(timer);
  }, [saved, nowMs, loadSettings]);

  const changedKeys = useMemo(() => {
    if (!saved || !draft) return [];
    const keys: string[] = [];
    if (saved.maintenanceMode !== draft.maintenanceMode) keys.push("maintenanceMode");
    if (saved.maintenanceMessage.trim() !== bannerMessageTrimmed)
      keys.push("maintenanceMessage");
    if (
      toScheduleTimestamp(saved.maintenanceEndAt) !==
      toScheduleTimestamp(draft.maintenanceEndAt)
    ) {
      keys.push("maintenanceEndAt");
    }
    if (saved.registrationEnabled !== draft.registrationEnabled)
      keys.push("registrationEnabled");
    if (
      toScheduleTimestamp(saved.registrationReopenAt) !==
      toScheduleTimestamp(draft.registrationReopenAt)
    ) {
      keys.push("registrationReopenAt");
    }
    if (saved.aiAssistantEnabled !== draft.aiAssistantEnabled)
      keys.push("aiAssistantEnabled");
    if (saved.storiesEnabled !== draft.storiesEnabled) keys.push("storiesEnabled");
    if (saved.callsEnabled !== draft.callsEnabled) keys.push("callsEnabled");
    if (saved.requireAdmin2FA !== draft.requireAdmin2FA)
      keys.push("requireAdmin2FA");
    if (capValidation.valid && Number(saved.maxGroupSize) !== capValidation.value) {
      keys.push("maxGroupSize");
    }
    return keys;
  }, [saved, draft, bannerMessageTrimmed, capValidation]);

  const isDirty = changedKeys.length > 0;
  dirtyRef.current = isDirty;
  const hasValidationErrors = Boolean(
    !capValidation.valid ||
      bannerError ||
      registrationScheduleError ||
      maintenanceScheduleError,
  );

  const highRiskNotices = useMemo(() => {
    if (!saved || !draft) return [];
    const warnings: string[] = [];
    if (!saved.maintenanceMode && draft.maintenanceMode) {
      warnings.push(
        "This will block all non-admin users immediately. Continue? Admin recovery routes will remain available.",
      );
    }
    if (saved.callsEnabled && !draft.callsEnabled) {
      warnings.push(
        "Disabling Audio & Video Calling terminates active ringing/live signaling sessions cleanly and blocks new 1:1 and group call initiation.",
      );
    }
    if (saved.storiesEnabled && !draft.storiesEnabled) {
      warnings.push(
        "Disabling 24h Stories blocks story creation and viewing without deleting existing story records.",
      );
    }
    if (saved.aiAssistantEnabled && !draft.aiAssistantEnabled) {
      warnings.push(
        "Disabling AI Assistant pauses all Gemini inference routes and real-time AI call captions.",
      );
    }
    if (saved.requireAdmin2FA !== draft.requireAdmin2FA) {
      warnings.push(
        draft.requireAdmin2FA
          ? "Enabling Require Admin 2FA rejects any existing admin session without 2FA verification on its next protected API request."
          : "Disabling Require Admin 2FA allows non-2FA admin logins unless ADMIN_REQUIRE_2FA=true is set on the server environment.",
      );
    }
    if (capValidation.valid && capValidation.value! < Number(saved.maxGroupSize)) {
      warnings.push(
        `Reducing Max Group Member Cap to ${capValidation.value} will not delete members from larger existing groups, but prevents additional joins until within limit.`,
      );
    }
    return warnings;
  }, [saved, draft, capValidation]);

  const executeSave = async (overrideReason?: string) => {
    if (
      !draft ||
      !saved ||
      saving ||
      !capValidation.valid ||
      bannerError ||
      registrationScheduleError ||
      maintenanceScheduleError
    ) {
      return;
    }
    setSaving(true);
    try {
      const nextMaintenanceMode = Boolean(draft.maintenanceMode);
      const nextRegistrationEnabled = Boolean(draft.registrationEnabled);
      const payload: Record<string, unknown> = {
        configVersion: saved.configVersion ?? 1,
        maintenanceMode: nextMaintenanceMode,
        maintenanceMessage: bannerMessageTrimmed,
        maintenanceEndAt: nextMaintenanceMode ? draft.maintenanceEndAt || null : null,
        registrationEnabled: nextRegistrationEnabled,
        registrationReopenAt: nextRegistrationEnabled
          ? null
          : draft.registrationReopenAt || null,
        aiAssistantEnabled: Boolean(draft.aiAssistantEnabled),
        storiesEnabled: Boolean(draft.storiesEnabled),
        callsEnabled: Boolean(draft.callsEnabled),
        requireAdmin2FA: Boolean(draft.requireAdmin2FA),
        maxGroupSize: capValidation.value,
        reason: (overrideReason ?? reason).trim() || "Updated from Platform Settings",
      };
      const res = await adminApi.updateSettings(payload);
      const updated = res.settings;
      const synced: PlatformSettingsState = {
        maintenanceMode: Boolean(updated.maintenanceMode),
        maintenanceMessage: String(updated.maintenanceMessage ?? ""),
        maintenanceEndAt: updated.maintenanceEndAt || null,
        registrationEnabled: updated.registrationEnabled !== false,
        registrationReopenAt: updated.registrationReopenAt || null,
        aiAssistantEnabled: updated.aiAssistantEnabled !== false,
        storiesEnabled: updated.storiesEnabled !== false,
        callsEnabled: updated.callsEnabled !== false,
        requireAdmin2FA: updated.requireAdmin2FA !== false,
        maxGroupSize: Number(updated.maxGroupSize ?? 256),
        configVersion: updated.configVersion ?? (saved.configVersion || 1) + 1,
        updatedAt: updated.updatedAt,
        updatedBy: updated.updatedBy || null,
      };
      setSaved(synced);
      setDraft(synced);
      setRemoteUpdateNotice(false);
      usePlatformConfigStore.getState().applyPublicConfig({
        maintenanceMode: synced.maintenanceMode,
        maintenanceMessage: synced.maintenanceMessage,
        maintenanceEndAt: synced.maintenanceEndAt,
        registrationEnabled: synced.registrationEnabled,
        registrationReopenAt: synced.registrationReopenAt,
        aiAssistantEnabled: synced.aiAssistantEnabled,
        storiesEnabled: synced.storiesEnabled,
        callsEnabled: synced.callsEnabled,
        maxGroupSize: Number(synced.maxGroupSize),
        configVersion: synced.configVersion,
        updatedAt: synced.updatedAt || null,
      });
      setReason("");
      setConfirmOpen(false);
      toast.success("Platform settings persisted & audited");
    } catch (err: any) {
      if (err?.response?.status === 409) {
        setRemoteUpdateNotice(true);
        toast.error(
          err?.response?.data?.message ||
            "Settings were modified by another administrator. Please refresh before saving.",
        );
      } else {
        toast.error(getErrorMessage(err, "Failed to update settings."));
      }
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const handleRefresh = () => {
    if (
      dirtyRef.current &&
      typeof window !== "undefined" &&
      !window.confirm("You have unsaved changes. Refresh and discard them?")
    ) {
      return;
    }
    loadSettings(false);
  };

  const handleRequestSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDirty || hasValidationErrors || saving || !canEdit) return;
    if (highRiskNotices.length > 0) {
      setConfirmOpen(true);
    } else {
      executeSave();
    }
  };

  if (loading && !draft) return <AdminLoadingSkeleton cards={3} rows={6} />;
  if (error && !draft) return <AdminErrorState message={error} onRetry={() => loadSettings(false)} />;
  if (!draft || !saved) return null;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Platform Settings"
        description="Manage global platform availability, feature controls, security policies, and capacity limits."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-sm badge-ghost tabular-nums">
              v{saved.configVersion ?? 1} •{" "}
              {saved.updatedAt ? `Updated ${formatDateTime(saved.updatedAt)}` : "Synced"}
            </span>
            {isDirty && (
              <span className="badge badge-sm badge-warning font-semibold">
                Unsaved changes
              </span>
            )}
          </div>
        }
        actions={
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      {remoteUpdateNotice && (
        <div className="rounded-xl border border-warning/35 bg-warning/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 font-medium text-base-content">
            <AlertTriangle className="size-4 text-warning shrink-0" />
            Platform settings were updated remotely while you have unsaved edits.
          </span>
          <button
            type="button"
            onClick={() => loadSettings(false)}
            className="btn btn-xs btn-warning rounded-lg"
          >
            Reload Saved Values
          </button>
        </div>
      )}

      {!canEdit && (
        <div className="rounded-xl border border-info/30 bg-info/8 px-4 py-2.5 flex items-center gap-2 text-xs text-info">
          <Info className="size-4 shrink-0" />
          <span>
            Read-only configuration view. Modifying platform settings requires{" "}
            <code className="font-mono">settings.update</code> permission + recent MFA.
          </span>
        </div>
      )}

      <form onSubmit={handleRequestSave} className="space-y-6">
        {/* SECTION 1: PLATFORM AVAILABILITY */}
        <section className="admin-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-base-300/70">
            <div>
              <h2 className="text-sm font-bold text-base-content">
                Platform Availability
              </h2>
              <p className="text-xs text-base-content/55">
                Control public API access, maintenance messaging, and open user registration.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`badge badge-sm font-semibold ${
                  saved.maintenanceMode ? "badge-warning" : "badge-success badge-outline"
                }`}
              >
                Maintenance: {saved.maintenanceMode ? "ACTIVE" : "INACTIVE"}
                {saved.maintenanceMode && saved.maintenanceEndAt
                  ? ` (ends in ${formatCountdown(saved.maintenanceEndAt, nowMs)})`
                  : ""}
              </span>
              <span
                className={`badge badge-sm font-semibold ${
                  saved.registrationEnabled ? "badge-primary badge-outline" : "badge-ghost"
                }`}
              >
                Registration: {saved.registrationEnabled ? "OPEN" : "CLOSED"}
                {!saved.registrationEnabled && saved.registrationReopenAt
                  ? ` (reopens in ${formatCountdown(saved.registrationReopenAt, nowMs)})`
                  : ""}
              </span>
              <AdminStatusBadge status={saved.maintenanceMode ? "suspended" : "active"} />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <label className="admin-surface-subtle flex items-start justify-between gap-4 p-4 cursor-pointer hover:border-primary/40 transition-colors">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="size-9 rounded-xl bg-warning/12 text-warning border border-warning/25 flex items-center justify-center shrink-0 mt-0.5">
                    <Wrench className="size-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">Maintenance Mode</span>
                      <span
                        className={`badge badge-xs font-semibold ${
                          draft.maintenanceMode ? "badge-warning" : "badge-ghost"
                        }`}
                      >
                        {draft.maintenanceMode ? "ACTIVE" : "INACTIVE"}
                        {draft.maintenanceMode !== saved.maintenanceMode ? " (Unsaved)" : ""}
                      </span>
                    </div>
                    <p className="text-xs text-base-content/60 leading-relaxed">
                      Display platform maintenance banner and restrict public traffic with HTTP 503.
                      Health checks, <code>/settings/public</code>, and <code>/admin/*</code> recovery remain exempt.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.maintenanceMode}
                  disabled={!canEdit || saving}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setDraft((d) =>
                      d
                        ? {
                            ...d,
                            maintenanceMode: checked,
                            maintenanceEndAt: checked ? d.maintenanceEndAt : null,
                          }
                        : d,
                    );
                  }}
                  className="toggle toggle-warning toggle-sm shrink-0 mt-1"
                />
              </label>

              {draft.maintenanceMode && (
                <ScheduleControlBlock
                  title="End maintenance automatically at"
                  description="Optional schedule (max 30 days ahead). When this time arrives, Maintenance Mode turns OFF automatically across all instances."
                  value={draft.maintenanceEndAt}
                  savedValue={saved.maintenanceEndAt}
                  activeInSaved={saved.maintenanceMode && Boolean(saved.maintenanceEndAt)}
                  nowMs={nowMs}
                  disabled={!canEdit || saving}
                  error={maintenanceScheduleError}
                  onChange={(nextIso) => {
                    setDraft((d) =>
                      d ? { ...d, maintenanceEndAt: nextIso } : d,
                    );
                  }}
                />
              )}
            </div>

            <div className="space-y-3">
              <label className="admin-surface-subtle flex items-start justify-between gap-4 p-4 cursor-pointer hover:border-primary/40 transition-colors">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="size-9 rounded-xl bg-primary/12 text-primary border border-primary/25 flex items-center justify-center shrink-0 mt-0.5">
                    <UserPlus className="size-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">Public User Registration</span>
                      <span
                        className={`badge badge-xs font-semibold ${
                          draft.registrationEnabled ? "badge-success badge-outline" : "badge-ghost"
                        }`}
                      >
                        {draft.registrationEnabled ? "OPEN" : "CLOSED"}
                        {draft.registrationEnabled !== saved.registrationEnabled
                          ? " (Unsaved)"
                          : ""}
                      </span>
                    </div>
                    <p className="text-xs text-base-content/60 leading-relaxed">
                      Allow new normal-user signups via <code>/register</code>. Existing accounts can still log in and admin invitations remain independent.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.registrationEnabled}
                  disabled={!canEdit || saving}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setDraft((d) =>
                      d
                        ? {
                            ...d,
                            registrationEnabled: checked,
                            registrationReopenAt: checked ? null : d.registrationReopenAt,
                          }
                        : d,
                    );
                  }}
                  className="toggle toggle-primary toggle-sm shrink-0 mt-1"
                />
              </label>

              {!draft.registrationEnabled && (
                <ScheduleControlBlock
                  title="Reopen automatically at"
                  description="Optional schedule (max 30 days ahead). When this time arrives, Public User Registration reopens automatically."
                  value={draft.registrationReopenAt}
                  savedValue={saved.registrationReopenAt}
                  activeInSaved={!saved.registrationEnabled && Boolean(saved.registrationReopenAt)}
                  nowMs={nowMs}
                  disabled={!canEdit || saving}
                  error={registrationScheduleError}
                  onChange={(nextIso) =>
                    setDraft((d) =>
                      d ? { ...d, registrationReopenAt: nextIso } : d,
                    )
                  }
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1 items-stretch">
            <AdminFormField
              label="Maintenance Banner Message"
              error={bannerError}
              hint={`${bannerMessageTrimmed.length}/${BANNER_MAX_LEN} characters • Plain text only`}
            >
              <textarea
                rows={5}
                maxLength={BANNER_MAX_LEN}
                disabled={!canEdit || saving}
                value={draft.maintenanceMessage}
                onChange={(e) =>
                  setDraft((d) =>
                    d ? { ...d, maintenanceMessage: e.target.value } : d,
                  )
                }
                placeholder="Chatty is temporarily unavailable due to scheduled maintenance."
                className="textarea textarea-bordered w-full rounded-xl text-sm min-h-[132px]"
              />
            </AdminFormField>

            <div className="admin-surface-subtle p-4 space-y-2 flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-base-content/55">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="size-3.5" />
                  Live Banner Preview
                </span>
                <span>
                  {draft.maintenanceMode ? "Visible to users" : "Hidden while Maintenance is Off"}
                </span>
              </div>
              <div
                className={`rounded-xl border p-4 text-center space-y-2 ${
                  draft.maintenanceMode
                    ? "bg-warning/10 border-warning/30 text-base-content"
                    : "bg-base-100 border-base-300 text-base-content/60"
                }`}
              >
                <span className="badge badge-xs badge-warning badge-outline font-semibold">
                  Maintenance in Progress
                </span>
                <p className="text-xs font-bold tracking-tight text-base-content">
                  We&apos;ll Be Back Soon!
                </p>
                <p className="text-xs leading-relaxed">
                  {bannerMessageTrimmed ||
                    "Chatty is temporarily unavailable due to scheduled maintenance."}
                </p>
                {draft.maintenanceMode && draft.maintenanceEndAt && !maintenanceScheduleError && (
                  <div className="pt-1 flex flex-col items-center gap-1.5">
                    <span className="text-[11px] font-medium text-base-content/80">
                      Expected back at {formatScheduleTimestamps(draft.maintenanceEndAt)?.localLabel}
                    </span>
                    <span className="badge badge-xs badge-primary badge-outline font-semibold tabular-nums">
                      Auto-ending in {formatCountdown(draft.maintenanceEndAt, nowMs)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: APPLICATION FEATURES */}
        <section className="admin-surface p-5 space-y-4">
          <div className="pb-3 border-b border-base-300/70">
            <h2 className="text-sm font-bold text-base-content">
              Application Features
            </h2>
            <p className="text-xs text-base-content/55">
              Runtime switches enforced across backend REST APIs and Socket.IO gateways.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                key: "aiAssistantEnabled" as const,
                label: "AI Assistant Features",
                desc: "Enables Gemini-backed smart replies, summarization, writing/voice/image AI tools, and live call captions.",
                icon: <Bot className="size-4" />,
              },
              {
                key: "storiesEnabled" as const,
                label: "24h Stories",
                desc: "Controls posting and viewing status stories without deleting or expiring existing story documents.",
                icon: <Clock className="size-4" />,
              },
              {
                key: "callsEnabled" as const,
                label: "Audio & Video Calling",
                desc: "Controls WebRTC 1:1 & group call signaling and ICE discovery. Disabling terminates active call sessions.",
                icon: <PhoneCall className="size-4" />,
              },
            ].map((item) => {
              const enabled = Boolean(draft[item.key]);
              return (
                <label
                  key={item.key}
                  className="admin-surface-subtle p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="size-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                      {item.icon}
                    </span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={!canEdit || saving}
                      onChange={(e) =>
                        setDraft((d) =>
                          d ? { ...d, [item.key]: e.target.checked } : d,
                        )
                      }
                      className="toggle toggle-primary toggle-sm shrink-0"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{item.label}</span>
                      <span
                        className={`badge badge-xs font-semibold ${
                          enabled ? "badge-success badge-outline" : "badge-ghost"
                        }`}
                      >
                        {enabled ? "Active" : "Disabled"}
                      </span>
                    </div>
                    <p className="text-xs text-base-content/60 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* SECTION 3 & 4: SECURITY POLICIES & CAPACITY */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="admin-surface p-5 space-y-4">
            <div className="pb-3 border-b border-base-300/70">
              <h2 className="text-sm font-bold text-base-content">
                Security Policies
              </h2>
              <p className="text-xs text-base-content/55">
                Enforced on administrative login and every protected admin API session.
              </p>
            </div>

            <label className="admin-surface-subtle flex items-start justify-between gap-4 p-4 cursor-pointer hover:border-primary/40 transition-colors">
              <div className="flex items-start gap-3 min-w-0">
                <span className="size-9 rounded-xl bg-error/12 text-error border border-error/25 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="size-4" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">
                      Policy: Require Admin 2FA
                    </span>
                    <span
                      className={`badge badge-xs font-semibold ${
                        draft.requireAdmin2FA ? "badge-error badge-outline" : "badge-ghost"
                      }`}
                    >
                      {draft.requireAdmin2FA ? "Mandatory" : "Optional"}
                    </span>
                  </div>
                  <p className="text-xs text-base-content/60 leading-relaxed">
                    Requires 2FA enrollment and verified TOTP session tokens across all administrative accounts, including Super Admin.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.requireAdmin2FA}
                disabled={!canEdit || saving}
                onChange={(e) =>
                  setDraft((d) =>
                    d ? { ...d, requireAdmin2FA: e.target.checked } : d,
                  )
                }
                className="toggle toggle-error toggle-sm shrink-0 mt-1"
              />
            </label>
          </section>

          <section className="admin-surface p-5 space-y-4">
            <div className="pb-3 border-b border-base-300/70 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-base-content">
                  Capacity &amp; Limits
                </h2>
                <p className="text-xs text-base-content/55">
                  Atomically enforced in group creation, member additions, and invitations.
                </p>
              </div>
              <span className="size-9 rounded-xl bg-info/12 text-info border border-info/25 flex items-center justify-center shrink-0">
                <UsersRound className="size-4" />
              </span>
            </div>

            <AdminFormField
              label={`Max Group Member Cap (${CAP_MIN}–${CAP_MAX})`}
              error={capValidation.error}
              hint={`Authoritative server limit: ${saved.maxGroupSize} members`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <input
                  type="range"
                  min={CAP_MIN}
                  max={CAP_MAX}
                  disabled={!canEdit || saving}
                  value={
                    capValidation.valid
                      ? capValidation.value!
                      : Number(saved.maxGroupSize) || 256
                  }
                  onChange={(e) =>
                    setDraft((d) =>
                      d ? { ...d, maxGroupSize: Number(e.target.value) } : d,
                    )
                  }
                  className="range range-primary range-xs flex-1"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={!canEdit || saving}
                  value={draft.maxGroupSize}
                  onChange={(e) =>
                    setDraft((d) =>
                      d ? { ...d, maxGroupSize: e.target.value } : d,
                    )
                  }
                  aria-label="Max Group Member Cap"
                  className="input input-bordered input-sm w-28 rounded-xl tabular-nums font-semibold"
                />
              </div>
            </AdminFormField>
          </section>
        </div>

        {/* Sticky Unsaved Changes Bar & Save Action */}
        {canEdit && (
          <div className="admin-surface sticky bottom-3 z-20 p-4 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2 text-xs">
              {isDirty ? (
                <span className="inline-flex items-center gap-1.5 text-warning font-semibold">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span className="badge badge-xs badge-warning font-semibold">
                    Unsaved changes
                  </span>
                  <span className="font-mono text-[11px]">{changedKeys.join(", ")}</span>
                </span>
              ) : (
                <span className="text-base-content/60">
                  Configuration matches persisted MongoDB state
                  {saved.updatedBy?.fullName
                    ? ` (last edited by ${saved.updatedBy.fullName})`
                    : ""}
                  .
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isDirty && (
                <>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Audit log reason (optional)..."
                    className="input input-bordered input-xs sm:input-sm w-56 rounded-xl text-xs"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setDraft(saved);
                      setReason("");
                    }}
                    className="btn btn-sm btn-ghost border border-base-300 rounded-xl gap-1.5"
                  >
                    <RotateCcw className="size-3.5" />
                    Discard
                  </button>
                </>
              )}
              <button
                type="submit"
                disabled={!isDirty || hasValidationErrors || saving}
                className="btn btn-primary btn-sm rounded-xl gap-1.5"
              >
                {saving && <span className="loading loading-spinner loading-xs" />}
                <Save className="size-4" />
                Save changes
              </button>
            </div>
          </div>
        )}
      </form>

      <AdminConfirmDialog
        open={confirmOpen}
        title="Confirm Critical Platform Settings Change"
        description={highRiskNotices.join(" • ")}
        confirmLabel="Apply & Audit Settings"
        confirmVariant="warning"
        loading={saving}
        onCancel={() => !saving && setConfirmOpen(false)}
        onConfirm={(dialogReason) => executeSave(dialogReason || reason)}
      />
    </div>
  );
};
