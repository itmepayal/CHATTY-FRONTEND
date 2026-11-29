export interface RbacRoleDefinition {
  id: string;
  label: string;
  shortLabel: string;
  exclusive: boolean;
  description: string;
}

export interface RbacPermissionDefinition {
  id: string;
  name: string;
  description: string;
  module: string;
  risk: "low" | "medium" | "high" | "critical";
  accessType: "read" | "write";
  category: RbacCategoryId;
}

export type RbacCategoryId =
  | "Dashboard"
  | "User Management"
  | "Sessions"
  | "Groups"
  | "Moderation"
  | "Calls"
  | "AI Operations"
  | "Platform Content"
  | "Analytics"
  | "Audit & Security"
  | "Administration"
  | "Other";

export interface RbacCategoryMeta {
  id: RbacCategoryId;
  description: string;
}

export const ROLE_CATALOG: Record<string, RbacRoleDefinition> = {
  super_admin: {
    id: "super_admin",
    label: "Super Admin",
    shortLabel: "Super Admin",
    exclusive: true,
    description:
      "Exclusive highest authority receiving all registered platform permissions, role governance, bootstrap control, and Super Admin operations.",
  },
  admin: {
    id: "admin",
    label: "Administrator",
    shortLabel: "Admin",
    exclusive: false,
    description:
      "Base administrator role carrying no automatic permissions; requires explicit permission grants from a Super Admin.",
  },
  user_admin: {
    id: "user_admin",
    label: "User Management Admin",
    shortLabel: "User Admin",
    exclusive: false,
    description:
      "Manages user accounts, profile updates, suspensions, bans, and session revocation.",
  },
  moderator: {
    id: "moderator",
    label: "Moderation Admin",
    shortLabel: "Moderator",
    exclusive: false,
    description:
      "Reviews and resolves abuse reports, moderates groups, and removes violating 24h stories.",
  },
  support_admin: {
    id: "support_admin",
    label: "Support Admin",
    shortLabel: "Support Admin",
    exclusive: false,
    description:
      "Read-only support visibility across users, sessions, reports, and notifications.",
  },
  ai_ops_admin: {
    id: "ai_ops_admin",
    label: "AI Operations Admin",
    shortLabel: "AI Ops Admin",
    exclusive: false,
    description:
      "Monitors AI analytics, monthly user AI quotas, and AI quota updates.",
  },
  security_admin: {
    id: "security_admin",
    label: "Security Admin",
    shortLabel: "Security Admin",
    exclusive: false,
    description:
      "Monitors security events, revokes compromised sessions, reads/exports audit logs, and checks system health.",
  },
  analytics_viewer: {
    id: "analytics_viewer",
    label: "Analytics Viewer",
    shortLabel: "Analytics Viewer",
    exclusive: false,
    description:
      "Read-only access to dashboard KPIs, analytics reports, call metrics, and AI analytics.",
  },
};

export const PERMISSION_CATEGORY_META: RbacCategoryMeta[] = [
  {
    id: "Dashboard",
    description: "Executive operational overview metrics and telemetry.",
  },
  {
    id: "User Management",
    description:
      "Account profiles, suspensions, bans, deactivation, and deletion.",
  },
  {
    id: "Sessions",
    description: "Active login session inspection and revocation controls.",
  },
  {
    id: "Groups",
    description: "Group metadata inspection, moderation, and deletion.",
  },
  {
    id: "Moderation",
    description:
      "Abuse report assignment/resolution and 24h story enforcement.",
  },
  {
    id: "Calls",
    description: "1:1 & group call monitoring and active call termination.",
  },
  {
    id: "AI Operations",
    description: "AI telemetry, monthly user quotas, and assistant switches.",
  },
  {
    id: "Platform Content",
    description:
      "Notifications broadcasts, stickers, gifts, wallets, and badges.",
  },
  {
    id: "Analytics",
    description: "Platform KPI trends, retention metrics, and CSV exports.",
  },
  {
    id: "Audit & Security",
    description: "Immutable audit trails, security alerts, and system health.",
  },
  {
    id: "Administration",
    description:
      "Admin onboarding, RBAC assignments, overrides, and platform settings.",
  },
  { id: "Other", description: "Additional backend-registered permissions." },
];

export const PERMISSION_CATALOG: Record<string, RbacPermissionDefinition> = {
  "dashboard.read": {
    id: "dashboard.read",
    name: "Read Admin Dashboard",
    description:
      "View permission-scoped administrative overview metrics and charts.",
    module: "dashboard",
    risk: "low",
    accessType: "read",
    category: "Dashboard",
  },
  "users.read": {
    id: "users.read",
    name: "Read Users",
    description:
      "Search, filter, and inspect user profiles and account metadata.",
    module: "users",
    risk: "low",
    accessType: "read",
    category: "User Management",
  },
  "users.update": {
    id: "users.update",
    name: "Update Users",
    description:
      "Modify permitted user profile fields (name, username, bio, verified flag).",
    module: "users",
    risk: "medium",
    accessType: "write",
    category: "User Management",
  },
  "users.suspend": {
    id: "users.suspend",
    name: "Suspend / Reactivate Users",
    description:
      "Temporarily suspend active accounts or reactivate suspended accounts.",
    module: "users",
    risk: "high",
    accessType: "write",
    category: "User Management",
  },
  "users.ban": {
    id: "users.ban",
    name: "Ban Users",
    description:
      "Permanently ban offending accounts and terminate all sessions.",
    module: "users",
    risk: "high",
    accessType: "write",
    category: "User Management",
  },
  "users.deactivate": {
    id: "users.deactivate",
    name: "Deactivate Users",
    description:
      "Administratively deactivate user accounts and revoke active sessions.",
    module: "users",
    risk: "high",
    accessType: "write",
    category: "User Management",
  },
  "users.delete": {
    id: "users.delete",
    name: "Delete Users",
    description: "Permanently purge a user account and clean up related data.",
    module: "users",
    risk: "critical",
    accessType: "write",
    category: "User Management",
  },
  "sessions.read": {
    id: "sessions.read",
    name: "Read Sessions",
    description:
      "View active and historical login sessions across user accounts.",
    module: "sessions",
    risk: "medium",
    accessType: "read",
    category: "Sessions",
  },
  "sessions.revoke": {
    id: "sessions.revoke",
    name: "Revoke Sessions",
    description:
      "Forcibly revoke single sessions or all sessions for a target user.",
    module: "sessions",
    risk: "high",
    accessType: "write",
    category: "Sessions",
  },
  "groups.read": {
    id: "groups.read",
    name: "Read Groups",
    description:
      "List and inspect group metadata without accessing wrapped E2EE keys.",
    module: "groups",
    risk: "low",
    accessType: "read",
    category: "Groups",
  },
  "groups.moderate": {
    id: "groups.moderate",
    name: "Moderate Groups",
    description: "Suspend or reactivate groups violating platform policies.",
    module: "groups",
    risk: "high",
    accessType: "write",
    category: "Groups",
  },
  "groups.delete": {
    id: "groups.delete",
    name: "Delete Groups",
    description: "Permanently delete a group workspace.",
    module: "groups",
    risk: "critical",
    accessType: "write",
    category: "Groups",
  },
  "reports.read": {
    id: "reports.read",
    name: "Read Moderation Reports",
    description: "Inspect abuse reports and AI moderation queue items.",
    module: "moderation",
    risk: "low",
    accessType: "read",
    category: "Moderation",
  },
  "reports.assign": {
    id: "reports.assign",
    name: "Assign Reports",
    description: "Assign or claim abuse reports for investigation.",
    module: "moderation",
    risk: "medium",
    accessType: "write",
    category: "Moderation",
  },
  "reports.resolve": {
    id: "reports.resolve",
    name: "Resolve Reports",
    description: "Dismiss or resolve reports and record enforcement outcomes.",
    module: "moderation",
    risk: "high",
    accessType: "write",
    category: "Moderation",
  },
  "stories.read": {
    id: "stories.read",
    name: "Read Stories Metadata",
    description: "Inspect active 24h story listings for safety review.",
    module: "stories",
    risk: "low",
    accessType: "read",
    category: "Moderation",
  },
  "stories.delete": {
    id: "stories.delete",
    name: "Delete Violating Stories",
    description: "Remove policy-violating active stories.",
    module: "stories",
    risk: "medium",
    accessType: "write",
    category: "Moderation",
  },
  "calls.read": {
    id: "calls.read",
    name: "Read Calls",
    description: "View 1:1 and group call logs and active call snapshots.",
    module: "calls",
    risk: "low",
    accessType: "read",
    category: "Calls",
  },
  "calls.terminate": {
    id: "calls.terminate",
    name: "Terminate Live Calls",
    description: "Force-disconnect an active 1:1 or group call room.",
    module: "calls",
    risk: "high",
    accessType: "write",
    category: "Calls",
  },
  "ai.analytics.read": {
    id: "ai.analytics.read",
    name: "Read AI Analytics",
    description:
      "Monitor monthly AI request counters, Gemini status, and AI moderation stats.",
    module: "ai",
    risk: "low",
    accessType: "read",
    category: "AI Operations",
  },
  "ai.quotas.read": {
    id: "ai.quotas.read",
    name: "Read AI Quotas",
    description: "Inspect per-user monthly AI quota limits and usage.",
    module: "ai",
    risk: "low",
    accessType: "read",
    category: "AI Operations",
  },
  "ai.quotas.update": {
    id: "ai.quotas.update",
    name: "Update AI Quotas",
    description:
      "Adjust monthly AI text, image, voice, and analysis quotas per user.",
    module: "ai",
    risk: "medium",
    accessType: "write",
    category: "AI Operations",
  },
  "ai.features.manage": {
    id: "ai.features.manage",
    name: "Manage AI Features",
    description: "Enable or disable global platform AI assistant availability.",
    module: "ai",
    risk: "high",
    accessType: "write",
    category: "AI Operations",
  },
  "notifications.read": {
    id: "notifications.read",
    name: "Read Notifications Analytics",
    description: "View in-app notification delivery summaries.",
    module: "notifications",
    risk: "low",
    accessType: "read",
    category: "Platform Content",
  },
  "notifications.broadcast": {
    id: "notifications.broadcast",
    name: "Broadcast Notifications",
    description:
      "Send system announcement or maintenance notifications to targeted users.",
    module: "notifications",
    risk: "high",
    accessType: "write",
    category: "Platform Content",
  },
  "stickers.manage": {
    id: "stickers.manage",
    name: "Manage Stickers",
    description:
      "Create, update, and manage sticker packs via /stickers/admin.",
    module: "economy",
    risk: "medium",
    accessType: "write",
    category: "Platform Content",
  },
  "gifts.manage": {
    id: "gifts.manage",
    name: "Manage Gifts & Wallets",
    description: "Manage virtual gifts catalog and credit gift wallet coins.",
    module: "economy",
    risk: "high",
    accessType: "write",
    category: "Platform Content",
  },
  "badges.manage": {
    id: "badges.manage",
    name: "Manage Badges",
    description: "Create, award, and revoke user profile badges.",
    module: "economy",
    risk: "medium",
    accessType: "write",
    category: "Platform Content",
  },
  "analytics.read": {
    id: "analytics.read",
    name: "Read Platform Analytics",
    description:
      "View growth charts, DAU/MAU, messaging volume, and group distributions.",
    module: "analytics",
    risk: "low",
    accessType: "read",
    category: "Analytics",
  },
  "analytics.export": {
    id: "analytics.export",
    name: "Export Platform Analytics",
    description: "Download aggregated analytics CSV exports.",
    module: "analytics",
    risk: "medium",
    accessType: "read",
    category: "Analytics",
  },
  "audit.read": {
    id: "audit.read",
    name: "Read Admin Audit Logs",
    description: "Inspect immutable append-only administrative audit trails.",
    module: "audit",
    risk: "medium",
    accessType: "read",
    category: "Audit & Security",
  },
  "audit.export": {
    id: "audit.export",
    name: "Export Admin Audit Logs",
    description: "Export sanitized audit log records.",
    module: "audit",
    risk: "high",
    accessType: "read",
    category: "Audit & Security",
  },
  "security.read": {
    id: "security.read",
    name: "Read Security Operations",
    description:
      "Inspect security event logs, 2FA compliance, and revoked session metrics.",
    module: "security",
    risk: "medium",
    accessType: "read",
    category: "Audit & Security",
  },
  "security.export": {
    id: "security.export",
    name: "Export Security Events",
    description: "Export sanitized security event logs as CSV or JSON.",
    module: "security",
    risk: "high",
    accessType: "read",
    category: "Audit & Security",
  },
  "security.manage": {
    id: "security.manage",
    name: "Manage Security Controls",
    description: "Access security telemetry and security incident workflows.",
    module: "security",
    risk: "critical",
    accessType: "write",
    category: "Audit & Security",
  },
  "system.health.read": {
    id: "system.health.read",
    name: "Read System Health",
    description:
      "Inspect MongoDB, uptime, memory, and Socket.IO health metrics.",
    module: "system",
    risk: "low",
    accessType: "read",
    category: "Audit & Security",
  },
  "admins.read": {
    id: "admins.read",
    name: "Read Administrators",
    description:
      "List administrator accounts, invitations, and role summaries.",
    module: "admins",
    risk: "medium",
    accessType: "read",
    category: "Administration",
  },
  "admins.create": {
    id: "admins.create",
    name: "Invite Administrators",
    description: "Issue signed single-use admin onboarding invitations.",
    module: "admins",
    risk: "critical",
    accessType: "write",
    category: "Administration",
  },
  "admins.update": {
    id: "admins.update",
    name: "Update Administrators",
    description: "Update administrator account attributes.",
    module: "admins",
    risk: "high",
    accessType: "write",
    category: "Administration",
  },
  "admins.deactivate": {
    id: "admins.deactivate",
    name: "Deactivate / Activate Admins",
    description:
      "Suspend or restore admin accounts (last Super Admin protected).",
    module: "admins",
    risk: "critical",
    accessType: "write",
    category: "Administration",
  },
  "admins.roles.assign": {
    id: "admins.roles.assign",
    name: "Assign Admin Roles",
    description: "Assign or revoke multi-role memberships on admin accounts.",
    module: "admins",
    risk: "critical",
    accessType: "write",
    category: "Administration",
  },
  "admins.permissions.manage": {
    id: "admins.permissions.manage",
    name: "Manage Permission Overrides",
    description:
      "Grant explicit permission additions or apply explicit denials.",
    module: "admins",
    risk: "critical",
    accessType: "write",
    category: "Administration",
  },
  "settings.read": {
    id: "settings.read",
    name: "Read Platform Settings",
    description: "View global maintenance, registration, and feature flags.",
    module: "settings",
    risk: "low",
    accessType: "read",
    category: "Administration",
  },
  "settings.update": {
    id: "settings.update",
    name: "Update Platform Settings",
    description: "Modify global platform configuration (requires recent MFA).",
    module: "settings",
    risk: "critical",
    accessType: "write",
    category: "Administration",
  },
};

export function getRoleMeta(roleId: string): RbacRoleDefinition {
  const known = ROLE_CATALOG[roleId];
  if (known) return known;
  return {
    id: roleId,
    label: roleId.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    shortLabel: roleId.replace(/_/g, " "),
    exclusive: false,
    description: "Custom or unrecognized role identifier.",
  };
}

export function getPermissionMeta(permId: string): RbacPermissionDefinition {
  const known = PERMISSION_CATALOG[permId];
  if (known) return known;
  return {
    id: permId,
    name: permId
      .split(".")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" "),
    description: "Registered backend permission identifier.",
    module: permId.split(".")[0] || "other",
    risk: "medium",
    accessType:
      permId.endsWith(".read") || permId.endsWith(".export") ? "read" : "write",
    category: "Other",
  };
}

export interface GroupedPermissionCategory {
  category: RbacCategoryId;
  description: string;
  permissions: RbacPermissionDefinition[];
}

export function groupEffectivePermissions(
  effectivePermissions: string[],
  searchQuery = "",
  categoryFilter: RbacCategoryId | "All" = "All",
): GroupedPermissionCategory[] {
  const unique = Array.from(new Set(effectivePermissions));
  const q = searchQuery.trim().toLowerCase();

  const bucket = new Map<RbacCategoryId, RbacPermissionDefinition[]>();
  for (const meta of PERMISSION_CATEGORY_META) {
    bucket.set(meta.id, []);
  }

  for (const permId of unique) {
    const meta = getPermissionMeta(permId);
    if (categoryFilter !== "All" && meta.category !== categoryFilter) continue;

    if (q) {
      const haystack =
        `${meta.id} ${meta.name} ${meta.category} ${meta.description}`.toLowerCase();
      if (!haystack.includes(q)) continue;
    }

    const list = bucket.get(meta.category) || bucket.get("Other")!;
    list.push(meta);
  }

  return PERMISSION_CATEGORY_META.map((meta) => ({
    category: meta.id,
    description: meta.description,
    permissions: bucket.get(meta.id) || [],
  })).filter((g) => g.permissions.length > 0);
}

export type PermissionSourceTag =
  | "role"
  | "explicit_grant"
  | "both"
  | "resolved";

export function classifyPermissionSources(
  effectivePermissions: string[],
  roleGrantSet?: Set<string> | null,
  explicitGrantList?: string[] | null,
): Record<string, PermissionSourceTag> {
  const map: Record<string, PermissionSourceTag> = {};
  if (!roleGrantSet && !explicitGrantList) {
    for (const p of effectivePermissions) map[p] = "resolved";
    return map;
  }
  const explicitSet = new Set(explicitGrantList || []);
  for (const p of effectivePermissions) {
    const inRole = roleGrantSet ? roleGrantSet.has(p) : false;
    const inExplicit = explicitSet.has(p);
    if (inRole && inExplicit) map[p] = "both";
    else if (inExplicit) map[p] = "explicit_grant";
    else if (inRole) map[p] = "role";
    else map[p] = "resolved";
  }
  return map;
}
