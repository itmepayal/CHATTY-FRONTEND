import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Info, ArrowUpRight } from "lucide-react";

interface AdminStatCardProps {
  title: string;
  value: string | number | null | undefined;
  subtitle?: string;
  icon: React.ReactNode;
  accent?: "primary" | "secondary" | "success" | "warning" | "error" | "info";
  unavailableReason?: string;
  to?: string;
  onClick?: () => void;
}

const ACCENT_MAP: Record<string, string> = {
  primary: "bg-primary/10 text-primary border-primary/20",
  secondary: "bg-secondary/10 text-secondary border-secondary/20",
  success: "bg-success/10 text-success border-success/20",
  warning: "bg-warning/10 text-warning border-warning/20",
  error: "bg-error/10 text-error border-error/20",
  info: "bg-info/10 text-info border-info/20",
};

export const AdminStatCard: React.FC<AdminStatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  accent = "primary",
  unavailableReason,
  to,
  onClick,
}) => {
  const isUnavailable = value === null || value === undefined;
  const isInteractive = Boolean(to || onClick);

  const content = (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.14, ease: "easeOut" }}
      className="admin-surface admin-kpi-card h-full p-4 sm:p-4.5 transition-colors duration-150 hover:border-primary/45 group flex flex-col justify-between gap-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55 truncate">
            {title}
          </p>
          <div className="mt-1.5 flex items-baseline gap-2">
            {isUnavailable ? (
              <span className="text-sm font-semibold text-base-content/50 inline-flex items-center gap-1.5 py-1">
                <Info className="size-3.5 shrink-0" />
                Not Available
              </span>
            ) : (
              <span className="text-2xl font-bold tracking-tight tabular-nums text-base-content">
                {typeof value === "number"
                  ? new Intl.NumberFormat("en-US").format(value)
                  : value}
              </span>
            )}
          </div>
        </div>
        <div
          className={`size-10 shrink-0 rounded-xl border flex items-center justify-center transition-transform duration-150 group-hover:scale-105 ${ACCENT_MAP[accent] || ACCENT_MAP.primary}`}
        >
          {icon}
        </div>
      </div>

      {(subtitle || unavailableReason || isInteractive) && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-base-300/50">
          <p className="text-[11px] text-base-content/60 truncate">
            {isUnavailable ? unavailableReason || "Not tracked by backend" : subtitle}
          </p>
          {isInteractive && (
            <ArrowUpRight className="size-3.5 text-base-content/40 group-hover:text-primary shrink-0 transition-colors" />
          )}
        </div>
      )}
    </motion.div>
  );

  if (to) {
    return (
      <Link to={to} className="block h-full rounded-2xl admin-focus-ring">
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="block w-full h-full text-left rounded-2xl admin-focus-ring cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
};
