import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  HelpCircle,
  ChevronDown,
  ChevronRight,
  Link2,
  Search,
  X,
  BarChart3,
  Cpu,
  Headphones,
  Scale,
  UserCheck,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import { useAdminStore } from "../stores/useAdminStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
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
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

const ROLE_ICONS: Record<string, React.ReactNode> = {
  super_admin: <ShieldAlert className="size-4 text-error" />,
  admin: <UserCog className="size-4 text-primary" />,
  user_admin: <UserCheck className="size-4 text-secondary" />,
  moderator: <Scale className="size-4 text-warning" />,
  support_admin: <Headphones className="size-4 text-info" />,
  ai_ops_admin: <Cpu className="size-4 text-accent" />,
  security_admin: <Lock className="size-4 text-primary" />,
  analytics_viewer: <BarChart3 className="size-4 text-base-content/75" />,
};

const STAFF_PAGE_SIZE = 10;

export const AdminRolesPage: React.FC = () => {
  const currentAdmin = useAdminStore((s) => s.adminUser);
  const checkAdminAuth = useAdminStore((s) => s.checkAdminAuth);
  const { hasPermission } = useAdminPermission();

  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [inspectedRole, setInspectedRole] = useState<RoleSpec | null>(null);
  const [inspectedMember, setInspectedMember] = useState<any | null>(null);
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);
  const [showRbacHelp, setShowRbacHelp] = useState(false);

  // Staff filters & pagination
  const [staffSearch, setStaffSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [mfaFilter, setMfaFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [staffPage, setStaffPage] = useState(1);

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
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load RBAC matrix."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  useEffect(() => {
    setStaffPage(1);
  }, [staffSearch, roleFilter, mfaFilter, statusFilter]);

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
        reason: reason.trim() || "Updated via Roles & Permissions console",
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

  const roles: RoleSpec[] = useMemo(() => data?.roles || [], [data]);
  const registeredPermissions: string[] = useMemo(
    () => data?.registeredPermissions || data?.allPermissions || [],
    [data],
  );
  const staff: any[] = useMemo(() => data?.staff || [], [data]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staff.filter((member) => {
      if (q) {
        const matchName = String(member.fullName || "").toLowerCase().includes(q);
        const matchEmail = String(member.email || "").toLowerCase().includes(q);
        if (!matchName && !matchEmail) return false;
      }
      if (roleFilter !== "all") {
        if (!(member.adminRoles || []).includes(roleFilter)) return false;
      }
      if (mfaFilter === "enrolled" && !member.twoFactorEnabled) return false;
      if (mfaFilter === "not_enrolled" && member.twoFactorEnabled) return false;
      if (statusFilter === "active" && member.status !== "active") return false;
      if (statusFilter === "suspended" && member.status === "active") return false;
      return true;
    });
  }, [staff, staffSearch, roleFilter, mfaFilter, statusFilter]);

  const totalStaffPages = Math.max(1, Math.ceil(filteredStaff.length / STAFF_PAGE_SIZE));
  const safeStaffPage = Math.min(staffPage, totalStaffPages);
  const paginatedStaff = useMemo(() => {
    const start = (safeStaffPage - 1) * STAFF_PAGE_SIZE;
    return filteredStaff.slice(start, start + STAFF_PAGE_SIZE);
  }, [filteredStaff, safeStaffPage]);

  if (loading && !data) return <AdminLoadingSkeleton cards={4} rows={6} />;
  if (error && !data) return <AdminErrorState message={error} onRetry={loadRoles} />;
  if (!data) return null;

  const stats = data.statistics || {};
  const registeredRolesCount = stats.registeredRoles ?? roles.length;
  const registeredPermsCount = stats.registeredPermissions ?? registeredPermissions.length;
  const activeAdminsCount =
    stats.activeAdministrators ?? staff.filter((s) => s.status === "active").length;
  const totalAdminsCount = stats.totalAdministrators ?? staff.length;
  const superAdminCount =
    stats.superAdminCount ??
    staff.filter((s) => s.status === "active" && s.isSuperAdmin).length;
  const assignedRoleLinksCount =
    stats.assignedRoleLinks ??
    staff.reduce(
      (sum, m) =>
        sum + (m.adminRoles || []).filter((r: string) => r !== "super_admin").length,
      0,
    );
  const privilegedStaffCount =
    stats.privilegedStaff ??
    staff.filter((s) => s.status === "active" && (s.effectivePermissions || []).length > 0).length;
  const roleAssignedCounts: Record<string, number> = stats.roleAssignedCounts || {};

  return (
    <div className="space-y-6">
      {/* 1. Professional Page Header */}
      <header className="flex flex-col gap-4 pb-5 border-b border-base-300/70 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            SECURITY &amp; ACCESS GOVERNANCE
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-base-content">
            Roles &amp; Permissions
          </h1>
          <p className="text-xs sm:text-sm text-base-content/65 max-w-2xl leading-relaxed">
            Manage administrative roles, effective permissions, access policies, and authorization
            governance from one centralized control panel.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-base-content/55">
            <span className="badge badge-sm badge-ghost tabular-nums">
              {registeredRolesCount} Roles
            </span>
            <span className="badge badge-sm badge-ghost tabular-nums">
              {registeredPermsCount} Registered Permissions
            </span>
            {lastSyncedAt && (
              <span className="text-[11px] text-base-content/50">
                Last synced: {formatDateTime(lastSyncedAt)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadRoles}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Refreshing..." : "Refresh Matrix"}
          </button>
          <Link to="/admin/admins" className="btn btn-primary btn-sm rounded-xl gap-1.5">
            <UserCog className="size-4" />
            Admin Governance
          </Link>
        </div>
      </header>

      {/* 2. Enterprise RBAC Statistics */}
      <section aria-label="RBAC Statistics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminStatCard
          title="Registered Roles"
          value={registeredRolesCount}
          subtitle={`${roles.filter((r) => r.exclusive).length} exclusive • ${roles.filter((r) => !r.exclusive).length} composable`}
          icon={<ShieldCheck className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Registered Permissions"
          value={registeredPermsCount}
          subtitle="Authoritative server registry"
          icon={<KeyRound className="size-5" />}
          accent="secondary"
        />
        <AdminStatCard
          title="Active Administrators"
          value={activeAdminsCount}
          subtitle={`${superAdminCount} Super Admin • ${privilegedStaffCount} privileged (${totalAdminsCount} total)`}
          icon={<Users className="size-5" />}
          accent="success"
        />
        <AdminStatCard
          title="Assigned Role Links"
          value={assignedRoleLinksCount}
          subtitle="Composable DB role links (excludes system Super Admin)"
          icon={<Link2 className="size-5" />}
          accent="info"
        />
      </section>

      {/* 3. Compact Expandable 5-Step RBAC Flow Explanation Panel */}
      <section aria-label="How Zero-Trust RBAC Works" className="admin-surface overflow-hidden">
        <button
          type="button"
          onClick={() => setShowRbacHelp((v) => !v)}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-base-200/35 transition-colors cursor-pointer"
          aria-expanded={showRbacHelp}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <HelpCircle className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-base-content">
                How Zero-Trust RBAC Works
              </p>
              <p className="text-[11px] text-base-content/55 truncate">
                5-step server-side authorization flow, Super Admin exclusivity, and Explicit DENY precedence
              </p>
            </div>
          </div>
          <ChevronDown
            className={`size-4 text-base-content/60 shrink-0 transition-transform ${showRbacHelp ? "rotate-180" : ""}`}
          />
        </button>

        {showRbacHelp && (
          <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-base-300/60 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
              {[
                {
                  step: "01",
                  title: "Administrator Identity",
                  desc: "Account status & MFA session verified directly from MongoDB.",
                },
                {
                  step: "02",
                  title: "Assigned Roles",
                  desc: "Compatible roles combine grants; Super Admin is exclusive; Admin starts at 0.",
                },
                {
                  step: "03",
                  title: "Permission Resolution",
                  desc: "All matching role-template grants and user grants are collected.",
                },
                {
                  step: "04",
                  title: "Explicit DENY",
                  desc: "Any explicit user-level DENY always overrides ordinary role grants.",
                },
                {
                  step: "05",
                  title: "Final Decision",
                  desc: "No matching grant defaults to DENIED. Enforced on REST & Socket.IO.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="admin-surface-subtle p-3 space-y-1 flex flex-col justify-between"
                >
                  <div>
                    <span className="font-mono text-[10px] font-bold text-primary">
                      {item.step}
                    </span>
                    <p className="text-xs font-bold text-base-content mt-0.5">
                      {item.title}
                    </p>
                  </div>
                  <p className="text-[11px] text-base-content/65 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 4. Role Overview Cards */}
      <section aria-label="Registered Role Policies" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight text-base-content">
              Role Definitions &amp; Policy Scope
            </h2>
            <p className="text-xs text-base-content/60">
              Inspect any role to review its categorized permissions, not-granted permissions,
              assignment restrictions, and assigned staff.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {roles.map((r) => {
            const assignedCount =
              roleAssignedCounts[r.role] ??
              staff.filter((m) => (m.adminRoles || []).includes(r.role)).length;

            const isSuperAdmin = r.role === "super_admin";
            const isBaseAdmin = r.role === "admin";
            const cardDescription = isSuperAdmin
              ? "Highest administrative authority. Cannot be combined with other roles."
              : isBaseAdmin
                ? "This role does not automatically grant access to any administrative resource. Explicit authorized permissions are required."
                : r.description;
            const scopeSummary = isSuperAdmin
              ? "Exclusive system role"
              : isBaseAdmin
                ? "Zero default permissions"
                : `${r.permissions.length} registered template grants`;

            return (
              <div
                key={r.role}
                className="admin-surface p-4 flex flex-col justify-between gap-3.5 h-full hover:border-primary/45 transition-all"
              >
                {/* Top Section */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-base-200/80 border border-base-300/70">
                        {ROLE_ICONS[r.role] || <ShieldCheck className="size-4 text-base-content/70" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-base-content truncate">
                          {r.label}
                        </p>
                        <code className="font-mono text-[11px] text-base-content/55 block truncate">
                          {r.role}
                        </code>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        r.exclusive
                          ? "bg-error/10 text-error border-error/25"
                          : "bg-base-200/75 text-base-content/70 border-base-300"
                      }`}
                    >
                      {r.exclusive ? "Exclusive" : "Composable"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-success/10 text-success border-success/25">
                      Active
                    </span>
                  </div>

                  {/* Middle Section */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-base-content/85">
                      {scopeSummary}
                    </p>
                    <p className="text-xs text-base-content/65 leading-relaxed line-clamp-3">
                      {cardDescription}
                    </p>
                  </div>
                </div>

                {/* Bottom Section */}
                <div className="pt-3 border-t border-base-300/60 flex items-center justify-between gap-2 text-xs">
                  <div className="tabular-nums text-[11px] text-base-content/65">
                    <strong className="text-base-content">{r.permissions.length}</strong> perms •{" "}
                    <strong className="text-base-content">{assignedCount}</strong> admins
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedRole(r)}
                    className="btn btn-ghost btn-xs text-primary hover:bg-primary/10 rounded-lg gap-1"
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

      {/* 6 & 7. 3-Zone Policy Simulator + Categorized Authorization Matrix */}
      <AdminPermissionMatrix
        roles={roles}
        registeredPermissions={registeredPermissions}
        permissionDefinitions={data.permissionDefinitions || []}
      />

      {/* 8. Privileged Staff Authorization Table */}
      <section aria-label="Privileged Staff Authorization" className="admin-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-base-300/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold tracking-tight text-base-content">
                Privileged Staff Authorization ({filteredStaff.length}
                {filteredStaff.length !== staff.length ? ` of ${staff.length}` : ""})
              </h3>
              <p className="text-xs text-base-content/60">
                Server-computed effective permissions, 2FA compliance, and per-permission source
                explanations.
              </p>
            </div>
            {!canAssignRoles && (
              <span className="badge badge-xs badge-ghost">
                Read-only view (requires <code>admins.roles.assign</code> to edit)
              </span>
            )}
          </div>

          {/* Search & Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="size-3.5 text-base-content/45 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Search admin name or email..."
                aria-label="Search privileged staff"
                className="input input-sm input-bordered w-full pl-8 pr-8 rounded-xl text-xs"
              />
              {staffSearch && (
                <button
                  type="button"
                  onClick={() => setStaffSearch("")}
                  className="btn btn-ghost btn-xs btn-circle absolute right-1.5 top-1/2 -translate-y-1/2"
                  aria-label="Clear staff search"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="select select-sm select-bordered rounded-xl text-xs"
            >
              <option value="all">All roles</option>
              {roles.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>

            <select
              value={mfaFilter}
              onChange={(e) => setMfaFilter(e.target.value)}
              aria-label="Filter by 2FA enrollment"
              className="select select-sm select-bordered rounded-xl text-xs"
            >
              <option value="all">All 2FA states</option>
              <option value="enrolled">MFA enrolled</option>
              <option value="not_enrolled">MFA not enrolled</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by account status"
              className="select select-sm select-bordered rounded-xl text-xs"
            >
              <option value="all">All account statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended / Inactive</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table table-sm w-full">
            <thead className="bg-base-200/55 text-[11px] uppercase tracking-wider text-base-content/65">
              <tr>
                <th className="py-3">Administrator</th>
                <th className="py-3">Assigned Roles</th>
                <th className="py-3">Effective Permissions</th>
                <th className="py-3">2FA Status</th>
                <th className="py-3">Account Status</th>
                <th className="py-3">Last Active</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-base-300/55">
              {paginatedStaff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-base-content/60">
                    {staff.length === 0
                      ? "The server returned zero administrator records."
                      : "No administrator accounts match your current search or filters."}
                  </td>
                </tr>
              ) : (
                paginatedStaff.map((member: any) => {
                  const effPerms: string[] = member.effectivePermissions || [];
                  const effCount = effPerms.length;
                  const grantCount = (member.adminPermissions || []).length;
                  const denialCount = (member.adminPermissionDenials || []).length;
                  const isExpanded = expandedStaffId === member.id;
                  const explanations: Record<string, any> =
                    member.permissionExplanations || {};
                  const deniedList = Object.values(explanations).filter(
                    (e: any) => e?.sourceType === "explicit_deny",
                  );

                  return (
                    <React.Fragment key={member.id}>
                      <tr className="hover:bg-base-200/35 transition-colors">
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStaffId(isExpanded ? null : member.id)
                              }
                              className="btn btn-ghost btn-xs btn-circle shrink-0"
                              aria-label={`Toggle details for ${member.fullName}`}
                              title="Expand authorization & permission source details"
                            >
                              {isExpanded ? (
                                <ChevronDown className="size-3.5" />
                              ) : (
                                <ChevronRight className="size-3.5" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <p className="font-semibold text-xs truncate">
                                {member.fullName}
                              </p>
                              <p className="text-[11px] text-base-content/55 truncate">
                                {member.email}
                              </p>
                            </div>
                          </div>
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
                            <div className="flex items-center gap-1.5 text-[11px] mt-0.5">
                              {grantCount > 0 && (
                                <span className="text-success font-medium">
                                  +{grantCount} grant{grantCount === 1 ? "" : "s"}
                                </span>
                              )}
                              {denialCount > 0 && (
                                <span className="text-error font-medium">
                                  -{denialCount} deny
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                member.twoFactorEnabled
                                  ? "bg-success/12 text-success border-success/25"
                                  : "bg-warning/12 text-warning border-warning/30"
                              }`}
                            >
                              {member.twoFactorEnabled ? "Enrolled" : "Not Enrolled"}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                member.mfaVerified
                                  ? "bg-success/12 text-success border-success/25"
                                  : "bg-base-200 text-base-content/65 border-base-300"
                              }`}
                            >
                              {member.mfaVerified ? "Verified" : "Unverified"}
                            </span>
                          </div>
                        </td>
                        <td className="py-3">
                          <AdminStatusBadge status={member.status} />
                        </td>
                        <td className="py-3 text-[11px] text-base-content/65 whitespace-nowrap">
                          {member.lastActive ? formatDateTime(member.lastActive) : "Never"}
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

                      {isExpanded && (
                        <tr className="bg-base-200/25">
                          <td colSpan={7} className="p-4">
                            <div className="space-y-3 text-xs">
                              <div className="flex flex-wrap gap-4 text-[11px] text-base-content/70">
                                <span>
                                  Active sessions:{" "}
                                  <strong className="text-base-content">
                                    {member.activeSessionsCount ?? 0}
                                  </strong>
                                </span>
                                <span>
                                  MFA Enrollment:{" "}
                                  <strong className="text-base-content">
                                    {member.twoFactorEnabled ? "Enrolled" : "Not Enrolled"}
                                  </strong>
                                </span>
                                <span>
                                  MFA Session:{" "}
                                  <strong className="text-base-content">
                                    {member.mfaVerified ? "Verified" : "Not Verified"}
                                  </strong>
                                </span>
                                <span>
                                  Last auth update:{" "}
                                  <strong className="text-base-content">
                                    {member.lastAuthorizationUpdate
                                      ? formatDateTime(member.lastAuthorizationUpdate)
                                      : "—"}
                                  </strong>
                                </span>
                              </div>

                              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                <div className="admin-surface-subtle p-3 space-y-1.5">
                                  <p className="font-bold text-[11px] uppercase tracking-wider text-success">
                                    Granted Permissions &amp; Source ({effCount})
                                  </p>
                                  {effCount === 0 ? (
                                    <p className="text-[11px] text-base-content/55">
                                      No effective permissions granted.
                                    </p>
                                  ) : (
                                    <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                                      {effPerms.map((permId) => {
                                        const exp = explanations[permId];
                                        return (
                                          <div
                                            key={permId}
                                            className="flex items-center justify-between gap-2 text-[11px] py-0.5 border-b border-base-300/40 last:border-0"
                                          >
                                            <code className="font-mono text-base-content">
                                              {permId}
                                            </code>
                                            <span className="text-base-content/65 truncate">
                                              {exp?.source || "Granted"}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>

                                <div className="admin-surface-subtle p-3 space-y-1.5">
                                  <p className="font-bold text-[11px] uppercase tracking-wider text-error">
                                    Explicitly Denied Permissions ({deniedList.length})
                                  </p>
                                  {deniedList.length === 0 ? (
                                    <p className="text-[11px] text-base-content/55">
                                      No explicit user-level DENY overrides applied.
                                    </p>
                                  ) : (
                                    <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                                      {deniedList.map((exp: any) => (
                                        <div
                                          key={exp.permission}
                                          className="flex items-center justify-between gap-2 text-[11px] py-0.5 border-b border-base-300/40 last:border-0"
                                        >
                                          <code className="font-mono text-error">
                                            {exp.permission}
                                          </code>
                                          <span className="text-base-content/65">
                                            {exp.source}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalStaffPages > 1 && (
          <div className="px-4 sm:px-5 py-3 border-t border-base-300/70 flex items-center justify-between gap-2 text-xs">
            <span className="text-base-content/60 tabular-nums">
              Page {safeStaffPage} of {totalStaffPages} ({filteredStaff.length} accounts)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeStaffPage <= 1}
                onClick={() => setStaffPage((p) => Math.max(1, p - 1))}
                className="btn btn-xs btn-outline border-base-300 rounded-lg"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safeStaffPage >= totalStaffPages}
                onClick={() => setStaffPage((p) => Math.min(totalStaffPages, p + 1))}
                className="btn btn-xs btn-outline border-base-300 rounded-lg"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 5. Role Policy Details Drawer */}
      <AdminRoleDetailsDrawer
        roleSpec={inspectedRole}
        staff={staff}
        registeredPermissions={registeredPermissions}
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
