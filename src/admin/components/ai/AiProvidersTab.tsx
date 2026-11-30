import React, { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Cpu,
  Image as ImageIcon,
  KeyRound,
  Mic,
  PauseCircle,
  PlayCircle,
  Radio,
  ShieldAlert,
  Sparkles,
  StopCircle,
  Zap,
} from "lucide-react";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminConfirmDialog } from "../AdminConfirmDialog";
import { formatDateTime } from "../../utils/formatters";
import type { AiProviderHealthSnapshot } from "./aiConstants";

interface ProviderInfo {
  geminiConfigured: boolean;
  geminiEnabled: boolean;
  primaryModel: string;
  fallbackModels: string[];
  modelsSource: string;
  supportedModels: string[];
  callingCaptionModel: string;
  health: AiProviderHealthSnapshot;
}

interface ProviderBreakdown {
  provider: string;
  requests: number;
  errors: number;
  fallbacks: number;
  avgLatencyMs: number | null;
}

interface AiProvidersTabProps {
  provider: ProviderInfo;
  providerSummary: {
    textProvider?: string;
    imageProvider?: string;
    voiceProvider?: string;
    callingCaptionProvider?: string;
    breakdown?: ProviderBreakdown[];
  };
  isSuperAdmin: boolean;
  testingProvider: boolean;
  savingConfig: boolean;
  onTestGemini: () => Promise<void>;
  onSaveGeminiConfig: (payload: {
    geminiEnabled?: boolean;
    primaryModel?: string;
    fallbackModels?: string[];
    reason?: string;
  }) => Promise<void>;
  onAbortInFlight: (payload: {
    disableGemini?: boolean;
    reason?: string;
  }) => Promise<void>;
}

export const AiProvidersTab: React.FC<AiProvidersTabProps> = ({
  provider,
  providerSummary,
  isSuperAdmin,
  testingProvider,
  savingConfig,
  onTestGemini,
  onSaveGeminiConfig,
  onAbortInFlight,
}) => {
  const [primaryModel, setPrimaryModel] = useState(provider.primaryModel);
  const [fallbackModels, setFallbackModels] = useState<string[]>(
    provider.fallbackModels || [],
  );
  const [geminiEnabled, setGeminiEnabled] = useState(provider.geminiEnabled);
  const [reason, setReason] = useState("");
  const [abortDialogOpen, setAbortDialogOpen] = useState(false);
  const [disableOnAbort, setDisableOnAbort] = useState(false);

  useEffect(() => {
    setPrimaryModel(provider.primaryModel);
    setFallbackModels(provider.fallbackModels || []);
    setGeminiEnabled(provider.geminiEnabled);
  }, [provider.primaryModel, provider.fallbackModels, provider.geminiEnabled]);

  const toggleFallbackModel = (model: string) => {
    if (model === primaryModel) return;
    setFallbackModels((prev) =>
      prev.includes(model) ? prev.filter((m) => m !== model) : [...prev, model],
    );
  };

  const hasChanges =
    primaryModel !== provider.primaryModel ||
    geminiEnabled !== provider.geminiEnabled ||
    JSON.stringify(fallbackModels) !== JSON.stringify(provider.fallbackModels || []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveGeminiConfig({
      geminiEnabled,
      primaryModel,
      fallbackModels,
      reason: reason.trim() || "Updated Gemini provider configuration",
    });
    setReason("");
  };

  const healthStatus = provider.health?.status || (provider.geminiConfigured ? "unknown" : "unconfigured");

  return (
    <div className="space-y-5">
      {/* Primary Provider: Google Gemini */}
      <div className="admin-surface p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary border border-primary/25">
              <Sparkles className="size-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-base-content">
                  Google Gemini LLM Provider
                </h2>
                <AdminStatusBadge
                  status={
                    healthStatus === "unconfigured"
                      ? "not_configured"
                      : healthStatus === "disabled"
                        ? "disabled"
                        : healthStatus
                  }
                />
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                    provider.geminiConfigured
                      ? "bg-success/10 text-success border-success/25"
                      : "bg-warning/10 text-warning border-warning/25"
                  }`}
                >
                  <KeyRound className="size-3" />
                  {provider.geminiConfigured
                    ? "GEMINI_API_KEY Loaded (Masked)"
                    : "GEMINI_API_KEY Not Configured"}
                </span>
              </div>
              <p className="text-xs text-base-content/65 mt-1">
                Powers Chatty Assistant, Writing Studio, Translation, Summarization, Natural Language Search, and Live Call Caption Translation. Automatically degrades to local linguistic fallbacks when unavailable.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  onClick={onTestGemini}
                  disabled={testingProvider}
                  className="btn btn-sm btn-outline gap-1.5"
                >
                  {testingProvider ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <Activity className="size-3.5" />
                  )}
                  Run Connectivity Test
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDisableOnAbort(false);
                    setAbortDialogOpen(true);
                  }}
                  className="btn btn-sm btn-error btn-outline gap-1.5"
                >
                  <StopCircle className="size-3.5" />
                  Emergency Abort
                </button>
              </>
            )}
          </div>
        </div>

        {/* Health Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-base-200/50 border border-base-300/70 p-3">
            <p className="text-[11px] uppercase tracking-wide text-base-content/55 font-semibold">
              Active Primary Model
            </p>
            <p className="text-sm font-mono font-bold text-base-content mt-1 truncate">
              {provider.primaryModel}
            </p>
            <p className="text-[11px] text-base-content/55 mt-0.5">
              Source: {provider.modelsSource === "admin_override" ? "Super Admin Override" : "Environment Default"}
            </p>
          </div>
          <div className="rounded-xl bg-base-200/50 border border-base-300/70 p-3">
            <p className="text-[11px] uppercase tracking-wide text-base-content/55 font-semibold">
              Last Verified Latency
            </p>
            <p className="text-sm font-bold text-base-content mt-1 tabular-nums">
              {provider.health?.latencyMs !== null && provider.health?.latencyMs !== undefined
                ? `${provider.health.latencyMs} ms`
                : "Not measured yet"}
            </p>
            <p className="text-[11px] text-base-content/55 mt-0.5">
              {provider.health?.modelTested ? `Model: ${provider.health.modelTested}` : "Run test or live traffic"}
            </p>
          </div>
          <div className="rounded-xl bg-base-200/50 border border-base-300/70 p-3">
            <p className="text-[11px] uppercase tracking-wide text-base-content/55 font-semibold">
              Last Healthy Response
            </p>
            <p className="text-sm font-semibold text-base-content mt-1">
              {provider.health?.lastSuccessAt
                ? formatDateTime(provider.health.lastSuccessAt)
                : "No live success logged"}
            </p>
            <p className="text-[11px] text-base-content/55 mt-0.5">
              Checked: {provider.health?.lastCheckedAt ? formatDateTime(provider.health.lastCheckedAt) : "Never"}
            </p>
          </div>
          <div className="rounded-xl bg-base-200/50 border border-base-300/70 p-3">
            <p className="text-[11px] uppercase tracking-wide text-base-content/55 font-semibold">
              Last Provider Diagnostic
            </p>
            <p className="text-xs font-medium text-base-content/80 mt-1 line-clamp-2">
              {provider.health?.errorMessage
                ? provider.health.errorMessage
                : provider.geminiConfigured
                  ? "No active provider errors reported."
                  : "GEMINI_API_KEY env var is unset; running local fallbacks."}
            </p>
          </div>
        </div>

        {/* Super Admin Model & Provider Controls */}
        <form onSubmit={handleSave} className="border-t border-base-300/70 pt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-base-content/80 flex items-center justify-between">
                <span>Provider Execution State</span>
                <button
                  type="button"
                  disabled={!isSuperAdmin}
                  onClick={() => setGeminiEnabled((v) => !v)}
                  className={`btn btn-xs gap-1 ${
                    geminiEnabled ? "btn-success btn-outline" : "btn-warning btn-outline"
                  }`}
                >
                  {geminiEnabled ? (
                    <>
                      <PlayCircle className="size-3.5" /> Enabled
                    </>
                  ) : (
                    <>
                      <PauseCircle className="size-3.5" /> Paused
                    </>
                  )}
                </button>
              </label>
              <p className="text-[11px] text-base-content/60">
                Pausing Gemini blocks upstream API calls immediately while allowing Chatty services with local linguistic engines to degrade gracefully.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-base-content/80 block">
                Primary Gemini Model
              </label>
              <select
                value={primaryModel}
                disabled={!isSuperAdmin}
                onChange={(e) => {
                  const next = e.target.value;
                  setPrimaryModel(next);
                  setFallbackModels((prev) => prev.filter((m) => m !== next));
                }}
                className="select select-bordered select-sm w-full font-mono text-xs"
              >
                {(provider.supportedModels || []).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-base-content/80 block">
              Fallback Models (tried automatically if primary model fails)
            </label>
            <div className="flex flex-wrap gap-2">
              {(provider.supportedModels || [])
                .filter((m) => m !== primaryModel)
                .map((model) => {
                  const selected = fallbackModels.includes(model);
                  return (
                    <button
                      key={model}
                      type="button"
                      disabled={!isSuperAdmin}
                      onClick={() => toggleFallbackModel(model)}
                      className={`btn btn-xs font-mono ${
                        selected
                          ? "btn-primary"
                          : "btn-ghost border border-base-300 text-base-content/70"
                      }`}
                    >
                      {selected && <CheckCircle2 className="size-3 mr-1" />}
                      {model}
                    </button>
                  );
                })}
            </div>
          </div>

          {isSuperAdmin ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Audit reason for provider/model update (e.g. Switching fallback model)..."
                className="input input-bordered input-sm flex-1 text-xs"
              />
              <button
                type="submit"
                disabled={!hasChanges || savingConfig}
                className="btn btn-primary btn-sm shrink-0"
              >
                {savingConfig && <span className="loading loading-spinner loading-xs" />}
                Save Provider Policy
              </button>
            </div>
          ) : (
            <p className="text-xs text-warning flex items-center gap-1.5">
              <ShieldAlert className="size-3.5" />
              Only an active Super Admin may modify provider models or run live API checks.
            </p>
          )}
        </form>
      </div>

      {/* Secondary & Internal AI Providers Inventory */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="admin-surface p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-base-content">
              <Cpu className="size-4 text-info" />
              Local Linguistic Engine
            </span>
            <AdminStatusBadge status="active" />
          </div>
          <p className="text-xs text-base-content/65">
            Offline deterministic grammar, tone rewrite, and Hinglish translation engine used automatically as a resilient fallback when Gemini is unconfigured or unavailable.
          </p>
        </div>

        <div className="admin-surface p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-base-content">
              <ImageIcon className="size-4 text-secondary" />
              Image Studio Provider
            </span>
            <AdminStatusBadge status="active" />
          </div>
          <p className="text-xs text-base-content/65">
            {providerSummary.imageProvider || "Procedural SVG & DiceBear + Cloudinary URL transforms."} Zero external paid image token cost.
          </p>
        </div>

        <div className="admin-surface p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-base-content">
              <Mic className="size-4 text-warning" />
              Voice Studio Provider
            </span>
            <AdminStatusBadge status="info" />
          </div>
          <p className="text-xs text-base-content/65">
            Internal placeholder transcription, TTS metadata, and summary generator (`voice.provider.js`).
          </p>
        </div>

        <div className="admin-surface p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-base-content">
              <Radio className="size-4 text-primary" />
              Live Call Translation
            </span>
            <AdminStatusBadge status={provider.geminiConfigured && provider.geminiEnabled ? "active" : "degraded"} />
          </div>
          <p className="text-xs text-base-content/65">
            Uses <span className="font-mono">{provider.callingCaptionModel}</span> when Gemini is enabled, falling back cleanly to built-in phrase dictionary.
          </p>
        </div>
      </div>

      {/* Telemetry Breakdown by Provider */}
      <div className="admin-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-base-content flex items-center gap-2">
            <Bot className="size-4 text-primary" />
            Provider Execution Telemetry (Selected Period)
          </h3>
          <span className="text-xs text-base-content/55">
            Live request logs from active AI endpoints
          </span>
        </div>

        {!providerSummary?.breakdown?.length ? (
          <div className="rounded-xl bg-base-200/40 border border-base-300/60 p-4 text-xs text-base-content/65 flex items-center gap-2">
            <Zap className="size-4 text-base-content/45" />
            No logged AI provider requests in the selected time window yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr className="text-[11px] uppercase text-base-content/55">
                  <th>Provider</th>
                  <th className="text-right">Requests</th>
                  <th className="text-right">Fallbacks</th>
                  <th className="text-right">Errors / Blocked</th>
                  <th className="text-right">Avg Latency</th>
                </tr>
              </thead>
              <tbody>
                {providerSummary.breakdown.map((row) => (
                  <tr key={row.provider}>
                    <td className="font-semibold capitalize">{row.provider}</td>
                    <td className="text-right tabular-nums">{row.requests.toLocaleString()}</td>
                    <td className="text-right tabular-nums text-warning">{row.fallbacks.toLocaleString()}</td>
                    <td className="text-right tabular-nums text-error">{row.errors.toLocaleString()}</td>
                    <td className="text-right tabular-nums">
                      {row.avgLatencyMs !== null ? `${row.avgLatencyMs} ms` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Emergency Abort Confirmation Dialog */}
      <AdminConfirmDialog
        open={abortDialogOpen}
        title="Emergency Abort In-Flight AI Requests"
        description={
          disableOnAbort
            ? "Immediately aborts all active Gemini HTTP requests AND pauses Gemini globally."
            : "Immediately aborts all active upstream Gemini API HTTP requests across the server."
        }
        confirmLabel="Abort Active Requests"
        confirmVariant="error"
        requireReason
        loading={savingConfig}
        onCancel={() => {
          setAbortDialogOpen(false);
          setDisableOnAbort(false);
        }}
        onConfirm={async (auditReason) => {
          await onAbortInFlight({
            disableGemini: disableOnAbort,
            reason: auditReason,
          });
          setAbortDialogOpen(false);
          setDisableOnAbort(false);
        }}
      />
    </div>
  );
};
