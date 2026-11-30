import React, { useEffect, useState } from "react";
import { AlertTriangle, Archive, ShieldAlert, Trash2 } from "lucide-react";
import { AdminModal } from "../AdminModal";
import { AdminFormField } from "../AdminFormField";
import { adminApi } from "../../services/adminApi";
import { getErrorMessage } from "../../utils/formatters";
import { customToast as toast } from "../../../components/toast";

interface BadgeDeleteModalProps {
  badge: any | null;
  isSuperAdmin: boolean;
  onClose: () => void;
  onCompleted: () => Promise<void> | void;
}

export const BadgeDeleteModal: React.FC<BadgeDeleteModalProps> = ({
  badge,
  isSuperAdmin,
  onClose,
  onCompleted,
}) => {
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!badge) {
      setConfirmText("");
      setReason("");
    }
  }, [badge]);

  if (!badge) return null;

  const totalAwards = badge.totalAwardCount ?? (badge.activeAwardCount || 0) + (badge.revokedAwardCount || 0);
  const hasHistoricalAwards = totalAwards > 0;
  const confirmMatch =
    confirmText.trim().toLowerCase() === String(badge.name || "").trim().toLowerCase() ||
    confirmText.trim().toLowerCase() === String(badge.slug || "").trim().toLowerCase();

  const handleArchiveInstead = async () => {
    if (reason.trim().length < 3) {
      toast.error("Please enter an audit reason (minimum 3 characters).");
      return;
    }
    setSubmitting(true);
    try {
      await adminApi.updateBadgeStatus(badge._id, {
        status: "archived",
        reason: reason.trim(),
      });
      toast.success(`Badge "${badge.name}" archived safely`);
      await onCompleted();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to archive badge."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!isSuperAdmin) {
      toast.error("Only Super Admin can permanently delete badges.");
      return;
    }
    if (!confirmMatch || reason.trim().length < 3) return;
    setSubmitting(true);
    try {
      await adminApi.deleteBadge(badge._id, {
        confirmName: confirmText.trim(),
        reason: reason.trim(),
      });
      toast.success(`Badge "${badge.name}" safely deleted`);
      await onCompleted();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete badge."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      open={Boolean(badge)}
      onClose={onClose}
      title={hasHistoricalAwards ? "Archive Protected Badge" : "Safe Badge Deletion"}
      subtitle={`${badge.name} (${badge.slug})`}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="btn btn-ghost btn-sm rounded-xl"
          >
            Cancel
          </button>
          {hasHistoricalAwards ? (
            <button
              type="button"
              onClick={handleArchiveInstead}
              disabled={submitting || reason.trim().length < 3 || badge.status === "archived"}
              className="btn btn-warning btn-sm rounded-xl"
            >
              {submitting && <span className="loading loading-spinner loading-xs" />}
              <Archive className="size-3.5" />
              Archive Badge Instead
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDelete}
              disabled={
                submitting ||
                !isSuperAdmin ||
                !confirmMatch ||
                reason.trim().length < 3
              }
              className="btn btn-error btn-sm rounded-xl"
            >
              {submitting && <span className="loading loading-spinner loading-xs" />}
              <Trash2 className="size-3.5" />
              Delete Badge
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {hasHistoricalAwards ? (
          <div className="rounded-xl border border-warning/35 bg-warning/10 p-3.5 flex items-start gap-3">
            <ShieldAlert className="size-5 text-warning shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-base-content">
                Deletion Blocked: Historical Award Records Exist
              </p>
              <p className="text-base-content/75">
                This badge has <strong>{badge.activeAwardCount || 0}</strong> active and{" "}
                <strong>{badge.revokedAwardCount || 0}</strong> revoked user award record(s).
                Chatty never silently deletes user achievement history. Archive the badge to
                prevent new awards while preserving historical records.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-error/35 bg-error/10 p-3.5 flex items-start gap-3">
            <AlertTriangle className="size-5 text-error shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-base-content">
                Zero Awards Dependency Check Passed
              </p>
              <p className="text-base-content/75">
                No users have earned this badge. Soft-deleting removes it from the catalog
                and clears uncompleted progress trackers while preserving immutable audit logs.
              </p>
            </div>
          </div>
        )}

        {!hasHistoricalAwards && !isSuperAdmin && (
          <div className="rounded-xl border border-error/30 bg-error/10 p-3 text-xs text-error">
            Super Admin privileges are required to delete badges.
          </div>
        )}

        {!hasHistoricalAwards && (
          <AdminFormField
            label={`Type "${badge.name}" or "${badge.slug}" to confirm`}
            required
          >
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={badge.slug}
              className="input input-bordered input-sm w-full rounded-xl font-mono bg-base-100"
            />
          </AdminFormField>
        )}

        <AdminFormField
          label="Governance Audit Reason"
          required
          hint="Minimum 3 characters. Permanently recorded in AdminAuditLog."
        >
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              hasHistoricalAwards
                ? "Reason for archiving this badge..."
                : "Reason for deleting this unused badge..."
            }
            className="textarea textarea-bordered w-full rounded-xl text-xs bg-base-100"
          />
        </AdminFormField>
      </div>
    </AdminModal>
  );
};
