import React, { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { AdminModal } from "../AdminModal";

interface GroupRestrictModalProps {
  open: boolean;
  group: Record<string, any> | null;
  loading?: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    disableInvites: boolean;
    disableMemberAdd: boolean;
    restrictMetadataEdit: boolean;
    restrictRoleChanges: boolean;
    restrictMessaging: boolean;
    reason: string;
  }) => Promise<void>;
}

export const GroupRestrictModal: React.FC<GroupRestrictModalProps> = ({
  open,
  group,
  loading = false,
  onClose,
  onSubmit,
}) => {
  const [disableInvites, setDisableInvites] = useState(false);
  const [disableMemberAdd, setDisableMemberAdd] = useState(false);
  const [restrictMetadataEdit, setRestrictMetadataEdit] = useState(false);
  const [restrictRoleChanges, setRestrictRoleChanges] = useState(false);
  const [restrictMessaging, setRestrictMessaging] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open || !group) return;
    const r = group.restrictions || {};
    setDisableInvites(Boolean(r.disableInvites));
    setDisableMemberAdd(Boolean(r.disableMemberAdd));
    setRestrictMetadataEdit(Boolean(r.restrictMetadataEdit));
    setRestrictRoleChanges(Boolean(r.restrictRoleChanges));
    setRestrictMessaging(Boolean(r.restrictMessaging));
    setReason(r.reason || "");
  }, [open, group]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return;
    await onSubmit({
      disableInvites,
      disableMemberAdd,
      restrictMetadataEdit,
      restrictRoleChanges,
      restrictMessaging,
      reason: reason.trim(),
    });
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={`Restrict Group: ${group?.name || ""}`}
      subtitle="Apply granular backend-enforced governance restrictions without deleting data."
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="space-y-2">
          {(
            [
              {
                label: "Disable new member invitations",
                checked: disableInvites,
                onChange: setDisableInvites,
              },
              {
                label: "Disable adding new members",
                checked: disableMemberAdd,
                onChange: setDisableMemberAdd,
              },
              {
                label: "Restrict group metadata editing",
                checked: restrictMetadataEdit,
                onChange: setRestrictMetadataEdit,
              },
              {
                label: "Restrict member role changes",
                checked: restrictRoleChanges,
                onChange: setRestrictRoleChanges,
              },
              {
                label: "Restrict message sending",
                checked: restrictMessaging,
                onChange: setRestrictMessaging,
              },
            ] as const
          ).map((item) => (
            <label
              key={item.label}
              className="flex items-center justify-between p-2.5 rounded-xl bg-base-200/50 border border-base-300/70 cursor-pointer"
            >
              <span className="font-medium">{item.label}</span>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.onChange(e.target.checked)}
                className="toggle toggle-xs toggle-warning"
              />
            </label>
          ))}
        </div>

        <label className="form-control">
          <span className="label-text text-xs mb-1 font-semibold">
            Audit Reason (required)
          </span>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why these restrictions are being applied or lifted..."
            className="textarea textarea-bordered rounded-xl text-xs"
            required
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn btn-sm btn-ghost rounded-xl">
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || reason.trim().length < 3}
            className="btn btn-sm btn-warning rounded-xl gap-1.5"
          >
            <ShieldAlert className="size-3.5" />
            {loading ? "Applying..." : "Apply Restrictions"}
          </button>
        </div>
      </form>
    </AdminModal>
  );
};
