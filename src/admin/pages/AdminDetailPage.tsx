import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Save,
  KeyRound,
  ShieldOff,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminPermissionGate } from "../components/AdminPermissionGate";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { AdminModal } from "../components/AdminModal";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

const ALL_ROLES = [
  "super_admin",
  "admin",
  "user_admin",
  "moderator",
  "support_admin",
  "ai_ops_admin",
  "security_admin",
  "analytics_viewer",
];

export const AdminDetailPage: React.FC = () => {
  const { adminId } = useParams<{ adminId: string }>();

  const [detail, setDetail] = useState<Record<string, any> | null>(null);
  const [registeredPerms, setRegisteredPerms] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [grants, setGrants] = useState<string[]>([]);
  const [denials, setDenials] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [confirmMode, setConfirmMode] = useState<"deactivate" | "activate" | "revoke_sessions" | null>(
    null,
  );
  const [mfaPromptOpen, setMfaPromptOpen] = useState(false);
  const [mfaCode, setMfaCode] = useState("");

  const loadDetail = useCallback(async () => {
    if (!adminId) return;
    setLoading(true);
    setError(null);
    try {
      const [res, matrix] = await Promise.all([
        adminApi.getAdminDetails(adminId),
        adminApi.getRolesMatrix().catch(() => ({ registeredPermissions: [] })),
      ]);
      setDetail(res);
      setRegisteredPerms(matrix.registeredPermissions || []);
      setSelectedRoles(res.admin?.adminRoles || []);
      setGrants(res.admin?.adminPermissions || []);
      setDenials(res.admin?.adminPermissionDenials || []);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to inspect administrator."));
    } finally {
      setLoading(false);
    }
  }, [adminId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const toggleRole = (role: string) => {
    if (role === "super_admin") {
      setSelectedRoles((prev) =>
        prev.includes("super_admin") ? [] : ["super_admin"],
      );
      return;
    }
    setSelectedRoles((prev) => {
      const clean = prev.filter((r) => r !== "super_admin");
      return clean.includes(role) ? clean.filter((r) => r !== role) : [...clean, role];
    });
  };

  const toggleOverride = (perm: string, mode: "grant" | "deny") => {
    if (mode === "grant") {
      setDenials((d) => d.filter((p) => p !== perm));
      setGrants((g) => (g.includes(perm) ? g.filter((p) => p !== perm) : [...g, perm]));
    } else {
      setGrants((g) => g.filter((p) => p !== perm));
      setDenials((d) => (d.includes(perm) ? d.filter((p) => p !== perm) : [...d, perm]));
    }
  };

  const handleMfaErrorCheck = (err: any): boolean => {
    const msg = getErrorMessage(err);
    if (msg.toLowerCase().includes("re-verify") || msg.toLowerCase().includes("recent 2fa")) {
      setMfaPromptOpen(true);
      toast.warning("Recent 2FA verification required for sensitive RBAC change.");
      return true;
    }
    toast.error(msg);
    return false;
  };

  const handleSaveRoles = async () => {
    if (!adminId) return;
    setSaving(true);
    try {
      await adminApi.updateAdminRoles(adminId, {
        adminRoles: selectedRoles,
        reason: "Updated from Admin Governance console",
      });
      toast.success("Roles updated and active sessions invalidated");
      await loadDetail();
    } catch (err) {
      handleMfaErrorCheck(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOverrides = async () => {
    if (!adminId) return;
    setSaving(true);
    try {
      await adminApi.updateAdminPermissions(adminId, {
        adminPermissions: grants,
        adminPermissionDenials: denials,
        reason: "Updated permission grants/denials",
      });
      toast.success("Permission overrides applied");
      await loadDetail();
    } catch (err) {
      handleMfaErrorCheck(err);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmLifecycle = async (reason: string) => {
    if (!adminId || !confirmMode) return;
    setSaving(true);
    try {
      if (confirmMode === "deactivate") {
        await adminApi.updateAdminStatus(adminId, { status: "deactivated", reason });
        toast.success("Administrator deactivated and sessions revoked");
      } else if (confirmMode === "activate") {
        await adminApi.updateAdminStatus(adminId, {
          status: "active",
          reason: reason || "Reactivated",
        });
        toast.success("Administrator reactivated");
      } else {
        await adminApi.revokeAdminSessions(adminId, reason);
        toast.success("All admin sessions revoked");
      }
      setConfirmMode(null);
      await loadDetail();
    } catch (err) {
      handleMfaErrorCheck(err);
    } finally {
      setSaving(false);
    }
  };

  const handleReverifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.reverifyMfa(mfaCode.trim());
      toast.success("2FA freshness verified; retry your action");
      setMfaPromptOpen(false);
      setMfaCode("");
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading && !detail) return <AdminLoadingSkeleton cards={3} rows={6} />;
  if (error && !detail) return <AdminErrorState message={error} onRetry={loadDetail} />;
  if (!detail?.admin) return null;

  const admin = detail.admin;
  const sessions = detail.sessions || [];
  const auditLogs = detail.auditLogs || [];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        backTo={{ label: "Back to Administrators", to: "/admin/admins" }}
        title={admin.fullName}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <AdminStatusBadge status={admin.status} />
            {(admin.adminRoles || []).map((r: string) => (
              <AdminRoleBadge key={r} role={r} />
            ))}
          </div>
        }
        description={`${admin.email} • 2FA ${admin.twoFactorEnabled ? "Enabled" : "Not Enrolled"} • Last login ${formatRelativeTime(
          admin.lastAdminLoginAt,
        )}`}
        actions={
          <AdminPermissionGate requireSuperAdmin>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfirmMode("revoke_sessions")}
                className="btn btn-sm btn-outline border-base-300 rounded-xl"
              >
                <KeyRound className="size-3.5" />
                Revoke Sessions
              </button>
              {admin.status === "active" ? (
                <button
                  type="button"
                  onClick={() => setConfirmMode("deactivate")}
                  className="btn btn-sm btn-error btn-outline rounded-xl"
                >
                  <ShieldOff className="size-3.5" />
                  Deactivate Admin
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmMode("activate")}
                  className="btn btn-sm btn-success btn-outline rounded-xl"
                >
                  <RotateCcw className="size-3.5" />
                  Reactivate Admin
                </button>
              )}
            </div>
          </AdminPermissionGate>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="admin-surface p-5 space-y-4">
          <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
            Assigned Roles
          </h3>
          <p className="text-xs text-base-content/60">
            Super Admin is exclusive. Clearing all roles reverts the account to a standard user.
          </p>
          <div className="flex flex-wrap gap-2">
            {ALL_ROLES.map((r) => {
              const active = selectedRoles.includes(r);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => toggleRole(r)}
                  className={`btn btn-xs rounded-xl ${
                    active ? "btn-primary" : "btn-outline border-base-300"
                  }`}
                >
                  {r}
                </button>
              );
            })}
          </div>
          <AdminPermissionGate requireSuperAdmin permission="admins.roles.assign">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveRoles}
              className="btn btn-primary btn-sm rounded-xl"
            >
              <Save className="size-3.5" />
              Save Role Assignment
            </button>
          </AdminPermissionGate>
        </div>

        <div className="admin-surface p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-base-300/60">
            <h3 className="text-sm font-bold">Authoritative Effective Permissions</h3>
            <span className="badge badge-sm badge-ghost tabular-nums">
              {admin.effectivePermissions?.length ?? 0} active
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
            {(admin.effectivePermissions || []).map((p: string) => (
              <span
                key={p}
                className="px-2 py-0.5 rounded-md bg-base-200/80 border border-base-300 font-mono text-[10px]"
              >
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>

      <AdminPermissionGate requireSuperAdmin permission="admins.permissions.manage">
        <div className="admin-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-base-300/60">
            <div>
              <h3 className="text-sm font-bold">Explicit Grants & Denials</h3>
              <p className="text-xs text-base-content/60">
                Denials take strict precedence over role defaults and cannot be bypassed.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveOverrides}
              className="btn btn-primary btn-sm rounded-xl"
            >
              <Save className="size-3.5" />
              Apply Overrides
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto">
            {registeredPerms.map((p) => {
              const isGrant = grants.includes(p);
              const isDeny = denials.includes(p);
              return (
                <div
                  key={p}
                  className="admin-surface-subtle flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <span className="font-mono truncate">{p}</span>
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleOverride(p, "grant")}
                      className={`btn btn-xs rounded-lg ${
                        isGrant ? "btn-success" : "btn-ghost"
                      }`}
                    >
                      +Grant
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleOverride(p, "deny")}
                      className={`btn btn-xs rounded-lg ${
                        isDeny ? "btn-error" : "btn-ghost"
                      }`}
                    >
                      -Deny
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </AdminPermissionGate>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="admin-surface p-5 space-y-3">
          <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
            Admin Sessions
          </h3>
          <div className="divide-y divide-base-300/60 max-h-60 overflow-y-auto text-xs">
            {sessions.map((s: any) => (
              <div key={s._id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{s.device?.label || "Unknown Device"}</p>
                  <p className="text-base-content/55 font-mono">
                    IP: {s.ip || "—"} • MFA: {s.mfaVerifiedAt ? "Verified" : "Standard"}
                  </p>
                </div>
                <AdminStatusBadge status={s.revoked ? "revoked" : "active"} />
              </div>
            ))}
          </div>
        </div>

        <div className="admin-surface p-5 space-y-3">
          <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
            Governance Audit History
          </h3>
          <div className="divide-y divide-base-300/60 max-h-60 overflow-y-auto text-xs">
            {auditLogs.map((l: any) => (
              <div key={l._id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold font-mono truncate">{l.action}</p>
                  <p className="text-base-content/55 truncate">
                    {formatDateTime(l.createdAt)} • {l.reason || "—"}
                  </p>
                </div>
                <AdminStatusBadge status={l.status} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <AdminConfirmDialog
        open={Boolean(confirmMode)}
        title={
          confirmMode === "deactivate"
            ? "Deactivate Administrator?"
            : confirmMode === "activate"
              ? "Reactivate Administrator?"
              : "Revoke All Admin Sessions?"
        }
        description={
          confirmMode === "deactivate"
            ? "Enforces Last Super Admin atomic protection, increments adminAuthorizationVersion, and invalidates all active tokens."
            : "Confirm governance lifecycle operation."
        }
        confirmVariant={confirmMode === "activate" ? "primary" : "error"}
        requireReason={confirmMode !== "activate"}
        loading={saving}
        onCancel={() => setConfirmMode(null)}
        onConfirm={handleConfirmLifecycle}
      />

      <AdminModal
        open={mfaPromptOpen}
        onClose={() => setMfaPromptOpen(false)}
        title="Verify Recent 2FA"
        subtitle="High-risk RBAC changes require fresh 2FA verification for your session."
      >
        <form onSubmit={handleReverifyMfa} className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-warning">
            <ShieldAlert className="size-4 shrink-0" />
            <span>Enter your current 6-digit authenticator code.</span>
          </div>
          <input
            type="text"
            required
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="000000"
            className="input input-bordered w-full rounded-xl text-center font-mono tracking-widest"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMfaPromptOpen(false)}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm rounded-xl">
              Verify 2FA
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
