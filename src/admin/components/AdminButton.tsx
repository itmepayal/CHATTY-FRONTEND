import React from "react";

export type AdminButtonVariant =
  | "primary"
  | "secondary"
  | "danger"
  | "warning"
  | "ghost"
  | "outline"
  | "icon";

interface AdminButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AdminButtonVariant;
  size?: "xs" | "sm" | "md";
  loading?: boolean;
}

const VARIANT_CLASSES: Record<AdminButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  danger: "btn-error",
  warning: "btn-warning",
  ghost: "btn-ghost border border-base-300/75",
  outline: "btn-outline border-base-300",
  icon: "btn-ghost btn-square border border-base-300/75",
};

const SIZE_CLASSES: Record<"xs" | "sm" | "md", string> = {
  xs: "btn-xs h-7 min-h-7 rounded-lg text-xs",
  sm: "btn-sm h-8 min-h-8 rounded-xl text-xs",
  md: "btn-md h-9 min-h-9 rounded-xl text-sm",
};

export const AdminButton: React.FC<AdminButtonProps> = ({
  variant = "outline",
  size = "sm",
  loading = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`btn font-semibold gap-1.5 admin-focus-ring ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading && <span className="loading loading-spinner loading-xs" />}
      {children}
    </button>
  );
};
