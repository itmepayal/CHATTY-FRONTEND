import React, { useMemo, useState } from "react";
import {
  Activity,
  Lock,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminFilter } from "../AdminFilter";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminModal } from "../AdminModal";
import { AdminEmptyState } from "../AdminEmptyState";
import { formatDateTime } from "../../utils/formatters";
import type { AiFeatureGovernanceItem } from "./aiConstants";

interface AiFeaturesTabProps {
  features: AiFeatureGovernanceItem[];
  globalAiEnabled: boolean;
  canManageFeatures: boolean;
  saving: boolean;
  onUpdateFeature: (
    featureKey: string,
    payload: {
      enabled?: boolean;
      dailyUserLimit?: number | null;
      allowedRoles?: string[];
      disabledReason?: string;
      reason?: string;
    },
  ) => Promise<void>;
}

const ROLE_OPTIONS = ["user", "admin", "moderator", "ai_ops_admin", "super_admin"];

export const AiFeaturesTab: React.FC<AiFeaturesTabProps> = ({
  features,
  globalAiEnabled,
  canManageFeatures,
  saving,
  onUpdateFeature,
}) => {
  const [search, setSearch] = useState("");
  const [providerFilter, setProviderFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<AiFeatureGovernanceItem | null>(null);

  const [formEnabled, setFormEnabled] = useState(true);
  const [formDailyLimit, setFormDailyLimit] = useState("");
  const [formRoles, setFormRoles] = useState<string[]>([]);
  const [formDisabledReason, setFormDisabledReason] = useState("");
  const [formAuditReason, setFormAuditReason] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return features.filter((item) => {
      if (providerFilter !== "all" && item.provider !== providerFilter) return false;
      if (statusFilter === "enabled" && !item.effectivelyEnabled) return false;
      if (statusFilter === "disabled" && item.effectivelyEnabled) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.key.toLowerCase().includes(q) ||
        item.routes.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [features, search, providerFilter, statusFilter]);

  const openEditor = (item: AiFeatureGovernanceItem) => {
    setEditing(item);
    setFormEnabled(item.enabled);
    setFormDailyLimit(
      item.dailyUserLimit !== null && item.dailyUserLimit !== undefined
        ? String(item.dailyUserLimit)
        : "",
    );
    setFormRoles(item.allowedRoles || []);
    setFormDisabledReason(item.disabledReason || "");
    setFormAuditReason("");
  };

  const toggleRole = (role: string) => {
    setFormRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await onUpdateFeature(editing.key, {
      enabled: formEnabled,
      dailyUserLimit: formDailyLimit.trim() ? Number(formDailyLimit) : null,
      allowedRoles: formRoles,
      disabledReason: formDisabledReason.trim(),
      reason:
        formAuditReason.trim() ||
        `Updated AI feature policy for ${editing.label}`,
    });
    setEditing(null);
  };

  return (
    <div className="space-y-4">
      {!globalAiEnabled && (
        <div className="rounded-xl border border-warning/35 bg-warning/10 px-4 py-3 text-xs text-warning flex items-center gap-2.5">
          <Lock className="size-4 shrink-0" />
          <span>
            <strong>Global AI Assistant Switch is currently Disabled.</strong> Individual feature policies remain preserved below, but all runtime AI endpoints are globally paused until re-enabled.
          </span>
        </div>
      )}

      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={setSearch}
            placeholder="Search AI capabilities, routes, or keys..."
          />
        }
        filters={
          <>
            <AdminFilter
              label="Provider"
              value={providerFilter}
              onChange={setProviderFilter}
              options={[
                { label: "All Providers", value: "all" },
                { label: "Gemini", value: "gemini" },
                { label: "Local", value: "local" },
                { label: "Internal", value: "internal" },
              ]}
            />
            <AdminFilter
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { label: "All States", value: "all" },
                { label: "Active", value: "enabled" },
                { label: "Disabled", value: "disabled" },
              ]}
            />
          </>
        }
        actions={
          <span className="text-xs text-base-content/60 font-medium">
            {filtered.length} of {features.length} AI modules
          </span>
        }
      />

      {filtered.length === 0 ? (
        <AdminEmptyState
          title="No matching AI feature modules"
          description="Adjust your search term or provider filter."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={item.key}
              className="admin-surface p-4 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-base-content truncate">
                      {item.label}
                    </h3>
                    <p className="text-[11px] font-mono text-base-content/50 truncate">
                      {item.key} • {item.provider} ({item.quotaCategory})
                    </p>
                  </div>
                  <AdminStatusBadge
                    status={item.effectivelyEnabled ? "active" : "disabled"}
                  />
                </div>

                <p className="text-xs text-base-content/70 leading-relaxed min-h-[2.5rem]">
                  {item.description}
                </p>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-base-200/45 border border-base-300/60 p-2.5 text-center">
                  <div>
                    <div className="text-[10px] uppercase text-base-content/55 font-semibold">
                      Requests
                    </div>
                    <div className="text-sm font-bold tabular-nums text-base-content">
                      {item.metrics.requests.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-base-content/55 font-semibold">
                      Err / Fall
                    </div>
                    <div className="text-sm font-bold tabular-nums">
                      <span className={item.metrics.errors > 0 ? "text-error" : "text-base-content"}>
                        {item.metrics.errors}
                      </span>
                      <span className="text-base-content/35 mx-0.5">/</span>
                      <span className="text-warning">{item.metrics.fallbacks}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-base-content/55 font-semibold">
                      Latency
                    </div>
                    <div className="text-sm font-bold tabular-nums text-base-content">
                      {item.metrics.avgLatencyMs !== null
                        ? `${item.metrics.avgLatencyMs}ms`
                        : "—"}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="badge badge-sm badge-ghost border-base-300">
                    Daily Cap:{" "}
                    {item.dailyUserLimit ? `${item.dailyUserLimit}/user` : "Unlimited"}
                  </span>
                  <span className="badge badge-sm badge-ghost border-base-300">
                    Roles:{" "}
                    {item.allowedRoles.length > 0
                      ? item.allowedRoles.join(", ")
                      : "All Eligible"}
                  </span>
                  {!item.enabled && item.disabledReason && (
                    <span className="text-warning font-medium truncate max-w-full">
                      Note: {item.disabledReason}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-base-300/60">
                <span className="text-[11px] text-base-content/50 flex items-center gap-1">
                  <Activity className="size-3" />
                  {item.metrics.lastRequestAt
                    ? formatDateTime(item.metrics.lastRequestAt)
                    : "No recent activity"}
                </span>

                {canManageFeatures && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        onUpdateFeature(item.key, {
                          enabled: !item.enabled,
                          reason: `${!item.enabled ? "Enabled" : "Disabled"} ${item.label} from AI Feature Matrix`,
                        })
                      }
                      className={`btn btn-xs gap-1 ${
                        item.enabled
                          ? "btn-ghost border border-base-300 text-warning"
                          : "btn-success btn-outline"
                      }`}
                    >
                      {item.enabled ? (
                        <>
                          <ToggleLeft className="size-3.5" /> Disable
                        </>
                      ) : (
                        <>
                          <ToggleRight className="size-3.5" /> Enable
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      className="btn btn-xs btn-outline gap-1"
                    >
                      <SlidersHorizontal className="size-3" /> Policy
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Feature Policy Modal */}
      <AdminModal
        open={Boolean(editing)}
        title={editing ? `Policy: ${editing.label}` : "Feature Policy"}
        subtitle={editing ? `Endpoints: ${editing.routes.join(", ")}` : undefined}
        onClose={() => setEditing(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="btn btn-sm btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="ai-feature-policy-form"
              disabled={saving}
              className="btn btn-sm btn-primary gap-1.5"
            >
              {saving && <span className="loading loading-spinner loading-xs" />}
              <ShieldCheck className="size-3.5" /> Save Feature Policy
            </button>
          </>
        }
      >
        <form id="ai-feature-policy-form" onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-base-200/50 border border-base-300 p-3">
            <div>
              <div className="text-xs font-bold text-base-content">
                Feature Enabled
              </div>
              <div className="text-[11px] text-base-content/60">
                Disabling blocks this specific module while keeping other AI tools online.
              </div>
            </div>
            <input
              type="checkbox"
              className="toggle toggle-primary toggle-sm"
              checked={formEnabled}
              onChange={(e) => setFormEnabled(e.target.checked)}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-base-content/80 flex items-center gap-1.5">
              <Settings2 className="size-3.5" /> Per-User Daily Request Limit (Optional)
            </label>
            <input
              type="number"
              min={1}
              max={100000}
              value={formDailyLimit}
              onChange={(e) => setFormDailyLimit(e.target.value)}
              placeholder="Leave empty for unlimited daily requests"
              className="input input-bordered input-sm w-full"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-base-content/80 block">
              Restrict to Specific Account Roles (empty = all authenticated users)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ROLE_OPTIONS.map((role) => {
                const selected = formRoles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => toggleRole(role)}
                    className={`btn btn-xs ${
                      selected ? "btn-primary" : "btn-ghost border border-base-300"
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
          </div>

          {!formEnabled && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-base-content/80 block">
                User-Facing Disabled Message
              </label>
              <input
                type="text"
                value={formDisabledReason}
                onChange={(e) => setFormDisabledReason(e.target.value)}
                placeholder="Shown when user tries to access this paused feature..."
                className="input input-bordered input-sm w-full"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-base-content/80 block">
              Audit Log Reason
            </label>
            <input
              type="text"
              value={formAuditReason}
              onChange={(e) => setFormAuditReason(e.target.value)}
              placeholder="Reason recorded in AdminAuditLog..."
              className="input input-bordered input-sm w-full"
            />
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
