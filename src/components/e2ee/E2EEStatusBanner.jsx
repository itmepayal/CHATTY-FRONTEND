import { useE2EE } from "../../hooks/useE2EE.js";
import { ShieldAlert, RotateCcw } from "lucide-react";

export function E2EEStatusBanner() {
  const { isDeviceRevoked, refresh } = useE2EE();

  if (!isDeviceRevoked) {
    return null;
  }

  return (
    <div className="bg-error/15 border-b border-error/30 px-4 py-2.5 text-sm">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-error-content dark:text-error">
          <ShieldAlert className="h-4 w-4 shrink-0 text-error" />
          <p className="text-xs sm:text-sm font-medium leading-tight">
            This device was removed from your trusted devices. Sign back in to continue.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refresh?.()}
          className="btn btn-error btn-xs gap-1.5 self-end sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>
    </div>
  );
}

export default E2EEStatusBanner;
