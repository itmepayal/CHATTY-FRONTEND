import { useCallback } from "react";
import { usePlatformConfigStore } from "../store/usePlatformConfigStore.js";
import { useRegistrationState } from "./useRegistrationState.js";

/**
 * Reusable registration access hook backed strictly by `useRegistrationState()`.
 * Fail-closed security rule: `allowed` is `true` ONLY when state === "open".
 */
export const useRegistrationAllowed = () => {
  const registrationState = useRegistrationState();
  const status = usePlatformConfigStore((s) => s.status);
  const loading = usePlatformConfigStore((s) => s.loading);
  const retrying = usePlatformConfigStore((s) => s.retrying);
  const fetchPublicConfig = usePlatformConfigStore((s) => s.fetchPublicConfig);

  const allowed = registrationState === "open";

  const retry = useCallback(
    () => fetchPublicConfig({ force: true, isRetry: true }),
    [fetchPublicConfig],
  );

  return {
    registrationState,
    allowed,
    status,
    loading: Boolean(loading || retrying || status === "loading"),
    retry,
  };
};

export default useRegistrationAllowed;
