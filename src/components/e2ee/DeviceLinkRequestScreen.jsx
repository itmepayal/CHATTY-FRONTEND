import { useEffect, useState, useRef } from "react";
import { Smartphone, ChevronDown, ChevronUp, KeyRound, X } from "lucide-react";
import { useE2EE } from "../../hooks/useE2EE.js";
import { useAuthStore } from "../../store/useAuthStore.js";
import { E2EERestoreModal } from "./E2EERestoreModal.jsx";
import { E2EEResetModal } from "./E2EEResetModal.jsx";
import DeviceLinkStatusBanner from "./DeviceLinkStatusBanner.jsx";
import DeviceLinkSuccessScreen from "./DeviceLinkSuccessScreen.jsx";
import DeviceLinkErrorState from "./DeviceLinkErrorState.jsx";

export function DeviceLinkRequestScreen({
  deniedNotice = null,
  onClearDeniedNotice = null,
} = {}) {
  const logout = useAuthStore((s) => s.logout);
  const {
    isReady,
    isDeviceRevoked,
    newDeviceLinkRequest,
    newDeviceLinkState,
    newDeviceLinkError,
    hasTrustedDevices,
    initiateNewDeviceLinkRequest,
    pollNewDeviceLinkStatus,
    cancelNewDeviceLinkRequest,
  } = useE2EE();

  const effectiveState = deniedNotice
    ? "denied"
    : isDeviceRevoked
      ? "revoked"
      : newDeviceLinkState;
  const effectiveError =
    deniedNotice ||
    (isDeviceRevoked
      ? "This device was removed from your trusted devices. Sign back in to continue."
      : newDeviceLinkError);

  const [fallbackExpanded, setFallbackExpanded] = useState(
    hasTrustedDevices === false,
  );
  const [userToggledFallback, setUserToggledFallback] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const initiatedRef = useRef(false);

  useEffect(() => {
    if (!userToggledFallback && hasTrustedDevices === false) {
      setFallbackExpanded(true);
    }
  }, [hasTrustedDevices, userToggledFallback]);

  useEffect(() => {
    if (isReady || deniedNotice || isDeviceRevoked || initiatedRef.current) return;
    if (newDeviceLinkState === "idle") {
      initiatedRef.current = true;
      void initiateNewDeviceLinkRequest().catch(() => {});
    }
  }, [isReady, deniedNotice, isDeviceRevoked, newDeviceLinkState, initiateNewDeviceLinkRequest]);

  useEffect(() => {
    if (effectiveState !== "pending") return undefined;

    const doPoll = () => {
      void pollNewDeviceLinkStatus().catch(() => {});
    };

    const intervalId = setInterval(doPoll, 4000);
    const onSocketConnected = () => doPoll();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        doPoll();
      }
    };

    window.addEventListener("chatty:socket-connected", onSocketConnected);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener("chatty:socket-connected", onSocketConnected);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [effectiveState, pollNewDeviceLinkStatus]);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await cancelNewDeviceLinkRequest();
      await logout?.();
    } finally {
      setCancelling(false);
    }
  };

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await initiateNewDeviceLinkRequest({ force: true });
    } catch {
      // handled in manager state
    } finally {
      setRetrying(false);
    }
  };

  const handleBackToLogin = async () => {
    onClearDeniedNotice?.();
    await cancelNewDeviceLinkRequest().catch(() => {});
    await logout?.();
  };

  return (
    <div className="min-h-screen bg-base-100 text-base-content flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-base-300 bg-base-100 p-6 sm:p-8 shadow-xl space-y-6">
        {(effectiveState === "approved" || isReady) &&
        !deniedNotice &&
        !isDeviceRevoked ? (
          <DeviceLinkSuccessScreen />
        ) : effectiveState === "denied" ||
          effectiveState === "revoked" ||
          effectiveState === "expired" ||
          effectiveState === "error" ? (
          <DeviceLinkErrorState
            variant={effectiveState}
            message={effectiveError}
            retrying={retrying}
            onRetry={
              effectiveState !== "denied" && effectiveState !== "revoked"
                ? handleRetry
                : undefined
            }
            onBackToLogin={handleBackToLogin}
          />
        ) : (
          <>
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Smartphone className="h-8 w-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold text-base-content">
                  Waiting for approval on your other device...
                </h1>
                <p className="text-sm text-base-content/70 leading-relaxed">
                  {hasTrustedDevices === false
                    ? "We couldn't find another active device right now. Use the option below to restore access on this browser."
                    : "Open Chatty on a device you've already signed into and tap Yes, approve to open your chats here."}
                </p>
              </div>
            </div>

            <DeviceLinkStatusBanner
              state={effectiveState}
              expiresAt={newDeviceLinkRequest?.expiresAt}
              trustedDeviceCount={
                newDeviceLinkRequest?.trustedDeviceCount ?? null
              }
            />

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleCancel()}
                disabled={cancelling}
                className="btn btn-ghost btn-sm w-full gap-1.5 text-base-content/75 border border-base-300"
              >
                <X className="h-4 w-4" />
                <span>{cancelling ? "Cancelling..." : "Cancel"}</span>
              </button>
            </div>
          </>
        )}

        {effectiveState !== "approved" &&
          !deniedNotice &&
          !isDeviceRevoked &&
          !isReady && (
          <div className="border-t border-base-300 pt-4 space-y-3">
            <button
              type="button"
              onClick={() => {
                setUserToggledFallback(true);
                setFallbackExpanded((v) => !v);
              }}
              className="flex w-full items-center justify-between text-xs font-medium text-base-content/70 hover:text-base-content transition-colors"
            >
              <span>Can&apos;t access your other device?</span>
              {fallbackExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {fallbackExpanded && (
              <div className="rounded-xl border border-base-300 bg-base-200/60 p-4 space-y-3">
                <p className="text-xs text-base-content/75 leading-relaxed">
                  If your old phone or browser isn&apos;t available, you can verify
                  this device with your saved backup phrase instead.
                </p>
                <button
                  type="button"
                  onClick={() => setRestoreOpen(true)}
                  className="btn btn-outline btn-sm w-full gap-2"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Use backup phrase</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <E2EERestoreModal
        isOpen={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        onOpenReset={() => {
          setRestoreOpen(false);
          setResetOpen(true);
        }}
      />

      <E2EEResetModal
        isOpen={resetOpen}
        onClose={() => setResetOpen(false)}
      />
    </div>
  );
}

export default DeviceLinkRequestScreen;
