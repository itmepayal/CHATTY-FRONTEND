import React, { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight, Home } from "lucide-react";

const ROUTE_LABELS: Record<string, string> = {
  admin: "Admin",
  dashboard: "Dashboard",
  support: "Support Desk",
  users: "Users",
  sessions: "Sessions",
  groups: "Groups",
  moderation: "Moderation",
  calls: "Calls",
  ai: "AI Operations",
  analytics: "Analytics",
  stories: "Stories",
  notifications: "Notifications",
  gifts: "Gifts",
  badges: "Badges",
  stickers: "Stickers",
  "audit-logs": "Audit Logs",
  security: "Security",
  "system-health": "System Health",
  roles: "Roles & RBAC",
  settings: "Settings",
  admins: "Administrators",
};

export const AdminBreadcrumbs: React.FC = () => {
  const { pathname } = useLocation();

  const breadcrumbs = useMemo(() => {
    const segments = pathname.split("/").filter(Boolean);
    return segments.map((seg, idx) => {
      const path = `/${segments.slice(0, idx + 1).join("/")}`;
      const label =
        ROUTE_LABELS[seg] ||
        (/^[a-f0-9]{24}$/i.test(seg) ? `#${seg.slice(-6)}` : seg);
      return { path, label };
    });
  }, [pathname]);

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0 overflow-hidden">
      <Link
        to="/admin/dashboard"
        className="text-base-content/45 hover:text-primary transition-colors shrink-0 hidden sm:inline-flex"
        aria-label="Admin home"
      >
        <Home className="size-3.5" />
      </Link>
      {breadcrumbs.map((crumb, idx) => (
        <React.Fragment key={crumb.path}>
          {(idx > 0 || breadcrumbs.length > 0) && (
            <ChevronRight
              className={`size-3.5 text-base-content/35 shrink-0 ${
                idx === 0 ? "hidden sm:inline" : ""
              }`}
            />
          )}
          {idx === breadcrumbs.length - 1 ? (
            <span className="font-semibold text-base-content truncate">
              {crumb.label}
            </span>
          ) : (
            <Link
              to={crumb.path === "/admin" ? "/admin/dashboard" : crumb.path}
              className="text-base-content/55 hover:text-primary transition-colors truncate"
            >
              {crumb.label}
            </Link>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
};
