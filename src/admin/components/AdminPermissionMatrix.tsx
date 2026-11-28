import React, { useMemo, useState } from "react";
import { Check, Minus, Search, X } from "lucide-react";
import { AdminRoleBadge } from "./AdminRoleBadge";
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
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<RbacCategoryId | "All">("All");

  const togglePreviewRole = (role: string) => {
    if (role === "super_admin") {
      setPreviewRoles((prev) =>
        prev.includes("super_admin") ? [] : ["super_admin"],
      );
      return;
    }
    setPreviewRoles((prev) => {
      const clean = prev.filter((r) => r !== "super_admin");
      return clean.includes(role)
        ? clean.filter((r) => r !== role)
        : [...clean, role];
    });
  };

  const combinedPreview = useMemo(() => {
    const out = new Set<string>();
    for (const r of roles) {
      if (previewRoles.includes(r.role)) {
        for (const p of r.permissions) out.add(p);
      }
    }
    return out;
  }, [previewRoles, roles]);

  const previewGrouped = useMemo(
    () => groupEffectivePermissions(Array.from(combinedPreview)),
    [combinedPreview],
  );

  const allCategories = useMemo(
    () => groupEffectivePermissions(registeredPermissions),
    [registeredPermissions],
  );

  const matrixGroups = useMemo(
    () => groupEffectivePermissions(registeredPermissions, search, selectedCategory),
    [registeredPermissions, search, selectedCategory],
  );

  return (
    <div className="space-y-6">
      {/* Multi-Role Combination Preview */}
      <div className="admin-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-base-content">
              Multi-Role Policy Simulator
            </h3>
            <p className="text-xs text-base-content/60">
              Preview default combined permissions across role templates
              (authoritative resolution &amp; explicit denials run server-side).
            </p>
          </div>
          <span className="badge badge-sm badge-primary font-semibold tabular-nums">
            {combinedPreview.size} role-template permissions
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {roles.map((r) => {
            const active = previewRoles.includes(r.role);
            return (
              <button
                key={r.role}
                type="button"
                onClick={() => togglePreviewRole(r.role)}
                className={`btn btn-xs rounded-xl ${
                  active ? "btn-primary" : "btn-outline border-base-300"
                }`}
              >
                {r.label} {r.exclusive ? "(Exclusive)" : ""}
              </button>
            );
          })}
        </div>

        {previewGrouped.length === 0 ? (
          <p className="text-xs text-base-content/55">
            Selected role combination grants zero default permissions.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 pt-1">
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

      {/* Authoritative Role x Permission Matrix */}
      <div className="admin-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-base-300/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-base-content">
                Categorized Authorization Matrix
              </h3>
              <p className="text-xs text-base-content/55">
                Synced directly from <code>/api/v1/admin/rbac/matrix</code> (
                {registeredPermissions.length} registered permissions)
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="size-3.5 text-base-content/45 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter permissions or category..."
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
              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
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
                className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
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
        <div className="hidden lg:block overflow-x-auto max-h-130">
          <table className="table table-xs table-pin-rows w-full">
            <thead className="bg-base-200 text-[11px]">
              <tr>
                <th className="min-w-60">Permission / Description</th>
                <th className="whitespace-nowrap">Access &amp; Risk</th>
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
                  <td colSpan={roles.length + 2} className="py-8 text-center text-xs text-base-content/55">
                    No permissions match your search or category filter.
                  </td>
                </tr>
              ) : (
                matrixGroups.map((group) => (
                  <React.Fragment key={group.category}>
                    <tr className="bg-base-200/55">
                      <td
                        colSpan={roles.length + 2}
                        className="py-2 font-bold text-[11px] uppercase tracking-wider text-base-content/75"
                      >
                        {group.category} ({group.permissions.length})
                      </td>
                    </tr>
                    {group.permissions.map((permMeta) => {
                      const def = defMap.get(permMeta.id) || getPermissionMeta(permMeta.id);
                      return (
                        <tr key={permMeta.id} className="hover:bg-base-200/40">
                          <td>
                            <p className="text-xs font-semibold text-base-content">
                              {def.name}
                            </p>
                            <p className="font-mono text-[10px] text-base-content/60">
                              {permMeta.id}
                            </p>
                            <p className="text-[10px] text-base-content/55 truncate max-w-xs" title={def.description}>
                              {def.description}
                            </p>
                          </td>
                          <td className="whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <span
                                className={`badge badge-xs uppercase ${
                                  def.accessType === "write" ? "badge-warning" : "badge-ghost"
                                }`}
                              >
                                {def.accessType}
                              </span>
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
                            </div>
                          </td>
                          {roles.map((r) => {
                            const has = r.permissions.includes(permMeta.id);
                            return (
                              <td key={r.role} className="text-center">
                                {has ? (
                                  <Check className="size-3.5 text-success inline" />
                                ) : (
                                  <Minus className="size-3 text-base-content/25 inline" />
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
                            <p className="font-mono text-[10px] text-base-content/60">
                              {permMeta.id}
                            </p>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <span className="badge badge-xs badge-ghost uppercase">
                              {def.accessType}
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
      </div>
    </div>
  );
};
