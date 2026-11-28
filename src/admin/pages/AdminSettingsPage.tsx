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
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

interface PlatformSettingsState {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationEnabled: boolean;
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
  const dirtyRef = React.useRef(false);

  const loadSettings = useCallback(async (preserveDraftIfDirty = false) => {
    setLoading(true);
    setError(null);
    try {
      const { settings } = await adminApi.getSettings();
      const normalized: PlatformSettingsState = {
        maintenanceMode: Boolean(settings.maintenanceMode),
        maintenanceMessage: String(settings.maintenanceMessage ?? ""),
        registrationEnabled: settings.registrationEnabled !== false,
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

  const changedKeys = useMemo(() => {
    if (!saved || !draft) return [];
    const keys: string[] = [];
    if (saved.maintenanceMode !== draft.maintenanceMode) keys.push("maintenanceMode");
    if (saved.maintenanceMessage.trim() !== bannerMessageTrimmed)
      keys.push("maintenanceMessage");
    if (saved.registrationEnabled !== draft.registrationEnabled)
      keys.push("registrationEnabled");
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
  const hasValidationErrors = Boolean(!capValidation.valid || bannerError);

  const highRiskNotices = useMemo(() => {
    if (!saved || !draft) return [];
    const warnings: string[] = [];
    if (!saved.maintenanceMode && draft.maintenanceMode) {
      warnings.push(
        "Enabling Maintenance Mode restricts public API & WebSocket traffic (returns HTTP 503) while preserving /health, /settings/public, and /admin recovery access.",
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
    if (!draft || !saved || saving || !capValidation.valid || bannerError) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        maintenanceMode: Boolean(draft.maintenanceMode),
        maintenanceMessage: bannerMessageTrimmed,
        registrationEnabled: Boolean(draft.registrationEnabled),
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
        registrationEnabled: updated.registrationEnabled !== false,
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
      setReason("");
      setConfirmOpen(false);
      toast.success("Platform settings persisted & audited");
    } catch (err) {
      // Restore authoritative server truth? Keep draft intact so admin doesn't lose edits, unless MFA error
      toast.error(getErrorMessage(err, "Failed to update settings."));
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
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
  if (error && !draft) return <AdminErrorState message={error} onRetry={loadSettings} />;
  if (!draft || !saved) return null;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Platform Settings"
        description="Manage global platform availability, feature controls, security policies, and capacity limits."
        badge={
          <span className="badge badge-sm badge-ghost tabular-nums">
            v{saved.configVersion ?? 1} •{" "}
            {saved.updatedAt ? `Updated ${formatDateTime(saved.updatedAt)}` : "Synced"}
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => loadSettings(false)}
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
            <AdminStatusBadge status={saved.maintenanceMode ? "suspended" : "active"} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
                      {draft.maintenanceMode ? "Active Lock" : "Disabled"}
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
                onChange={(e) =>
                  setDraft((d) => (d ? { ...d, maintenanceMode: e.target.checked } : d))
                }
                className="toggle toggle-warning toggle-sm shrink-0 mt-1"
              />
            </label>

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
                      {draft.registrationEnabled ? "Open" : "Closed"}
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
                onChange={(e) =>
                  setDraft((d) =>
                    d ? { ...d, registrationEnabled: e.target.checked } : d,
                  )
                }
                className="toggle toggle-primary toggle-sm shrink-0 mt-1"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            <AdminFormField
              label="Maintenance Banner Message"
              error={bannerError}
              hint={`${bannerMessageTrimmed.length}/${BANNER_MAX_LEN} characters • Plain text only`}
            >
              <textarea
                rows={3}
                maxLength={BANNER_MAX_LEN}
                disabled={!canEdit || saving}
                value={draft.maintenanceMessage}
                onChange={(e) =>
                  setDraft((d) =>
                    d ? { ...d, maintenanceMessage: e.target.value } : d,
                  )
                }
                placeholder="Chatty is undergoing scheduled maintenance..."
                className="textarea textarea-bordered w-full rounded-xl text-sm"
              />
            </AdminFormField>

            <div className="admin-surface-subtle p-4 space-y-2">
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
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  draft.maintenanceMode
                    ? "bg-warning/10 border-warning/30 text-base-content"
                    : "bg-base-100 border-base-300 text-base-content/55"
                }`}
              >
                {bannerMessageTrimmed || "Chatty is undergoing scheduled maintenance."}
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
          <div className="admin-surface p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2 text-xs">
              {isDirty ? (
                <span className="inline-flex items-center gap-1.5 text-warning font-semibold">
                  <AlertTriangle className="size-4 shrink-0" />
                  {changedKeys.length} unsaved change{changedKeys.length === 1 ? "" : "s"}:{" "}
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
                Save Settings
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
