import { useCallback, useEffect, useState } from "react";
import {
  Laptop,
  Smartphone,
  Monitor,
  RefreshCw,
  Trash2,
  ShieldCheck,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import SettingsCard from "../settings/common/SettingsCard";
import {
  getTrustedDevicesApi,
  removeTrustedDeviceApi,
} from "../../lib/e2ee/e2ee.api.js";
import { getDeviceId } from "../../lib/e2ee/e2eeDevice.js";
import { e2eeManager } from "../../lib/e2ee/e2eeManager.js";
import { useAuthStore } from "../../store/useAuthStore.js";
import { customToast } from "../toast";

const formatLastActive = (iso) => {
  if (!iso) return "Active recently";
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000),
  );
  if (diffSec < 60) return "Active just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Active ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Active ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `Active ${days}d ago`;
  return `Last seen ${new Date(iso).toLocaleDateString()}`;
};

const parsePlatformDisplay = (device) => {
  const platform = String(device?.platform || "").toLowerCase();
  const ua = String(device?.userAgent || device?.name || "").toLowerCase();

  let browser = "Browser";
  if (ua.includes("edg")) browser = "Edge";
  else if (ua.includes("chrome")) browser = "Chrome";
  else if (ua.includes("firefox")) browser = "Firefox";
  else if (ua.includes("safari")) browser = "Safari";

  let os = "Unknown OS";
  if (platform === "android" || ua.includes("android")) os = "Android";
  else if (platform === "ios" || ua.includes("iphone") || ua.includes("ipad"))
    os = "iOS";
  else if (ua.includes("linux")) os = "Linux";
  else if (ua.includes("windows") || ua.includes("win")) os = "Windows";
  else if (ua.includes("mac")) os = "macOS";

  const typeLabel =
    platform === "android" || platform === "ios" ? "Mobile app" : "Web";

  return {
    typeLabel,
    browser,
    os,
    isMobile: platform === "android" || platform === "ios",
  };
};

export function TrustedDevicesSection() {
  const logout = useAuthStore((s) => s.logout);
  const currentDeviceId = getDeviceId();

  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [removingId, setRemovingId] = useState(null);

  const loadDevices = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      const list = await getTrustedDevicesApi(getDeviceId());
      setDevices(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Could not load your trusted devices right now.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();

    const handleRefresh = () => void loadDevices({ silent: true });
    window.addEventListener("chatty:device-registered", handleRefresh);
    window.addEventListener("chatty:device-revoked", handleRefresh);
    window.addEventListener("chatty:device-rotated", handleRefresh);
    window.addEventListener("chatty:sessions-changed", handleRefresh);

    return () => {
      window.removeEventListener("chatty:device-registered", handleRefresh);
      window.removeEventListener("chatty:device-revoked", handleRefresh);
      window.removeEventListener("chatty:device-rotated", handleRefresh);
      window.removeEventListener("chatty:sessions-changed", handleRefresh);
    };
  }, [loadDevices]);

  const handleConfirmRemove = async () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    const targetId = target.id || target.deviceId;
    const isSelf = Boolean(target.current || target.deviceId === currentDeviceId);

    setRemovingId(targetId);
    try {
      await removeTrustedDeviceApi(targetId, currentDeviceId);
      setDevices((prev) =>
        prev.filter((d) => (d.id || d.deviceId) !== targetId && d.deviceId !== target.deviceId),
      );
      setConfirmTarget(null);
      customToast.success(
        isSelf ? "This device was removed." : "Device removed.",
      );
      if (isSelf) {
        e2eeManager.handleDeviceRevocation(target.deviceId);
        await logout?.();
      } else {
        void loadDevices({ silent: true });
      }
    } catch (err) {
      customToast.error(
        err?.response?.data?.message || "Could not remove this device.",
      );
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <>
      <SettingsCard
        title="Trusted Devices"
        subtitle="Devices signed in and approved to view your chats."
        headerAction={
          <button
            type="button"
            onClick={() => void loadDevices({ silent: true })}
            disabled={loading || refreshing}
            className="btn btn-ghost btn-xs gap-1.5"
            aria-label="Refresh trusted devices"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        }
      >
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-base-content/60">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading devices...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/10 p-4 text-sm text-error">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadDevices()}
              className="btn btn-outline btn-error btn-xs self-start sm:self-auto"
            >
              Retry
            </button>
          </div>
        ) : devices.length === 0 ? (
          <div className="py-6 text-center text-sm text-base-content/60">
            No trusted devices registered yet.
          </div>
        ) : (
          <div className="divide-y divide-base-300/70">
            {devices.map((device) => {
              const isSelf = Boolean(
                device.current || device.deviceId === currentDeviceId,
              );
              const meta = parsePlatformDisplay(device);
              const Icon = meta.isMobile
                ? Smartphone
                : device.platform === "web"
                  ? Laptop
                  : Monitor;

              return (
                <div
                  key={device.id || device.deviceId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isSelf
                          ? "bg-primary/15 text-primary"
                          : "bg-base-200 text-base-content/75"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm text-base-content truncate">
                          {device.deviceName || device.name || `${meta.browser} on ${meta.os}`}
                        </span>
                        {isSelf && (
                          <span className="badge badge-primary badge-xs font-medium">
                            This device
                          </span>
                        )}
                        {device.trusted !== false && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success">
                            <ShieldCheck className="h-3 w-3" />
                            <span>Trusted</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-base-content/65">
                        {meta.typeLabel} · {meta.os} ·{" "}
                        {formatLastActive(device.lastActive || device.lastActiveAt)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setConfirmTarget(device)}
                    className="btn btn-ghost btn-xs text-error hover:bg-error/10 gap-1.5 self-end sm:self-auto"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isSelf ? "Remove this device" : "Remove"}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </SettingsCard>

      {confirmTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-remove-device-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error/15 text-error">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="confirm-remove-device-title"
                  className="font-semibold text-base text-base-content"
                >
                  Remove this device?
                </h3>
                <p className="text-xs text-base-content/75 leading-relaxed">
                  {confirmTarget.current ||
                  confirmTarget.deviceId === currentDeviceId
                    ? "Removing your current device will sign you out immediately and revoke access on this browser."
                    : `"${confirmTarget.deviceName || confirmTarget.name || "This device"}" will be signed out immediately and will need approval again to access chats.`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(removingId)}
                onClick={() => setConfirmTarget(null)}
                className="btn btn-ghost btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(removingId)}
                onClick={() => void handleConfirmRemove()}
                className="btn btn-error btn-sm gap-1.5"
              >
                {removingId ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                <span>{removingId ? "Removing..." : "Yes, remove"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default TrustedDevicesSection;
