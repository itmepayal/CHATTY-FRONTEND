import { usePlatformConfigStore } from "../store/usePlatformConfigStore.js";

/**
 * Pure selector deriving the canonical registration UI state:
 * - "open"    => status === "ready" && registrationEnabled === true
 * - "closed"  => status === "ready" && registrationEnabled === false
 * - "unknown" => loading, error, or null
 */
export const selectRegistrationState = (state) => {
  if (state?.status !== "ready") return "unknown";
  if (state?.config?.registrationEnabled === true) return "open";
  if (state?.config?.registrationEnabled === false) return "closed";
  return "unknown";
};

export const useRegistrationState = () =>
  usePlatformConfigStore(selectRegistrationState);

export default useRegistrationState;
