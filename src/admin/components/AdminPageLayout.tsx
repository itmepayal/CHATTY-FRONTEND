import React from "react";
import { AdminPageHeader } from "./AdminPageHeader";

interface AdminPageLayoutProps {
  title?: string;
  description?: string;
  eyebrow?: string;
  badge?: React.ReactNode;
  meta?: React.ReactNode;
  backTo?: { label: string; to: string };
  actions?: React.ReactNode;
  toolbar?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Global Enterprise Admin Page container ensuring identical horizontal alignment,
 * vertical rhythm, header positioning, and responsive behavior across all admin routes.
 */
export const AdminPageLayout: React.FC<AdminPageLayoutProps> = ({
  title,
  description,
  eyebrow,
  badge,
  meta,
  backTo,
  actions,
  toolbar,
  children,
  className = "",
}) => {
  return (
    <div className={`admin-page-stack w-full min-w-0 ${className}`}>
      {title && (
        <AdminPageHeader
          title={title}
          description={description}
          eyebrow={eyebrow}
          badge={badge}
          meta={meta}
          backTo={backTo}
          actions={actions}
        />
      )}
      {toolbar && <div className="admin-toolbar">{toolbar}</div>}
      <div className="admin-page-stack w-full min-w-0">{children}</div>
    </div>
  );
};
