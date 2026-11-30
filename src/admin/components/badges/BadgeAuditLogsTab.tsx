import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eye, RefreshCw, RotateCcw, ShieldCheck } from "lucide-react";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminFilter } from "../AdminFilter";
import { AdminDataTable, type TableColumn } from "../AdminDataTable";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { formatActionLabel } from "./badgeConstants";
import { adminApi } from "../../services/adminApi";
import { formatDateTime, getErrorMessage } from "../../utils/formatters";
import { customToast as toast } from "../../../components/toast";
import type { PaginationMeta } from "../../types/admin.types";

interface BadgeAuditLogsTabProps {
  refreshSignal: number;
}

function StateKeyValueList({
  title,
  obj,
}: {
  title: string;
  obj: Record<string, unknown> | null | undefined;
}) {
  if (!obj || typeof obj !== "object" || Object.keys(obj).length === 0) {
    return null;
  }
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
                      .join(" • ")
                  : String(v ?? "—")}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function summarizeStateChips(obj: Record<string, unknown> | null | undefined) {
  if (!obj || typeof obj !== "object") {
    return <span className="text-xs text-base-content/45">—</span>;
  }
  const entries = Object.entries(obj).filter(
    ([, v]) => v !== null && v !== undefined && v !== "",
  );
  if (entries.length === 0) {
    return <span className="text-xs text-base-content/45">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1 max-w-48">
      {entries.slice(0, 2).map(([k, v]) => (
        <span
          key={k}
          className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-base-200/80 text-base-content/80 border border-base-300/80 truncate max-w-44"
        >
          {k}: {typeof v === "object" ? "updated" : String(v)}
        </span>
      ))}
    </div>
  );
}

export const BadgeAuditLogsTab: React.FC<BadgeAuditLogsTabProps> = ({
  refreshSignal,
}) => {
  const [logs, setLogs] = useState<any[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [badges, setBadges] = useState<any[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [adminFilter, setAdminFilter] = useState("");
  const [badgeFilter, setBadgeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);

  const [selectedLog, setSelectedLog] = useState<any | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [search]);

  const loadLogs = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const data = await adminApi.getBadgeAuditLogs(
        {
          page,
          limit: 20,
          search: debouncedSearch || undefined,
          action: actionFilter || undefined,
          adminId: adminFilter || undefined,
          badgeId: badgeFilter || undefined,
          from: fromDate ? new Date(fromDate).toISOString() : undefined,
          to: toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined,
          sort,
        },
        ctrl.signal,
      );
      setLogs(data.logs || []);
      setActions(data.availableActions || []);
      setAdmins(data.availableAdmins || []);
      setBadges(data.availableBadges || []);
      setPagination(data.pagination);
    } catch (err: any) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      toast.error(getErrorMessage(err, "Failed to load badge audit history."));
    } finally {
      setLoading(false);
    }
  }, [
    page,
    debouncedSearch,
    actionFilter,
    adminFilter,
    badgeFilter,
    fromDate,
    toDate,
    sort,
  ]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, refreshSignal]);

  const hasFilters = Boolean(
    search.trim() || actionFilter || adminFilter || badgeFilter || fromDate || toDate,
  );

  const resetFilters = () => {
    setSearch("");
    setActionFilter("");
    setAdminFilter("");
    setBadgeFilter("");
    setFromDate("");
    setToDate("");
    setSort("newest");
    setPage(1);
  };

  const columns: TableColumn<any>[] = [
    {
      key: "action",
      header: "Action",
      render: (l) => (
        <button
          type="button"
          onClick={() => setSelectedLog(l)}
          className="font-mono text-xs font-semibold text-primary hover:underline text-left whitespace-nowrap"
        >
          {formatActionLabel(l.action)}
        </button>
      ),
    },
    {
      key: "badge",
      header: "Badge",
      render: (l) => (
        <div className="min-w-0">
          <p className="text-xs font-semibold truncate">
            {l.badgeId?.name || l.badgeName || l.badgeSlug || "Global Automation"}
          </p>
          {l.badgeSlug && (
            <p className="text-[10px] font-mono text-base-content/55 truncate">
              {l.badgeSlug}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "targetUser",
      header: "Target User",
      render: (l) =>
        l.userId ? (
          <div className="min-w-0">
            <p className="text-xs font-medium truncate">
              {l.userId.fullName || l.userId.username}
            </p>
            <p className="text-[10px] text-base-content/55 truncate">
              @{l.userId.username || "—"}
            </p>
          </div>
        ) : (
          <span className="text-xs text-base-content/45">—</span>
        ),
    },
    {
      key: "admin",
      header: "Administrator",
      render: (l) => (
        <div className="min-w-0">
          <p className="text-xs font-medium truncate">
            {l.adminId?.fullName || l.adminId?.email || "System"}
          </p>
          <p className="text-[10px] uppercase tracking-wider text-base-content/55">
            {l.adminRole || l.adminId?.adminRole || "admin"}
          </p>
        </div>
      ),
    },
    {
      key: "prev",
      header: "Previous",
      render: (l) => summarizeStateChips(l.previousState),
    },
    {
      key: "next",
      header: "New Value",
      render: (l) => summarizeStateChips(l.newState),
    },
    {
      key: "reason",
      header: "Reason",
      render: (l) => (
        <p className="text-xs text-base-content/75 max-w-44 truncate" title={l.reason || ""}>
          {l.reason || "—"}
        </p>
      ),
    },
    {
      key: "result",
      header: "Result",
      render: () => <AdminStatusBadge status="success" />,
    },
    {
      key: "timestamp",
      header: "Timestamp",
      render: (l) => (
        <div className="text-xs text-base-content/65 tabular-nums whitespace-nowrap">
          <p>{formatDateTime(l.createdAt)}</p>
          {l.ip && <p className="text-[10px] font-mono">IP: {l.ip}</p>}
        </div>
      ),
    },
    {
      key: "inspect",
      header: "",
      className: "text-right",
      render: (l) => (
        <button
          type="button"
          onClick={() => setSelectedLog(l)}
          className="btn btn-xs btn-ghost rounded-lg"
          title="Inspect Audit Record"
        >
          <Eye className="size-3.5" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-base-300/80 bg-base-200/35 px-4 py-2.5 flex items-center gap-2 text-xs text-base-content/70">
        <ShieldCheck className="size-4 text-primary shrink-0" />
        <span>
          <strong>Immutable Audit Trail:</strong> All badge governance events are
          generated server-side and stored append-only. Records cannot be altered or
          deleted.
        </span>
      </div>

      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={setSearch}
            placeholder="Search action, badge, user, reason..."
          />
        }
        filters={
          <>
            <AdminFilter
              label="Action"
              value={actionFilter}
              onChange={(v) => {
                setActionFilter(v);
                setPage(1);
              }}
              options={[
                { value: "", label: "All Actions" },
                ...actions.map((a) => ({
                  value: a,
                  label: formatActionLabel(a),
                })),
              ]}
            />
            <AdminFilter
              label="Admin"
              value={adminFilter}
              onChange={(v) => {
                setAdminFilter(v);
                setPage(1);
              }}
              options={[
                { value: "", label: "All Admins" },
                ...admins.map((a) => ({
                  value: a._id,
                  label: a.fullName || a.email,
                })),
              ]}
            />
            <AdminFilter
              label="Badge"
              value={badgeFilter}
              onChange={(v) => {
                setBadgeFilter(v);
                setPage(1);
              }}
              options={[
                { value: "", label: "All Badges" },
                ...badges.map((b) => ({
                  value: b._id,
                  label: b.name,
                })),
              ]}
            />
            <select
              aria-label="Sort order"
              value={sort}
              onChange={(e) => setSort(e.target.value as "newest" | "oldest")}
              className="select select-sm select-bordered rounded-xl bg-base-100"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              aria-label="Audit from date"
              className="input input-bordered input-sm rounded-xl bg-base-100 text-xs"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              aria-label="Audit to date"
              className="input input-bordered input-sm rounded-xl bg-base-100 text-xs"
            />
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn btn-sm btn-ghost border border-base-300 rounded-xl gap-1"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </button>
            )}
          </>
        }
        actions={
          <button
            type="button"
            onClick={loadLogs}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <AdminDataTable
        columns={columns}
        data={logs}
        rowKey={(l) => l._id}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
        emptyTitle="No badge audit logs match"
        emptyDescription="Try clearing search or date range filters."
      />

      <AdminDetailsDrawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={
          selectedLog ? formatActionLabel(selectedLog.action) : "Audit Record"
        }
        subtitle={
          selectedLog
            ? `${selectedLog.badgeSlug || "badge"} • Recorded ${formatDateTime(selectedLog.createdAt)}`
            : undefined
        }
        maxWidthClass="max-w-full sm:max-w-lg lg:max-w-xl"
      >
        {selectedLog && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <AdminStatusBadge status="success" />
              <AdminStatusBadge status={selectedLog.adminRole || "admin"} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-base-200/60 border border-base-300/60">
              <div>
                <p className="text-base-content/55">Administrator</p>
                <p className="font-semibold break-all">
                  {selectedLog.adminId?.fullName ||
                    selectedLog.adminId?.email ||
                    "System"}
                </p>
              </div>
              <div>
                <p className="text-base-content/55">Badge</p>
                <p className="font-semibold">
                  {selectedLog.badgeId?.name ||
                    selectedLog.badgeName ||
                    selectedLog.badgeSlug ||
                    "—"}
                </p>
              </div>
              <div>
                <p className="text-base-content/55">Target User</p>
                <p className="font-semibold">
                  {selectedLog.userId
                    ? `${selectedLog.userId.fullName} (@${selectedLog.userId.username || "—"})`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-base-content/55">IP Address</p>
                <p className="font-mono">{selectedLog.ip || "—"}</p>
              </div>
              <div>
                <p className="text-base-content/55">Correlation ID</p>
                <p className="font-mono break-all">{selectedLog.requestId || "—"}</p>
              </div>
              <div>
                <p className="text-base-content/55">Recorded At</p>
                <p className="tabular-nums">{formatDateTime(selectedLog.createdAt)}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-base-content/55">Reason</p>
                <p>{selectedLog.reason || "—"}</p>
              </div>
            </div>

            <StateKeyValueList title="Previous State" obj={selectedLog.previousState} />
            <StateKeyValueList title="New State" obj={selectedLog.newState} />
            <StateKeyValueList title="Metadata" obj={selectedLog.metadata} />
          </div>
        )}
      </AdminDetailsDrawer>
    </div>
  );
};
