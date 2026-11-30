import React, { useState, useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { AdminModal } from "./AdminModal";

interface AdminConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  confirmVariant?: "primary" | "warning" | "error";
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
}

export const AdminConfirmDialog: React.FC<AdminConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  confirmVariant = "error",
  requireReason = false,
  reasonLabel = "Audit Reason",
  reasonPlaceholder = "Explain why this administrative action is being taken...",
  loading = false,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) setReason("");
  }, [open]);

  const btnClass =
    confirmVariant === "warning"
      ? "btn-warning"
      : confirmVariant === "primary"
        ? "btn-primary"
        : "btn-error";

  const disabled = loading || (requireReason && reason.trim().length < 3);

  return (
    <AdminModal
      open={open}
      onClose={onCancel}
      title={title}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            className="btn btn-ghost btn-sm rounded-xl"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`btn btn-sm rounded-xl ${btnClass}`}
            disabled={disabled}
            onClick={() => onConfirm(reason.trim())}
          >
            {loading && <span className="loading loading-spinner loading-xs" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl bg-warning/10 border border-warning/30 p-3 text-sm text-base-content">
          <AlertTriangle className="size-5 text-warning shrink-0 mt-0.5" />
          <p>{description}</p>
        </div>

        {requireReason && (
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
              {reasonLabel} *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="textarea textarea-bordered w-full rounded-xl text-sm bg-base-100"
            />
            <p className="text-[11px] text-base-content/60">
              Minimum 3 characters. Recorded permanently in AdminAuditLog.
            </p>
          </div>
        )}
      </div>
    </AdminModal>
  );
};
