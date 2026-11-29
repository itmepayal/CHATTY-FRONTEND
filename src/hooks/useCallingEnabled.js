import { usePlatformConfigStore } from "../store/usePlatformConfigStore.js";
import { customToast as toast } from "../components/toast/customToastService.js";

export const CALLING_DISABLED_MESSAGE =
  "Audio & Video Calling is currently disabled by the administrator.";
export const CALLING_LOADING_MESSAGE = "Checking calling availability...";

/**
 * Derive pure UI/guard state from platformConfig.callsEnabled.
 * Supports true (enabled), false (disabled by admin), and null/undefined (loading/unknown).
 */
export function getCallingFeatureState(callsEnabled) {
  if (callsEnabled === true) {
    return {
      isEnabled: true,
      isDisabled: false,
      isLoading: false,
      canInitiate: true,
      tooltip: null,
    };
  }
  if (callsEnabled === false) {
    return {
      isEnabled: false,
      isDisabled: true,
      isLoading: false,
      canInitiate: false,
      tooltip: CALLING_DISABLED_MESSAGE,
    };
  }
  return {
    isEnabled: false,
    isDisabled: false,
    isLoading: true,
    canInitiate: false,
    tooltip: CALLING_LOADING_MESSAGE,
  };
}

let lastDisabledToastAt = 0;

/**
 * Imperative guard for non-React / store / context call actions.
 * Returns true only when callsEnabled === true.
 */
export function guardCallingAction({ silent = false } = {}) {
  const callsEnabled = usePlatformConfigStore.getState().config?.callsEnabled;
  if (callsEnabled === true) {
    return true;
  }
  if (callsEnabled === false && !silent) {
    const now = Date.now();
    if (now - lastDisabledToastAt > 1500) {
      lastDisabledToastAt = now;
      toast.error(CALLING_DISABLED_MESSAGE);
    }
  }
  return false;
}

/**
 * React hook subscribing to centralized platformConfig.callsEnabled state.
 */
export function useCallingEnabled() {
  const callsEnabled = usePlatformConfigStore(
    (s) => s.config?.callsEnabled ?? null,
  );
  return {
    callsEnabled,
    ...getCallingFeatureState(callsEnabled),
  };
}

export default useCallingEnabled;
