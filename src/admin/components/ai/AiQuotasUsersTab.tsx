import React, { useState } from "react";
import {
  AlertTriangle,
  Eye,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserX,
} from "lucide-react";
import { AdminDataTable, type TableColumn } from "../AdminDataTable";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminFilter } from "../AdminFilter";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminModal } from "../AdminModal";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { formatDateTime } from "../../utils/formatters";
import {
  QUOTA_TIER_BADGE,
  type AiFeatureGovernanceItem,
  type AiQuotaLimits,
  type AiRequestLogItem,
  type AiUserQuotaRow,
} from "./aiConstants";
import type { PaginationMeta } from "../../types/admin.types";

interface AiQuotasUsersTabProps {
  month: string;
  defaultQuotas: AiQuotaLimits;
  enforceUserQuotas: boolean;
  quotaWarningThresholds: number[];
  features: AiFeatureGovernanceItem[];
  usersRows: AiUserQuotaRow[];
  pagination: PaginationMeta;
  loading: boolean;
  search: string;
  quotaFilter: string;
  canUpdateQuotas: boolean;
  canManageFeatures: boolean;
  isSuperAdmin: boolean;
  saving: boolean;
  onSearchChange: (val: string) => void;
  onQuotaFilterChange: (val: string) => void;
  onPageChange: (page: number) => void;
  onSaveUserQuota: (
    userId: string,
    payload: {
      text?: number;
      images?: number;
      voiceMinutes?: number;
      analysis?: number;
      reason?: string;
    },
  ) => Promise<void>;
  onSaveGlobalDefaults: (payload: {
    defaultAiMonthlyQuota: AiQuotaLimits;
    enforceUserQuotas: boolean;
    quotaWarningThresholds: number[];
    reason?: string;
  }) => Promise<void>;
  onSaveUserRestriction: (
    userId: string,
    payload: {
      aiDisabled: boolean;
      blockedFeatures: string[];
      customDailyCap: number | null;
      reason: string;
    },
  ) => Promise<void>;
  onFetchUserDetail: (userId: string) => Promise<{
    user: Record<string, any>;
    month: string;
    usage: Record<string, any>;
    quotaStatus: Record<string, any>;
    restriction: Record<string, any> | null;
    recentLogs: AiRequestLogItem[];
    moderationCount: number;
  } | null>;
}

const QuotaProgressMini: React.FC<{
  label: string;
  used: number;
  limit: number;
}> = ({ label, used, limit }) => {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const barColor =
    pct >= 100
      ? "bg-error"
      : pct >= 90
        ? "bg-error/85"
        : pct >= 75
          ? "bg-warning"
          : "bg-primary";

  return (
    <div className="min-w-[92px] space-y-1">
      <div className="flex items-center justify-between text-[11px] tabular-nums">
        <span className="text-base-content/60">{label}</span>
        <span className="font-semibold text-base-content">
          {used}/{limit}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-base-300/70 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const AiQuotasUsersTab: React.FC<AiQuotasUsersTabProps> = ({
  month,
  defaultQuotas,
  enforceUserQuotas,
  quotaWarningThresholds,
  features,
  usersRows,
  pagination,
  loading,
  search,
  quotaFilter,
  canUpdateQuotas,
  canManageFeatures,
  isSuperAdmin,
  saving,
  onSearchChange,
  onQuotaFilterChange,
  onPageChange,
  onSaveUserQuota,
  onSaveGlobalDefaults,
  onSaveUserRestriction,
  onFetchUserDetail,
}) => {
  const [editingQuotaRow, setEditingQuotaRow] = useState<AiUserQuotaRow | null>(
    null,
  );
  const [quotaForm, setQuotaForm] = useState({
    text: "500",
    images: "50",
    voiceMinutes: "60",
    analysis: "200",
    reason: "",
  });

  const [defaultsOpen, setDefaultsOpen] = useState(false);
  const [defaultsForm, setDefaultsForm] = useState({
    text: String(defaultQuotas.text),
    images: String(defaultQuotas.images),
    voiceMinutes: String(defaultQuotas.voiceMinutes),
    analysis: String(defaultQuotas.analysis),
    enforce: enforceUserQuotas,
    reason: "",
  });

  const [restrictRow, setRestrictRow] = useState<AiUserQuotaRow | null>(null);
  const [restrictDisabled, setRestrictDisabled] = useState(false);
  const [restrictBlockedFeatures, setRestrictBlockedFeatures] = useState<
    string[]
  >([]);
  const [restrictDailyCap, setRestrictDailyCap] = useState("");
  const [restrictReason, setRestrictReason] = useState("");

  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<Awaited<
    ReturnType<AiQuotasUsersTabProps["onFetchUserDetail"]>
  > | null>(null);

  const openQuotaModal = (row: AiUserQuotaRow) => {
    setEditingQuotaRow(row);
    setQuotaForm({
      text: String(row.quotaLimits?.text ?? defaultQuotas.text),
      images: String(row.quotaLimits?.images ?? defaultQuotas.images),
      voiceMinutes: String(
        row.quotaLimits?.voiceMinutes ?? defaultQuotas.voiceMinutes,
      ),
      analysis: String(row.quotaLimits?.analysis ?? defaultQuotas.analysis),
      reason: "",
    });
  };

  const openDefaultsModal = () => {
    setDefaultsForm({
      text: String(defaultQuotas.text),
      images: String(defaultQuotas.images),
      voiceMinutes: String(defaultQuotas.voiceMinutes),
      analysis: String(defaultQuotas.analysis),
      enforce: enforceUserQuotas,
      reason: "",
    });
    setDefaultsOpen(true);
  };

  const openRestrictModal = (row: AiUserQuotaRow) => {
    setRestrictRow(row);
    setRestrictDisabled(Boolean(row.restriction?.aiDisabled));
    setRestrictBlockedFeatures(row.restriction?.blockedFeatures || []);
    setRestrictDailyCap(
      row.restriction?.customDailyCap !== null &&
        row.restriction?.customDailyCap !== undefined
        ? String(row.restriction.customDailyCap)
        : "",
    );
    setRestrictReason(row.restriction?.reason || "");
  };

  const inspectUser = async (uid: string) => {
    setDetailLoading(true);
    setDetailData(null);
    const data = await onFetchUserDetail(uid);
    setDetailData(data);
    setDetailLoading(false);
  };

  const columns: TableColumn<AiUserQuotaRow>[] = [
    {
      key: "user",
      header: "User",
      render: (row) => (
        <div className="min-w-0">
          <div className="font-semibold text-base-content truncate">
            {row.userId?.fullName || row.userId?.username || "Unknown User"}
          </div>
          <div className="text-[11px] text-base-content/55 truncate">
            {row.userId?.email || "—"}
          </div>
          {row.restriction &&
            (row.restriction.aiDisabled ||
              (row.restriction.blockedFeatures?.length || 0) > 0) && (
              <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-error/15 text-error border border-error/25">
                <UserX className="size-3" />
                {row.restriction.aiDisabled
                  ? "AI Access Suspended"
                  : `${row.restriction.blockedFeatures.length} features blocked`}
              </span>
            )}
        </div>
      ),
    },
    {
      key: "text",
      header: "Text",
      render: (row) => (
        <QuotaProgressMini
          label="Requests"
          used={row.textRequests || 0}
          limit={row.quotaLimits?.text ?? defaultQuotas.text}
        />
      ),
    },
    {
      key: "images",
      header: "Images",
      render: (row) => (
        <QuotaProgressMini
          label="Generated"
          used={row.imageGenerations || 0}
          limit={row.quotaLimits?.images ?? defaultQuotas.images}
        />
      ),
    },
    {
      key: "voice",
      header: "Voice (min)",
      render: (row) => (
        <QuotaProgressMini
          label="Minutes"
          used={row.voiceMinutes || 0}
          limit={row.quotaLimits?.voiceMinutes ?? defaultQuotas.voiceMinutes}
        />
      ),
    },
    {
      key: "analysis",
      header: "Analysis",
      render: (row) => (
        <QuotaProgressMini
          label="Runs"
          used={row.analysisRequests || 0}
          limit={row.quotaLimits?.analysis ?? defaultQuotas.analysis}
        />
      ),
    },
    {
      key: "status",
      header: "Threshold Status",
      render: (row) => {
        const tier = row.quotaStatus?.tier || "healthy";
        const cfg = QUOTA_TIER_BADGE[tier] || QUOTA_TIER_BADGE.healthy;
        return (
          <div className="space-y-1">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cfg.badgeClass}`}
            >
              {cfg.label}
            </span>
            {row.quotaStatus?.hasCustomQuota && (
              <div className="text-[10px] text-primary font-semibold">
                Custom Quota
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (row) => {
        const uid = String(row.userId?._id || "");
        if (!uid) return null;
        return (
          <div className="inline-flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => inspectUser(uid)}
              className="btn btn-xs btn-ghost border border-base-300 gap-1"
              title="Inspect user AI details"
            >
              <Eye className="size-3.5" /> Inspect
            </button>
            {canUpdateQuotas && (
              <button
                type="button"
                onClick={() => openQuotaModal(row)}
                className="btn btn-xs btn-outline gap-1"
              >
                <Sliders className="size-3" /> Quota
              </button>
            )}
            {canManageFeatures && (
              <button
                type="button"
                onClick={() => openRestrictModal(row)}
                className={`btn btn-xs btn-outline gap-1 ${
                  row.restriction?.aiDisabled ? "btn-warning" : "btn-error"
                }`}
              >
                <ShieldAlert className="size-3" />
                {row.restriction?.aiDisabled ? "Restore" : "Restrict"}
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      {/* Global Monthly Quota Defaults & Enforcement Card */}
      <div className="admin-surface p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-base-content">
              Global Monthly AI Quota Policy ({month})
            </h3>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                enforceUserQuotas
                  ? "bg-error/12 text-error border-error/30"
                  : "bg-info/12 text-info border-info/30"
              }`}
            >
              {enforceUserQuotas ? (
                <>
                  <AlertTriangle className="size-3" /> Strict Hard Enforcement Active
                </>
              ) : (
                <>
                  <ShieldCheck className="size-3" /> Soft Threshold Monitoring
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-base-content/65">
            Default monthly allocations applied to newly initialized usage records. Warning tiers monitor{" "}
            <span className="font-semibold text-base-content">
              {quotaWarningThresholds.join("%, ")}%
            </span>
            .
          </p>
          <div className="flex flex-wrap gap-2 pt-1 text-xs tabular-nums">
            <span className="badge badge-ghost border-base-300">
              Text: <strong className="ml-1">{defaultQuotas.text}</strong>
            </span>
            <span className="badge badge-ghost border-base-300">
              Images: <strong className="ml-1">{defaultQuotas.images}</strong>
            </span>
            <span className="badge badge-ghost border-base-300">
              Voice: <strong className="ml-1">{defaultQuotas.voiceMinutes}m</strong>
            </span>
            <span className="badge badge-ghost border-base-300">
              Analysis: <strong className="ml-1">{defaultQuotas.analysis}</strong>
            </span>
          </div>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={openDefaultsModal}
            className="btn btn-primary btn-sm shrink-0 gap-1.5"
          >
            <Sliders className="size-3.5" /> Configure Default Quotas
          </button>
        )}
      </div>

      {/* Toolbar */}
      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={onSearchChange}
            placeholder="Search any user by name, email, or @username..."
          />
        }
        filters={
          <AdminFilter
            label="Filter"
            value={quotaFilter}
            onChange={onQuotaFilterChange}
            options={[
              { label: "All Users", value: "all" },
              { label: "Near Limit (75%-99%)", value: "near_limit" },
              { label: "Exceeded (100%+)", value: "exceeded" },
              { label: "Restricted AI Access", value: "restricted" },
              { label: "Custom Quotas", value: "custom_quota" },
            ]}
          />
        }
        actions={
          <span className="text-xs text-base-content/60 font-medium">
            {pagination.total} user record(s)
          </span>
        }
      />

      <AdminDataTable
        columns={columns}
        data={usersRows}
        loading={loading}
        pagination={pagination}
        onPageChange={onPageChange}
        rowKey={(row) =>
          String(row._id || row.userId?._id || Math.random())
        }
        emptyTitle="No matching AI user quota records"
        emptyDescription="Users will populate here automatically when they interact with AI features, or search above by email/username to configure quotas proactively."
      />

      {/* Per-User Monthly Quota Modal */}
      <AdminModal
        open={Boolean(editingQuotaRow)}
        title={`Adjust Monthly AI Quota — ${
          editingQuotaRow?.userId?.fullName ||
          editingQuotaRow?.userId?.email ||
          "User"
        }`}
        subtitle={`Billing cycle: ${month}`}
        onClose={() => setEditingQuotaRow(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingQuotaRow(null)}
              className="btn btn-sm btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="ai-user-quota-form"
              disabled={saving}
              className="btn btn-sm btn-primary"
            >
              {saving && <span className="loading loading-spinner loading-xs" />}
              Save User Quota
            </button>
          </>
        }
      >
        <form
          id="ai-user-quota-form"
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editingQuotaRow?.userId?._id) return;
            await onSaveUserQuota(String(editingQuotaRow.userId._id), {
              text: Number(quotaForm.text),
              images: Number(quotaForm.images),
              voiceMinutes: Number(quotaForm.voiceMinutes),
              analysis: Number(quotaForm.analysis),
              reason: quotaForm.reason.trim() || "Adjusted monthly user AI quota",
            });
            setEditingQuotaRow(null);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold block mb-1">
                Text Requests Limit
              </label>
              <input
                type="number"
                min={0}
                className="input input-bordered input-sm w-full"
                value={quotaForm.text}
                onChange={(e) =>
                  setQuotaForm((f) => ({ ...f, text: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Image Generations Limit
              </label>
              <input
                type="number"
                min={0}
                className="input input-bordered input-sm w-full"
                value={quotaForm.images}
                onChange={(e) =>
                  setQuotaForm((f) => ({ ...f, images: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Voice Minutes Limit
              </label>
              <input
                type="number"
                min={0}
                className="input input-bordered input-sm w-full"
                value={quotaForm.voiceMinutes}
                onChange={(e) =>
                  setQuotaForm((f) => ({ ...f, voiceMinutes: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Analysis Requests Limit
              </label>
              <input
                type="number"
                min={0}
                className="input input-bordered input-sm w-full"
                value={quotaForm.analysis}
                onChange={(e) =>
                  setQuotaForm((f) => ({ ...f, analysis: e.target.value }))
                }
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">
              Audit Reason
            </label>
            <input
              type="text"
              className="input input-bordered input-sm w-full"
              placeholder="e.g. Increased text allocation for enterprise tester..."
              value={quotaForm.reason}
              onChange={(e) =>
                setQuotaForm((f) => ({ ...f, reason: e.target.value }))
              }
            />
          </div>
        </form>
      </AdminModal>

      {/* Global Quota Defaults & Enforcement Modal */}
      <AdminModal
        open={defaultsOpen}
        title="Configure Global AI Quota Policy"
        subtitle="Super Admin default monthly quotas and enforcement mode"
        onClose={() => setDefaultsOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDefaultsOpen(false)}
              className="btn btn-sm btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="ai-global-quota-form"
              disabled={saving}
              className="btn btn-sm btn-primary"
            >
              {saving && <span className="loading loading-spinner loading-xs" />}
              Update Global Policy
            </button>
          </>
        }
      >
        <form
          id="ai-global-quota-form"
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveGlobalDefaults({
              defaultAiMonthlyQuota: {
                text: Number(defaultsForm.text),
                images: Number(defaultsForm.images),
                voiceMinutes: Number(defaultsForm.voiceMinutes),
                analysis: Number(defaultsForm.analysis),
              },
              enforceUserQuotas: defaultsForm.enforce,
              quotaWarningThresholds,
              reason:
                defaultsForm.reason.trim() ||
                "Updated global AI quota defaults and enforcement mode",
            });
            setDefaultsOpen(false);
          }}
        >
          <div className="flex items-center justify-between rounded-xl bg-base-200/50 border border-base-300 p-3">
            <div>
              <div className="text-xs font-bold text-base-content">
                Strict Monthly Quota Enforcement
              </div>
              <div className="text-[11px] text-base-content/60">
                When enabled, requests exceeding 100% of a user's monthly quota return 429 Too Many Requests.
              </div>
            </div>
            <input
              type="checkbox"
              className="toggle toggle-primary toggle-sm"
              checked={defaultsForm.enforce}
              onChange={(e) =>
                setDefaultsForm((f) => ({ ...f, enforce: e.target.checked }))
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold block mb-1">
                Default Text Requests
              </label>
              <input
                type="number"
                min={0}
                className="input input-bordered input-sm w-full"
                value={defaultsForm.text}
                onChange={(e) =>
                  setDefaultsForm((f) => ({ ...f, text: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Default Image Generations
              </label>
              <input
                type="number"
                min={0}
                className="input input-bordered input-sm w-full"
                value={defaultsForm.images}
                onChange={(e) =>
                  setDefaultsForm((f) => ({ ...f, images: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Default Voice Minutes
              </label>
              <input
                type="number"
                min={0}
                className="input input-bordered input-sm w-full"
                value={defaultsForm.voiceMinutes}
                onChange={(e) =>
                  setDefaultsForm((f) => ({
                    ...f,
                    voiceMinutes: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Default Analysis Runs
              </label>
              <input
                type="number"
                min={0}
                className="input input-bordered input-sm w-full"
                value={defaultsForm.analysis}
                onChange={(e) =>
                  setDefaultsForm((f) => ({ ...f, analysis: e.target.value }))
                }
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">
              Audit Reason
            </label>
            <input
              type="text"
              className="input input-bordered input-sm w-full"
              placeholder="Explain why default AI quotas are changing..."
              value={defaultsForm.reason}
              onChange={(e) =>
                setDefaultsForm((f) => ({ ...f, reason: e.target.value }))
              }
            />
          </div>
        </form>
      </AdminModal>

      {/* Restrict / Restore User AI Access Modal */}
      <AdminModal
        open={Boolean(restrictRow)}
        title={`AI Access Control — ${
          restrictRow?.userId?.fullName || restrictRow?.userId?.email || "User"
        }`}
        subtitle="Suspend all AI features, block specific tools, or cap daily requests"
        onClose={() => setRestrictRow(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setRestrictRow(null)}
              className="btn btn-sm btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="ai-user-restrict-form"
              disabled={saving}
              className="btn btn-sm btn-primary"
            >
              {saving && <span className="loading loading-spinner loading-xs" />}
              Apply User Restriction
            </button>
          </>
        }
      >
        <form
          id="ai-user-restrict-form"
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!restrictRow?.userId?._id) return;
            await onSaveUserRestriction(String(restrictRow.userId._id), {
              aiDisabled: restrictDisabled,
              blockedFeatures: restrictBlockedFeatures,
              customDailyCap: restrictDailyCap.trim()
                ? Number(restrictDailyCap)
                : null,
              reason:
                restrictReason.trim() ||
                "Updated user AI access restriction policy",
            });
            setRestrictRow(null);
          }}
        >
          <div className="flex items-center justify-between rounded-xl bg-base-200/50 border border-base-300 p-3">
            <div>
              <div className="text-xs font-bold text-base-content">
                Suspend All AI Access for User
              </div>
              <div className="text-[11px] text-base-content/60">
                Blocks this user from invoking any Chatty AI feature while preserving chat access.
              </div>
            </div>
            <input
              type="checkbox"
              className="toggle toggle-error toggle-sm"
              checked={restrictDisabled}
              onChange={(e) => setRestrictDisabled(e.target.checked)}
            />
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">
              Custom Daily AI Request Cap (Optional)
            </label>
            <input
              type="number"
              min={1}
              max={100000}
              className="input input-bordered input-sm w-full"
              placeholder="Leave empty for no extra daily cap"
              value={restrictDailyCap}
              onChange={(e) => setRestrictDailyCap(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold block">
              Block Specific AI Modules
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl border border-base-300 bg-base-200/30">
              {features.map((f) => {
                const blocked = restrictBlockedFeatures.includes(f.key);
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() =>
                      setRestrictBlockedFeatures((prev) =>
                        prev.includes(f.key)
                          ? prev.filter((k) => k !== f.key)
                          : [...prev, f.key],
                      )
                    }
                    className={`btn btn-xs ${
                      blocked
                        ? "btn-error"
                        : "btn-ghost border border-base-300 text-base-content/75"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">
              Audit Reason
            </label>
            <input
              type="text"
              className="input input-bordered input-sm w-full"
              placeholder="e.g. Repeated spam / abuse mitigation..."
              value={restrictReason}
              onChange={(e) => setRestrictReason(e.target.value)}
            />
          </div>
        </form>
      </AdminModal>

      {/* Safe User AI Inspection Drawer */}
      <AdminDetailsDrawer
        open={detailLoading || Boolean(detailData)}
        title={detailData?.user?.fullName || "User AI Telemetry"}
        subtitle={detailData?.user?.email}
        onClose={() => {
          setDetailData(null);
          setDetailLoading(false);
        }}
      >
        {detailLoading ? (
          <div className="flex items-center justify-center py-12">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        ) : (
          detailData && (
            <div className="space-y-5">
              <div className="rounded-xl bg-base-200/45 border border-base-300 p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-base-content/60">Account Role</span>
                  <span className="font-semibold capitalize">
                    {detailData.user.role || "user"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-base-content/60">Moderation Flags</span>
                  <span className="font-bold tabular-nums">
                    {detailData.moderationCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-base-content/60">AI Access Status</span>
                  <AdminStatusBadge
                    status={
                      detailData.restriction?.aiDisabled
                        ? "suspended"
                        : "active"
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-base-content/60">
                  Monthly Consumption ({detailData.month})
                </h4>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg border border-base-300 p-2.5">
                    <div className="text-base-content/60">Text Requests</div>
                    <div className="font-bold text-sm tabular-nums">
                      {detailData.usage.textRequests || 0} /{" "}
                      {detailData.quotaStatus?.limits?.text}
                    </div>
                  </div>
                  <div className="rounded-lg border border-base-300 p-2.5">
                    <div className="text-base-content/60">Images</div>
                    <div className="font-bold text-sm tabular-nums">
                      {detailData.usage.imageGenerations || 0} /{" "}
                      {detailData.quotaStatus?.limits?.images}
                    </div>
                  </div>
                  <div className="rounded-lg border border-base-300 p-2.5">
                    <div className="text-base-content/60">Voice Minutes</div>
                    <div className="font-bold text-sm tabular-nums">
                      {detailData.usage.voiceMinutes || 0} /{" "}
                      {detailData.quotaStatus?.limits?.voiceMinutes}
                    </div>
                  </div>
                  <div className="rounded-lg border border-base-300 p-2.5">
                    <div className="text-base-content/60">Analysis Runs</div>
                    <div className="font-bold text-sm tabular-nums">
                      {detailData.usage.analysisRequests || 0} /{" "}
                      {detailData.quotaStatus?.limits?.analysis}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-base-content/60">
                    Recent Telemetry Metadata (Content Redacted)
                  </h4>
                  <span className="text-[11px] text-base-content/50">
                    Last {detailData.recentLogs?.length || 0} calls
                  </span>
                </div>
                {!detailData.recentLogs?.length ? (
                  <p className="text-xs text-base-content/55 rounded-lg border border-base-300 p-3">
                    No request telemetry logs recorded for this user yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailData.recentLogs.map((log) => (
                      <div
                        key={log._id}
                        className="rounded-lg border border-base-300/80 bg-base-200/35 p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-base-content truncate">
                            {log.feature}
                          </span>
                          <AdminStatusBadge
                            status={
                              log.status === "fallback"
                                ? "degraded"
                                : log.status === "error"
                                  ? "failed"
                                  : log.status
                            }
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-base-content/60">
                          <span>
                            {log.provider}
                            {log.model ? ` / ${log.model}` : ""}
                          </span>
                          <span className="tabular-nums">
                            {log.latencyMs !== null ? `${log.latencyMs}ms` : "—"} •{" "}
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </AdminDetailsDrawer>
    </div>
  );
};
