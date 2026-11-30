import React, { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Lock,
  RotateCcw,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminFormField } from "../components/AdminFormField";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminReportDetailPage: React.FC = () => {
  const { reportId } = useParams<{ reportId: string }>();
  const { hasPermission, isSuperAdmin } = useAdminPermission();

  const canResolve = hasPermission("reports.resolve");
  const canAssign = hasPermission("reports.assign");
  const canSuspend = hasPermission("users.suspend");
  const canBan = hasPermission("users.ban");

  const [detail, setDetail] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [status, setStatus] = useState("under_review");
  const [actionTaken, setActionTaken] = useState("none");
  const [resolutionNote, setResolutionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [destructiveConfirmOpen, setDestructiveConfirmOpen] = useState(false);
  const [escalateOpen, setEscalateOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!reportId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getReportDetails(reportId);
      setDetail(data);
      const repStatus = data.report?.status || "under_review";
      setStatus(repStatus === "pending" ? "under_review" : repStatus);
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

  useEffect(() => {
    const onModerationUpdate = (e: Event) => {
      const ce = e as CustomEvent;
      if (!ce.detail?.payload?.reportId || ce.detail.payload.reportId === reportId) {
        loadDetail();
      }
    };
    window.addEventListener("chatty:admin-moderation-updated", onModerationUpdate);
    return () => {
      window.removeEventListener(
        "chatty:admin-moderation-updated",
        onModerationUpdate,
      );
    };
  }, [reportId, loadDetail]);

  const executeResolution = async (extraReason?: string) => {
    if (!reportId) return;
    setSubmitting(true);
    try {
      await adminApi.resolveReport(reportId, {
        status,
        actionTaken,
        resolutionNote: extraReason || resolutionNote,
      });
      toast.success("Report resolution saved and audited");
      setDestructiveConfirmOpen(false);
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update report decision."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportId) return;

    if (status === "action_taken" && actionTaken === "none") {
      toast.error("Please select a specific enforcement action.");
      return;
    }
    if (status === "dismissed" && actionTaken !== "none") {
      toast.error("Dismissed reports cannot apply a punitive enforcement action.");
      return;
    }

    if (actionTaken === "suspend" || actionTaken === "ban") {
      setDestructiveConfirmOpen(true);
      return;
    }

    await executeResolution();
  };

  const handleAssignToMe = async () => {
    if (!reportId) return;
    setSubmitting(true);
    try {
      await adminApi.assignReport(reportId);
      toast.success("Report claimed for investigation");
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to claim report."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !detail) return <AdminLoadingSkeleton cards={2} rows={5} />;
  if (error && !detail) return <AdminErrorState message={error} onRetry={loadDetail} />;
  if (!detail?.report) return null;

  const report = detail.report;
  const isTerminal =
    report.status === "dismissed" || report.status === "action_taken";

  return (
    <div className="space-y-6">
      <AdminPageHeader
        backTo={{ label: "Back to Moderation Queue", to: "/admin/moderation" }}
        title={`${report.reason.replace(/_/g, " ")} Report`}
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <AdminStatusBadge status={report.status} />
            {report.escalated && (
              <span className="badge badge-sm badge-error font-semibold gap-1">
                <AlertTriangle className="size-3" /> Escalated
              </span>
            )}
          </div>
        }
        description={`Submitted ${formatDateTime(report.createdAt)} • Prior reports on user: ${
          detail.priorReportsCount ?? 0
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!report.assignedTo && !isTerminal && canAssign && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleAssignToMe}
                className="btn btn-sm btn-outline rounded-xl gap-1.5"
              >
                <UserCheck className="size-3.5" /> Claim Report
              </button>
            )}
            {!isTerminal && !report.escalated && (canAssign || canResolve) && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setEscalateOpen(true)}
                className="btn btn-sm btn-warning btn-outline rounded-xl gap-1.5"
              >
                <AlertTriangle className="size-3.5" /> Escalate
              </button>
            )}
            {isTerminal && isSuperAdmin && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReopenOpen(true)}
                className="btn btn-sm btn-outline rounded-xl gap-1.5"
              >
                <RotateCcw className="size-3.5" /> Reopen Report
              </button>
            )}
          </div>
        }
      />

      <div className="admin-surface-subtle border border-primary/25 p-4 flex items-center gap-3 text-xs text-base-content/85">
        <Lock className="size-4 text-primary shrink-0" />
        <span>{detail.e2eeNotice}</span>
      </div>

      {report.escalated && report.escalationReason && (
        <div className="rounded-xl border border-error/30 bg-error/10 p-4 text-xs text-error flex items-start gap-2.5">
          <ShieldAlert className="size-4 shrink-0 mt-0.5" />
          <div>
            <strong>Escalated for Senior Review:</strong> {report.escalationReason}{" "}
            {report.escalatedAt && (
              <span className="opacity-75 ml-1">
                ({formatDateTime(report.escalatedAt)})
              </span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="admin-surface p-5 space-y-4 text-sm">
          <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
            Report Context & Evidence Metadata
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="admin-surface-subtle p-3.5 space-y-0.5">
              <p className="text-base-content/55 uppercase text-[10px] font-bold">
                Reporter
              </p>
              <p className="font-semibold text-sm">
                {report.reporterId?.fullName || "Unknown"}
              </p>
              <p className="text-base-content/60 truncate">
                {report.reporterId?.email}
              </p>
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
              Submitted User Details
            </p>
            <p className="text-xs rounded-xl border border-base-300 p-3.5 bg-base-100 leading-relaxed">
              {report.details || "No free-text details supplied."}
            </p>
          </div>

          {detail.messageRef && (
            <div className="rounded-xl border border-base-300/80 bg-base-200/45 p-3 text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5 text-base-content">
                <Lock className="size-3.5 text-primary" /> Referenced Message Metadata
              </div>
              <div className="text-base-content/65 font-mono">
                ID: {detail.messageRef.id} • Type: {detail.messageRef.messageType} • E2EE:{" "}
                {detail.messageRef.e2ee ? "Encrypted" : "Standard"}
              </div>
              <div className="text-[11px] text-base-content/55">
                Message payload withheld under Chatty zero-knowledge privacy rules.
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleResolveSubmit} className="admin-surface p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-base-300/60">
            <h3 className="text-sm font-bold">Moderation Resolution</h3>
            {isTerminal && (
              <span className="text-[11px] text-base-content/60">
                Finalized {report.resolvedAt ? formatDateTime(report.resolvedAt) : ""}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AdminFormField label="Report Status">
              <select
                value={status}
                onChange={(e) => {
                  const next = e.target.value;
                  setStatus(next);
                  if (next === "dismissed") setActionTaken("none");
                  if (next === "action_taken" && actionTaken === "none") {
                    setActionTaken("warning");
                  }
                }}
                disabled={!canResolve || isTerminal}
                className="select select-bordered select-sm w-full rounded-xl bg-base-100"
              >
                {report.status === "pending" && (
                  <option value="pending">Pending</option>
                )}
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
                disabled={!canResolve || isTerminal || status === "dismissed"}
                className="select select-bordered select-sm w-full rounded-xl bg-base-100"
              >
                <option value="none">No Enforcement Action</option>
                <option value="warning">Warning Logged</option>
                {canSuspend && (
                  <option value="suspend">Suspend Reported User</option>
                )}
                {canBan && <option value="ban">Ban Reported User</option>}
              </select>
            </AdminFormField>
          </div>

          <AdminFormField label="Resolution Notes">
            <textarea
              rows={3}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              disabled={!canResolve || isTerminal}
              placeholder="Document review decision and justification..."
              className="textarea textarea-bordered w-full rounded-xl text-sm bg-base-100"
            />
          </AdminFormField>

          {isTerminal ? (
            <p className="text-xs text-base-content/60">
              This report has already been finalized ({report.status.replace(/_/g, " ")}).
              {isSuperAdmin
                ? " Use Reopen Report above if a Super Admin review override is required."
                : ""}
            </p>
          ) : (
            canResolve && (
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary btn-sm rounded-xl gap-1.5"
              >
                {submitting && (
                  <span className="loading loading-spinner loading-xs" />
                )}
                <CheckCircle2 className="size-4" />
                Save Decision
              </button>
            )
          )}
        </form>
      </div>

      {/* Moderation Audit History Timeline */}
      <div className="admin-surface p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <History className="size-4 text-primary" />
            Moderation & Account Audit Timeline
          </h3>
          <span className="text-xs text-base-content/55">
            {detail.moderationHistory?.length || 0} recorded entries
          </span>
        </div>

        {!detail.moderationHistory?.length ? (
          <p className="text-xs text-base-content/55">
            No administrative actions recorded for this report or target account yet.
          </p>
        ) : (
          <div className="space-y-2">
            {detail.moderationHistory.map((item: any) => (
              <div
                key={item._id}
                className="rounded-xl border border-base-300/75 bg-base-200/35 px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-base-content">
                      {item.action}
                    </span>
                    <AdminStatusBadge status={item.status || "success"} />
                  </div>
                  <div className="text-base-content/70">
                    By {item.actorEmail}
                    {item.reason ? ` — "${item.reason}"` : ""}
                  </div>
                </div>
                <span className="text-[11px] text-base-content/55 tabular-nums shrink-0">
                  {formatDateTime(item.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Destructive Account Enforcement */}
      <AdminConfirmDialog
        open={destructiveConfirmOpen}
        title={
          actionTaken === "ban"
            ? "Confirm Permanent Account Ban"
            : "Confirm User Account Suspension"
        }
        description={
          actionTaken === "ban"
            ? "Resolving this report with BAN will revoke the reported user's active sessions and block their platform access immediately."
            : "Resolving this report with SUSPEND will revoke the reported user's active sessions until reactivated by an authorized admin."
        }
        confirmLabel={actionTaken === "ban" ? "Ban User & Resolve" : "Suspend User & Resolve"}
        confirmVariant="error"
        requireReason
        loading={submitting}
        onCancel={() => setDestructiveConfirmOpen(false)}
        onConfirm={async (reason) => {
          await executeResolution(reason);
        }}
      />

      {/* Escalation Dialog */}
      <AdminConfirmDialog
        open={escalateOpen}
        title="Escalate Moderation Report"
        description="Marks this report as escalated for urgent senior moderator or Super Admin review."
        confirmLabel="Escalate Report"
        confirmVariant="warning"
        requireReason
        loading={submitting}
        onCancel={() => setEscalateOpen(false)}
        onConfirm={async (reason) => {
          if (!reportId) return;
          setSubmitting(true);
          try {
            await adminApi.escalateReport(reportId, reason);
            toast.success("Report escalated");
            setEscalateOpen(false);
            await loadDetail();
          } catch (err) {
            toast.error(getErrorMessage(err, "Failed to escalate report."));
          } finally {
            setSubmitting(false);
          }
        }}
      />

      {/* Super Admin Reopen Dialog */}
      <AdminConfirmDialog
        open={reopenOpen}
        title="Reopen Finalized Report"
        description="Moves this closed report back to Under Review so its decision can be reassessed. Requires an immutable audit justification."
        confirmLabel="Reopen Report"
        confirmVariant="primary"
        requireReason
        loading={submitting}
        onCancel={() => setReopenOpen(false)}
        onConfirm={async (reason) => {
          if (!reportId) return;
          setSubmitting(true);
          try {
            await adminApi.reopenReport(reportId, reason);
            toast.success("Report reopened for review");
            setReopenOpen(false);
            await loadDetail();
          } catch (err) {
            toast.error(getErrorMessage(err, "Failed to reopen report."));
          } finally {
            setSubmitting(false);
          }
        }}
      />
    </div>
  );
};
