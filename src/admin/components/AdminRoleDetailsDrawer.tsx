import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  Search,
  X,
  Info,
  ShieldAlert,
  Users,
  ArrowUpRight,
} from "lucide-react";
import { AdminDetailsDrawer } from "./AdminDetailsDrawer";
import { AdminRoleBadge } from "./AdminRoleBadge";
import { AdminStatusBadge } from "./AdminStatusBadge";
import {
  CATEGORY_ICONS,
  HighlightMatch,
} from "./AdminPermissionExplorerDrawer";
import { groupEffectivePermissions } from "../utils/rbacCatalog";

export interface RoleSpec {
  role: string;
  label: string;
  exclusive: boolean;
  description: string;
  permissions: string[];
}

interface AdminRoleDetailsDrawerProps {
  roleSpec: RoleSpec | null;
  staff: Array<Record<string, any>>;
  registeredPermissions?: string[];
  onClose: () => void;
}

export const AdminRoleDetailsDrawer: React.FC<AdminRoleDetailsDrawerProps> = ({
  roleSpec,
  staff,
  registeredPermissions = [],
  onClose,
}) => {
  const [search, setSearch] = useState("");
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});
  const [showNotGranted, setShowNotGranted] = useState(false);

  const notGrantedPermissions = useMemo(() => {
    if (!roleSpec || registeredPermissions.length === 0) return [];
    const granted = new Set(roleSpec.permissions || []);
    return registeredPermissions.filter((p) => !granted.has(p));
  }, [roleSpec, registeredPermissions]);

  const assignedStaff = useMemo(() => {
    if (!roleSpec) return [];
    return staff.filter((m) => (m.adminRoles || []).includes(roleSpec.role));
  }, [roleSpec, staff]);

  const grouped = useMemo(() => {
    if (!roleSpec) return [];
    return groupEffectivePermissions(roleSpec.permissions || [], search);
  }, [roleSpec, search]);

  return (
    <AdminDetailsDrawer
      open={Boolean(roleSpec)}
      onClose={() => {
        setSearch("");
        onClose();
      }}
      maxWidthClass="max-w-2xl"
      title={roleSpec ? `Role Policy: ${roleSpec.label}` : "Role Details"}
      subtitle={roleSpec ? `${roleSpec.role} • ${roleSpec.permissions.length} template permissions` : undefined}
    >
      {roleSpec && (
        <div className="space-y-4">
          {/* Role Metadata Summary */}
          <div className="admin-surface-subtle p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AdminRoleBadge role={roleSpec.role} />
                <code className="px-2 py-0.5 rounded bg-base-100 border border-base-300 font-mono text-[11px]">
                  {roleSpec.role}
                </code>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  roleSpec.exclusive
                    ? "bg-error/10 text-error border-error/25"
                    : "bg-info/10 text-info border-info/25"
                }`}
              >
                {roleSpec.exclusive ? "Exclusive Role" : "Multi-Role Composable"}
              </span>
            </div>
            <p className="text-xs text-base-content/75 leading-relaxed">
              {roleSpec.description}
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-xs tabular-nums text-base-content/65">
              <span>
                Template permissions: <strong className="text-base-content">{roleSpec.permissions.length}</strong>
              </span>
              <span>
                Assigned accounts: <strong className="text-base-content">{assignedStaff.length}</strong>
              </span>
            </div>
          </div>

          {roleSpec.exclusive && (
            <div className="rounded-xl border border-error/30 bg-error/8 px-3.5 py-2.5 flex items-start gap-2 text-xs text-error">
              <ShieldAlert className="size-4 shrink-0 mt-0.5" />
              <p>
                <strong>Exclusive Authority:</strong>{" "}
                <code>super_admin</code> cannot be combined with secondary roles,
                cannot be altered by non-Super Admins, and the last active Super Admin
                cannot be deactivated or demoted.
              </p>
            </div>
          )}

          <div className="rounded-xl border border-base-300/80 bg-base-200/40 px-3.5 py-2.5 flex items-start gap-2 text-xs text-base-content/70">
            <Info className="size-4 text-info shrink-0 mt-0.5" />
            <p>
              This list shows the default permissions defined for{" "}
              <code className="font-mono">{roleSpec.role}</code>. An individual
              administrator&apos;s final effective permissions combine all assigned roles,
              explicit grants, and explicit permission denials server-side.
            </p>
          </div>

          {/* Role Permissions Categorized */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-base-content/65">
                Role Permissions by Category ({roleSpec.permissions.length})
              </h3>
              <div className="relative w-56">
                <Search className="size-3.5 text-base-content/45 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter role permissions..."
                  className="input input-xs input-bordered w-full pl-8 pr-7 rounded-lg"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="btn btn-ghost btn-xs btn-circle absolute right-1 top-1/2 -translate-y-1/2"
                    aria-label="Clear role permission search"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            </div>

            {roleSpec.permissions.length === 0 ? (
              <div className="admin-surface-subtle p-4 text-xs text-base-content/65">
                This base role grants zero default permissions unless explicit grants
                or additional composable roles are assigned.
              </div>
            ) : grouped.length === 0 ? (
              <div className="admin-surface-subtle p-4 text-xs text-center text-base-content/60">
                No role permissions match &quot;{search.trim()}&quot;.
              </div>
            ) : (
              <div className="space-y-2">
                {grouped.map((g) => {
                  const isOpen =
                    search.trim().length > 0 || Boolean(openCategories[g.category]);
                  return (
                    <div
                      key={g.category}
                      className="rounded-xl border border-base-300/75 bg-base-100 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCategories((prev) => ({
                            ...prev,
                            [g.category]: !prev[g.category],
                          }))
                        }
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 bg-base-200/35 hover:bg-base-200/60 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="text-primary shrink-0">
                            {CATEGORY_ICONS[g.category]}
                          </span>
                          <span className="text-xs font-semibold truncate">
                            {g.category}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 text-xs tabular-nums text-base-content/60">
                          <span>{g.permissions.length}</span>
                          <ChevronDown
                            className={`size-3.5 transition-transform duration-150 ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </span>
                      </button>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.15 }}
                            className="overflow-hidden border-t border-base-300/60 divide-y divide-base-300/45"
                          >
                            {g.permissions.map((perm) => (
                              <div
                                key={perm.id}
                                className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium truncate">
                                    <HighlightMatch text={perm.name} query={search} />
                                  </p>
                                  <p className="font-mono text-[10px] text-base-content/55 truncate">
                                    <HighlightMatch text={perm.id} query={search} />
                                  </p>
                                </div>
                                <span className="badge badge-xs badge-ghost uppercase shrink-0">
                                  {perm.accessType}
                                </span>
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Permissions Not Granted */}
          {notGrantedPermissions.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-base-300/70">
              <button
                type="button"
                onClick={() => setShowNotGranted((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-base-content/65 hover:text-base-content transition-colors"
              >
                <span>Permissions Not Granted ({notGrantedPermissions.length})</span>
                <ChevronDown
                  className={`size-4 transition-transform ${showNotGranted ? "rotate-180" : ""}`}
                />
              </button>
              {showNotGranted && (
                <div className="flex flex-wrap gap-1.5 rounded-xl border border-base-300/70 bg-base-200/35 p-3">
                  {notGrantedPermissions.map((permId) => (
                    <span
                      key={permId}
                      className="px-2 py-0.5 rounded-md bg-base-100 border border-base-300/70 font-mono text-[11px] text-base-content/60"
                    >
                      {permId}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Assigned Administrators */}
          <div className="space-y-2 pt-2 border-t border-base-300/70">
            <h3 className="text-xs font-bold uppercase tracking-wider text-base-content/65 inline-flex items-center gap-1.5">
              <Users className="size-3.5" />
              Assigned Administrators ({assignedStaff.length})
            </h3>
            {assignedStaff.length === 0 ? (
              <p className="text-xs text-base-content/55">
                No administrators currently hold this role.
              </p>
            ) : (
              <div className="divide-y divide-base-300/60 rounded-xl border border-base-300/75 bg-base-100">
                {assignedStaff.map((member) => (
                  <Link
                    key={member.id}
                    to={`/admin/admins/${member.id}`}
                    onClick={onClose}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-base-200/45 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">
                        {member.fullName}
                      </p>
                      <p className="text-[11px] text-base-content/55 truncate">
                        {member.email}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <AdminStatusBadge status={member.status} />
                      <ArrowUpRight className="size-3.5 text-base-content/45" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AdminDetailsDrawer>
  );
};
