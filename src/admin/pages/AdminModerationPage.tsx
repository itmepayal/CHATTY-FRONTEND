import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { ModerationReportItem, PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminDetailsDrawer } from "../components/AdminDetailsDrawer";
import { AdminModal } from "../components/AdminModal";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { AdminFormField } from "../components/AdminFormField";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { useAdminStore } from "../stores/useAdminStore";
import {
  formatDateTime,
  formatRelativeTime,
  getErrorMessage,
} from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

const REPORT_REASONS = [
  { label: "All Categories", value: "" },
  { label: "Spam", value: "spam" },
  { label: "Harassment", value: "harassment" },
  { label: "Fake Account", value: "fake_account" },
  { label: "Inappropriate", value: "inappropriate" },
  { label: "Inappropriate Profile", value: "inappropriate_profile" },
  { label: "Inappropriate Content", value: "inappropriate_content" },
  { label: "Impersonation", value: "impersonation" },
  { label: "Hate Speech", value: "hate_speech" },
  { label: "Other", value: "other" },
];

const AI_CATEGORIES = [
  { label: "All Categories", value: "" },
  { label: "Spam", value: "spam" },
  { label: "Phishing", value: "phishing" },
  { label: "Scam", value: "scam" },
  { label: "Toxicity", value: "toxicity" },
  { label: "Privacy", value: "privacy" },
  { label: "Harassment", value: "harassment" },
];

export const AdminModerationPage: React.FC = () => {
  const { adminRole, hasPermission } = useAdminPermission();
  const socketConnected = useAdminStore((s) => s.socketConnected);

  const canAssignReports = hasPermission("reports.assign");
  const canUpdateAiFlags = hasPermission(["reports.resolve", "ai.quotas.update"]);
  const canSuspendUsers = hasPermission("users.suspend");
  const canBanUsers = hasPermission("users.ban");

  const [tab, setTab] = useState<"reports" | "ai">("reports");
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [reportsSummary, setReportsSummary] = useState<Record<string, number>>({});
  const [aiReports, setAiReports] = useState<any[]>([]);
  const [aiSummary, setAiSummary] = useState<Record<string, number>>({});
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [escalatedOnly, setEscalatedOnly] = useState(false);
  const [page, setPage] = useState(1);

  // Per-row action lock to prevent duplicate API calls
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  // AI Safety Flag inspection drawer & resolution modal
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDetailLoading, setAiDetailLoading] = useState(false);
  const [aiDetail, setAiDetail] = useState<Record<string, any> | null>(null);

  const [aiActionModal, setAiActionModal] = useState<Record<string, any> | null>(
    null,
  );
  const [aiActionStatus, setAiActionStatus] = useState("reviewed");
  const [aiActionTaken, setAiActionTaken] = useState("none");
  const [aiActionNote, setAiActionNote] = useState("");
  const [aiActionSaving, setAiActionSaving] = useState(false);
  const [aiEscalateTarget, setAiEscalateTarget] = useState<Record<string, any> | null>(
    null,
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setIsForbidden(false);
    try {
      if (tab === "reports") {
        const data = await adminApi.listReports({
          page,
          limit: 20,
          status: statusFilter || undefined,
          reason: categoryFilter || undefined,
          assignedTo: assigneeFilter || undefined,
          escalated: escalatedOnly ? "true" : undefined,
          search: search.trim() || undefined,
        });
        setReports(data.items || []);
        setReportsSummary(data.summary || {});
        setPagination(data.pagination);
      } else {
        const data = await adminApi.listAiModerationReports({
          page,
          limit: 20,
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          escalated: escalatedOnly ? "true" : undefined,
          search: search.trim() || undefined,
        });
        setAiReports(data.items || []);
        setAiSummary(data.summary || {});
        setPagination(data.pagination);
      }
    } catch (err: any) {
      if (err?.response?.status === 403) {
        setIsForbidden(true);
      }
      setError(getErrorMessage(err, "Failed to load moderation queue."));
    } finally {
      setLoading(false);
    }
  }, [
    tab,
    page,
    statusFilter,
    categoryFilter,
    assigneeFilter,
    escalatedOnly,
    search,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time queue synchronization
  useEffect(() => {
    const onModerationUpdate = () => {
      loadData();
    };
    window.addEventListener("chatty:admin-moderation-updated", onModerationUpdate);
    return () => {
      window.removeEventListener(
        "chatty:admin-moderation-updated",
        onModerationUpdate,
      );
    };
  }, [loadData]);

  const handleAssignToMe = async (reportId: string) => {
    if (busyRowId === reportId) return;
    setBusyRowId(reportId);
    try {
      await adminApi.assignReport(reportId);
      toast.success("Report assigned and moved to Under Review");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to assign report."));
    } finally {
      setBusyRowId(null);
    }
  };

  const inspectAiReport = async (reportId: string) => {
    setAiDrawerOpen(true);
    setAiDetailLoading(true);
    setAiDetail(null);
    try {
      const data = await adminApi.getAiModerationReportDetails(reportId);
      setAiDetail(data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load AI flag details."));
      setAiDrawerOpen(false);
    } finally {
      setAiDetailLoading(false);
    }
  };

  const openAiResolveModal = (row: Record<string, any>) => {
    setAiActionModal(row);
    setAiActionStatus(row.status === "flagged" ? "reviewed" : row.status);
    setAiActionTaken(row.actionTaken || "none");
    setAiActionNote(row.resolutionNote || "");
  };

  const handleSaveAiDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiActionModal?.id) return;
    if (aiActionStatus === "action_taken" && aiActionTaken === "none") {
      toast.error("Select an enforcement action when marking Action Taken.");
      return;
    }
    if (aiActionStatus === "dismissed" && aiActionTaken !== "none") {
      toast.error("Dismissed flags must use No Enforcement Action.");
      return;
    }
    setAiActionSaving(true);
    try {
      await adminApi.updateAiModerationReport(aiActionModal.id, {
        status: aiActionStatus,
        actionTaken: aiActionTaken,
        note: aiActionNote.trim() || undefined,
      });
      toast.success("AI safety flag updated and audited");
      setAiActionModal(null);
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update AI safety flag."));
    } finally {
      setAiActionSaving(false);
    }
  };

  const handleSwitchTab = (nextTab: "reports" | "ai") => {
    setTab(nextTab);
    setSearch("");
    setStatusFilter("");
    setCategoryFilter("");
    setAssigneeFilter("");
    setEscalatedOnly(false);
    setPage(1);
    setError(null);
    setIsForbidden(false);
  };

  const reportColumns: TableColumn<ModerationReportItem>[] = [
    {
      key: "reported",
      header: "Reported Account",
      render: (r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-sm truncate">
              {r.reportedUserId?.fullName || "Unknown User"}
            </p>
            {r.escalated && (
              <span className="badge badge-xs badge-error font-semibold">
                Escalated
              </span>
            )}
          </div>
          <p className="text-xs text-base-content/55 truncate">
            By {r.reporterId?.fullName || "User"} •{" "}
            <span className="capitalize">{r.reason.replace(/_/g, " ")}</span>
          </p>
        </div>
      ),
    },
    {
      key: "details",
      header: "Evidence Summary",
      render: (r) => (
        <div className="max-w-xs space-y-0.5">
          <p className="text-xs text-base-content/80 truncate">
            {r.details || "Category submission (no free-text note)"}
          </p>
          {r.messageId && (
            <span className="inline-flex items-center gap-1 text-[10px] text-primary font-medium">
              <Lock className="size-2.5" /> E2EE Message Ref Attached
            </span>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <AdminStatusBadge status={r.status} />,
    },
    {
      key: "assignedTo",
      header: "Reviewer",
      render: (r) => (
        <span className="text-xs text-base-content/75">
          {r.assignedTo?.fullName || "Unassigned"}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Submitted",
      render: (r) => (
        <span className="text-xs text-base-content/65 tabular-nums whitespace-nowrap">
          {formatRelativeTime(r.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (r) => {
        const isTerminal =
          r.status === "dismissed" || r.status === "action_taken";
        return (
          <div className="inline-flex items-center justify-end gap-1">
            {!r.assignedTo && !isTerminal && canAssignReports && (
              <button
                type="button"
                disabled={busyRowId === r.id}
                onClick={() => handleAssignToMe(r.id)}
                className="btn btn-ghost btn-xs text-primary rounded-lg gap-1"
                title="Claim & move to Under Review"
              >
                <UserCheck className="size-3.5" />
                Claim
              </button>
            )}
            <Link
              to={`/admin/moderation/${r.id}`}
              className="btn btn-ghost btn-xs border border-base-300 rounded-lg gap-1"
              title="Inspect & Resolve"
            >
              <Eye className="size-3.5" />
              Review
            </Link>
          </div>
        );
      },
    },
  ];

  const aiColumns: TableColumn<any>[] = [
    {
      key: "category",
      header: "Risk Category",
      render: (r) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="badge badge-sm badge-warning capitalize font-semibold">
              {r.category}
            </span>
            {r.escalated && (
              <span className="badge badge-xs badge-error font-semibold">
                Escalated
              </span>
            )}
          </div>
          <div className="text-[11px] text-base-content/55 capitalize">
            Severity: {r.severity || "medium"} •{" "}
            {r.source?.replace(/_/g, " ") || "ai security guard"}
          </div>
        </div>
      ),
    },
    {
      key: "target",
      header: "Target / Signal Source",
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-base-content">
            {r.targetUserId?.fullName || r.flaggedBy?.fullName || "Unknown"}
          </div>
          <div className="text-[11px] text-base-content/55">
            {r.targetUserId?.email || r.flaggedBy?.email || "Metadata Signal"}
          </div>
        </div>
      ),
    },
    {
      key: "confidence",
      header: "Confidence",
      render: (r) => (
        <span className="tabular-nums text-xs font-semibold">
          {typeof r.confidenceScore === "number"
            ? `${Math.round(r.confidenceScore * 100)}%`
            : "Unavailable"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <AdminStatusBadge status={r.status} />,
    },
    {
      key: "createdAt",
      header: "Detected",
      render: (r) => (
        <span className="text-xs text-base-content/65 tabular-nums whitespace-nowrap">
          {formatRelativeTime(r.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (r) => {
        const isTerminal =
          r.status === "dismissed" || r.status === "action_taken";
        return (
          <div className="inline-flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => inspectAiReport(r.id)}
              className="btn btn-ghost btn-xs border border-base-300 rounded-lg gap-1"
            >
              <Eye className="size-3.5" /> Inspect
            </button>
            {canUpdateAiFlags && !isTerminal && (
              <>
                <button
                  type="button"
                  onClick={() => openAiResolveModal(r)}
                  className="btn btn-ghost btn-xs text-primary rounded-lg"
                >
                  Adjudicate
                </button>
                <button
                  type="button"
                  onClick={() => setAiEscalateTarget(r)}
                  className="btn btn-ghost btn-xs text-warning rounded-lg"
                >
                  Escalate
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  const reportTotalCount =
    (reportsSummary.pending || 0) +
    (reportsSummary.under_review || 0) +
    (reportsSummary.reviewed || 0) +
    (reportsSummary.action_taken || 0) +
    (reportsSummary.dismissed || 0);

  const aiTotalCount =
    (aiSummary.flagged || 0) +
    (aiSummary.reviewed || 0) +
    (aiSummary.action_taken || 0) +
    (aiSummary.dismissed || 0);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Moderation Queue"
        description="Review user-filed abuse reports and AI safety flags under E2EE zero-knowledge constraints."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <AdminRoleBadge role={adminRole} />
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                socketConnected
                  ? "bg-success/10 text-success border-success/25"
                  : "bg-base-200 text-base-content/55 border-base-300"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  socketConnected ? "bg-success animate-pulse" : "bg-base-content/40"
                }`}
              />
              {socketConnected ? "Live Queue Sync" : "Snapshot Mode"}
            </span>
          </div>
        }
        actions={
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      {/* Zero-Knowledge E2EE Notice */}
      <div className="rounded-xl border border-primary/25 bg-primary/8 px-4 py-3 text-xs text-base-content/85 flex items-start gap-2.5">
        <Lock className="size-4 text-primary shrink-0 mt-0.5" />
        <span>
          <strong>E2EE Zero-Knowledge Safeguard:</strong> Private conversation payloads, encryption keys, and raw E2EE ciphertext are never decrypted or exposed to moderators or Super Admins. Only user-submitted reports and sanitized non-plaintext safety signals appear here.
        </span>
      </div>

      {/* Queue Summary KPI Cards */}
      {tab === "reports" ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          <AdminStatCard
            title="Pending Reports"
            value={reportsSummary.pending ?? 0}
            subtitle={`Out of ${reportTotalCount} total`}
            icon={<Clock className="size-4.5" />}
            accent="warning"
            onClick={() => {
              setStatusFilter("pending");
              setEscalatedOnly(false);
              setPage(1);
            }}
          />
          <AdminStatCard
            title="Under Review"
            value={reportsSummary.under_review ?? 0}
            subtitle="Assigned investigations"
            icon={<Eye className="size-4.5" />}
            accent="info"
            onClick={() => {
              setStatusFilter("under_review");
              setEscalatedOnly(false);
              setPage(1);
            }}
          />
          <AdminStatCard
            title="Escalated"
            value={reportsSummary.escalated ?? 0}
            subtitle="Open senior escalations"
            icon={<AlertTriangle className="size-4.5" />}
            accent="error"
            onClick={() => {
              setStatusFilter("");
              setEscalatedOnly(true);
              setPage(1);
            }}
          />
          <AdminStatCard
            title="Action Taken"
            value={reportsSummary.action_taken ?? 0}
            subtitle="Resolved with action"
            icon={<ShieldCheck className="size-4.5" />}
            accent="success"
            onClick={() => {
              setStatusFilter("action_taken");
              setEscalatedOnly(false);
              setPage(1);
            }}
          />
          <AdminStatCard
            title="Dismissed"
            value={reportsSummary.dismissed ?? 0}
            subtitle="No violation found"
            icon={<XCircle className="size-4.5" />}
            accent="secondary"
            onClick={() => {
              setStatusFilter("dismissed");
              setEscalatedOnly(false);
              setPage(1);
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          <AdminStatCard
            title="Active Flags"
            value={aiSummary.flagged ?? 0}
            subtitle={`Out of ${aiTotalCount} AI flags`}
            icon={<Flag className="size-4.5" />}
            accent="warning"
            onClick={() => {
              setStatusFilter("flagged");
              setEscalatedOnly(false);
              setPage(1);
            }}
          />
          <AdminStatCard
            title="Escalated Flags"
            value={aiSummary.escalated ?? 0}
            subtitle="Senior review required"
            icon={<AlertTriangle className="size-4.5" />}
            accent="error"
            onClick={() => {
              setStatusFilter("");
              setEscalatedOnly(true);
              setPage(1);
            }}
          />
          <AdminStatCard
            title="Reviewed"
            value={aiSummary.reviewed ?? 0}
            subtitle="Verified by moderator"
            icon={<CheckCircle2 className="size-4.5" />}
            accent="info"
            onClick={() => {
              setStatusFilter("reviewed");
              setEscalatedOnly(false);
              setPage(1);
            }}
          />
          <AdminStatCard
            title="Action Taken"
            value={aiSummary.action_taken ?? 0}
            subtitle="Enforced safety actions"
            icon={<ShieldAlert className="size-4.5" />}
            accent="success"
            onClick={() => {
              setStatusFilter("action_taken");
              setEscalatedOnly(false);
              setPage(1);
            }}
          />
          <AdminStatCard
            title="Dismissed"
            value={aiSummary.dismissed ?? 0}
            subtitle="False positive / benign"
            icon={<Bot className="size-4.5" />}
            accent="secondary"
            onClick={() => {
              setStatusFilter("dismissed");
              setEscalatedOnly(false);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Tabs & Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="tabs tabs-boxed rounded-xl bg-base-200/70 p-1 w-fit">
            <button
              type="button"
              onClick={() => handleSwitchTab("reports")}
              className={`tab tab-sm rounded-lg gap-1.5 ${
                tab === "reports" ? "tab-active font-semibold" : ""
              }`}
            >
              User Reports
              <span className="badge badge-xs badge-ghost">
                {reportsSummary.pending ?? 0}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab("ai")}
              className={`tab tab-sm rounded-lg gap-1.5 ${
                tab === "ai" ? "tab-active font-semibold" : ""
              }`}
            >
              AI Safety Flags
              <span className="badge badge-xs badge-ghost">
                {aiSummary.flagged ?? 0}
              </span>
            </button>
          </div>
        </div>

        <AdminTableToolbar
          search={
            <AdminSearch
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder={
                tab === "reports"
                  ? "Search reporter, reported user, or report details..."
                  : "Search target user, category, or risk signals..."
              }
            />
          }
          filters={
            <>
              <AdminFilter
                label="Status"
                value={statusFilter}
                onChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
                options={
                  tab === "reports"
                    ? [
                        { label: "All Statuses", value: "" },
                        { label: "Pending", value: "pending" },
                        { label: "Under Review", value: "under_review" },
                        { label: "Reviewed", value: "reviewed" },
                        { label: "Action Taken", value: "action_taken" },
                        { label: "Dismissed", value: "dismissed" },
                      ]
                    : [
                        { label: "All Statuses", value: "" },
                        { label: "Flagged", value: "flagged" },
                        { label: "Reviewed", value: "reviewed" },
                        { label: "Action Taken", value: "action_taken" },
                        { label: "Dismissed", value: "dismissed" },
                      ]
                }
              />

              <AdminFilter
                label="Category"
                value={categoryFilter}
                onChange={(v) => {
                  setCategoryFilter(v);
                  setPage(1);
                }}
                options={tab === "reports" ? REPORT_REASONS : AI_CATEGORIES}
              />

              {tab === "reports" && (
                <AdminFilter
                  label="Assignee"
                  value={assigneeFilter}
                  onChange={(v) => {
                    setAssigneeFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { label: "All Reviewers", value: "" },
                    { label: "Assigned to Me", value: "me" },
                    { label: "Unassigned Only", value: "unassigned" },
                  ]}
                />
              )}

              <button
                type="button"
                onClick={() => {
                  setEscalatedOnly((v) => !v);
                  setPage(1);
                }}
                className={`btn btn-sm rounded-xl border ${
                  escalatedOnly
                    ? "btn-error"
                    : "btn-ghost border-base-300 text-base-content/75"
                }`}
              >
                <AlertTriangle className="size-3.5" /> Escalated
              </button>
            </>
          }
          actions={
            pagination ? (
              <span className="text-xs text-base-content/60 font-medium">
                {pagination.total} record(s)
              </span>
            ) : null
          }
        />
      </div>

      {/* Explicit State Rendering: Unauthorized vs Error vs Empty vs Table */}
      {isForbidden ? (
        <div className="admin-surface p-8 text-center space-y-2 border-error/30">
          <ShieldAlert className="size-8 text-error mx-auto" />
          <h3 className="text-sm font-bold text-base-content">
            Access Restricted
          </h3>
          <p className="text-xs text-base-content/65 max-w-md mx-auto">
            {error ||
              "Your administrative role does not have permission to view this moderation queue."}
          </p>
        </div>
      ) : error ? (
        <AdminErrorState message={error} onRetry={loadData} />
      ) : tab === "reports" ? (
        <AdminDataTable
          columns={reportColumns}
          data={reports}
          rowKey={(r) => r.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="Moderation queue is clear"
          emptyDescription={
            search || statusFilter || categoryFilter || assigneeFilter || escalatedOnly
              ? "No user reports match your active filters. Try clearing filters to view all reports."
              : "No abuse reports have been filed by users yet."
          }
        />
      ) : (
        <AdminDataTable
          columns={aiColumns}
          data={aiReports}
          rowKey={(r) => r.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No AI moderation flags"
          emptyDescription={
            search || statusFilter || categoryFilter || escalatedOnly
              ? "No AI safety flags match your active filters."
              : "AI Safety Guard has not generated any safety flags. Private E2EE messages remain unread unless explicitly submitted via AI safety checks."
          }
        />
      )}

      {/* AI Safety Flag Details Drawer */}
      <AdminDetailsDrawer
        open={aiDrawerOpen}
        title="AI Safety Flag Inspection"
        subtitle={
          aiDetail?.report
            ? `Category: ${aiDetail.report.category} • Flag ID: ${aiDetail.report.id}`
            : undefined
        }
        onClose={() => {
          setAiDrawerOpen(false);
          setAiDetail(null);
        }}
      >
        {aiDetailLoading ? (
          <div className="flex items-center justify-center py-12">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        ) : (
          aiDetail?.report && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-primary/25 bg-primary/8 p-3 text-base-content/80 flex items-start gap-2">
                <Lock className="size-4 text-primary shrink-0 mt-0.5" />
                <span>{aiDetail.e2eeNotice}</span>
              </div>

              <div className="rounded-xl border border-base-300 bg-base-200/45 p-3.5 space-y-2">
                <div className="flex justify-between">
                  <span className="text-base-content/60">Status</span>
                  <AdminStatusBadge status={aiDetail.report.status} />
                </div>
                <div className="flex justify-between">
                  <span className="text-base-content/60">Severity</span>
                  <span className="font-bold uppercase">
                    {aiDetail.report.severity || "medium"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-base-content/60">Confidence</span>
                  <span className="font-bold tabular-nums">
                    {typeof aiDetail.report.confidenceScore === "number"
                      ? `${Math.round(aiDetail.report.confidenceScore * 100)}%`
                      : "Unavailable"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-base-content/60">Detection Source</span>
                  <span className="font-mono">
                    {aiDetail.report.source || "ai_security_guard"} (
                    {aiDetail.report.model || "rule-engine"})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-base-content/60">Prior Flags on Target</span>
                  <span className="font-bold tabular-nums">
                    {aiDetail.priorFlagsCount ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-base-content/60">Created At</span>
                  <span>{formatDateTime(aiDetail.report.createdAt)}</span>
                </div>
              </div>

              {Array.isArray(aiDetail.report.matchedSignals) &&
                aiDetail.report.matchedSignals.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-bold uppercase text-base-content/60">
                      Detected Signal Tags
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {aiDetail.report.matchedSignals.map((sig: string) => (
                        <span
                          key={sig}
                          className="badge badge-sm badge-warning font-mono"
                        >
                          {sig}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              <div className="space-y-1">
                <div className="font-bold uppercase text-base-content/60">
                  Sanitized Summary
                </div>
                <p className="rounded-xl border border-base-300 bg-base-100 p-3 leading-relaxed">
                  {aiDetail.report.details || "No additional signal details recorded."}
                </p>
              </div>

              {Array.isArray(aiDetail.moderationHistory) &&
                aiDetail.moderationHistory.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-bold uppercase text-base-content/60">
                      Audit Trail
                    </div>
                    <div className="space-y-1.5">
                      {aiDetail.moderationHistory.map((log: any) => (
                        <div
                          key={log._id}
                          className="rounded-lg border border-base-300/70 bg-base-200/35 p-2.5"
                        >
                          <div className="flex justify-between font-semibold">
                            <span className="font-mono">{log.action}</span>
                            <span className="text-base-content/55">
                              {formatDateTime(log.createdAt)}
                            </span>
                          </div>
                          <div className="text-base-content/65 mt-0.5">
                            By {log.actorEmail}
                            {log.reason ? ` — ${log.reason}` : ""}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          )
        )}
      </AdminDetailsDrawer>

      {/* AI Safety Flag Adjudication Modal */}
      <AdminModal
        open={Boolean(aiActionModal)}
        title="Adjudicate AI Safety Flag"
        subtitle={
          aiActionModal
            ? `Category: ${aiActionModal.category} • Target: ${
                aiActionModal.targetUserId?.fullName ||
                aiActionModal.flaggedBy?.fullName ||
                "Unknown"
              }`
            : undefined
        }
        onClose={() => setAiActionModal(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setAiActionModal(null)}
              className="btn btn-sm btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="ai-flag-adjudicate-form"
              disabled={aiActionSaving}
              className="btn btn-sm btn-primary gap-1.5"
            >
              {aiActionSaving && (
                <span className="loading loading-spinner loading-xs" />
              )}
              Save AI Flag Decision
            </button>
          </>
        }
      >
        <form
          id="ai-flag-adjudicate-form"
          onSubmit={handleSaveAiDecision}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminFormField label="Flag Status">
              <select
                value={aiActionStatus}
                onChange={(e) => {
                  const next = e.target.value;
                  setAiActionStatus(next);
                  if (next === "dismissed") setAiActionTaken("none");
                  if (next === "action_taken" && aiActionTaken === "none") {
                    setAiActionTaken("warning");
                  }
                }}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="reviewed">Reviewed</option>
                <option value="action_taken">Action Taken</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </AdminFormField>

            <AdminFormField label="Enforcement Action">
              <select
                value={aiActionTaken}
                disabled={aiActionStatus === "dismissed"}
                onChange={(e) => setAiActionTaken(e.target.value)}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="none">No Enforcement Action</option>
                <option value="warning">Warning Logged</option>
                {canSuspendUsers && (
                  <option value="suspend">Suspend Target User</option>
                )}
                {canBanUsers && (
                  <option value="ban">Ban Target User</option>
                )}
              </select>
            </AdminFormField>
          </div>

          <AdminFormField label="Audit Note / Justification">
            <textarea
              rows={3}
              value={aiActionNote}
              onChange={(e) => setAiActionNote(e.target.value)}
              placeholder="Document review rationale..."
              className="textarea textarea-bordered w-full rounded-xl text-sm"
            />
          </AdminFormField>
        </form>
      </AdminModal>

      {/* AI Flag Escalation Dialog */}
      <AdminConfirmDialog
        open={Boolean(aiEscalateTarget)}
        title="Escalate AI Safety Flag"
        description="Marks this AI safety flag as escalated for urgent senior review and records an immutable audit log."
        confirmLabel="Escalate Flag"
        confirmVariant="warning"
        requireReason
        loading={aiActionSaving}
        onCancel={() => setAiEscalateTarget(null)}
        onConfirm={async (reason) => {
          if (!aiEscalateTarget?.id) return;
          setAiActionSaving(true);
          try {
            await adminApi.escalateAiModerationReport(aiEscalateTarget.id, reason);
            toast.success("AI safety flag escalated");
            setAiEscalateTarget(null);
            await loadData();
          } catch (err) {
            toast.error(getErrorMessage(err, "Failed to escalate AI flag."));
          } finally {
            setAiActionSaving(false);
          }
        }}
      />
    </div>
  );
};
