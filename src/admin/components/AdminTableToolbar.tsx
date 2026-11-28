import React from "react";

interface AdminTableToolbarProps {
  search?: React.ReactNode;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
}

export const AdminTableToolbar: React.FC<AdminTableToolbarProps> = ({
  search,
  filters,
  actions,
}) => {
  return (
    <div className="admin-surface p-3 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
        {search}
        {filters && (
          <div className="flex flex-wrap items-center gap-2">{filters}</div>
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
