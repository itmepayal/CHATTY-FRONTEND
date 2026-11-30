import React, { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ShieldOff,
  Ban,
  RotateCcw,
  Trash2,
  KeyRound,
  Save,
  Lock,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { AdminSessionItem, AdminAuditLogEntry } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminFormField } from "../components/AdminFormField";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminUserDetailPage: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAdminPermission();

  const [detail, setDetail] = useState<Record<string, any> | null>(null);
  const [sessions, setSessions] = useState<AdminSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);

  const [dialogMode, setDialogMode] = useState<
    "suspend" | "ban" | "reactivate" | "delete" | "revoke_all" | null
  >(null);
  const [dialogLoading, setDialogLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [uData, sData] = await Promise.all([
        adminApi.getUserDetails(userId),
        adminApi.getUserSessions(userId).catch(() => ({ items: [] })),
      ]);
      setDetail(uData);
      setSessions(sData.items || []);
      setFullName(uData.user?.fullName || "");
      setUsername(uData.user?.username || "");
      setBio(uData.user?.bio || "");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load user details."));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setSaving(true);
    try {
      await adminApi.updateUser(userId, { fullName, username, bio });
      toast.success("User profile metadata updated");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDialogConfirm = async (reason: string) => {
    if (!userId || !dialogMode) return;
    setDialogLoading(true);
    try {
      if (dialogMode === "suspend") {
        await adminApi.suspendUser(userId, reason, true);
        toast.success("User suspended and sessions revoked");
      } else if (dialogMode === "ban") {
        await adminApi.banUser(userId, reason);
        toast.success("User banned");
      } else if (dialogMode === "reactivate") {
        await adminApi.reactivateUser(userId, reason || "Reactivated by admin");
        toast.success("User reactivated");
      } else if (dialogMode === "revoke_all") {
        await adminApi.revokeAllUserSessions(userId, reason);
        toast.success("All sessions revoked for user");
      } else if (dialogMode === "delete") {
        await adminApi.deleteUser(userId, reason);
        toast.success("User account permanently deleted");
        navigate("/admin/users", { replace: true });
        return;
      }
      setDialogMode(null);
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDialogLoading(false);
    }
  };

  if (loading && !detail) return <AdminLoadingSkeleton cards={4} rows={6} />;
  if (error && !detail) return <AdminErrorState message={error} onRetry={loadData} />;
  if (!detail?.user) return null;

  const user = detail.user;
  const metrics = detail.metrics || {};
  const auditLogs: AdminAuditLogEntry[] = detail.recentAuditLogs || [];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        backTo={{ label: "Back to User Directory", to: "/admin/users" }}
        title={user.fullName}
        badge={<AdminStatusBadge status={user.status} />}
        description={`${user.email} • @${user.username || "—"} • Joined ${formatDateTime(
          user.createdAt,
        )}`}
        actions={
          <>
            {user.status === "active" && hasPermission("users.suspend") && (
              <button
                type="button"
                onClick={() => setDialogMode("suspend")}
                className="btn btn-sm btn-warning btn-outline rounded-xl"
              >
                <ShieldOff className="size-4" />
                Suspend
              </button>
            )}
            {user.status === "active" && hasPermission("users.ban") && (
              <button
                type="button"
                onClick={() => setDialogMode("ban")}
                className="btn btn-sm btn-error btn-outline rounded-xl"
              >
                <Ban className="size-4" />
                Ban
              </button>
            )}
            {user.status !== "active" && hasPermission("users.suspend") && (
              <button
                type="button"
                onClick={() => setDialogMode("reactivate")}
                className="btn btn-sm btn-success btn-outline rounded-xl"
              >
                <RotateCcw className="size-4" />
                Reactivate
              </button>
            )}
            {hasPermission("sessions.revoke") && (
              <button
                type="button"
                onClick={() => setDialogMode("revoke_all")}
                className="btn btn-sm btn-outline border-base-300 rounded-xl"
              >
                <KeyRound className="size-4" />
                Revoke Sessions
              </button>
            )}
            {hasPermission("users.delete") && (
              <button
                type="button"
                onClick={() => setDialogMode("delete")}
                className="btn btn-sm btn-error rounded-xl"
              >
                <Trash2 className="size-4" />
                Delete Account
              </button>
            )}
          </>
        }
      />

      {/* Account Telemetry Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="admin-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
            Active Sessions
          </p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {metrics.activeSessionsCount ?? 0}
          </p>
        </div>
        <div className="admin-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
            Groups Joined
          </p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {metrics.groupsCount ?? 0}
          </p>
        </div>
        <div className="admin-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
            Reports Against
          </p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {metrics.reportsAgainstCount ?? 0}
          </p>
        </div>
        <div className="admin-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
            Wallet Balance
          </p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {metrics.wallet?.balance ?? 0}
          </p>
        </div>
        <div className="admin-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
            Badges Earned
          </p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {metrics.badgesCount ?? 0}
          </p>
        </div>
      </div>

      <div className="admin-surface-subtle p-4 flex items-center gap-3 text-xs text-base-content/80">
        <Lock className="size-4 text-primary shrink-0" />
        <span>
          Zero-Knowledge Compliance: E2EE key backup{" "}
          <strong>{user.e2eeKeyConfigured ? "configured" : "not configured"}</strong> (v
          {user.e2eeBackupVersion ?? 0}). Private keys and encrypted message plaintext are never
          accessible from admin APIs.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="admin-surface p-5 space-y-4">
          <h3 className="text-sm font-bold text-base-content pb-2 border-b border-base-300/60">
            Profile Metadata
          </h3>
          <div className="space-y-3">
            <AdminFormField label="Full Name">
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={!hasPermission("users.update")}
                className="input input-bordered input-sm w-full rounded-xl bg-base-100"
              />
            </AdminFormField>
            <AdminFormField label="Username">
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={!hasPermission("users.update")}
                className="input input-bordered input-sm w-full rounded-xl bg-base-100"
              />
            </AdminFormField>
            <AdminFormField label="Bio">
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                disabled={!hasPermission("users.update")}
                className="textarea textarea-bordered w-full rounded-xl text-sm bg-base-100"
              />
            </AdminFormField>
          </div>
          {hasPermission("users.update") && (
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary btn-sm rounded-xl"
            >
              {saving && <span className="loading loading-spinner loading-xs" />}
              <Save className="size-3.5" />
              Save Changes
            </button>
          )}
        </form>

        <div className="admin-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-base-content pb-2 border-b border-base-300/60">
            Recent Login Sessions ({sessions.length})
          </h3>
          {sessions.length === 0 ? (
            <p className="text-xs text-base-content/55 py-6 text-center">
              No session records found.
            </p>
          ) : (
            <div className="divide-y divide-base-300/60 max-h-72 overflow-y-auto">
              {sessions.map((s) => (
                <div key={s._id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">
                      {s.device?.label || "Unknown device"}
                    </p>
                    <p className="text-base-content/55 truncate">
                      IP: {s.ip || "—"} • Active {formatRelativeTime(s.lastActivity)}
                    </p>
                  </div>
                  <AdminStatusBadge status={s.revoked ? "revoked" : "active"} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="admin-surface p-5 space-y-3">
        <h3 className="text-sm font-bold text-base-content pb-2 border-b border-base-300/60">
          User Audit Trail
        </h3>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-base-content/55 py-4">
            No audit entries targeting this user.
          </p>
        ) : (
          <div className="divide-y divide-base-300/60">
            {auditLogs.map((log) => (
              <div key={log._id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold font-mono text-base-content">{log.action}</span>
                  {log.reason && <span className="text-base-content/70"> — {log.reason}</span>}
                  <p className="text-[11px] text-base-content/55">
                    By {log.actorEmail || "Admin"} • {formatDateTime(log.createdAt)}
                  </p>
                </div>
                <AdminStatusBadge status={log.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminConfirmDialog
        open={Boolean(dialogMode)}
        title={
          dialogMode === "delete"
            ? "Permanently Delete Account?"
            : dialogMode === "ban"
              ? "Ban User Account?"
              : dialogMode === "suspend"
                ? "Suspend User Account?"
                : dialogMode === "revoke_all"
                  ? "Revoke All User Sessions?"
                  : "Reactivate Account?"
        }
        description={
          dialogMode === "delete"
            ? "This runs irreversible multi-collection account cleanup across messages, groups, sessions, and media."
            : dialogMode === "revoke_all"
              ? "Forces immediate logout across web, socket, and mobile clients."
              : "Confirm this moderation status update."
        }
        confirmLabel={dialogMode === "delete" ? "Delete Forever" : "Confirm"}
        confirmVariant={
          dialogMode === "ban" || dialogMode === "delete"
            ? "error"
            : dialogMode === "suspend"
              ? "warning"
              : "primary"
        }
        requireReason={dialogMode !== "reactivate"}
        loading={dialogLoading}
        onCancel={() => setDialogMode(null)}
        onConfirm={handleDialogConfirm}
      />
    </div>
  );
};
