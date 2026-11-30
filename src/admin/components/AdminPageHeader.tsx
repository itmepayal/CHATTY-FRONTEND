import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

interface AdminPageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  badge?: React.ReactNode;
  meta?: React.ReactNode;
  backTo?: { label: string; to: string };
  actions?: React.ReactNode;
}

export const AdminPageHeader: React.FC<AdminPageHeaderProps> = ({
  title,
  description,
  eyebrow,
  badge,
  meta,
  backTo,
  actions,
}) => {
  return (
    <header className="flex flex-col gap-3 pb-4 border-b border-base-300/75 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5 min-w-0">
        {backTo && (
          <Link
            to={backTo.to}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-base-content/60 hover:text-primary transition-colors mb-0.5 admin-focus-ring rounded"
          >
            <ArrowLeft className="size-3.5" />
            {backTo.label}
          </Link>
        )}
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {eyebrow}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-base-content">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="text-xs sm:text-sm text-base-content/60 max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
        {meta && (
          <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-[11px] text-base-content/55">
            {meta}
          </div>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
};
