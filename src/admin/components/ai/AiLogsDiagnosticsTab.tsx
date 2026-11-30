import React, { useState } from "react";
import { AlertCircle, Eye, Shield, Terminal } from "lucide-react";
import { AdminDataTable, type TableColumn } from "../AdminDataTable";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminFilter } from "../AdminFilter";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { formatDateTime } from "../../utils/formatters";
import {
  FAILURE_CATEGORY_LABELS,
  type AiFeatureGovernanceItem,
  type AiRequestLogItem,
} from "./aiConstants";
import type { PaginationMeta } from "../../types/admin.types";

interface FailureDiagnostic {
  failureCategory: string;
  count: number;
  lastOccurredAt: string;
  sampleMessage: string | null;
}

interface AiLogsDiagnosticsTabProps {
  logs: AiRequestLogItem[];
  diagnostics: FailureDiagnostic[];
  features: AiFeatureGovernanceItem[];
  pagination: PaginationMeta;
  loading: boolean;
  search: string;
  statusFilter: string;
  providerFilter: string;
  featureFilter: string;
  failureFilter: string;
  onSearchChange: (v: string) => void;
  onStatusFilterChange: (v: string) => void;
  onProviderFilterChange: (v: string) => void;
  onFeatureFilterChange: (v: string) => void;
  onFailureFilterChange: (v: string) => void;
  onPageChange: (page: number) => void;
}

export const AiLogsDiagnosticsTab: React.FC<AiLogsDiagnosticsTabProps> = ({
  logs,
  diagnostics,
  features,
  pagination,
  loading,
  search,
  statusFilter,
  providerFilter,
  featureFilter,
  failureFilter,
  onSearchChange,
  onStatusFilterChange,
  onProviderFilterChange,
  onFeatureFilterChange,
  onFailureFilterChange,
  onPageChange,
}) => {
  const [selectedLog, setSelectedLog] = useState<AiRequestLogItem | null>(null);

  const columns: TableColumn<AiRequestLogItem>[] = [
    {
      key: "createdAt",
      header: "Timestamp",
      render: (row) => (
        <span className="text-xs text-base-content/75 whitespace-nowrap tabular-nums">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "feature",
      header: "Feature",
      render: (row) => (
        <div>
          <div className="font-mono text-xs font-semibold text-base-content">
            {row.feature}
          </div>
          <div className="text-[11px] text-base-content/50 capitalize">
            {row.category}
          </div>
        </div>
      ),
    },
    {
      key: "provider",
      header: "Provider & Model",
      render: (row) => (
        <div className="text-xs">
          <span className="font-semibold capitalize text-base-content">
            {row.provider}
          </span>
          {row.model && (
            <div className="font-mono text-[11px] text-base-content/55 truncate max-w-[160px]">
              {row.model}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <AdminStatusBadge
          status={
            row.status === "fallback"
              ? "degraded"
              : row.status === "error"
                ? "failed"
                : row.status === "rate_limited"
                  ? "warning"
                  : row.status === "blocked"
                    ? "denied"
                    : row.status
          }
        />
      ),
    },
    {
      key: "latency",
      header: "Latency",
      render: (row) => (
        <span className="text-xs font-semibold tabular-nums text-base-content">
          {row.latencyMs !== null && row.latencyMs !== undefined
            ? `${row.latencyMs} ms`
            : "—"}
        </span>
      ),
    },
    {
      key: "tokens",
      header: "Tokens",
      render: (row) => (
        <span className="text-xs tabular-nums text-base-content/75">
          {row.totalTokens !== null && row.totalTokens !== undefined
            ? row.totalTokens.toLocaleString()
            : "Not tracked"}
        </span>
      ),
    },
    {
      key: "user",
      header: "User",
      render: (row) => (
        <span className="text-xs text-base-content/75 truncate max-w-[140px] block">
          {row.userId?.email || row.userId?.fullName || "Anonymous / System"}
        </span>
      ),
    },
    {
      key: "inspect",
      header: "Inspect",
      className: "text-right",
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelectedLog(row)}
          className="btn btn-xs btn-ghost border border-base-300 gap-1"
        >
          <Eye className="size-3" /> Details
        </button>
      ),
    },
  ];

  const telemetryFeatures = Array.from(
    new Set(features.flatMap((f) => [f.key])),
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-base-300/80 bg-base-200/40 px-4 py-2.5 text-xs text-base-content/75 flex items-center gap-2">
        <Shield className="size-4 text-primary shrink-0" />
        <span>
          <strong>Privacy & Zero-Secret Enforcement:</strong> Request telemetry captures operational metadata only. User prompts, private AI replies, API keys, and tokens are never stored or displayed.
        </span>
      </div>

      {/* Diagnostic Failure Distribution */}
      {diagnostics.length > 0 && (
        <div className="admin-surface p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-base-content/65 flex items-center gap-1.5">
            <AlertCircle className="size-3.5 text-error" />
            Error & Block Diagnostics (Selected Window)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {diagnostics.map((d) => (
              <button
                key={d.failureCategory}
                type="button"
                onClick={() =>
                  onFailureFilterChange(
                    failureFilter === d.failureCategory ? "all" : d.failureCategory,
                  )
                }
                className={`text-left rounded-xl border p-3 transition-colors ${
                  failureFilter === d.failureCategory
                    ? "border-error bg-error/10"
                    : "border-base-300 bg-base-200/40 hover:border-error/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-base-content truncate">
                    {FAILURE_CATEGORY_LABELS[d.failureCategory] ||
                      d.failureCategory}
                  </span>
                  <span className="badge badge-sm badge-error font-bold tabular-nums">
                    {d.count}
                  </span>
                </div>
                <p className="text-[11px] text-base-content/60 mt-1 line-clamp-1">
                  {d.sampleMessage || "Sanitized failure diagnostic"}
                </p>
                <p className="text-[10px] text-base-content/45 mt-1">
                  Latest: {formatDateTime(d.lastOccurredAt)}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={onSearchChange}
            placeholder="Search feature, model, request ID, or error..."
          />
        }
        filters={
          <>
            <AdminFilter
              label="Status"
              value={statusFilter}
              onChange={onStatusFilterChange}
              options={[
                { label: "All Statuses", value: "all" },
                { label: "Success", value: "success" },
                { label: "Fallback", value: "fallback" },
                { label: "Error", value: "error" },
                { label: "Blocked", value: "blocked" },
                { label: "Rate Limited", value: "rate_limited" },
              ]}
            />
            <AdminFilter
              label="Provider"
              value={providerFilter}
              onChange={onProviderFilterChange}
              options={[
                { label: "All Providers", value: "all" },
                { label: "Gemini", value: "gemini" },
                { label: "Local", value: "local" },
                { label: "Cloudinary", value: "cloudinary" },
                { label: "Internal", value: "internal" },
              ]}
            />
            <AdminFilter
              label="Failure"
              value={failureFilter}
              onChange={onFailureFilterChange}
              options={[
                { label: "All Failure Types", value: "all" },
                ...Object.entries(FAILURE_CATEGORY_LABELS).map(([k, label]) => ({
                  label,
                  value: k,
                })),
              ]}
            />
            {telemetryFeatures.length > 0 && featureFilter !== "all" && (
              <button
                type="button"
                onClick={() => onFeatureFilterChange("all")}
                className="btn btn-xs btn-ghost border border-base-300"
              >
                Clear feature: {featureFilter}
              </button>
            )}
          </>
        }
        actions={
          <span className="text-xs text-base-content/60 font-medium">
            {pagination.total.toLocaleString()} request(s)
          </span>
        }
      />

      <AdminDataTable
        columns={columns}
        data={logs}
        loading={loading}
        pagination={pagination}
        onPageChange={onPageChange}
        rowKey={(row) => String(row._id)}
        emptyTitle="No AI request logs match current filters"
        emptyDescription="As users trigger Writing Studio, Assistant Chat, Search, Image Studio, Calling Captions, or Moderation checks, telemetry records appear here in real time."
      />

      {/* Safe Log Inspection Drawer */}
      <AdminDetailsDrawer
        open={Boolean(selectedLog)}
        title="AI Request Telemetry Inspection"
        subtitle={selectedLog ? `Request ID: ${selectedLog.requestId}` : undefined}
        onClose={() => setSelectedLog(null)}
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-base-200/50 border border-base-300 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-base-content/60">Outcome Status</span>
                <AdminStatusBadge status={selectedLog.status} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-base-content/60">Feature Endpoint</span>
                <span className="font-mono font-semibold">{selectedLog.feature}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-base-content/60">Provider / Model</span>
                <span className="font-mono">
                  {selectedLog.provider} / {selectedLog.model || "n/a"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-base-content/60">Latency</span>
                <span className="font-bold tabular-nums">
                  {selectedLog.latencyMs !== null ? `${selectedLog.latencyMs} ms` : "Unavailable"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-base-content/60">HTTP Status</span>
                <span className="tabular-nums">{selectedLog.httpStatus ?? "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-base-content/60">Recorded At</span>
                <span>{formatDateTime(selectedLog.createdAt)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-base-300 p-3.5 space-y-2">
              <h4 className="font-bold uppercase tracking-wide text-base-content/65 text-[11px] flex items-center gap-1.5">
                <Terminal className="size-3.5" /> Token Accounting
              </h4>
              {selectedLog.totalTokens !== null &&
              selectedLog.totalTokens !== undefined ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-base-200/60 p-2">
                    <div className="text-base-content/55 text-[10px]">Input</div>
                    <div className="font-bold tabular-nums">
                      {selectedLog.inputTokens ?? "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-base-200/60 p-2">
                    <div className="text-base-content/55 text-[10px]">Output</div>
                    <div className="font-bold tabular-nums">
                      {selectedLog.outputTokens ?? "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-base-200/60 p-2">
                    <div className="text-base-content/55 text-[10px]">Total</div>
                    <div className="font-bold tabular-nums text-primary">
                      {selectedLog.totalTokens}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-base-content/60">
                  Provider did not supply `usageMetadata` token counters for this invocation.
                </p>
              )}
            </div>

            {(selectedLog.failureCategory || selectedLog.errorMessage) && (
              <div className="rounded-xl border border-error/30 bg-error/10 p-3.5 space-y-1.5">
                <div className="font-bold text-error">
                  {FAILURE_CATEGORY_LABELS[selectedLog.failureCategory || "unknown"] ||
                    selectedLog.failureCategory}
                </div>
                <p className="text-base-content/85 font-mono break-words">
                  {selectedLog.errorMessage || "No diagnostic message recorded."}
                </p>
              </div>
            )}
          </div>
        )}
      </AdminDetailsDrawer>
    </div>
  );
};
