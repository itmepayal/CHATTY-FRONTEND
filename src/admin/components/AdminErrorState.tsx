import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

interface AdminErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

export const AdminErrorState: React.FC<AdminErrorStateProps> = ({
  message = "Failed to load requested data from server.",
  onRetry,
}) => {
  return (
    <div className="rounded-2xl border border-error/30 bg-error/5 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertCircle className="size-5 text-error shrink-0 mt-0.5" />
        <div>
          <h4 className="text-sm font-semibold text-base-content">Data Request Failed</h4>
          <p className="text-xs text-base-content/70 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="btn btn-sm btn-outline rounded-xl shrink-0"
        >
          <RefreshCw className="size-3.5" />
          Retry
        </button>
      )}
    </div>
  );
};
