import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, UserCheck, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { ModerationReportItem, PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminModerationPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();

  const [tab, setTab] = useState<"reports" | "ai">("reports");
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [aiReports, setAiReports] = useState<any[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "reports") {
        const data = await adminApi.listReports({
          page,
          limit: 20,
          status: statusFilter || undefined,
        });
        setReports(data.items || []);
        setPagination(data.pagination);
      } else {
        const data = await adminApi.listAiModerationReports({
          page,
          limit: 20,
          status: statusFilter || undefined,
        });
        setAiReports(data.items || []);
        setPagination(data.pagination);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load moderation queue."));
    } finally {
      setLoading(false);
    }
  }, [tab, page, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAssignToMe = async (reportId: string) => {
    try {
      await adminApi.assignReport(reportId);
      toast.success("Report assigned and moved to Under Review");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleUpdateAiStatus = async (reportId: string, status: string) => {
    try {
      await adminApi.updateAiModerationReport(reportId, { status });
      toast.success("AI moderation report updated");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const reportColumns: TableColumn<ModerationReportItem>[] = [
    {
      key: "reported",
      header: "Reported Account",
      render: (r) => (
        <div>
          <p className="font-semibold text-sm">
            {r.reportedUserId?.fullName || "Unknown"}
          </p>
          <p className="text-xs text-base-content/55">
            By {r.reporterId?.fullName || "User"} •{" "}
            <span className="capitalize">{r.reason.replace(/_/g, " ")}</span>
          </p>
        </div>
      ),
    },
    {
      key: "details",
      header: "Details",
      render: (r) => (
        <p className="text-xs text-base-content/75 max-w-xs truncate">
          {r.details || "—"}
        </p>
      ),
    },
    {
      key: "status",
      header: "Lifecycle",
      render: (r) => <AdminStatusBadge status={r.status} />,
    },
    {
      key: "assignedTo",
      header: "Reviewer",
      render: (r) => (
        <span className="text-xs text-base-content/70">
          {r.assignedTo?.fullName || "Unassigned"}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Submitted",
      render: (r) => (
        <span className="text-xs text-base-content/65 tabular-nums">
          {formatRelativeTime(r.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          {!r.assignedTo && hasPermission("reports.assign") && (
            <button
              type="button"
              onClick={() => handleAssignToMe(r.id)}
              className="btn btn-ghost btn-xs text-primary rounded-lg"
              title="Assign to me"
            >
              <UserCheck className="size-3.5" />
            </button>
          )}
          <Link
            to={`/admin/moderation/${r.id}`}
            className="btn btn-ghost btn-xs rounded-lg"
            title="Inspect & Resolve"
          >
            <Eye className="size-3.5" />
          </Link>
        </div>
      ),
    },
  ];

  const aiColumns: TableColumn<any>[] = [
    {
      key: "category",
      header: "Category",
      render: (r) => (
        <span className="badge badge-sm badge-warning capitalize">{r.category}</span>
      ),
    },
    {
      key: "target",
      header: "Target User",
      render: (r) => (
        <span className="text-xs font-medium">
          {r.targetUserId?.fullName || r.flaggedBy?.fullName || "—"}
        </span>
      ),
    },
    {
      key: "confidence",
      header: "Confidence",
      render: (r) => (
        <span className="tabular-nums text-xs font-semibold">
          {Math.round((r.confidenceScore || 0) * 100)}%
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <AdminStatusBadge status={r.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (r) =>
        hasPermission(["reports.resolve", "ai.quotas.update"]) ? (
          <div className="inline-flex gap-1">
            <button
              type="button"
              onClick={() => handleUpdateAiStatus(r.id, "reviewed")}
              className="btn btn-ghost btn-xs text-info rounded-lg"
            >
              Review
            </button>
            <button
              type="button"
              onClick={() => handleUpdateAiStatus(r.id, "dismissed")}
              className="btn btn-ghost btn-xs rounded-lg"
            >
              Dismiss
            </button>
          </div>
        ) : (
          <span className="text-xs text-base-content/40">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Moderation Queue"
        description="Review user-filed abuse reports and AI safety flags under E2EE zero-knowledge constraints."
        actions={
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <AdminTableToolbar
        search={
          <div className="tabs tabs-boxed rounded-xl bg-base-200/70 p-1 w-fit">
            <button
              type="button"
              onClick={() => {
                setTab("reports");
                setStatusFilter("");
                setPage(1);
              }}
              className={`tab tab-sm rounded-lg ${tab === "reports" ? "tab-active font-semibold" : ""}`}
            >
              User Reports
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("ai");
                setStatusFilter("");
                setPage(1);
              }}
              className={`tab tab-sm rounded-lg ${tab === "ai" ? "tab-active font-semibold" : ""}`}
            >
              AI Safety Flags
            </button>
          </div>
        }
        filters={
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
                    { label: "Dismissed", value: "dismissed" },
                    { label: "Action Taken", value: "action_taken" },
                  ]
            }
          />
        }
      />

      {error ? (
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
        />
      )}
    </div>
  );
};
