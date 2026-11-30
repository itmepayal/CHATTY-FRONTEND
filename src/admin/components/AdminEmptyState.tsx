import React from "react";
import { Inbox } from "lucide-react";

interface AdminEmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export const AdminEmptyState: React.FC<AdminEmptyStateProps> = ({
  title = "No records found",
  description = "Adjust filters or wait for real platform activity to appear.",
  icon,
  action,
}) => {
  return (
    <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 py-12 px-6 text-center flex flex-col items-center justify-center gap-3">
      <div className="size-12 rounded-2xl bg-base-200 flex items-center justify-center text-base-content/50">
        {icon || <Inbox className="size-6" />}
      </div>
      <div className="max-w-sm space-y-1">
        <p className="font-semibold text-base-content text-sm">{title}</p>
        <p className="text-xs text-base-content/60">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
};
