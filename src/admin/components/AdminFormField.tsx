import React from "react";

interface AdminFormFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export const AdminFormField: React.FC<AdminFormFieldProps> = ({
  label,
  required = false,
  hint,
  error,
  children,
  className = "",
}) => {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label className="block text-[11px] font-semibold uppercase tracking-wider text-base-content/70">
        {label}
        {required && <span className="text-error ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] text-error font-medium">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-base-content/55">{hint}</p>
      ) : null}
    </div>
  );
};
