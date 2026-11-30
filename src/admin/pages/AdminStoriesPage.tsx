import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Clock,
  Eye,
  Flame,
  History,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Video,
  FileText,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminChart, type ChartSeriesPoint } from "../components/AdminChart";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminDetailsDrawer } from "../components/AdminDetailsDrawer";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { useAdminStore } from "../stores/useAdminStore";
import { formatDateTime, formatNumber, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

const formatRemaining = (remainingMs = 0) => {
  if (!remainingMs || remainingMs <= 0) return "Expired";
  const hours = Math.floor(remainingMs / (1000 * 60 * 60));
  const mins = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}h ${mins}m left`;
};

const MediaTypePill: React.FC<{ type: string }> = ({ type }) => {
  if (type === "video") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-secondary/12 text-secondary border border-secondary/25">
        <Video className="size-3" /> Video
      </span>
    );
  }
  if (type === "image") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-info/12 text-info border border-info/25">
        <ImageIcon className="size-3" /> Image
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary/12 text-primary border border-primary/25">
      <FileText className="size-3" /> Text
    </span>
  );
};

export const AdminStoriesPage: React.FC = () => {
  const { hasPermission, adminRole } = useAdminPermission();
  const socketConnected = useAdminStore((s) => s.socketConnected);
  const canAudit = hasPermission("audit:read");
  const canDelete = hasPermission("stories:delete");

  const [activeTab, setActiveTab] = useState<"overview" | "audit">("overview");
  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState<Record<string, any>>({});
  const [trends, setTrends] = useState<any[]>([]);
  const [performance, setPerformance] = useState<{
    topStories: any[];
    leastViewedStories: any[];
  }>({ topStories: [], leastViewedStories: [] });
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Query state
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [mediaType, setMediaType] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [range, setRange] = useState<"24h" | "7d" | "30d">("7d");
  const [page, setPage] = useState(1);

  // Inspection & Moderation state
  const [selectedStory, setSelectedStory] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Audit logs tab state
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditPagination, setAuditPagination] = useState<PaginationMeta | undefined>();
  const [auditPage, setAuditPage] = useState(1);
  const [auditLoading, setAuditLoading] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadStories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listStories({
        page,
        limit: 20,
        status: statusFilter,
        mediaType: mediaType || undefined,
        search: search || undefined,
        sortBy,
        sortOrder,
        range,
      });
      setItems(data.items || []);
      setSummary(data.summary || {});
      setTrends(data.trends || []);
      setPerformance(
        data.performance || { topStories: [], leastViewedStories: [] },
      );
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load story governance telemetry."));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, mediaType, search, sortBy, sortOrder, range]);

  const loadAuditLogs = useCallback(async () => {
    if (!canAudit) return;
    setAuditLoading(true);
    try {
      const data = await adminApi.listStoryAuditLogs({
        page: auditPage,
        limit: 20,
      });
      setAuditLogs(data.items || []);
      setAuditPagination(data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load story audit logs."));
    } finally {
      setAuditLoading(false);
    }
  }, [canAudit, auditPage]);

  useEffect(() => {
    loadStories();
  }, [loadStories]);

  useEffect(() => {
    if (activeTab === "audit") {
      loadAuditLogs();
    }
  }, [activeTab, loadAuditLogs]);

  // Real-time admin socket listener
  useEffect(() => {
    const onRealtimeUpdate = () => {
      loadStories();
      if (activeTab === "audit") {
        loadAuditLogs();
      }
    };
    window.addEventListener("chatty:admin-stories-updated", onRealtimeUpdate);
    return () =>
      window.removeEventListener("chatty:admin-stories-updated", onRealtimeUpdate);
  }, [loadStories, loadAuditLogs, activeTab]);

  const handleInspectStory = async (storyRow: any) => {
    setSelectedStory(storyRow);
    setDetailLoading(true);
    try {
      const fresh = await adminApi.getStoryDetails(storyRow.id);
      if (fresh) {
        setSelectedStory(fresh);
      }
    } catch {
      // Keep row data if detail lookup fails (e.g. just TTL-expired)
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDelete = async (reason: string) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteStory(deleteTarget.id, reason);
      toast.success("Story removed and audit entry recorded");
      if (selectedStory?.id === deleteTarget.id) {
        setSelectedStory(null);
      }
      setDeleteTarget(null);
      await loadStories();
      if (canAudit) loadAuditLogs();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to remove story."));
    } finally {
      setDeleting(false);
    }
  };

  const chartData: ChartSeriesPoint[] = useMemo(
    () =>
      (trends || []).map((pt) => ({
        label: pt.label || pt.date || "",
        value: Number(pt.storyViews || 0),
        secondaryValue: Number(pt.storiesCreated || 0),
      })),
    [trends],
  );

  const columns: TableColumn<any>[] = [
    {
      key: "user",
      header: "Author",
      render: (row) => (
        <div className="min-w-0">
          <div className="font-semibold text-sm text-base-content truncate">
            {row.userId?.fullName || row.userId?.username || "Unknown User"}
          </div>
          <div className="text-[11px] text-base-content/55 truncate">
            {row.userId?.email || `@${row.userId?.username || "unknown"}`}
          </div>
        </div>
      ),
    },
    {
      key: "mediaType",
      header: "Story Media & Content",
      render: (row) => (
        <div className="flex items-center gap-2.5 min-w-0 max-w-xs">
          <MediaTypePill type={row.mediaType} />
          <span className="text-xs text-base-content/75 truncate">
            {row.caption || row.textContent || "Media story"}
          </span>
        </div>
      ),
    },
    {
      key: "privacy",
      header: "Privacy",
      render: (row) => (
        <span className="badge badge-sm badge-ghost capitalize font-medium">
          {row.privacy || "contacts"}
        </span>
      ),
    },
    {
      key: "views",
      header: "Unique Views & Reactions",
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1 font-semibold text-base-content">
            <Eye className="size-3.5 text-primary" />
            {formatNumber(row.viewsCount ?? 0)}
          </span>
          <span className="inline-flex items-center gap-1 text-base-content/70">
            <Flame className="size-3.5 text-error" />
            {formatNumber(row.reactionsCount ?? 0)}
          </span>
        </div>
      ),
    },
    {
      key: "expiresAt",
      header: "Lifecycle",
      sortable: true,
      render: (row) => (
        <div className="space-y-0.5">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
              row.status === "expired"
                ? "bg-base-200 text-base-content/60 border border-base-300"
                : "bg-success/12 text-success border border-success/25"
            }`}
          >
            {row.status === "expired" ? "Expired" : "Active"}
          </span>
          <div className="text-[11px] text-base-content/60 tabular-nums">
            {row.status === "expired"
              ? formatDateTime(row.expiresAt)
              : formatRemaining(row.remainingMs)}
          </div>
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => handleInspectStory(row)}
            className="btn btn-xs btn-ghost rounded-lg"
          >
            Inspect
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              className="btn btn-xs btn-error btn-outline rounded-lg gap-1"
            >
              <Trash2 className="size-3" /> Delete
            </button>
          )}
        </div>
      ),
    },
  ];

  const auditColumns: TableColumn<any>[] = [
    {
      key: "timestamp",
      header: "Timestamp",
      render: (row) => (
        <span className="text-xs text-base-content/70 tabular-nums">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "actor",
      header: "Moderator",
      render: (row) => (
        <div>
          <div className="text-xs font-semibold text-base-content">
            {row.actorId?.fullName || row.actorId?.username || "System"}
          </div>
          <div className="text-[11px] text-base-content/55">
            {row.actorId?.email || ""}
          </div>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (row) => (
        <span className="badge badge-sm badge-error badge-outline font-mono">
          {row.action}
        </span>
      ),
    },
    {
      key: "targetId",
      header: "Story ID",
      render: (row) => (
        <span className="font-mono text-xs text-base-content/70">
          {row.targetId || "—"}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Moderation Reason",
      render: (row) => (
        <span className="text-xs text-base-content/80">
          {row.reason || "No reason provided"}
        </span>
      ),
    },
  ];

  const handleSort = (key: string) => {
    const mapped = key === "views" ? "views" : key === "expiresAt" ? "expiresAt" : "createdAt";
    if (sortBy === mapped) {
      setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(mapped);
      setSortOrder("desc");
    }
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Stories Governance & Analytics"
        description="Server-authoritative 24h story engagement metrics, unique view telemetry, and audited content moderation."
        badge={<AdminRoleBadge role={adminRole || "super_admin"} compact />}
        actions={
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-medium border ${
                socketConnected
                  ? "bg-success/10 text-success border-success/25"
                  : "bg-base-200 text-base-content/60 border-base-300"
              }`}
            >
              <span
                className={`size-2 rounded-full ${
                  socketConnected ? "bg-success animate-pulse" : "bg-base-content/40"
                }`}
              />
              {socketConnected ? "Live Telemetry" : "Polling"}
            </span>
            <button
              type="button"
              onClick={() => {
                loadStories();
                if (activeTab === "audit") loadAuditLogs();
              }}
              className="btn btn-sm btn-ghost rounded-xl gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        }
      />

      {/* Privacy & Architecture Banner */}
      <div className="rounded-2xl border border-primary/20 bg-primary/6 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-base-content/80">
          <ShieldCheck className="size-4 text-primary shrink-0" />
          <span>
            <strong>Zero-PII Story Analytics:</strong> View counts deduplicate unique viewers atomically per story; owner self-views are excluded and individual viewer identities remain private to story owners.
          </span>
        </div>
        <span className="text-[11px] font-medium text-base-content/60">
          TTL: {summary.ttlHours || 24}h
        </span>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-base-300/70 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === "overview"
              ? "bg-primary text-primary-content shadow-xs"
              : "text-base-content/70 hover:bg-base-200"
          }`}
        >
          <BarChart3 className="size-3.5" />
          Stories & Analytics
        </button>
        {canAudit && (
          <button
            type="button"
            onClick={() => setActiveTab("audit")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "audit"
                ? "bg-primary text-primary-content shadow-xs"
                : "text-base-content/70 hover:bg-base-200"
            }`}
          >
            <History className="size-3.5" />
            Moderation Audit Trail
          </button>
        )}
      </div>

      {activeTab === "audit" ? (
        <AdminDataTable
          columns={auditColumns}
          data={auditLogs}
          rowKey={(r) => String(r._id || r.id)}
          loading={auditLoading}
          pagination={auditPagination}
          onPageChange={setAuditPage}
          emptyTitle="No story moderation events"
          emptyDescription="Admin story removals and moderation actions will be recorded here automatically."
        />
      ) : (
        <>
          {/* 8 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <AdminStatCard
              title="Total Stories"
              value={formatNumber(summary.totalStories ?? summary.totalActive ?? 0)}
              subtitle={`Active: ${formatNumber(summary.totalActive ?? 0)} · Expired: ${formatNumber(summary.expiredStories ?? 0)}`}
              icon={<Layers className="size-4.5" />}
              accent="primary"
            />
            <AdminStatCard
              title="Active Stories"
              value={formatNumber(summary.totalActive ?? 0)}
              subtitle="Live 24-hour ephemeral feed"
              icon={<Clock className="size-4.5" />}
              accent="info"
            />
            <AdminStatCard
              title="Total Story Views"
              value={formatNumber(summary.totalViews ?? 0)}
              subtitle={`Active views: ${formatNumber(summary.activeViews ?? summary.totalViews ?? 0)}`}
              icon={<Eye className="size-4.5" />}
              accent="success"
            />
            <AdminStatCard
              title="Unique Viewers"
              value={formatNumber(summary.uniqueViewers ?? 0)}
              subtitle="Distinct non-reversible viewer reach"
              icon={<Users className="size-4.5" />}
              accent="secondary"
            />
            <AdminStatCard
              title="Views Today"
              value={formatNumber(summary.viewsToday ?? 0)}
              subtitle={`7d: ${formatNumber(summary.viewsWeek ?? 0)} · 30d: ${formatNumber(summary.viewsMonth ?? 0)}`}
              icon={<Activity className="size-4.5" />}
              accent="primary"
            />
            <AdminStatCard
              title="Avg Views / Story"
              value={summary.avgViewsPerStory ?? 0}
              subtitle="Engagement per published story"
              icon={<TrendingUp className="size-4.5" />}
              accent="info"
            />
            <AdminStatCard
              title="Story Reactions"
              value={formatNumber(summary.totalReactions ?? 0)}
              subtitle="Emoji reactions on active stories"
              icon={<Flame className="size-4.5" />}
              accent="error"
            />
            <AdminStatCard
              title="Created Today"
              value={formatNumber(summary.storiesCreatedToday ?? 0)}
              subtitle={`Img: ${summary.byMediaType?.image ?? 0} · Vid: ${summary.byMediaType?.video ?? 0} · Txt: ${summary.byMediaType?.text ?? 0}`}
              icon={<Sparkles className="size-4.5" />}
              accent="warning"
            />
          </div>

          {/* Trend Chart & Performance Highlights */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2 space-y-2">
              <div className="flex items-center justify-end gap-1.5">
                {(["24h", "7d", "30d"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      range === r
                        ? "bg-primary text-primary-content"
                        : "bg-base-200 text-base-content/70 hover:bg-base-300"
                    }`}
                  >
                    {r.toUpperCase()}
                  </button>
                ))}
              </div>
              <AdminChart
                title="Story Views & Creation Trends"
                subtitle={`Aggregate daily engagement telemetry (${range.toUpperCase()})`}
                data={chartData}
                primaryLabel="Story Views"
                secondaryLabel="Stories Created"
                height={200}
              />
            </div>

            <div className="admin-surface p-4 sm:p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-base-content flex items-center gap-1.5">
                  <TrendingUp className="size-4 text-success" />
                  Top Performing Active Stories
                </h3>
                <p className="text-[11px] text-base-content/60">
                  Ranked by deduplicated unique viewers
                </p>
              </div>
              {performance.topStories.length === 0 ? (
                <p className="text-xs text-base-content/55 py-2">
                  No active stories yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {performance.topStories.map((st, idx) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-base-200/45 border border-base-300/60"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="size-5 rounded-md bg-primary/12 text-primary text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-base-content truncate">
                            {st.owner?.fullName || st.owner?.username || "User"}
                          </div>
                          <div className="text-[10px] text-base-content/60 truncate">
                            {st.caption || st.textContent || `${st.mediaType} story`}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-base-content tabular-nums shrink-0">
                        <Eye className="size-3 text-primary" />
                        {formatNumber(st.viewsCount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-base-300/60">
                <h4 className="text-xs font-bold text-base-content flex items-center gap-1.5 mb-2">
                  <TrendingDown className="size-3.5 text-warning" />
                  Lowest Reach Active Stories
                </h4>
                {performance.leastViewedStories.length === 0 ? (
                  <p className="text-xs text-base-content/55">None</p>
                ) : (
                  <div className="space-y-1.5">
                    {performance.leastViewedStories.slice(0, 3).map((st) => (
                      <div
                        key={`low-${st.id}`}
                        className="flex items-center justify-between text-xs px-2 py-1 rounded-lg bg-base-200/35"
                      >
                        <span className="truncate text-base-content/80 max-w-[180px]">
                          {st.owner?.fullName || "User"} · {st.mediaType}
                        </span>
                        <span className="tabular-nums font-semibold text-base-content/75">
                          {formatNumber(st.viewsCount)} views
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Search & Filters */}
          <AdminTableToolbar
            search={
              <div className="relative flex-1 max-w-sm">
                <Search className="size-4 text-base-content/45 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search author, caption, text, or story ID..."
                  className="input input-bordered input-sm w-full pl-9 rounded-xl bg-base-100"
                />
              </div>
            }
            filters={
              <>
                <AdminFilter
                  label="Status"
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                  options={[
                    { label: "Active (24h)", value: "active" },
                    { label: "Expired", value: "expired" },
                    { label: "All Stories", value: "all" },
                  ]}
                />
                <AdminFilter
                  label="Media"
                  value={mediaType}
                  onChange={(val) => {
                    setMediaType(val);
                    setPage(1);
                  }}
                  options={[
                    { label: "All Types", value: "" },
                    { label: "Images", value: "image" },
                    { label: "Videos", value: "video" },
                    { label: "Text", value: "text" },
                  ]}
                />
                <AdminFilter
                  label="Sort"
                  value={sortBy}
                  onChange={(val) => {
                    setSortBy(val);
                    setPage(1);
                  }}
                  options={[
                    { label: "Newest / Created", value: "createdAt" },
                    { label: "Most Views", value: "views" },
                    { label: "Expiry Time", value: "expiresAt" },
                  ]}
                />
              </>
            }
            actions={
              <span className="text-xs text-base-content/60">
                {formatNumber(pagination?.total ?? items.length)} matching stories
              </span>
            }
          />

          {error ? (
            <AdminErrorState message={error} onRetry={loadStories} />
          ) : (
            <AdminDataTable
              columns={columns}
              data={items}
              rowKey={(r) => r.id}
              loading={loading}
              pagination={pagination}
              onPageChange={setPage}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={handleSort}
              emptyTitle="No matching stories"
              emptyDescription="No stories match the selected lifecycle status, media type, or search query."
            />
          )}
        </>
      )}

      {/* Privacy-Safe Story Inspection Drawer */}
      <AdminDetailsDrawer
        open={Boolean(selectedStory)}
        title="Story Inspection"
        subtitle={selectedStory ? `Story ID: ${selectedStory.id}` : undefined}
        onClose={() => setSelectedStory(null)}
        footer={
          selectedStory && canDelete ? (
            <button
              type="button"
              onClick={() => setDeleteTarget(selectedStory)}
              className="btn btn-sm btn-error gap-1.5 rounded-xl"
            >
              <Trash2 className="size-3.5" />
              Remove Story (Audited)
            </button>
          ) : null
        }
      >
        {selectedStory && (
          <div className="space-y-5">
            {detailLoading && (
              <div className="text-xs text-base-content/60">Refreshing metadata...</div>
            )}

            <div className="p-3.5 rounded-2xl border border-primary/20 bg-primary/6 flex items-start gap-2.5 text-xs">
              <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
              <div className="text-base-content/80">
                <strong>Viewer Privacy Enforced:</strong> Super Admins inspect aggregate unique views and reaction totals only. Individual viewer identities are never exposed.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="admin-surface p-3 rounded-xl">
                <div className="text-[11px] text-base-content/60">Unique Viewers</div>
                <div className="text-lg font-bold text-base-content tabular-nums mt-0.5">
                  {formatNumber(selectedStory.uniqueViewers ?? selectedStory.viewsCount ?? 0)}
                </div>
              </div>
              <div className="admin-surface p-3 rounded-xl">
                <div className="text-[11px] text-base-content/60">Reactions</div>
                <div className="text-lg font-bold text-base-content tabular-nums mt-0.5">
                  {formatNumber(selectedStory.reactionsCount ?? 0)}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-2 border-b border-base-300/60">
                <span className="text-base-content/60">Author</span>
                <span className="font-semibold text-base-content">
                  {selectedStory.userId?.fullName || selectedStory.userId?.username || "Unknown"}{" "}
                  {selectedStory.userId?.email ? `(${selectedStory.userId.email})` : ""}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-base-300/60">
                <span className="text-base-content/60">Media Type</span>
                <MediaTypePill type={selectedStory.mediaType} />
              </div>
              <div className="flex justify-between py-2 border-b border-base-300/60">
                <span className="text-base-content/60">Privacy Audience</span>
                <span className="font-semibold capitalize">{selectedStory.privacy || "contacts"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-base-300/60">
                <span className="text-base-content/60">Created At</span>
                <span className="tabular-nums">{formatDateTime(selectedStory.createdAt)}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-base-300/60">
                <span className="text-base-content/60">Expires At</span>
                <span className="tabular-nums">{formatDateTime(selectedStory.expiresAt)}</span>
              </div>
            </div>

            {(selectedStory.caption || selectedStory.textContent) && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-base-content/70">Content / Caption</div>
                <div className="p-3 rounded-xl bg-base-200/60 border border-base-300 text-xs whitespace-pre-wrap">
                  {selectedStory.caption || selectedStory.textContent}
                </div>
              </div>
            )}

            {selectedStory.reactionSummary &&
              Object.keys(selectedStory.reactionSummary).length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-base-content/70">
                    Reaction Breakdown
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(selectedStory.reactionSummary).map(([emoji, count]) => (
                      <span
                        key={emoji}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-base-200 border border-base-300 text-xs font-semibold"
                      >
                        <span>{emoji}</span>
                        <span className="tabular-nums">{String(count)}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}
      </AdminDetailsDrawer>

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Story"
        description={`Permanently delete this ${deleteTarget?.mediaType || ""} story posted by ${deleteTarget?.userId?.fullName || "user"}? All connected viewers will immediately lose access.`}
        confirmLabel="Remove Story"
        confirmVariant="error"
        requireReason
        reasonPlaceholder="Moderation policy violation or safety reason..."
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
