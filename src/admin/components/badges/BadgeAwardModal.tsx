import React, { useEffect, useState } from "react";
import { Search, CheckCircle2, AlertTriangle } from "lucide-react";
import { AdminModal } from "../AdminModal";
import { AdminFormField } from "../AdminFormField";
import { BadgeVisual } from "./BadgeVisual";
import { adminApi } from "../../services/adminApi";
import { getErrorMessage } from "../../utils/formatters";
import { customToast as toast } from "../../../components/toast";

interface BadgeAwardModalProps {
  open: boolean;
  badges: any[];
  preselectedBadge?: any | null;
  preselectedUser?: any | null;
  onClose: () => void;
  onAwarded: () => Promise<void> | void;
}

export const BadgeAwardModal: React.FC<BadgeAwardModalProps> = ({
  open,
  badges,
  preselectedBadge,
  preselectedUser,
  onClose,
  onAwarded,
}) => {
  const [userSearch, setUserSearch] = useState("");
  const [users, setUsers] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [selectedBadgeId, setSelectedBadgeId] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [confirmStep, setConfirmStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const eligibleBadges = badges.filter(
    (b) => b.status === "active" && b.allowManualAward !== false,
  );

  useEffect(() => {
    if (!open) return;
    setSelectedUser(preselectedUser || null);
    setSelectedBadgeId(preselectedBadge?._id || eligibleBadges[0]?._id || "");
    setReason("");
    setNote("");
    setConfirmStep(false);
    setUserSearch("");
  }, [open, preselectedBadge, preselectedUser]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await adminApi.searchBadgeUsers(userSearch.trim(), 12);
        if (active) setUsers(res.users || []);
      } catch {
        if (active) setUsers([]);
      } finally {
        if (active) setSearching(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, userSearch]);

  const activeBadge = badges.find(
    (b) => b._id === selectedBadgeId || b.slug === selectedBadgeId,
  );

  const canProceed =
    Boolean(selectedUser?._id) &&
    Boolean(activeBadge) &&
    reason.trim().length >= 3;

  const handleConfirmAward = async () => {
    if (!canProceed) return;
    setSubmitting(true);
    try {
      await adminApi.awardBadge({
        userId: selectedUser._id,
        badgeId: activeBadge._id,
        badgeSlug: activeBadge.slug,
        reason: reason.trim(),
        note: note.trim() || undefined,
      });
      toast.success(
        `Awarded "${activeBadge.name}" to ${selectedUser.fullName || selectedUser.username}`,
      );
      await onAwarded();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to award badge."));
      setConfirmStep(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="Manual Badge Award"
      subtitle="Search and select a recipient user, choose an eligible active badge, and record an audit reason."
      maxWidthClass="max-w-xl"
      footer={
        confirmStep ? (
          <>
            <button
              type="button"
              onClick={() => setConfirmStep(false)}
              disabled={submitting}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleConfirmAward}
              disabled={submitting}
              className="btn btn-primary btn-sm rounded-xl"
            >
              {submitting && <span className="loading loading-spinner loading-xs" />}
              Confirm & Award Badge
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canProceed}
              onClick={() => setConfirmStep(true)}
              className="btn btn-primary btn-sm rounded-xl"
            >
              Review & Confirm
            </button>
          </>
        )
      }
    >
      {confirmStep ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-warning/30 bg-warning/10 p-3.5 flex items-start gap-3 text-sm">
            <AlertTriangle className="size-5 text-warning shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Confirm Manual Badge Grant</p>
              <p className="text-xs text-base-content/75 mt-0.5">
                This action immediately grants the badge, credits any configured bonus coins,
                notifies the user in real time, and writes an immutable audit log entry.
              </p>
            </div>
          </div>

          <div className="admin-surface-subtle p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-base-content/60">Recipient</span>
              <span className="font-semibold">
                {selectedUser?.fullName} (@{selectedUser?.username || "no-username"})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-base-content/60">Badge</span>
              <span className="font-semibold flex items-center gap-2">
                <BadgeVisual badge={activeBadge} size="xs" />
                {activeBadge?.name} ({activeBadge?.rarity})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-base-content/60">Reward Coins</span>
              <span className="font-semibold tabular-nums">
                +{activeBadge?.rewards?.coins || 0} coins
              </span>
            </div>
            <div>
              <span className="text-base-content/60 block mb-1">Audit Reason</span>
              <p className="p-2 rounded-lg bg-base-100 border border-base-300/70">
                {reason}
              </p>
            </div>
            {note && (
              <div>
                <span className="text-base-content/60 block mb-1">Admin Note</span>
                <p className="p-2 rounded-lg bg-base-100 border border-base-300/70">
                  {note}
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* User Search & Selection */}
          <AdminFormField label="Recipient User" required>
            {selectedUser ? (
              <div className="admin-surface-subtle p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="size-9 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                    {selectedUser.avatar?.url ? (
                      <img
                        src={selectedUser.avatar.url}
                        alt={selectedUser.fullName}
                        className="size-full object-cover"
                      />
                    ) : (
                      (selectedUser.fullName || "U")[0].toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate flex items-center gap-1.5">
                      {selectedUser.fullName}
                      <CheckCircle2 className="size-3.5 text-success shrink-0" />
                    </p>
                    <p className="text-[11px] text-base-content/60 truncate">
                      @{selectedUser.username || "—"} · {selectedUser.email}
                    </p>
                  </div>
                </div>
                {!preselectedUser && (
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    className="btn btn-ghost btn-xs rounded-lg"
                  >
                    Change
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label className="input input-bordered input-sm flex items-center gap-2 rounded-xl bg-base-100 w-full">
                  <Search className="size-3.5 text-base-content/50" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by name, @username, email, or User ID..."
                    className="grow text-xs bg-transparent focus:outline-none"
                  />
                </label>

                <div className="max-h-44 overflow-y-auto rounded-xl border border-base-300/80 divide-y divide-base-300/60 bg-base-100">
                  {searching ? (
                    <div className="p-3 text-xs text-base-content/55 text-center">
                      Searching users...
                    </div>
                  ) : users.length === 0 ? (
                    <div className="p-3 text-xs text-base-content/55 text-center">
                      No matching users found.
                    </div>
                  ) : (
                    users.map((u) => (
                      <button
                        key={u._id}
                        type="button"
                        onClick={() => setSelectedUser(u)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-base-200/50 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{u.fullName}</p>
                          <p className="text-[11px] text-base-content/60 truncate">
                            @{u.username || "—"} · {u.email}
                          </p>
                        </div>
                        <span className="badge badge-xs badge-ghost tabular-nums shrink-0">
                          {u.activeBadgeCount ?? 0} badges
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </AdminFormField>

          {/* Badge Selection */}
          <AdminFormField
            label="Badge to Award"
            required
            hint="Only Active badges with manual awarding enabled are eligible."
          >
            <select
              value={selectedBadgeId}
              onChange={(e) => setSelectedBadgeId(e.target.value)}
              className="select select-bordered select-sm w-full rounded-xl bg-base-100"
            >
              <option value="">Select an active badge...</option>
              {eligibleBadges.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name} ({b.rarity} · {b.slug})
                </option>
              ))}
            </select>
          </AdminFormField>

          <AdminFormField
            label="Award Reason"
            required
            hint="Minimum 3 characters. Recorded permanently in Audit Logs."
          >
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Verified community leader recognition"
              className="input input-bordered input-sm w-full rounded-xl bg-base-100"
            />
          </AdminFormField>

          <AdminFormField label="Internal Administrative Note (Optional)">
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Internal governance context (not shown to ordinary users)..."
              className="textarea textarea-bordered w-full rounded-xl text-xs bg-base-100"
            />
          </AdminFormField>
        </div>
      )}
    </AdminModal>
  );
};
