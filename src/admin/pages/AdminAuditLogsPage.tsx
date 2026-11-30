import React, { useCallback, useEffect, useRef, useState } from "react";
import { Download, RefreshCw, RotateCcw } from "lucide-react";
import { customToast as toast } from "../../components/toast";
import { adminApi } from "../services/adminApi";
import { useAdminStore } from "../stores/useAdminStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
import type { AdminAuditLogEntry, PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminDetailsDrawer } from "../components/AdminDetailsDrawer";
import { AdminErrorState } from "../components/AdminErrorState";
import { formatDateTime, getErrorMessage } from "../utils/formatters";

function formatMetadataSummary(l: AdminAuditLogEntry): React.ReactNode {
  const chips: string[] = [];
  if (l.reason) chips.push(l.reason);
  if (l.failureCode) chips.push(`Code: ${l.failureCode}`);

  const meta =
    l.metadata && typeof l.metadata === "object" && !Array.isArray(l.metadata)
      ? l.metadata
      : {};

  for (const [k, v] of Object.entries(meta)) {
    if (v === null || v === undefined || v === "") continue;
    const text = Array.isArray(v)
      ? `${k}: ${v.join(", ")}`
      : typeof v === "object"
        ? `${k}: ${Object.keys(v).length} fields`
        : `${k}: ${String(v)}`;
    chips.push(text);
    if (chips.length >= 3) break;
  }

  if (chips.length === 0) {
    return <span className="text-xs text-base-content/45">—</span>;
  }

  return (
    <div className="flex flex-wrap gap-1 max-w-xs">
      {chips.slice(0, 3).map((c, i) => (
        <span
          key={`${i}-${c.slice(0, 12)}`}
          className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-base-200/80 text-base-content/80 border border-base-300/80 truncate max-w-[200px]"
          title={c}
        >
          {c}
        </span>
      ))}
    </div>
  );
}

function matchesActiveAuditFilters(
  ev: AdminAuditLogEntry,
  opts: {
    actionFilter: string;
    targetTypeFilter: string;
    statusFilter: string;
    search: string;
  },
): boolean {
  if (opts.actionFilter && ev.action !== opts.actionFilter) return false;
  if (opts.targetTypeFilter && ev.targetType !== opts.targetTypeFilter) return false;
  if (opts.statusFilter && ev.status !== opts.statusFilter) return false;
  if (opts.search.trim()) {
    const needle = opts.search.trim().toLowerCase();
    const hay = [
      ev.action,
      ev.actorEmail,
      ev.actorRole,
      ev.targetType,
      ev.targetId,
      ev.reason,
      ev.failureCode,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  return true;
}

function StateKeyValueList({
  title,
  obj,
}: {
  title: string;
  obj: Record<string, unknown> | null | undefined;
}) {
  if (!obj || typeof obj !== "object" || Object.keys(obj).length === 0) return null;
  return (
    <div>
      <h4 className="font-bold text-base-content mb-1.5">{title}</h4>
      <dl className="divide-y divide-base-300/60 rounded-xl border border-base-300/60 overflow-hidden">
        {Object.entries(obj).map(([k, v]) => (
          <div key={k} className="grid grid-cols-3 gap-2 px-3 py-1.5 bg-base-100">
            <dt className="font-mono text-base-content/65 truncate">{k}</dt>
            <dd className="col-span-2 font-mono break-all text-base-content">
              {Array.isArray(v)
                ? v.join(", ")
                : typeof v === "object" && v !== null
                  ? Object.entries(v)
                      .map(([sk, sv]) => `${sk}: ${String(sv)}`)
                      .join(" · ")
                  : String(v ?? "—")}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export const AdminAuditLogsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();
  const canExport = hasPermission("audit.export");
  const realtimeEvents = useAdminStore((s) => s.realtimeEvents);

  const [items, setItems] = useState<AdminAuditLogEntry[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [targetTypes, setTargetTypes] = useState<string[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [redactPiiOnExport, setRedactPiiOnExport] = useState(true);

  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [targetTypeFilter, setTargetTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [limit, setLimit] = useState(25);
  const [page, setPage] = useState(1);

  const [selectedLog, setSelectedLog] = useState<AdminAuditLogEntry | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const lastSeenRealtimeIdRef = useRef<string | null>(null);

  const loadLogs = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listAuditLogs(
        {
          page,
          limit,
          search: search.trim() || undefined,
          action: actionFilter || undefined,
          targetType: targetTypeFilter || undefined,
          status: statusFilter || undefined,
          from: fromDate ? new Date(fromDate).toISOString() : undefined,
          to: toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined,
          sort,
        },
        controller.signal,
      );
      if (seq !== requestSeqRef.current) return;
      setItems(data.items || []);
      setActions(data.availableActions || []);
      setTargetTypes(data.availableTargetTypes || []);
      setPagination(data.pagination);
    } catch (err: any) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      if (seq !== requestSeqRef.current) return;
      setError(getErrorMessage(err, "Failed to load audit logs."));
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, limit, search, actionFilter, targetTypeFilter, statusFilter, fromDate, toDate, sort]);

  useEffect(() => {
    const t = setTimeout(() => loadLogs(), 220);
    return () => {
      clearTimeout(t);
      abortRef.current?.abort();
    };
  }, [loadLogs]);

  // Filter-aware real-time Socket.IO audit updates
  useEffect(() => {
    const latest = realtimeEvents[0];
    if (!latest || latest.event !== "audit:log:new" || !latest.payload) return;
    if (lastSeenRealtimeIdRef.current === latest.id) return;
    lastSeenRealtimeIdRef.current = latest.id;

    const incoming = latest.payload as unknown as AdminAuditLogEntry;
    const incomingId = incoming.id || incoming._id;
    if (!incomingId) return;

    const matches = matchesActiveAuditFilters(incoming, {
      actionFilter,
      targetTypeFilter,
      statusFilter,
      search,
    });
    if (!matches) return;

    setActions((prev) =>
      incoming.action && !prev.includes(incoming.action)
        ? [...prev, incoming.action].sort()
        : prev,
    );
    setTargetTypes((prev) =>
      incoming.targetType && !prev.includes(incoming.targetType)
        ? [...prev, incoming.targetType].sort()
        : prev,
    );

    if (page === 1 && sort === "newest") {
      setItems((prev) => {
        if (prev.some((x) => (x.id || x._id) === incomingId)) return prev;
        return [incoming, ...prev].slice(0, limit);
      });
    }

    setPagination((prev) => {
      if (!prev) return prev;
      const total = prev.total + 1;
      return {
        ...prev,
        total,
        totalPages: Math.max(1, Math.ceil(total / prev.limit)),
      };
    });
  }, [realtimeEvents, actionFilter, targetTypeFilter, statusFilter, search, page, sort, limit]);

  const resetFilters = () => {
    setSearch("");
    setActionFilter("");
    setTargetTypeFilter("");
    setStatusFilter("");
    setFromDate("");
    setToDate("");
    setSort("newest");
    setPage(1);
  };

  const handleExport = async (format: "csv" | "json") => {
    setExporting(true);
    try {
      const blob = await adminApi.exportAuditLogs({
        format,
        redactPii: redactPiiOnExport,
        search: search.trim() || undefined,
        action: actionFilter || undefined,
        targetType: targetTypeFilter || undefined,
        status: statusFilter || undefined,
        from: fromDate ? new Date(fromDate).toISOString() : undefined,
        to: toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined,
        sort,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chatty-audit-logs-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported audit logs as ${format.toUpperCase()}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to export audit logs."));
    } finally {
      setExporting(false);
    }
  };

  const columns: TableColumn<AdminAuditLogEntry>[] = [
    {
      key: "action",
      header: "Action / Target",
      render: (l) => (
        <button
          type="button"
          onClick={() => setSelectedLog(l)}
          className="text-left text-xs hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
        >
          <p className="font-semibold font-mono text-base-content">{l.action}</p>
          <p className="text-base-content/55">
            {l.targetType}
            {l.targetId ? ` • ${l.targetId}` : ""}
          </p>
        </button>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (l) => (
        <div className="text-xs">
          <p className="font-medium">
            {l.actorEmail || l.actorId || "System"}
          </p>
          <p className="text-[11px] text-base-content/55 uppercase">
            {l.actorRole || "system"}
          </p>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason / Metadata",
      render: (l) => formatMetadataSummary(l),
    },
    {
      key: "status",
      header: "Outcome",
      render: (l) => <AdminStatusBadge status={l.status} />,
    },
    {
      key: "createdAt",
      header: "Recorded At",
      render: (l) => (
        <div className="text-xs text-base-content/65 tabular-nums">
          <p>{formatDateTime(l.createdAt)}</p>
          {l.ip && <p className="text-[10px] font-mono">IP: {l.ip}</p>}
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page-stack">
      <AdminPageHeader
        title="Immutable Audit Logs"
        description="Append-only administrative accountability trail (passwords, tokens, and E2EE keys are never recorded)."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadLogs}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {canExport && (
              <>
                <label className="inline-flex items-center gap-1.5 text-xs text-base-content/70 px-1 cursor-pointer">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-xs checkbox-primary"
                    checked={redactPiiOnExport}
                    onChange={(e) => setRedactPiiOnExport(e.target.checked)}
                  />
                  Redact PII
                </label>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => handleExport("csv")}
                  className="btn btn-sm btn-outline border-base-300 rounded-xl"
                >
                  <Download className="size-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => handleExport("json")}
                  className="btn btn-sm btn-outline border-base-300 rounded-xl"
                >
                  <Download className="size-3.5" />
                  JSON
                </button>
              </>
            )}
          </div>
        }
      />

      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search actor email, action, target ID, reason..."
          />
        }
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <AdminFilter
              label="Action"
              value={actionFilter}
              onChange={(v) => {
                setActionFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Actions", value: "" },
                ...actions.map((a) => ({ label: a, value: a })),
              ]}
            />
            <AdminFilter
              label="Target"
              value={targetTypeFilter}
              onChange={(v) => {
                setTargetTypeFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Targets", value: "" },
                ...targetTypes.map((t) => ({ label: t, value: t })),
              ]}
            />
            <AdminFilter
              label="Outcome"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Outcomes", value: "" },
                { label: "Success", value: "success" },
                { label: "Failure", value: "failure" },
                { label: "Denied", value: "denied" },
              ]}
            />
            <select
              aria-label="Page size"
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="select select-sm select-bordered rounded-xl bg-base-100"
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
            <select
              aria-label="Sort order"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as "newest" | "oldest");
                setPage(1);
              }}
              className="select select-sm select-bordered rounded-xl bg-base-100"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="input input-sm input-bordered rounded-xl bg-base-100"
            />
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="input input-sm input-bordered rounded-xl bg-base-100"
            />
            <button
              type="button"
              onClick={resetFilters}
              className="btn btn-sm btn-ghost border border-base-300 rounded-xl"
            >
              <RotateCcw className="size-3.5" />
              Reset
            </button>
          </div>
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadLogs} />
      ) : (
        <AdminDataTable<AdminAuditLogEntry>
          columns={columns}
          data={items}
          rowKey={(l) => l.id || l._id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No audit events match filter"
        />
      )}

      <AdminDetailsDrawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog?.action || "Audit Log Details"}
        subtitle={
          selectedLog
            ? `${selectedLog.targetType}${selectedLog.targetId ? ` • ${selectedLog.targetId}` : ""}`
            : undefined
        }
      >
        {selectedLog && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <AdminStatusBadge status={selectedLog.status} />
              {selectedLog.failureCode && (
                <span className="badge badge-sm badge-error badge-outline font-mono">
                  {selectedLog.failureCode}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-base-200/60 border border-base-300/60">
              <div>
                <p className="text-base-content/55">Actor</p>
                <p className="font-semibold break-all">
                  {selectedLog.actorEmail || selectedLog.actorId || "System"}
                </p>
              </div>
              <div>
                <p className="text-base-content/55">Actor Role</p>
                <p className="font-semibold uppercase">
                  {selectedLog.actorRole || "system"}
                </p>
              </div>
              <div>
                <p className="text-base-content/55">IP Address</p>
                <p className="font-mono">{selectedLog.ip || "—"}</p>
              </div>
              <div>
                <p className="text-base-content/55">Device / UA</p>
                <p>{selectedLog.userAgentSummary || "—"}</p>
              </div>
              <div>
                <p className="text-base-content/55">Recorded At</p>
                <p>{formatDateTime(selectedLog.createdAt)}</p>
              </div>
              <div>
                <p className="text-base-content/55">Reason</p>
                <p>{selectedLog.reason || "—"}</p>
              </div>
            </div>

            <StateKeyValueList title="Metadata" obj={selectedLog.metadata} />
            <StateKeyValueList title="Previous State" obj={selectedLog.previousState} />
            <StateKeyValueList title="New State" obj={selectedLog.newState} />
          </div>
        )}
      </AdminDetailsDrawer>
    </div>
  );
};
