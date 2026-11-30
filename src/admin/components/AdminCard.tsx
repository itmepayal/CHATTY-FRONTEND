import React from "react";

interface AdminCardProps {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  subtle?: boolean;
}

export const AdminCard: React.FC<AdminCardProps> = ({
  title,
  subtitle,
  actions,
  children,
  className = "",
  bodyClassName = "",
  subtle = false,
}) => {
  return (
    <section
      className={`${subtle ? "admin-surface-subtle" : "admin-surface"} p-4 sm:p-5 space-y-4 ${className}`}
    >
      {(title || subtitle || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-base-300/65">
          <div className="min-w-0">
            {title && (
              <h2 className="text-sm font-bold text-base-content tracking-tight truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-base-content/60 mt-0.5">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
};
