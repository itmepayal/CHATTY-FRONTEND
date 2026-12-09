import { useEffect, useState, useCallback } from "react";
import { ShieldCheck } from "lucide-react";
import { useE2EE } from "../../hooks/useE2EE.js";
import PendingDeviceRequestCard from "./PendingDeviceRequestCard.jsx";

export function DeviceLinkApprovalModal() {
  const {
    isReady,
    pendingApprovalRequests = [],
    refreshPendingApprovalRequests,
    approveNewDeviceRequest,
    denyNewDeviceRequest,
  } = useE2EE();

  const [loadingMap, setLoadingMap] = useState({});
  const [errorMap, setErrorMap] = useState({});
  const [, setClockTick] = useState(0);

  const syncPending = useCallback(() => {
    if (!isReady) return;
    void refreshPendingApprovalRequests?.();
  }, [isReady, refreshPendingApprovalRequests]);

  useEffect(() => {
    if (!isReady) return undefined;
    syncPending();

    const onSocketConnected = () => syncPending();
    const onFocus = () => syncPending();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        syncPending();
      }
    };

    window.addEventListener("chatty:socket-connected", onSocketConnected);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("chatty:socket-connected", onSocketConnected);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isReady, syncPending]);

  // Prune auto-expired requests locally on a 5-second cadence
  const activeRequests = pendingApprovalRequests.filter((req) => {
    if (!req?.expiresAt) return true;
    return new Date(req.expiresAt).getTime() > Date.now();
  });

  useEffect(() => {
    if (!activeRequests.length) return undefined;
    const timer = setInterval(() => setClockTick((t) => t + 1), 5000);
    return () => clearInterval(timer);
  }, [activeRequests.length]);

  if (!isReady || activeRequests.length === 0) {
    return null;
  }

  const currentRequest = activeRequests[0];
  const requestId = currentRequest.requestId || currentRequest.id;
  const loadingAction = loadingMap[requestId] || null;
  const errorMessage = errorMap[requestId] || null;

  const handleApprove = async (request) => {
    const id = request.requestId || request.id;
    setErrorMap((prev) => ({ ...prev, [id]: null }));
    setLoadingMap((prev) => ({ ...prev, [id]: "approve" }));
    try {
      await approveNewDeviceRequest(request);
    } catch (err) {
      const status = err?.response?.status;
      let msg =
        err?.response?.data?.message ||
        err?.message ||
        "Could not approve right now. Please try again.";
      if (status === 410 || status === 409) {
        msg = "This request was already handled or expired.";
        void refreshPendingApprovalRequests?.();
      }
      setErrorMap((prev) => ({ ...prev, [id]: msg }));
    } finally {
      setLoadingMap((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }
  };

  const handleDeny = async (request) => {
    const id = request.requestId || request.id;
    setErrorMap((prev) => ({ ...prev, [id]: null }));
    setLoadingMap((prev) => ({ ...prev, [id]: "deny" }));
    try {
      await denyNewDeviceRequest(request);
    } catch (err) {
      const status = err?.response?.status;
      let msg =
        err?.response?.data?.message ||
        err?.message ||
        "Could not deny right now. Please try again.";
      if (status === 410 || status === 409) {
        msg = "This request was already handled or expired.";
        void refreshPendingApprovalRequests?.();
      }
      setErrorMap((prev) => ({ ...prev, [id]: msg }));
    } finally {
      setLoadingMap((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }
  };

  const deviceSummary = [
    currentRequest.deviceName || currentRequest.platform || "New device",
    currentRequest.location,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-device-approval-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-base-300 bg-base-100 p-6 shadow-2xl space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="new-device-approval-title"
                className="text-lg font-semibold text-base-content"
              >
                Is this you?
              </h2>
              {activeRequests.length > 1 && (
                <span className="badge badge-primary badge-sm">
                  1 of {activeRequests.length}
                </span>
              )}
            </div>
            <p className="text-sm text-base-content/75 leading-relaxed">
              {deviceSummary
                ? `Someone signed in on ${deviceSummary}. Approve this login to open your chats there.`
                : "A new device is asking to sign in to your account."}
            </p>
          </div>
        </div>

        <PendingDeviceRequestCard
          request={currentRequest}
          onApprove={handleApprove}
          onDeny={handleDeny}
          loadingAction={loadingAction}
          error={errorMessage}
        />
      </div>
    </div>
  );
}

export default DeviceLinkApprovalModal;
