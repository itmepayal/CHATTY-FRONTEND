import React, { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Lock, CheckCircle2 } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminFormField } from "../components/AdminFormField";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminReportDetailPage: React.FC = () => {
  const { reportId } = useParams<{ reportId: string }>();
  const { hasPermission } = useAdminPermission();

  const [detail, setDetail] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [status, setStatus] = useState("under_review");
  const [actionTaken, setActionTaken] = useState("none");
  const [resolutionNote, setResolutionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!reportId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getReportDetails(reportId);
      setDetail(data);
      setStatus(data.report?.status || "under_review");
      setActionTaken(data.report?.actionTaken || "none");
      setResolutionNote(data.report?.resolutionNote || "");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load report details."));
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportId) return;
    setSubmitting(true);
    try {
      await adminApi.resolveReport(reportId, {
        status,
        actionTaken,
        resolutionNote,
      });
      toast.success("Report resolution saved and audited");
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !detail) return <AdminLoadingSkeleton cards={2} rows={5} />;
  if (error && !detail) return <AdminErrorState message={error} onRetry={loadDetail} />;
  if (!detail?.report) return null;

  const report = detail.report;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        backTo={{ label: "Back to Moderation Queue", to: "/admin/moderation" }}
        title={`${report.reason.replace(/_/g, " ")} Report`}
        badge={<AdminStatusBadge status={report.status} />}
        description={`Submitted ${formatDateTime(report.createdAt)} • Prior reports on user: ${
          detail.priorReportsCount ?? 0
        }`}
      />

      <div className="admin-surface-subtle p-4 flex items-center gap-3 text-xs text-base-content/80">
        <Lock className="size-4 text-primary shrink-0" />
        <span>{detail.e2eeNotice}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="admin-surface p-5 space-y-4 text-sm">
          <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
            Report Context
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="admin-surface-subtle p-3.5 space-y-0.5">
              <p className="text-base-content/55 uppercase text-[10px] font-bold">Reporter</p>
              <p className="font-semibold text-sm">
                {report.reporterId?.fullName || "Unknown"}
              </p>
              <p className="text-base-content/60 truncate">{report.reporterId?.email}</p>
            </div>
            <div className="admin-surface-subtle p-3.5 space-y-1">
              <p className="text-base-content/55 uppercase text-[10px] font-bold">
                Reported Account
              </p>
              {report.reportedUserId?._id ? (
                <Link
                  to={`/admin/users/${report.reportedUserId._id}`}
                  className="font-semibold text-sm text-primary hover:underline block"
                >
                  {report.reportedUserId.fullName}
                </Link>
              ) : (
                <p className="font-semibold text-sm">Unknown</p>
              )}
              <AdminStatusBadge status={report.reportedUserId?.status} />
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/60">
              Submitted Evidence / Details
            </p>
            <p className="text-xs rounded-xl border border-base-300 p-3.5 bg-base-100 leading-relaxed">
              {report.details || "No free-text details supplied."}
            </p>
          </div>
        </div>

        <form onSubmit={handleResolveSubmit} className="admin-surface p-5 space-y-4">
          <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
            Moderation Resolution
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminFormField label="Report Status">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                disabled={!hasPermission("reports.resolve")}
                className="select select-bordered select-sm w-full rounded-xl bg-base-100"
              >
                <option value="pending">Pending</option>
                <option value="under_review">Under Review</option>
                <option value="reviewed">Reviewed</option>
                <option value="action_taken">Action Taken</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </AdminFormField>
            <AdminFormField label="Enforcement Action">
              <select
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                disabled={!hasPermission("reports.resolve")}
                className="select select-bordered select-sm w-full rounded-xl bg-base-100"
              >
                <option value="none">No Enforcement Action</option>
                <option value="warning">Warning Logged</option>
                {hasPermission("users.suspend") && (
                  <option value="suspend">Suspend Reported User</option>
                )}
                {hasPermission("users.ban") && (
                  <option value="ban">Ban Reported User</option>
                )}
              </select>
            </AdminFormField>
          </div>
          <AdminFormField label="Resolution Notes">
            <textarea
              rows={3}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              disabled={!hasPermission("reports.resolve")}
              placeholder="Document review decision and evidence..."
              className="textarea textarea-bordered w-full rounded-xl text-sm bg-base-100"
            />
          </AdminFormField>
          {hasPermission("reports.resolve") && (
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-sm rounded-xl"
            >
              {submitting && <span className="loading loading-spinner loading-xs" />}
              <CheckCircle2 className="size-4" />
              Save Decision
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
