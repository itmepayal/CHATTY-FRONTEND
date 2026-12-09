import { ShieldX, Clock, AlertTriangle, RefreshCw, LogOut } from "lucide-react";

export function DeviceLinkErrorState({
  variant = "error",
  message,
  onRetry,
  onBackToLogin,
  retrying = false,
}) {
  const isDenied = variant === "denied";
  const isRevoked = variant === "revoked";
  const isExpired = variant === "expired";

  const Icon = isDenied || isRevoked ? ShieldX : isExpired ? Clock : AlertTriangle;
  const title = isRevoked
    ? "Device removed from trusted list"
    : isDenied
      ? "Request was denied"
      : isExpired
        ? "Approval timed out"
        : "Could not approve this device";

  const description =
    message ||
    (isRevoked
      ? "This device was removed from your trusted devices. Sign back in to continue."
      : isDenied
        ? "Your other device blocked this login attempt. If that wasn't expected, sign back in and review your trusted devices."
        : isExpired
          ? "No response arrived within 5 minutes. You can send a new approval request."
          : "Something went wrong while verifying this device. Please try again.");

  return (
    <div
      role="alert"
      className="flex flex-col items-center text-center py-5 space-y-4"
    >
      <div
        className={`flex h-14 w-14 items-center justify-center rounded-full ${
          isDenied || isRevoked
            ? "bg-error/15 text-error"
            : isExpired
              ? "bg-warning/15 text-warning"
              : "bg-error/15 text-error"
        }`}
      >
        <Icon className="h-7 w-7" />
      </div>

      <div className="space-y-1.5 max-w-sm">
        <h2 className="text-lg font-semibold text-base-content">{title}</h2>
        <p className="text-sm text-base-content/70 leading-relaxed">
          {description}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {!isDenied && !isRevoked && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="btn btn-primary btn-sm gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} />
            <span>{retrying ? "Sending..." : "Try again"}</span>
          </button>
        )}

        {onBackToLogin && (
          <button
            type="button"
            onClick={onBackToLogin}
            className={`btn btn-sm gap-2 ${
              isDenied || isRevoked ? "btn-primary" : "btn-ghost border border-base-300"
            }`}
          >
            <LogOut className="h-4 w-4" />
            <span>Back to login</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default DeviceLinkErrorState;
