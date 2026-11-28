export interface AccountAuthLike {
  accountType?: "user" | "admin";
  role?: "user" | "admin";
  adminRoles?: string[];
  adminRole?: string | null;
  permissions?: string[];
}

const ROUTE_REQUIREMENTS: Array<{ path: string; perm: string | string[] }> = [
  { path: "/admin/dashboard", perm: "dashboard.read" },
  { path: "/admin/support", perm: ["users.read", "reports.read"] },
  { path: "/admin/users", perm: "users.read" },
  { path: "/admin/moderation", perm: "reports.read" },
  { path: "/admin/ai", perm: ["ai.analytics.read", "ai.quotas.read"] },
  { path: "/admin/security", perm: ["security.read", "security.manage"] },
  { path: "/admin/analytics", perm: "analytics.read" },
  { path: "/admin/sessions", perm: "sessions.read" },
  { path: "/admin/groups", perm: "groups.read" },
  { path: "/admin/calls", perm: "calls.read" },
  { path: "/admin/stories", perm: "stories.read" },
  { path: "/admin/notifications", perm: "notifications.read" },
  { path: "/admin/audit-logs", perm: "audit.read" },
  { path: "/admin/system-health", perm: "system.health.read" },
  { path: "/admin/admins", perm: "admins.read" },
  { path: "/admin/settings", perm: ["settings.read", "settings.update"] },
];

const ROLE_PREFERRED_ROUTE: Record<string, string> = {
  super_admin: "/admin/dashboard",
  admin: "/admin/dashboard",
  support_admin: "/admin/support",
  user_admin: "/admin/users",
  moderator: "/admin/moderation",
  ai_ops_admin: "/admin/ai",
  security_admin: "/admin/security",
  analytics_viewer: "/admin/analytics",
};

const matchesPerm = (perm: string | string[], permSet: Set<string>): boolean =>
  Array.isArray(perm) ? perm.some((p) => permSet.has(p)) : permSet.has(perm);

const isPermittedPath = (path: string, permSet: Set<string>): boolean => {
  const match = ROUTE_REQUIREMENTS.find(
    (r) => path === r.path || path.startsWith(`${r.path}/`),
  );
  if (!match) return true;
  return matchesPerm(match.perm, permSet);
};

/**
 * Resolves the post-login landing path based on authoritative account roles & permissions.
 * Never redirects to a route the user lacks permission to access.
 */
export const resolvePostLoginDestination = (
  account: AccountAuthLike | null | undefined,
  requestedRedirect?: string | null,
): string => {
  const isSafeInternal =
    Boolean(requestedRedirect) &&
    String(requestedRedirect).startsWith("/") &&
    !String(requestedRedirect).startsWith("//");

  const isAdmin =
    account?.accountType === "admin" ||
    account?.role === "admin" ||
    Boolean(account?.adminRoles?.length) ||
    Boolean(account?.adminRole);

  if (!isAdmin) {
    return isSafeInternal ? String(requestedRedirect) : "/chat";
  }

  const perms = new Set(account?.permissions || []);
  const roles =
    account?.adminRoles && account.adminRoles.length > 0
      ? account.adminRoles
      : account?.adminRole
        ? [account.adminRole]
        : [];

  if (roles.includes("super_admin")) {
    return isSafeInternal && String(requestedRedirect).startsWith("/admin")
      ? String(requestedRedirect)
      : "/admin/dashboard";
  }

  if (
    isSafeInternal &&
    String(requestedRedirect).startsWith("/admin") &&
    isPermittedPath(String(requestedRedirect), perms)
  ) {
    return String(requestedRedirect);
  }

  if (roles.length > 1 && perms.has("dashboard.read")) {
    return "/admin/dashboard";
  }

  for (const r of roles) {
    const preferred = ROLE_PREFERRED_ROUTE[r];
    if (preferred && isPermittedPath(preferred, perms)) {
      return preferred;
    }
  }

  for (const candidate of ROUTE_REQUIREMENTS) {
    if (matchesPerm(candidate.perm, perms)) {
      return candidate.path;
    }
  }

  return "/admin/access-denied";
};
