import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ShieldCheck,
  Search,
  X,
  ArrowUpRight,
  SlidersHorizontal,
  ChevronsDownUp,
  ChevronsUpDown,
} from "lucide-react";
import { AdminRoleBadge } from "./AdminRoleBadge";
import { AdminStatusBadge } from "./AdminStatusBadge";
import {
  AdminPermissionExplorerDrawer,
  CATEGORY_ICONS,
  HighlightMatch,
} from "./AdminPermissionExplorerDrawer";
import { groupEffectivePermissions } from "../utils/rbacCatalog";

export interface QuickAccessDestination {
  to: string;
  label: string;
  icon: React.ReactNode;
}

interface AdminAccessOverviewPanelProps {
  adminId?: string;
  adminStatus?: string;
  adminRoles: string[];
  permissions: string[];
  isSuperAdmin: boolean;
  canInspectGovernance: boolean;
  quickActions: QuickAccessDestination[];
}

export const AdminAccessOverviewPanel: React.FC<AdminAccessOverviewPanelProps> = ({
  adminId,
  adminStatus = "active",
  adminRoles,
  permissions,
  isSuperAdmin,
  canInspectGovernance,
  quickActions,
}) => {
  const [inlineExpanded, setInlineExpanded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});

  const allCategories = useMemo(
    () => groupEffectivePermissions(permissions),
    [permissions],
  );

  const filteredCategories = useMemo(
    () => groupEffectivePermissions(permissions, search),
    [permissions, search],
  );

  const isAllInlineOpen =
    filteredCategories.length > 0 &&
    filteredCategories.every(
      (g) => Boolean(openCategories[g.category]) || search.trim().length > 0,
    );

  const toggleAllInline = () => {
    if (isAllInlineOpen) {
      setOpenCategories({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of filteredCategories) next[g.category] = true;
      setOpenCategories(next);
    }
  };

  const toggleCategory = (cat: string) => {
    setOpenCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  return (
    <>
      <section
        aria-label="Access and Permissions Overview"
        className="admin-surface overflow-hidden"
      >
        {/* Top Executive Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-base-300/75 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-9 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
              <ShieldCheck className="size-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-base-content tracking-tight">
                  Access & Permissions
                </h2>
                <AdminStatusBadge status={adminStatus} />
              </div>
              <p className="text-xs text-base-content/60 truncate mt-0.5 tabular-nums">
                {permissions.length} effective permission
                {permissions.length === 1 ? "" : "s"} across {allCategories.length}{" "}
                categor{allCategories.length === 1 ? "y" : "ies"}
                {adminRoles.length > 0
                  ? ` • ${adminRoles.length} assigned role${adminRoles.length === 1 ? "" : "s"}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setInlineExpanded((v) => !v)}
              aria-expanded={inlineExpanded}
              className="btn btn-xs sm:btn-sm btn-ghost border border-base-300/80 rounded-xl gap-1.5 text-xs"
            >
              <span>{inlineExpanded ? "Hide Categories" : "Browse Categories"}</span>
              <ChevronDown
                className={`size-3.5 transition-transform duration-150 ${
                  inlineExpanded ? "rotate-180" : ""
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="btn btn-xs sm:btn-sm btn-primary btn-outline rounded-xl gap-1.5 text-xs"
            >
              <SlidersHorizontal className="size-3.5" />
              <span>View All Permissions</span>
            </button>
          </div>
        </div>

        {/* Assigned Roles & Scope Summary */}
        <div className="px-4 sm:px-5 py-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-base-content/55 mr-0.5">
                Assigned Roles
              </span>
              {adminRoles.length === 0 ? (
                <span className="badge badge-xs badge-ghost">No assigned roles</span>
              ) : (
                adminRoles.map((r) => <AdminRoleBadge key={r} role={r} />)
              )}
            </div>

            <span className="text-[11px] text-base-content/55">
              {isSuperAdmin
                ? "Exclusive full-platform authorization enforced server-side"
                : adminRoles.length > 1
                  ? "Combined effective access from multi-role membership (denials applied)"
                  : "Permissions scoped strictly to active server RBAC policy"}
            </span>
          </div>

          {/* Expandable Inline Categorized Permissions Browser */}
          <AnimatePresence initial={false}>
            {inlineExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <div className="pt-3 border-t border-base-300/65 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-52 max-w-sm">
                      <Search className="size-3.5 text-base-content/45 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filter permissions by ID, name, or category..."
                        aria-label="Filter dashboard permissions"
                        className="input input-xs sm:input-sm input-bordered w-full pl-8 pr-8 rounded-xl text-xs"
                      />
                      {search && (
                        <button
                          type="button"
                          onClick={() => setSearch("")}
                          className="btn btn-ghost btn-xs btn-circle absolute right-1.5 top-1/2 -translate-y-1/2"
                          aria-label="Clear filter"
                        >
                          <X className="size-3" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleAllInline}
                        disabled={filteredCategories.length === 0}
                        className="btn btn-xs btn-ghost border border-base-300/80 rounded-xl gap-1 text-[11px]"
                      >
                        {isAllInlineOpen ? (
                          <>
                            <ChevronsDownUp className="size-3" />
                            Collapse All
                          </>
                        ) : (
                          <>
                            <ChevronsUpDown className="size-3" />
                            Expand All
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {filteredCategories.length === 0 ? (
                    <div className="admin-surface-subtle p-6 text-center space-y-1.5">
                      <p className="text-xs font-semibold text-base-content">
                        No permissions matched "{search.trim()}".
                      </p>
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="btn btn-xs btn-outline rounded-lg"
                      >
                        Clear search
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {filteredCategories.map((group) => {
                        const isCatOpen =
                          search.trim().length > 0 ||
                          Boolean(openCategories[group.category]);
                        return (
                          <div
                            key={group.category}
                            className="rounded-xl border border-base-300/75 bg-base-200/25 overflow-hidden self-start"
                          >
                            <button
                              type="button"
                              onClick={() => toggleCategory(group.category)}
                              aria-expanded={isCatOpen}
                              className="w-full px-3 py-2.5 flex items-center justify-between gap-2.5 hover:bg-base-200/55 transition-colors text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                  {CATEGORY_ICONS[group.category]}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-base-content truncate">
                                    <HighlightMatch text={group.category} query={search} />
                                  </p>
                                  <p className="text-[10px] text-base-content/55 truncate">
                                    {group.description}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[11px] font-semibold text-base-content/65 tabular-nums">
                                  {group.permissions.length}
                                </span>
                                <ChevronDown
                                  className={`size-3.5 text-base-content/55 transition-transform duration-150 ${
                                    isCatOpen ? "rotate-180" : ""
                                  }`}
                                />
                              </div>
                            </button>

                            <AnimatePresence initial={false}>
                              {isCatOpen && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.15, ease: "easeOut" }}
                                  className="overflow-hidden border-t border-base-300/60 bg-base-100 divide-y divide-base-300/45"
                                >
                                  {group.permissions.map((perm) => (
                                    <div
                                      key={perm.id}
                                      className="px-3 py-2 flex items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-medium text-base-content truncate">
                                          <HighlightMatch text={perm.name} query={search} />
                                        </p>
                                        <p className="font-mono text-[10px] text-base-content/55 truncate">
                                          <HighlightMatch text={perm.id} query={search} />
                                        </p>
                                      </div>
                                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase bg-base-200/80 text-base-content/65 border border-base-300/70 shrink-0">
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
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Integrated Authorized Quick Access Footer Strip */}
        {quickActions.length > 0 && (
          <div className="px-4 sm:px-5 py-3 border-t border-base-300/70 bg-base-200/25 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-base-content/50 mr-1">
              Quick Access
            </span>
            {quickActions.map((act) => (
              <Link
                key={act.to}
                to={act.to}
                className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-base-100 border border-base-300/80 hover:border-primary/45 hover:bg-primary/8 hover:text-primary text-xs font-medium text-base-content/85 transition-colors admin-focus-ring"
              >
                <span className="text-primary/80 group-hover:text-primary transition-colors">
                  {act.icon}
                </span>
                <span>{act.label}</span>
                <ArrowUpRight className="size-3 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
              </Link>
            ))}
          </div>
        )}
      </section>

      <AdminPermissionExplorerDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        adminId={adminId}
        adminStatus={adminStatus}
        adminRoles={adminRoles}
        effectivePermissions={permissions}
        canInspectGovernance={canInspectGovernance}
      />
    </>
  );
};
