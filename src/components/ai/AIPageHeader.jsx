import React from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { IconButton } from "../chat-ui";

export const AIPageHeader = ({
  title,
  subtitle,
  badge,
  onBack,
  actions,
  className = "",
}) => {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-base-200 shrink-0 ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {onBack && (
          <IconButton
            icon={ArrowLeft}
            label="Back to AI Studio Overview"
            size="sm"
            variant="ghost"
            onClick={onBack}
            className="shrink-0"
          />
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base sm:text-lg font-bold text-base-content tracking-tight truncate">
              {title}
            </h1>
            {badge && (
              <span className="badge badge-sm bg-primary/15 text-primary border border-primary/30 font-bold px-2 rounded-full">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-base-content/60 truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          {actions}
        </div>
      )}
    </div>
  );
};

export default AIPageHeader;
