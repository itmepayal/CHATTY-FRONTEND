import { Phone, Video, X } from "lucide-react";

/**
 * Reusable calling icon that keeps the original Phone/Video icon visible
 * and overlays a red circular X badge when Audio & Video Calling is disabled.
 */
export function CallFeatureIcon({
  type = "audio",
  icon: CustomIcon,
  disabled = false,
  loading = false,
  className = "size-4",
  badgeClassName = "",
}) {
  const BaseIcon = CustomIcon || (type === "video" ? Video : Phone);

  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0"
      data-calling-disabled={disabled ? "true" : "false"}
      data-calling-loading={loading ? "true" : "false"}
    >
      <BaseIcon
        className={`${className} ${
          disabled ? "opacity-45" : loading ? "opacity-50 animate-pulse" : ""
        }`}
        aria-hidden="true"
      />
      {disabled && (
        <span
          aria-hidden="true"
          className={`absolute -top-1.5 -right-1.5 flex size-3.5 items-center justify-center rounded-full bg-error text-white ring-1 ring-base-100 shadow-xs pointer-events-none ${badgeClassName}`}
        >
          <X className="size-2.5 stroke-[3]" aria-hidden="true" />
        </span>
      )}
    </span>
  );
}

export default CallFeatureIcon;
