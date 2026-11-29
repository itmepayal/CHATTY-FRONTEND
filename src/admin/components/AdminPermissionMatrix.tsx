import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Info,
  Loader2,
  Minus,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { AdminRoleBadge } from "./AdminRoleBadge";
import { adminApi } from "../services/adminApi";
import {
  getPermissionMeta,
  groupEffectivePermissions,
  type RbacCategoryId,
} from "../utils/rbacCatalog";

interface RoleSpec {
  role: string;
  label: string;
  exclusive: boolean;
  description: string;
  permissions: string[];
}

interface PermissionDefSpec {
  id: string;
  name: string;
  description: string;
  module: string;
  category: string;
  risk: string;
  accessType: string;
  operationType?: string;
  allowedRoles: string[];
}

interface AdminPermissionMatrixProps {
  roles: RoleSpec[];
  registeredPermissions: string[];
  permissionDefinitions?: PermissionDefSpec[];
}

export const AdminPermissionMatrix: React.FC<AdminPermissionMatrixProps> = ({
  roles,
  registeredPermissions,
  permissionDefinitions = [],
}) => {
  const defMap = useMemo(() => {
    const m = new Map<string, PermissionDefSpec>();
    for (const d of permissionDefinitions) m.set(d.id, d);
    return m;
  }, [permissionDefinitions]);

  const [previewRoles, setPreviewRoles] = useState<string[]>(["user_admin"]);
  const [permFilterQuery, setPermFilterQuery] = useState<string>("");
  const [selectedPermission, setSelectedPermission] = useState<string>("users.read");
  const [simulateDeny, setSimulateDeny] = useState<boolean>(false);
  const [showSimBreakdown, setShowSimBreakdown] = useState<boolean>(false);

  const [simResult, setSimResult] = useState<Record<string, any> | null>(null);
  const [simLoading, setSimLoading] = useState<boolean>(false);
  const [simError, setSimError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<RbacCategoryId | "All">("All");

  const togglePreviewRole = (role: string) => {
    setPreviewRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  };

  const runSimulation = useCallback(async () => {
    setSimLoading(true);
    setSimError(null);
    try {
      const res = await adminApi.simulateRbacPolicy({
        roles: previewRoles,
        permission: selectedPermission || null,
        explicitDenies:
          simulateDeny && selectedPermission ? [selectedPermission] : [],
      });
      setSimResult(res);
    } catch (err: any) {
      setSimError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to run server-side RBAC policy simulation.",
      );
    } finally {
      setSimLoading(false);
    }
  }, [previewRoles, selectedPermission, simulateDeny]);

  useEffect(() => {
    runSimulation();
  }, [runSimulation]);

  const filteredSimPermissions = useMemo(() => {
    const q = permFilterQuery.trim().toLowerCase();
    if (!q) return registeredPermissions;
    return registeredPermissions.filter((permId) => {
      const def = defMap.get(permId) || getPermissionMeta(permId);
      return (
        permId.toLowerCase().includes(q) ||
        def.name.toLowerCase().includes(q) ||
        def.category.toLowerCase().includes(q)
      );
    });
  }, [registeredPermissions, permFilterQuery, defMap]);

  const selectedPermMeta = useMemo(() => {
    if (!selectedPermission) return null;
    return defMap.get(selectedPermission) || getPermissionMeta(selectedPermission);
  }, [selectedPermission, defMap]);

  const simulatedEffectivePerms: string[] = useMemo(
    () => (Array.isArray(simResult?.effectivePermissions) ? simResult.effectivePermissions : []),
    [simResult],
  );

  const previewGrouped = useMemo(
    () => groupEffectivePermissions(simulatedEffectivePerms),
    [simulatedEffectivePerms],
  );

  const allCategories = useMemo(
    () => groupEffectivePermissions(registeredPermissions),
    [registeredPermissions],
  );

  const matrixGroups = useMemo(
    () => groupEffectivePermissions(registeredPermissions, search, selectedCategory),
    [registeredPermissions, search, selectedCategory],
  );

  const permResult = simResult?.selectedPermissionResult || null;
  const simStatus = permResult?.status || simResult?.status || "DENIED";
  const hasSuperAdminConflict =
    previewRoles.includes("super_admin") && previewRoles.length > 1;

  return (
    <div className="space-y-6">
      {/* Structured 3-Zone Multi-Role Policy Simulator (Server-Authoritative, Read-Only) */}
      <section
        aria-label="Multi-Role Policy Simulator"
        className="admin-surface p-5 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-base-300/70">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-base-content">
                Multi-Role Policy Simulator
              </h3>
              <span className="badge badge-xs badge-info badge-outline font-medium">
                Simulation only — no changes have been applied.
              </span>
            </div>
            <p className="text-xs text-base-content/60">
              Test role combinations, Super Admin exclusivity, and explicit DENY overrides against
              the authoritative backend authorization engine.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="badge badge-sm badge-ghost tabular-nums">
              {previewRoles.length} role{previewRoles.length === 1 ? "" : "s"} selected
            </span>
            <span className="badge badge-sm badge-primary font-semibold tabular-nums">
              {simulatedEffectivePerms.length} effective perms
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* ZONE A: ROLE SELECTION */}
          <div className="lg:col-span-4 admin-surface-subtle p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-base-content/70">
                A. Role Selection
              </p>
              {previewRoles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPreviewRoles([])}
                  className="text-[11px] font-medium text-base-content/55 hover:text-primary cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
              {roles.map((r) => {
                const active = previewRoles.includes(r.role);
                return (
                  <button
                    key={r.role}
                    type="button"
                    onClick={() => togglePreviewRole(r.role)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                      active
                        ? "border-primary bg-primary/10 text-base-content ring-1 ring-primary/30"
                        : "border-base-300/80 bg-base-100 text-base-content/75 hover:border-base-content/30"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{r.label}</p>
                      <p className="font-mono text-[10px] text-base-content/55 truncate">
                        {r.role} • {r.permissions.length} perms
                      </p>
                    </div>
                    {r.exclusive && (
                      <span className="badge badge-xs badge-error badge-outline shrink-0">
                        Exclusive
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-base-content/60 leading-relaxed">
              {hasSuperAdminConflict ? (
                <span className="text-warning font-medium">
                  Super Admin is exclusive and cannot be combined with other roles.
                </span>
              ) : (
                "Super Admin is an exclusive role; combining it with others triggers an INVALID policy conflict."
              )}
            </p>
          </div>

          {/* ZONE B: PERMISSION TESTING */}
          <div className="lg:col-span-4 admin-surface-subtle p-4 space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-base-content/70">
                B. Permission Testing
              </p>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-base-content/65 block">
                  Search permission
                </label>
                <div className="relative">
                  <Search className="size-3.5 text-base-content/45 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={permFilterQuery}
                    onChange={(e) => setPermFilterQuery(e.target.value)}
                    placeholder="Filter by key, name, or category..."
                    className="input input-xs input-bordered w-full pl-8 pr-7 rounded-lg"
                  />
                  {permFilterQuery && (
                    <button
                      type="button"
                      onClick={() => setPermFilterQuery("")}
                      className="btn btn-ghost btn-xs btn-circle absolute right-1 top-1/2 -translate-y-1/2"
                      aria-label="Clear permission filter"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-base-content/65 block">
                  Target permission ({filteredSimPermissions.length})
                </label>
                <select
                  value={selectedPermission}
                  onChange={(e) => setSelectedPermission(e.target.value)}
                  aria-label="Select permission to simulate"
                  className="select select-sm select-bordered w-full rounded-xl text-xs"
                >
                  <option value="">All permissions overview</option>
                  {filteredSimPermissions.map((permId) => {
                    const def = defMap.get(permId) || getPermissionMeta(permId);
                    return (
                      <option key={permId} value={permId}>
                        {def.name} ({permId})
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedPermMeta && (
                <div className="rounded-xl border border-base-300/75 bg-base-100 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-base-content">
                      {selectedPermMeta.name}
                    </span>
                    <span className="badge badge-xs badge-ghost">
                      {selectedPermMeta.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-base-content/60">
                    {selectedPermMeta.description}
                  </p>
                </div>
              )}

              <label className="flex items-center gap-2.5 rounded-xl border border-base-300/80 bg-base-100 px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="checkbox checkbox-xs checkbox-error"
                  checked={simulateDeny}
                  disabled={!selectedPermission}
                  onChange={(e) => setSimulateDeny(e.target.checked)}
                />
                <span className="text-xs text-base-content/80">
                  Apply explicit user-level <strong>DENY</strong> override
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={runSimulation}
              disabled={simLoading}
              className="btn btn-primary btn-sm w-full rounded-xl gap-1.5"
            >
              {simLoading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Play className="size-3.5" />
              )}
              Simulate Policy
            </button>
          </div>

          {/* ZONE C: AUTHORIZATION RESULT */}
          <div className="lg:col-span-4 admin-surface-subtle p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-base-content/70">
                C. Authorization Result
              </p>

              {simLoading ? (
                <div className="rounded-xl border border-base-300 bg-base-100 p-4 flex items-center gap-2 text-xs text-base-content/70">
                  <Loader2 className="size-4 animate-spin text-primary" />
                  <span>Evaluating policy on server...</span>
                </div>
              ) : simError ? (
                <div className="rounded-xl border border-error/40 bg-error/10 p-4 space-y-2 text-xs text-error">
                  <p className="font-semibold">{simError}</p>
                  <button
                    type="button"
                    onClick={runSimulation}
                    className="btn btn-xs btn-error btn-outline rounded-lg gap-1"
                  >
                    <RefreshCw className="size-3" />
                    Retry
                  </button>
                </div>
              ) : simResult ? (
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    simStatus === "ALLOWED"
                      ? "border-success/35 bg-success/10"
                      : simStatus === "INVALID"
                        ? "border-warning/40 bg-warning/10"
                        : "border-error/35 bg-error/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {simStatus === "ALLOWED" ? (
                        <ShieldCheck className="size-5 text-success shrink-0" />
                      ) : simStatus === "INVALID" ? (
                        <AlertTriangle className="size-5 text-warning shrink-0" />
                      ) : (
                        <ShieldAlert className="size-5 text-error shrink-0" />
                      )}
                      <span
                        className={`badge badge-sm font-bold ${
                          simStatus === "ALLOWED"
                            ? "badge-success"
                            : simStatus === "INVALID"
                              ? "badge-warning"
                              : "badge-error"
                        }`}
                      >
                        {simStatus}
                      </span>
                    </div>
                    {selectedPermission && (
                      <code className="font-mono text-[11px] font-semibold bg-base-100/80 px-2 py-0.5 rounded border border-base-300/60">
                        {selectedPermission}
                      </code>
                    )}
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <p className="font-semibold text-base-content">
                      {permResult?.reason || simResult.reason}
                    </p>
                    {permResult?.sourceType && (
                      <p className="text-[11px] text-base-content/70">
                        Source:{" "}
                        <span className="font-medium text-base-content">
                          {permResult.sourceType.replace(/_/g, " ")}
                        </span>
                      </p>
                    )}
                    {Array.isArray(permResult?.grantingRoles) &&
                      permResult.grantingRoles.length > 0 && (
                        <p className="text-[11px] text-base-content/70">
                          Granting role(s):{" "}
                          <code className="font-mono text-base-content">
                            {permResult.grantingRoles.join(", ")}
                          </code>
                        </p>
                      )}
                    {permResult?.deniedByOverride && (
                      <p className="text-[11px] text-error font-medium">
                        Explicit DENY override blocked this grant.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="pt-2 border-t border-base-300/60 flex items-center justify-between gap-2">
              <span className="text-[11px] text-base-content/55">
                Simulation only — no changes have been applied.
              </span>
              {simResult?.valid && (
                <button
                  type="button"
                  onClick={() => setShowSimBreakdown((v) => !v)}
                  className="btn btn-ghost btn-xs text-primary gap-1 shrink-0"
                >
                  <span>{showSimBreakdown ? "Hide" : "View"} ({simulatedEffectivePerms.length})</span>
                  <ChevronDown
                    className={`size-3.5 transition-transform ${showSimBreakdown ? "rotate-180" : ""}`}
                  />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Optional Collapsible Effective Permissions Breakdown */}
        {showSimBreakdown && simResult?.valid && (
          <div className="pt-2 border-t border-base-300/60">
            {previewGrouped.length === 0 ? (
              <p className="text-xs text-base-content/55">
                Selected role combination grants zero default permissions.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {previewGrouped.map((group) => (
                  <div
                    key={group.category}
                    className="admin-surface-subtle p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{group.category}</span>
                      <span className="text-[11px] text-base-content/60 tabular-nums">
                        {group.permissions.length}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {group.permissions.map((perm) => (
                        <span
                          key={perm.id}
                          title={perm.description}
                          className="px-2 py-0.5 rounded-md bg-base-100 border border-base-300/80 text-[11px] font-medium"
                        >
                          {perm.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Authoritative Role x Permission Matrix */}
      <section aria-label="Categorized Authorization Matrix" className="admin-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-base-300/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-base font-bold tracking-tight text-base-content">
                Categorized Authorization Matrix
              </h3>
              <p className="text-xs text-base-content/60 inline-flex items-center gap-1.5">
                <Info className="size-3.5 text-info shrink-0" />
                <span>
                  Role-template permissions. Actual administrator access also depends on user
                  overrides and account authorization state.
                </span>
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="size-3.5 text-base-content/45 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search permission or description..."
                aria-label="Filter permission matrix"
                className="input input-xs sm:input-sm input-bordered w-full pl-8 pr-8 rounded-xl text-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="btn btn-ghost btn-xs btn-circle absolute right-1.5 top-1/2 -translate-y-1/2"
                  aria-label="Clear matrix search"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory("All")}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                selectedCategory === "All"
                  ? "bg-primary text-primary-content"
                  : "bg-base-200/70 text-base-content/70 hover:bg-base-200"
              }`}
            >
              All ({registeredPermissions.length})
            </button>
            {allCategories.map((cat) => (
              <button
                key={cat.category}
                type="button"
                onClick={() => setSelectedCategory(cat.category)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  selectedCategory === cat.category
                    ? "bg-primary text-primary-content"
                    : "bg-base-200/70 text-base-content/70 hover:bg-base-200"
                }`}
              >
                {cat.category} ({cat.permissions.length})
              </button>
            ))}
          </div>
        </div>

        {/* Desktop Matrix View */}
        <div className="hidden lg:block overflow-x-auto max-h-136">
          <table className="table table-xs table-pin-rows w-full">
            <thead className="bg-base-200 text-[11px] font-semibold text-base-content/75 z-20">
              <tr>
                <th className="min-w-64 sticky left-0 bg-base-200 z-30">Permission</th>
                <th className="whitespace-nowrap">Access Type</th>
                <th className="whitespace-nowrap">Risk Level</th>
                {roles.map((r) => (
                  <th key={r.role} className="text-center whitespace-nowrap">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrixGroups.length === 0 ? (
                <tr>
                  <td colSpan={roles.length + 3} className="py-8 text-center text-xs text-base-content/55">
                    No permissions match your search or category filter.
                  </td>
                </tr>
              ) : (
                matrixGroups.map((group) => (
                  <React.Fragment key={group.category}>
                    <tr className="bg-base-200/50">
                      <td
                        colSpan={roles.length + 3}
                        className="py-2 font-bold text-[11px] uppercase tracking-wider text-base-content/75"
                      >
                        {group.category} ({group.permissions.length})
                      </td>
                    </tr>
                    {group.permissions.map((permMeta) => {
                      const def = defMap.get(permMeta.id) || getPermissionMeta(permMeta.id);
                      const opType = (
                        (def as PermissionDefSpec).operationType ||
                        (permMeta.id.endsWith(".delete") ? "delete" : def.accessType)
                      ).toLowerCase();
                      return (
                        <tr key={permMeta.id} className="hover:bg-base-200/35">
                          <td className="sticky left-0 bg-base-100 z-10 py-2.5">
                            <p className="text-xs font-semibold text-base-content">
                              {def.name}
                            </p>
                            <p className="font-mono text-[11px] text-base-content/55">
                              {permMeta.id}
                            </p>
                            <p className="text-[11px] text-base-content/55 truncate max-w-xs" title={def.description}>
                              {def.description}
                            </p>
                          </td>
                          <td className="whitespace-nowrap">
                            <span
                              className={`badge badge-xs uppercase ${
                                opType === "delete"
                                  ? "badge-error badge-outline"
                                  : opType === "write"
                                    ? "badge-warning badge-outline"
                                    : "badge-ghost"
                              }`}
                            >
                              {opType}
                            </span>
                          </td>
                          <td className="whitespace-nowrap">
                            <span
                              className={`badge badge-xs capitalize ${
                                def.risk === "critical"
                                  ? "badge-error"
                                  : def.risk === "high"
                                    ? "badge-warning"
                                    : "badge-ghost"
                              }`}
                            >
                              {def.risk}
                            </span>
                          </td>
                          {roles.map((r) => {
                            const has = r.permissions.includes(permMeta.id);
                            return (
                              <td
                                key={r.role}
                                className="text-center"
                                title={has ? `${r.label}: Granted` : `${r.label}: Not granted`}
                              >
                                {has ? (
                                  <Check className="size-3.5 text-success inline" aria-label="Granted" />
                                ) : (
                                  <Minus className="size-3 text-base-content/25 inline" aria-label="Not granted" />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Tablet & Mobile Categorized Permission Cards */}
        <div className="lg:hidden p-3 space-y-4">
          {matrixGroups.length === 0 ? (
            <p className="py-6 text-center text-xs text-base-content/55">
              No permissions match your search or category filter.
            </p>
          ) : (
            matrixGroups.map((group) => (
              <div key={group.category} className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-base-content/60 px-1">
                  {group.category} ({group.permissions.length})
                </p>
                <div className="space-y-2">
                  {group.permissions.map((permMeta) => {
                    const def = defMap.get(permMeta.id) || getPermissionMeta(permMeta.id);
                    const opType = (
                      (def as PermissionDefSpec).operationType ||
                      (permMeta.id.endsWith(".delete") ? "delete" : def.accessType)
                    ).toLowerCase();
                    const allowedRoles = roles.filter((r) =>
                      r.permissions.includes(permMeta.id),
                    );
                    return (
                      <div
                        key={permMeta.id}
                        className="admin-surface-subtle p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold">{def.name}</p>
                            <p className="font-mono text-[11px] text-base-content/60">
                              {permMeta.id}
                            </p>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <span className="badge badge-xs badge-ghost uppercase">
                              {opType}
                            </span>
                            <span className="badge badge-xs badge-ghost capitalize">
                              {def.risk}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-base-content/65">
                          {def.description}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {allowedRoles.map((ar) => (
                            <AdminRoleBadge key={ar.role} role={ar.role} compact />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
