import React, { useCallback, useEffect, useState } from "react";
import { Bot, Image, Mic, Sparkles, SlidersHorizontal, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminFormField } from "../components/AdminFormField";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminModal } from "../components/AdminModal";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminAiPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();

  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [editingRow, setEditingRow] = useState<any | null>(null);
  const [quotaForm, setQuotaForm] = useState({
    text: 500,
    images: 50,
    voiceMinutes: 60,
    analysis: 200,
    reason: "",
  });
  const [saving, setSaving] = useState(false);

  const loadAi = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAiOverview({ page, limit: 20 });
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load AI operations."));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadAi();
  }, [loadAi]);

  const openQuotaModal = (row: any) => {
    setEditingRow(row);
    setQuotaForm({
      text: row.quotaLimits?.text ?? 500,
      images: row.quotaLimits?.images ?? 50,
      voiceMinutes: row.quotaLimits?.voiceMinutes ?? 60,
      analysis: row.quotaLimits?.analysis ?? 200,
      reason: "",
    });
  };

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    try {
      const uid = editingRow.userId?._id || editingRow.userId;
      await adminApi.updateAiUserQuota(String(uid), {
        month: editingRow.month,
        text: Number(quotaForm.text),
        images: Number(quotaForm.images),
        voiceMinutes: Number(quotaForm.voiceMinutes),
        analysis: Number(quotaForm.analysis),
        reason: quotaForm.reason || "Adjusted from AI Operations console",
      });
      toast.success("AI monthly quota updated");
      setEditingRow(null);
      await loadAi();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const summary = data?.summary || {};
  const rows = data?.usage?.items || [];

  const handleToggleFeature = async () => {
    const current = summary.aiAssistantEnabled !== false;
    try {
      await adminApi.toggleAiFeature(!current, "Toggled from AI Operations console");
      toast.success(`Global AI Assistant ${!current ? "enabled" : "disabled"}`);
      await loadAi();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const columns: TableColumn<any>[] = [
    {
      key: "user",
      header: "User Account",
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold">{r.userId?.fullName || "Unknown"}</p>
          <p className="text-base-content/55">{r.userId?.email || String(r.userId)}</p>
        </div>
      ),
    },
    {
      key: "text",
      header: "Text Requests",
      render: (r) => (
        <span className="tabular-nums text-xs">
          <strong>{r.textRequests}</strong> / {r.quotaLimits?.text ?? 500}
        </span>
      ),
    },
    {
      key: "images",
      header: "Images",
      render: (r) => (
        <span className="tabular-nums text-xs">
          <strong>{r.imageGenerations}</strong> / {r.quotaLimits?.images ?? 50}
        </span>
      ),
    },
    {
      key: "voice",
      header: "Voice Mins",
      render: (r) => (
        <span className="tabular-nums text-xs">
          <strong>{r.voiceMinutes}</strong> / {r.quotaLimits?.voiceMinutes ?? 60}
        </span>
      ),
    },
    {
      key: "analysis",
      header: "Analysis",
      render: (r) => (
        <span className="tabular-nums text-xs">
          <strong>{r.analysisRequests}</strong> / {r.quotaLimits?.analysis ?? 200}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (r) =>
        hasPermission("ai.quotas.update") ? (
          <button
            type="button"
            onClick={() => openQuotaModal(r)}
            className="btn btn-ghost btn-xs text-primary rounded-lg"
          >
            <SlidersHorizontal className="size-3.5" />
            Adjust Quota
          </button>
        ) : (
          <span className="text-xs text-base-content/40">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="AI Operations & Quotas"
        description={`Month: ${data?.month || "Current"} • Primary model: ${
          summary.geminiStatus?.primaryModel || "—"
        }`}
        badge={
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              summary.geminiConfigured
                ? "bg-success/12 text-success border-success/25"
                : "bg-warning/12 text-warning border-warning/30"
            }`}
          >
            Gemini API: {summary.geminiConfigured ? "Configured" : "Not Configured"}
          </span>
        }
        actions={
          <>
            {hasPermission("ai.features.manage") && (
              <button
                type="button"
                onClick={handleToggleFeature}
                className={`btn btn-sm rounded-xl ${
                  summary.aiAssistantEnabled !== false
                    ? "btn-outline btn-warning"
                    : "btn-primary"
                }`}
              >
                AI Feature:{" "}
                {summary.aiAssistantEnabled !== false
                  ? "Enabled (Disable)"
                  : "Disabled (Enable)"}
              </button>
            )}
            <button
              type="button"
              onClick={loadAi}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Text Requests"
          value={summary.textRequests ?? 0}
          subtitle={`${summary.usersCount ?? 0} active AI accounts`}
          icon={<Bot className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Images Generated"
          value={summary.imageGenerations ?? 0}
          icon={<Image className="size-5" />}
          accent="secondary"
        />
        <AdminStatCard
          title="Voice Minutes"
          value={summary.voiceMinutes ?? 0}
          icon={<Mic className="size-5" />}
          accent="info"
        />
        <AdminStatCard
          title="Tokens & Cost"
          value={summary.tokensUsed ?? null}
          unavailableReason="AIUsage stores request counts only (no token/USD meter)"
          icon={<Sparkles className="size-5" />}
          accent="warning"
        />
      </div>

      {error ? (
        <AdminErrorState message={error} onRetry={loadAi} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={rows}
          rowKey={(r) => r.id || r._id}
          loading={loading}
          pagination={data?.usage?.pagination}
          onPageChange={setPage}
          emptyTitle="No AI usage records this month"
        />
      )}

      <AdminModal
        open={Boolean(editingRow)}
        onClose={() => setEditingRow(null)}
        title="Adjust Monthly AI Quota"
        subtitle={editingRow?.userId?.email}
      >
        <form onSubmit={handleSaveQuota} className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <AdminFormField label="Text Requests Limit">
              <input
                type="number"
                min={0}
                value={quotaForm.text}
                onChange={(e) => setQuotaForm((f) => ({ ...f, text: Number(e.target.value) }))}
                className="input input-bordered input-sm w-full rounded-xl"
              />
            </AdminFormField>
            <AdminFormField label="Images Limit">
              <input
                type="number"
                min={0}
                value={quotaForm.images}
                onChange={(e) => setQuotaForm((f) => ({ ...f, images: Number(e.target.value) }))}
                className="input input-bordered input-sm w-full rounded-xl"
              />
            </AdminFormField>
            <AdminFormField label="Voice Minutes Limit">
              <input
                type="number"
                min={0}
                value={quotaForm.voiceMinutes}
                onChange={(e) =>
                  setQuotaForm((f) => ({ ...f, voiceMinutes: Number(e.target.value) }))
                }
                className="input input-bordered input-sm w-full rounded-xl"
              />
            </AdminFormField>
            <AdminFormField label="Analysis Limit">
              <input
                type="number"
                min={0}
                value={quotaForm.analysis}
                onChange={(e) =>
                  setQuotaForm((f) => ({ ...f, analysis: Number(e.target.value) }))
                }
                className="input input-bordered input-sm w-full rounded-xl"
              />
            </AdminFormField>
          </div>
          <AdminFormField label="Audit Reason">
            <input
              type="text"
              value={quotaForm.reason}
              onChange={(e) => setQuotaForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Support upgrade / abuse throttle..."
              className="input input-bordered input-sm w-full rounded-xl"
            />
          </AdminFormField>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingRow(null)}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary btn-sm rounded-xl">
              {saving && <span className="loading loading-spinner loading-xs" />}
              Update Quota
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
