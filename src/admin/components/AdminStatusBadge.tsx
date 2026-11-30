import React from "react";

interface AdminStatusBadgeProps {
  status?: string | null;
  className?: string;
}

const BADGE_VARIANTS: Record<string, { badge: string; dot: string }> = {
  active: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  healthy: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  connected: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  completed: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  approved: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  published: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  success: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  sent: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  reviewed: { badge: "bg-info/12 text-info border-info/25", dot: "bg-info" },
  info: { badge: "bg-info/12 text-info border-info/25", dot: "bg-info" },
  low: { badge: "bg-base-200 text-base-content/80 border-base-300", dot: "bg-base-content/50" },
  medium: { badge: "bg-info/12 text-info border-info/25", dot: "bg-info" },
  action_taken: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  under_review: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  pending: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  flagged: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  degraded: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  suspended: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  high: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  banned: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  rejected: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  failed: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  failure: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  denied: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  revoked: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  disconnected: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  down: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  critical: { badge: "bg-error/12 text-error border-error/25", dot: "bg-error" },
  pending_delivery: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  not_configured: { badge: "bg-base-200 text-base-content/65 border-base-300", dot: "bg-base-content/40" },
  draft: { badge: "bg-info/12 text-info border-info/25", dot: "bg-info" },
  disabled: { badge: "bg-warning/12 text-warning border-warning/30", dot: "bg-warning" },
  archived: { badge: "bg-base-200 text-base-content/65 border-base-300", dot: "bg-base-content/40" },
  restored: { badge: "bg-success/12 text-success border-success/25", dot: "bg-success" },
  manual: { badge: "bg-primary/12 text-primary border-primary/25", dot: "bg-primary" },
  automatic: { badge: "bg-info/12 text-info border-info/25", dot: "bg-info" },
};

export const AdminStatusBadge: React.FC<AdminStatusBadgeProps> = ({
  status,
  className = "",
}) => {
  const key = String(status || "unknown").toLowerCase();
  const style = BADGE_VARIANTS[key] || {
    badge: "bg-base-200 text-base-content/75 border-base-300",
    dot: "bg-base-content/45",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize whitespace-nowrap ${style.badge} ${className}`}
    >
      <span className={`size-1.5 rounded-full shrink-0 ${style.dot}`} />
      {key.replace(/_/g, " ")}
    </span>
  );
};
