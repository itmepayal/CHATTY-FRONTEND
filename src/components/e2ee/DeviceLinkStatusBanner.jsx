import { useEffect, useState } from "react";
import { Loader2, Clock, CheckCircle2, ShieldAlert } from "lucide-react";

const formatCountdown = (msRemaining) => {
  if (!Number.isFinite(msRemaining) || msRemaining <= 0) return "0:00";
  const totalSeconds = Math.ceil(msRemaining / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

export function DeviceLinkStatusBanner({
  state = "pending",
  expiresAt = null,
  trustedDeviceCount = null,
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt || state !== "pending") return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt, state]);

  const remainingMs = expiresAt ? new Date(expiresAt).getTime() - now : null;

  if (state === "approved") {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
        <CheckCircle2 className="h-5 w-5 shrink-0" />
        <span className="font-medium">
          Approved! Finishing setup on this device...
        </span>
      </div>
    );
  }

  if (state === "denied" || state === "expired" || state === "error") {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
        <ShieldAlert className="h-5 w-5 shrink-0" />
        <span className="font-medium">
          {state === "denied"
            ? "Request was denied."
            : state === "expired"
              ? "Approval request timed out."
              : "Could not complete approval."}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm">
      <div className="flex items-center gap-2.5 text-base-content">
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
        <span className="font-medium">
          {state === "approving"
            ? "Preparing your chats..."
            : state === "requesting"
              ? "Sending request to your other device..."
              : trustedDeviceCount === 0
                ? "No active device found to approve right now."
                : "Check your other Chatty phone or browser for the approval prompt."}
        </span>
      </div>
      {state === "pending" && remainingMs !== null && remainingMs > 0 && (
        <div className="inline-flex items-center gap-1 rounded-full bg-base-200 px-2.5 py-0.5 text-xs font-medium text-base-content/75">
          <Clock className="h-3.5 w-3.5" />
          <span>Expires in {formatCountdown(remainingMs)}</span>
        </div>
      )}
    </div>
  );
}

export default DeviceLinkStatusBanner;
