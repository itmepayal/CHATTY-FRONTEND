import React from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { getRoleMeta } from "../utils/rbacCatalog";

const ROLE_STYLES: Record<string, string> = {
  super_admin: "bg-error/12 text-error border-error/25",
  admin: "bg-primary/12 text-primary border-primary/25",
  user_admin: "bg-secondary/12 text-secondary border-secondary/25",
  moderator: "bg-warning/15 text-warning border-warning/30",
  support_admin: "bg-info/12 text-info border-info/25",
  ai_ops_admin: "bg-accent/15 text-accent border-accent/30",
  security_admin: "bg-primary/10 text-primary border-primary/30",
  analytics_viewer: "bg-base-200 text-base-content/80 border-base-300",
};

interface AdminRoleBadgeProps {
  role: string;
  compact?: boolean;
  inactive?: boolean;
}

export const AdminRoleBadge: React.FC<AdminRoleBadgeProps> = ({
  role,
  compact = false,
  inactive = false,
}) => {
  const meta = getRoleMeta(role);
  const label = compact ? meta.shortLabel : meta.label;

  return (
    <span
      title={meta.description}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap transition-opacity ${
        ROLE_STYLES[role] || "bg-base-200 text-base-content/75 border-base-300"
      } ${inactive ? "opacity-55" : ""}`}
    >
      {meta.exclusive ? (
        <ShieldAlert className="size-3 shrink-0" />
      ) : (
        <ShieldCheck className="size-3 shrink-0 opacity-75" />
      )}
      <span>{label}</span>
    </span>
  );
};
