import { Laptop, Smartphone, MapPin, Clock, Loader2, Check, X, AlertCircle } from "lucide-react";

const formatRelativeTime = (isoDate) => {
  if (!isoDate) return "just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 45) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(isoDate).toLocaleDateString();
};

const formatPlatformLabel = (platform) => {
  const value = String(platform || "").toLowerCase();
  if (value === "android") return "Android";
  if (value === "ios") return "iOS";
  if (value === "web") return "Web browser";
  return platform || "Unknown device";
};

export function PendingDeviceRequestCard({
  request,
  onApprove,
  onDeny,
  loadingAction = null,
  error = null,
}) {
  if (!request) return null;

  const isMobile = ["android", "ios"].includes(
    String(request.platform || "").toLowerCase(),
  );
  const DeviceIcon = isMobile ? Smartphone : Laptop;
  const deviceLabel =
    request.deviceName || formatPlatformLabel(request.platform);
  const locationText = request.location || "Approximate location unavailable";
  const timeText = formatRelativeTime(request.createdAt);
  const isBusy = Boolean(loadingAction);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-base-300 bg-base-200/70 p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <DeviceIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-base-content truncate">
              {deviceLabel}
            </p>
            <p className="text-xs text-base-content/70">
              {formatPlatformLabel(request.platform)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-base-content/75 border-t border-base-300/70 pt-2.5">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-base-content/60" />
            <span>{locationText}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-base-content/60" />
            <span>{timeText}</span>
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-error/30 bg-error/10 px-3 py-2.5 text-xs text-error"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDeny?.(request)}
          className="btn btn-outline btn-error gap-2"
        >
          {loadingAction === "deny" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <X className="h-4 w-4" />
          )}
          <span>{loadingAction === "deny" ? "Denying..." : "No, deny"}</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onApprove?.(request)}
          className="btn btn-primary gap-2"
        >
          {loadingAction === "approve" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          <span>
            {loadingAction === "approve" ? "Approving..." : "Yes, approve"}
          </span>
        </button>
      </div>
    </div>
  );
}

export default PendingDeviceRequestCard;
