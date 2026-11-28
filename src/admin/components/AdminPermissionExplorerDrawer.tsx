import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  Search,
  X,
  ChevronsDownUp,
  ChevronsUpDown,
  Shield,
  Users,
  KeyRound,
  UsersRound,
  ShieldAlert,
  PhoneCall,
  Bot,
  Sparkles,
  BarChart3,
  Lock,
  Settings2,
  Ban,
  CheckCircle2,
  Info,
} from "lucide-react";
import { AdminDetailsDrawer } from "./AdminDetailsDrawer";
import { AdminRoleBadge } from "./AdminRoleBadge";
import { AdminStatusBadge } from "./AdminStatusBadge";
import { adminApi } from "../services/adminApi";
import {
  classifyPermissionSources,
  getPermissionMeta,
  groupEffectivePermissions,
  type RbacCategoryId,
  type PermissionSourceTag,
} from "../utils/rbacCatalog";

interface AdminPermissionExplorerDrawerProps {
  open: boolean;
  onClose: () => void;
  adminId?: string;
  adminStatus?: string;
  adminRoles: string[];
  effectivePermissions: string[];
  canInspectGovernance: boolean;
}

export const CATEGORY_ICONS: Record<RbacCategoryId, React.ReactNode> = {
  Dashboard: <Shield className="size-4" />,
  "User Management": <Users className="size-4" />,
  Sessions: <KeyRound className="size-4" />,
  Groups: <UsersRound className="size-4" />,
  Moderation: <ShieldAlert className="size-4" />,
  Calls: <PhoneCall className="size-4" />,
  "AI Operations": <Bot className="size-4" />,
  "Platform Content": <Sparkles className="size-4" />,
  Analytics: <BarChart3 className="size-4" />,
  "Audit & Security": <Lock className="size-4" />,
  Administration: <Settings2 className="size-4" />,
  Other: <Shield className="size-4" />,
};

const RISK_STYLES: Record<string, string> = {
  low: "bg-success/10 text-success border-success/25",
  medium: "bg-info/10 text-info border-info/25",
  high: "bg-warning/15 text-warning border-warning/30",
  critical: "bg-error/12 text-error border-error/25",
};

const SOURCE_LABELS: Record<PermissionSourceTag, { label: string; cls: string }> = {
  role: { label: "Assigned Role", cls: "bg-primary/10 text-primary border-primary/25" },
  explicit_grant: { label: "Explicit Grant", cls: "bg-success/10 text-success border-success/25" },
  both: { label: "Role + Grant", cls: "bg-secondary/10 text-secondary border-secondary/25" },
  resolved: { label: "Effective", cls: "bg-base-200 text-base-content/75 border-base-300" },
};

export function HighlightMatch({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-primary/25 text-base-content rounded px-0.5 font-semibold">
        {text.slice(idx, idx + trimmed.length)}
      </mark>
      {text.slice(idx + trimmed.length)}
    </>
  );
}

export const AdminPermissionExplorerDrawer: React.FC<
  AdminPermissionExplorerDrawerProps
> = ({
  open,
  onClose,
  adminId,
  adminStatus = "active",
  adminRoles,
  effectivePermissions,
  canInspectGovernance,
}) => {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<RbacCategoryId | "All">("All");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const [govDetail, setGovDetail] = useState<{
    roleGrantSet: Set<string>;
    explicitGrants: string[];
    explicitDenials: string[];
  } | null>(null);

  useEffect(() => {
    if (!open || !canInspectGovernance || !adminId) {
      return;
    }
    let cancelled = false;
    Promise.all([adminApi.getAdminDetails(adminId), adminApi.getRolesMatrix()])
      .then(([detailRes, matrixRes]) => {
        if (cancelled) return;
        const roleGrantSet = new Set<string>();
        const rolesMeta = Array.isArray(matrixRes?.roles) ? matrixRes.roles : [];
        for (const r of rolesMeta) {
          if (adminRoles.includes(r.role)) {
            for (const p of r.permissions || []) roleGrantSet.add(p);
          }
        }
        setGovDetail({
          roleGrantSet,
          explicitGrants: detailRes?.admin?.adminPermissions || [],
          explicitDenials: detailRes?.admin?.adminPermissionDenials || [],
        });
      })
      .catch(() => {
        if (!cancelled) setGovDetail(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, canInspectGovernance, adminId, adminRoles]);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelectedCategory("All");
    }
  }, [open]);

  const allCategories = useMemo(
    () => groupEffectivePermissions(effectivePermissions),
    [effectivePermissions],
  );

  const filteredGroups = useMemo(
    () => groupEffectivePermissions(effectivePermissions, search, selectedCategory),
    [effectivePermissions, search, selectedCategory],
  );

  const sourceMap = useMemo(
    () =>
      classifyPermissionSources(
        effectivePermissions,
        govDetail?.roleGrantSet ?? null,
        govDetail?.explicitGrants ?? null,
      ),
    [effectivePermissions, govDetail],
  );

  const isAllExpanded =
    filteredGroups.length > 0 &&
    filteredGroups.every((g) => Boolean(expanded[g.category] || search.trim().length > 0));

  const toggleAll = () => {
    if (isAllExpanded) {
      setExpanded({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of filteredGroups) next[g.category] = true;
      setExpanded(next);
    }
  };

  const toggleCategory = (cat: string) => {
    setExpanded((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  return (
    <AdminDetailsDrawer
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title="Effective Permissions Explorer"
      subtitle={`${effectivePermissions.length} resolved permissions across ${allCategories.length} categories`}
    >
      <div className="space-y-4">
        {/* Top Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="admin-surface-subtle p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-base-content/55">
              Effective Perms
            </p>
            <p className="text-lg font-bold tabular-nums mt-0.5">
              {effectivePermissions.length}
            </p>
          </div>
          <div className="admin-surface-subtle p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-base-content/55">
              Assigned Roles
            </p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{adminRoles.length}</p>
          </div>
          <div className="admin-surface-subtle p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-base-content/55">
              Categories
            </p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{allCategories.length}</p>
          </div>
          <div className="admin-surface-subtle p-3 flex flex-col justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-base-content/55">
              Account State
            </p>
            <div className="mt-1">
              <AdminStatusBadge status={adminStatus} />
            </div>
          </div>
        </div>

        {/* Assigned Roles Strip */}
        <div className="admin-surface-subtle p-3.5 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-base-content/60">
            Assigned Administrative Roles
          </span>
          <div className="flex flex-wrap gap-1.5">
            {adminRoles.length === 0 ? (
              <span className="text-xs text-base-content/55">No assigned roles.</span>
            ) : (
              adminRoles.map((r) => <AdminRoleBadge key={r} role={r} />)
            )}
          </div>
        </div>

        {/* Source & Explicit Denial Clarity */}
        {govDetail ? (
          <div className="admin-surface-subtle p-3.5 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-base-content/65 inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-success" />
                Authorization Override Summary
              </span>
              <div className="flex flex-wrap gap-2 text-[11px] tabular-nums">
                <span className="text-base-content/70">
                  Role base: <strong>{govDetail.roleGrantSet.size}</strong>
                </span>
                <span className="text-success">
                  Explicit grants: <strong>+{govDetail.explicitGrants.length}</strong>
                </span>
                <span className="text-error">
                  Explicit denials: <strong>-{govDetail.explicitDenials.length}</strong>
                </span>
              </div>
            </div>

            {govDetail.explicitDenials.length > 0 && (
              <div className="pt-2 border-t border-base-300/60 space-y-1.5">
                <p className="text-[11px] font-semibold text-error inline-flex items-center gap-1">
                  <Ban className="size-3.5" />
                  Explicitly Denied Permissions (Override Precedence Active)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {govDetail.explicitDenials.map((denied) => {
                    const meta = getPermissionMeta(denied);
                    return (
                      <span
                        key={denied}
                        title={meta.description}
                        className="px-2 py-0.5 rounded-lg bg-error/10 border border-error/25 text-error text-[11px] font-medium"
                      >
                        {meta.name} (<code className="font-mono text-[10px]">{denied}</code>)
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-base-300/80 bg-base-200/40 px-3.5 py-2.5 flex items-start gap-2 text-xs text-base-content/70">
            <Info className="size-4 text-info shrink-0 mt-0.5" />
            <p>
              Displaying authoritative effective permissions resolved server-side for your
              active roles (with any explicit denials already excluded). Detailed grant vs
              denial source attribution requires administrator governance read access (
              <code className="font-mono text-[11px]">admins.read</code>).
            </p>
          </div>
        )}

        {/* Search & Expand Controls */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-52">
              <Search className="size-3.5 text-base-content/45 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, permission label, or category..."
                aria-label="Search effective permissions"
                className="input input-sm input-bordered w-full pl-8 pr-8 rounded-xl text-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="btn btn-ghost btn-xs btn-circle absolute right-1.5 top-1/2 -translate-y-1/2"
                  aria-label="Clear permission search"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleAll}
              disabled={filteredGroups.length === 0}
              className="btn btn-sm btn-outline border-base-300 rounded-xl gap-1.5 text-xs shrink-0"
            >
              {isAllExpanded ? (
                <>
                  <ChevronsDownUp className="size-3.5" />
                  Collapse All
                </>
              ) : (
                <>
                  <ChevronsUpDown className="size-3.5" />
                  Expand All
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("All")}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === "All"
                  ? "bg-primary text-primary-content"
                  : "bg-base-200/70 text-base-content/70 hover:bg-base-200"
              }`}
            >
              All Categories ({effectivePermissions.length})
            </button>
            {allCategories.map((cat) => (
              <button
                key={cat.category}
                type="button"
                onClick={() => setSelectedCategory(cat.category)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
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

        {/* Categorized Permission Accordion List */}
        {filteredGroups.length === 0 ? (
          <div className="admin-surface-subtle p-8 text-center space-y-2">
            <p className="text-sm font-semibold">No matching permissions found</p>
            <p className="text-xs text-base-content/60">
              Try searching by permission ID (e.g.{" "}
              <code className="font-mono">users.read</code>), label, or category.
            </p>
            {(search || selectedCategory !== "All") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSelectedCategory("All");
                }}
                className="btn btn-xs btn-primary rounded-lg mt-1"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredGroups.map((group) => {
              const isOpen =
                search.trim().length > 0 ||
                selectedCategory !== "All" ||
                Boolean(expanded[group.category]);
              return (
                <div
                  key={group.category}
                  className="rounded-xl border border-base-300/80 bg-base-100 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(group.category)}
                    aria-expanded={isOpen}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 bg-base-200/35 hover:bg-base-200/65 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        {CATEGORY_ICONS[group.category]}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-base-content truncate">
                          <HighlightMatch text={group.category} query={search} />
                        </p>
                        <p className="text-[11px] text-base-content/55 truncate">
                          {group.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="badge badge-xs badge-ghost font-semibold tabular-nums">
                        {group.permissions.length} perm
                        {group.permissions.length === 1 ? "" : "s"}
                      </span>
                      <ChevronDown
                        className={`size-4 text-base-content/55 transition-transform duration-150 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                        className="overflow-hidden divide-y divide-base-300/50 border-t border-base-300/60"
                      >
                        {group.permissions.map((perm) => {
                          const srcTag = sourceMap[perm.id] || "resolved";
                          const srcStyle = SOURCE_LABELS[srcTag];
                          return (
                            <div
                              key={perm.id}
                              className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 hover:bg-base-200/25"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-semibold text-base-content">
                                    <HighlightMatch text={perm.name} query={search} />
                                  </span>
                                  <code className="px-1.5 py-0.5 rounded bg-base-200/80 border border-base-300/70 font-mono text-[10px] text-base-content/80">
                                    <HighlightMatch text={perm.id} query={search} />
                                  </code>
                                </div>
                                <p className="text-[11px] text-base-content/60 leading-relaxed">
                                  {perm.description}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                                {govDetail && (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${srcStyle.cls}`}
                                  >
                                    {srcStyle.label}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border border-base-300 bg-base-200/60 text-base-content/70">
                                  {perm.accessType}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize border ${
                                    RISK_STYLES[perm.risk] || RISK_STYLES.medium
                                  }`}
                                >
                                  {perm.risk}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminDetailsDrawer>
  );
};
