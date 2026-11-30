import React from "react";
import {
  LayoutDashboard,
  Users,
  KeyRound,
  UsersRound,
  ShieldAlert,
  PhoneCall,
  Bot,
  BarChart3,
  Clock,
  Bell,
  Gift,
  Award,
  Sticker,
  FileText,
  Lock,
  Activity,
  ShieldCheck,
  UserCog,
  Settings,
  LifeBuoy,
  FileEdit,
} from "lucide-react";

export interface AdminNavItem {
  to: string;
  label: string;
  keywords?: string;
  icon: React.ReactNode;
  permission?: string | string[];
  requireAll?: boolean;
}

export interface AdminNavGroup {
  section: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    section: "Overview",
    items: [
      {
        to: "/admin/dashboard",
        label: "Dashboard",
        keywords: "home overview kpi metrics",
        icon: <LayoutDashboard className="size-4" />,
        permission: "dashboard.read",
      },
      {
        to: "/admin/analytics",
        label: "Platform Analytics",
        keywords: "charts growth messages calls metrics",
        icon: <BarChart3 className="size-4" />,
        permission: "analytics.read",
      },
      {
        to: "/admin/support",
        label: "Support Desk",
        keywords: "help tickets user reports",
        icon: <LifeBuoy className="size-4" />,
        permission: ["users.read", "reports.read"],
        requireAll: true,
      },
    ],
  },
  {
    section: "User Management",
    items: [
      {
        to: "/admin/users",
        label: "All Users",
        keywords: "accounts directory members suspend ban",
        icon: <Users className="size-4" />,
        permission: "users.read",
      },
      {
        to: "/admin/sessions",
        label: "User Sessions",
        keywords: "tokens devices active login revoke",
        icon: <KeyRound className="size-4" />,
        permission: "sessions.read",
      },
    ],
  },
  {
    section: "Communication",
    items: [
      {
        to: "/admin/groups",
        label: "Groups",
        keywords: "rooms channels communities",
        icon: <UsersRound className="size-4" />,
        permission: "groups.read",
      },
      {
        to: "/admin/calls",
        label: "Calls",
        keywords: "webrtc audio video voice",
        icon: <PhoneCall className="size-4" />,
        permission: "calls.read",
      },
      {
        to: "/admin/stories",
        label: "Stories",
        keywords: "status ephemera 24h",
        icon: <Clock className="size-4" />,
        permission: "stories.read",
      },
      {
        to: "/admin/notifications",
        label: "Notifications",
        keywords: "push alerts broadcast",
        icon: <Bell className="size-4" />,
        permission: "notifications.read",
      },
    ],
  },
  {
    section: "Moderation",
    items: [
      {
        to: "/admin/moderation",
        label: "Reports & Queue",
        keywords: "abuse flags ai moderation safety",
        icon: <ShieldAlert className="size-4" />,
        permission: "reports.read",
      },
    ],
  },
  {
    section: "AI Operations",
    items: [
      {
        to: "/admin/ai",
        label: "AI Overview & Quotas",
        keywords: "gemini usage limits requests tokens",
        icon: <Bot className="size-4" />,
        permission: ["ai.analytics.read", "ai.quotas.read"],
      },
    ],
  },
  {
    section: "Platform Content",
    items: [
      {
        to: "/admin/landing",
        label: "Landing Page",
        keywords: "about chatty hero features cms content",
        icon: <FileEdit className="size-4" />,
        permission: "landing.content.read",
      },
      {
        to: "/admin/gifts",
        label: "Gifts",
        keywords: "store marketplace catalog",
        icon: <Gift className="size-4" />,
        permission: "gifts.manage",
      },
      {
        to: "/admin/badges",
        label: "Badges",
        keywords: "achievements verification icons",
        icon: <Award className="size-4" />,
        permission: "badges.manage",
      },
      {
        to: "/admin/stickers",
        label: "Stickers",
        keywords: "packs emoji reactions",
        icon: <Sticker className="size-4" />,
        permission: "stickers.manage",
      },
    ],
  },
  {
    section: "System & Governance",
    items: [
      {
        to: "/admin/audit-logs",
        label: "Audit Logs",
        keywords: "compliance trail history actions",
        icon: <FileText className="size-4" />,
        permission: "audit.read",
      },
      {
        to: "/admin/security",
        label: "Security",
        keywords: "threats 2fa lockouts",
        icon: <Lock className="size-4" />,
        permission: ["security.read", "security.manage"],
      },
      {
        to: "/admin/system-health",
        label: "System Health",
        keywords: "uptime memory database diagnostics",
        icon: <Activity className="size-4" />,
        permission: "system.health.read",
      },
      {
        to: "/admin/admins",
        label: "Admin Management",
        keywords: "staff accounts invites privileges",
        icon: <UserCog className="size-4" />,
        permission: "admins.read",
      },
      {
        to: "/admin/roles",
        label: "Roles & Permissions",
        keywords: "rbac matrix super admin moderator",
        icon: <ShieldCheck className="size-4" />,
        permission: ["admins.read", "admins.roles.assign"],
      },
      {
        to: "/admin/settings",
        label: "Settings",
        keywords: "configuration preferences system",
        icon: <Settings className="size-4" />,
        permission: ["settings.read", "settings.update"],
      },
    ],
  },
];

export function canViewNavItem(
  item: AdminNavItem,
  hasPermission: (p: string | string[]) => boolean,
): boolean {
  if (!item.permission) return true;
  if (item.requireAll && Array.isArray(item.permission)) {
    return item.permission.every((p) => hasPermission(p));
  }
  return hasPermission(item.permission);
}
