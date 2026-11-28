import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  UserCog,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Users,
  Eye,
  SlidersHorizontal,
  ArrowRight,
  Lock,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { useAdminStore } from "../stores/useAdminStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminPermissionMatrix } from "../components/AdminPermissionMatrix";
import {
  AdminRoleDetailsDrawer,
  type RoleSpec,
} from "../components/AdminRoleDetailsDrawer";
import { AdminPermissionExplorerDrawer } from "../components/AdminPermissionExplorerDrawer";
import { AdminModal } from "../components/AdminModal";
import { AdminFormField } from "../components/AdminFormField";
import { getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminRolesPage: React.FC = () => {
  const currentAdmin = useAdminStore((s) => s.adminUser);
  const checkAdminAuth = useAdminStore((s) => s.checkAdminAuth);
  const { hasPermission } = useAdminPermission();

  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inspectedRole, setInspectedRole] = useState<RoleSpec | null>(null);
  const [inspectedMember, setInspectedMember] = useState<any | null>(null);

  const [editingMember, setEditingMember] = useState<any | null>(null);
  const [draftRoles, setDraftRoles] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [savingRoles, setSavingRoles] = useState(false);

  const canAssignRoles = hasPermission("admins.roles.assign");
  const canInspectGov = hasPermission("admins.read");

  const loadRoles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getRolesMatrix();
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load RBAC matrix."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const openRoleAssignModal = (member: any) => {
    setEditingMember(member);
    setDraftRoles(member.adminRoles || []);
    setReason("");
  };

  const toggleDraftRole = (roleId: string) => {
    if (roleId === "super_admin") {
      setDraftRoles((prev) =>
        prev.includes("super_admin") ? [] : ["super_admin"],
      );
      return;
    }
    setDraftRoles((prev) => {
      const clean = prev.filter((r) => r !== "super_admin");
      return clean.includes(roleId)
        ? clean.filter((r) => r !== roleId)
        : [...clean, roleId];
    });
  };

  const handleConfirmRoleAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || savingRoles) return;
    setSavingRoles(true);
    try {
      await adminApi.updateAdminRoles(editingMember.id, {
        adminRoles: draftRoles,
        reason: reason.trim() || "Updated via Roles & Zero-Trust RBAC console",
      });
      toast.success(`Updated roles for ${editingMember.fullName} (audit logged)`);
      const editedSelf =
        currentAdmin && String(currentAdmin.id) === String(editingMember.id);
      setEditingMember(null);
      await loadRoles();
      if (editedSelf) {
        await checkAdminAuth();
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Role update rejected by server policy."));
    } finally {
      setSavingRoles(false);
    }
  };

  if (loading && !data) return <AdminLoadingSkeleton cards={4} rows={6} />;
  if (error && !data) return <AdminErrorState message={error} onRetry={loadRoles} />;
  if (!data) return null;

  const roles: RoleSpec[] = data.roles || [];
  const registeredPermissions: string[] =
    data.registeredPermissions || data.allPermissions || [];
  const staff: any[] = data.staff || [];

  const activeAdminsCount = staff.filter((s) => s.status === "active").length;
  const totalRoleAssignments = staff.reduce(
    (sum, m) => sum + ((m.adminRoles || []).length || 0),
    0,
  );

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Roles & Zero-Trust RBAC"
        description="Manage administrative roles, effective permissions, access policies, and authorization governance."
        badge={
          <span className="badge badge-sm badge-ghost tabular-nums">
            {roles.length} roles • {registeredPermissions.length} permissions
          </span>
        }
        actions={
          <>
            <button
              type="button"
              onClick={loadRoles}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh Matrix
            </button>
            <Link to="/admin/admins" className="btn btn-primary btn-sm rounded-xl">
              <UserCog className="size-4" />
              Admin Governance
            </Link>
          </>
        }
      />

      {/* Enterprise RBAC Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Registered Roles"
          value={roles.length}
          subtitle={`${roles.filter((r) => r.exclusive).length} exclusive role • ${roles.filter((r) => !r.exclusive).length} composable`}
          icon={<ShieldCheck className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Registered Permissions"
          value={registeredPermissions.length}
          subtitle="Authoritative `/admin/rbac/matrix`"
          icon={<KeyRound className="size-5" />}
          accent="secondary"
        />
        <AdminStatCard
          title="Active Administrators"
          value={activeAdminsCount}
          subtitle={`${staff.length} total privileged accounts`}
          icon={<Users className="size-5" />}
          accent="success"
        />
        <AdminStatCard
          title="Assigned Role Links"
          value={totalRoleAssignments}
          subtitle="Across multi-role staff accounts"
          icon={<Lock className="size-5" />}
          accent="info"
        />
      </div>

      {/* Role Overview Cards */}
      <section aria-label="Registered Role Policies" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-base-content">
              Role Definitions &amp; Policy Scope
            </h2>
            <p className="text-xs text-base-content/55">
              Inspect any role to review its category permissions, exclusivity constraints,
              and currently assigned staff.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {roles.map((r) => {
            const assignedCount = staff.filter((m) =>
              (m.adminRoles || []).includes(r.role),
            ).length;
            return (
              <div
                key={r.role}
                className="admin-surface p-4 flex flex-col justify-between gap-3 hover:border-primary/45 transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <AdminRoleBadge role={r.role} />
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                        r.exclusive
                          ? "bg-error/10 text-error border-error/25"
                          : "bg-base-200/75 text-base-content/65 border-base-300"
                      }`}
                    >
                      {r.exclusive ? "Exclusive" : "Composable"}
                    </span>
                  </div>

                  <code className="block font-mono text-[11px] text-base-content/55">
                    {r.role}
                  </code>

                  <p className="text-xs text-base-content/75 line-clamp-3 min-h-12">
                    {r.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-base-300/60 flex items-center justify-between gap-2 text-xs">
                  <div className="tabular-nums text-[11px] text-base-content/65">
                    <strong className="text-base-content">{r.permissions.length}</strong> perms •{" "}
                    <strong className="text-base-content">{assignedCount}</strong> admins
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedRole(r)}
                    className="btn btn-ghost btn-xs text-primary rounded-lg gap-1"
                  >
                    <Eye className="size-3.5" />
                    Inspect
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Authoritative Categorized Permission Matrix & Simulator */}
      <AdminPermissionMatrix
        roles={roles}
        registeredPermissions={registeredPermissions}
        permissionDefinitions={data.permissionDefinitions || []}
      />

      {/* Administrator Role & Effective Permissions Governance Table */}
      <div className="admin-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-base-300/80 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">
              Privileged Staff Authorization ({staff.length})
            </h3>
            <p className="text-xs text-base-content/55">
              Effective permissions and override deltas computed server-side per account.
            </p>
          </div>
          {!canAssignRoles && (
            <span className="badge badge-xs badge-ghost">
              Read-only view (requires <code>admins.roles.assign</code> to edit)
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead className="bg-base-200/55 text-[11px] uppercase tracking-wider text-base-content/65">
              <tr>
                <th className="py-3">Administrator</th>
                <th className="py-3">Assigned Roles</th>
                <th className="py-3">Effective Access</th>
                <th className="py-3">Status &amp; MFA</th>
                <th className="py-3 text-right">Governance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-base-300/55">
              {staff.map((member: any) => {
                const effCount = (member.effectivePermissions || []).length;
                const grantCount = (member.adminPermissions || []).length;
                const denialCount = (member.adminPermissionDenials || []).length;
                return (
                  <tr key={member.id} className="hover:bg-base-200/40 transition-colors">
                    <td className="py-3">
                      <p className="font-semibold text-xs">{member.fullName}</p>
                      <p className="text-[11px] text-base-content/55">{member.email}</p>
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        {(member.adminRoles || []).length === 0 ? (
                          <span className="text-xs text-base-content/50">None</span>
                        ) : (
                          (member.adminRoles || []).map((r: string) => (
                            <AdminRoleBadge key={r} role={r} compact />
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-3 text-xs tabular-nums">
                      <span className="font-semibold text-base-content">
                        {effCount} perms
                      </span>
                      {(grantCount > 0 || denialCount > 0) && (
                        <div className="flex items-center gap-1.5 text-[10px] mt-0.5">
                          {grantCount > 0 && (
                            <span className="text-success font-medium">
                              +{grantCount} grant{grantCount === 1 ? "" : "s"}
                            </span>
                          )}
                          {denialCount > 0 && (
                            <span className="text-error font-medium">
                              -{denialCount} denial{denialCount === 1 ? "" : "s"}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <AdminStatusBadge status={member.status} />
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            member.twoFactorEnabled
                              ? "bg-success/12 text-success border-success/25"
                              : "bg-warning/12 text-warning border-warning/30"
                          }`}
                        >
                          {member.twoFactorEnabled ? "2FA On" : "2FA Off"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectedMember(member)}
                          className="btn btn-ghost btn-xs rounded-lg gap-1"
                          title="Explore effective permissions & overrides"
                        >
                          <Eye className="size-3.5" />
                          <span className="hidden sm:inline">Perms</span>
                        </button>
                        {canAssignRoles && (
                          <button
                            type="button"
                            onClick={() => openRoleAssignModal(member)}
                            className="btn btn-ghost btn-xs rounded-lg text-primary gap-1"
                          >
                            <SlidersHorizontal className="size-3.5" />
                            <span>Assign Roles</span>
                          </button>
                        )}
                        <Link
                          to={`/admin/admins/${member.id}`}
                          className="btn btn-ghost btn-xs rounded-lg text-base-content/70"
                        >
                          Detail
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Policy Details Drawer */}
      <AdminRoleDetailsDrawer
        roleSpec={inspectedRole}
        staff={staff}
        onClose={() => setInspectedRole(null)}
      />

      {/* Admin Effective Permissions & Override Breakdown Drawer */}
      <AdminPermissionExplorerDrawer
        open={Boolean(inspectedMember)}
        onClose={() => setInspectedMember(null)}
        adminId={inspectedMember?.id}
        adminStatus={inspectedMember?.status}
        adminRoles={inspectedMember?.adminRoles || []}
        effectivePermissions={inspectedMember?.effectivePermissions || []}
        canInspectGovernance={canInspectGov}
      />

      {/* Server-Enforced Role Assignment Workflow Modal */}
      <AdminModal
        open={Boolean(editingMember)}
        onClose={() => !savingRoles && setEditingMember(null)}
        title={
          editingMember
            ? `Assign Roles: ${editingMember.fullName}`
            : "Assign Admin Roles"
        }
        subtitle="Authoritative multi-role update enforced server-side with Super Admin exclusivity & audit trail."
      >
        {editingMember && (
          <form onSubmit={handleConfirmRoleAssignment} className="space-y-4 text-sm">
            <div className="rounded-xl border border-warning/30 bg-warning/8 px-3.5 py-2.5 flex items-start gap-2 text-xs text-warning">
              <ShieldAlert className="size-4 shrink-0 mt-0.5" />
              <p>
                <code>super_admin</code> is exclusive and clears composable roles.
                Selecting composable roles automatically clears <code>super_admin</code>.
                Self-elevation and demoting the last Super Admin are blocked by backend
                invariants.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-base-content/60">
                Select Roles
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {roles.map((r) => {
                  const selected = draftRoles.includes(r.role);
                  return (
                    <button
                      key={r.role}
                      type="button"
                      onClick={() => toggleDraftRole(r.role)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                          : "border-base-300 bg-base-100 hover:bg-base-200/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{r.label}</span>
                        {r.exclusive && (
                          <span className="badge badge-xs badge-error badge-outline">
                            Exclusive
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-base-content/60 mt-0.5">
                        {r.permissions.length} permissions
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Before / After Diff Preview */}
            <div className="admin-surface-subtle p-3 space-y-2 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-base-content/55">
                Before &amp; After Role Diff
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1">
                  {(editingMember.adminRoles || []).length === 0 ? (
                    <span className="badge badge-xs badge-ghost">None</span>
                  ) : (
                    (editingMember.adminRoles || []).map((r: string) => (
                      <AdminRoleBadge key={r} role={r} compact />
                    ))
                  )}
                </div>
                <ArrowRight className="size-3.5 text-base-content/45 shrink-0" />
                <div className="flex flex-wrap gap-1">
                  {draftRoles.length === 0 ? (
                    <span className="badge badge-xs badge-error badge-outline">
                      Revoke All Roles
                    </span>
                  ) : (
                    draftRoles.map((r) => <AdminRoleBadge key={r} role={r} compact />)
                  )}
                </div>
              </div>
            </div>

            <AdminFormField label="Audit Reason">
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for role update (recorded in AdminAuditLog)..."
                className="input input-bordered input-sm w-full rounded-xl"
              />
            </AdminFormField>

            <div className="flex justify-end gap-2 pt-2 border-t border-base-300/60">
              <button
                type="button"
                disabled={savingRoles}
                onClick={() => setEditingMember(null)}
                className="btn btn-ghost btn-sm rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRoles}
                className="btn btn-primary btn-sm rounded-xl"
              >
                {savingRoles ? "Applying..." : "Confirm Role Update"}
              </button>
            </div>
          </form>
        )}
      </AdminModal>
    </div>
  );
};
