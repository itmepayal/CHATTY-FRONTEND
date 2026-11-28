import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

interface AdminPageHeaderProps {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  backTo?: { label: string; to: string };
  actions?: React.ReactNode;
}

export const AdminPageHeader: React.FC<AdminPageHeaderProps> = ({
  title,
  description,
  badge,
  backTo,
  actions,
}) => {
  return (
    <div className="flex flex-col gap-3 pb-4 border-b border-base-300/70 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1 min-w-0">
        {backTo && (
          <Link
            to={backTo.to}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-base-content/60 hover:text-primary transition-colors mb-1"
          >
            <ArrowLeft className="size-3.5" />
            {backTo.label}
          </Link>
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
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};
