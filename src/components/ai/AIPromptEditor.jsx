import React from "react";
import { X, Sparkles, Loader2 } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "../chat-ui";

export const AIPromptEditor = ({
  value,
  onChange,
  onSubmit,
  placeholder = "Describe what you would like to generate or improve…",
  loading = false,
  submitLabel = "Generate",
  maxLength = 2000,
  minRows = 3,
  clearable = true,
  extraControls,
  disabled = false,
  className = "",
}) => {
  const currentLength = (value || "").trim().length;

  return (
    <div
      className={`flex flex-col rounded-2xl border border-base-300/80 bg-base-100 p-3 sm:p-4 shadow-2xs transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10 ${className}`}
    >
      <div className="relative w-full">
        <textarea
          rows={minRows}
          value={value}
          maxLength={maxLength}
          disabled={disabled || loading}
          onChange={(e) => onChange && onChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !disabled && !loading) {
              e.preventDefault();
              onSubmit && onSubmit();
            }
          }}
          placeholder={placeholder}
          className="w-full resize-none bg-transparent text-xs sm:text-sm text-base-content placeholder:text-base-content/40 focus:outline-none leading-relaxed"
        />
        {clearable && value && !loading && (
          <button
            type="button"
            onClick={() => onChange && onChange("")}
            className="absolute top-0 right-0 p-1 text-base-content/40 hover:text-base-content transition-colors rounded-lg cursor-pointer"
            aria-label="Clear text"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <div className="mt-3 pt-2.5 border-t border-base-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          {extraControls}
          <span className="text-[11px] text-base-content/45 tabular-nums">
            {currentLength} / {maxLength}
          </span>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <PrimaryButton
            size="sm"
            onClick={onSubmit}
            loading={loading}
            disabled={disabled || !value.trim()}
            icon={Sparkles}
          >
            {submitLabel}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
};

export default AIPromptEditor;
