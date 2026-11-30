import { useCallback, useEffect } from "react";
import { useAiStore } from "../store/useAiStore.js";

export function useAiUsage() {
  const usage = useAiStore((state) => state.usage);
  const isLoading = useAiStore((state) => state.isUsageLoading);
  const error = useAiStore((state) => state.usageError);
  const fetchUsage = useAiStore((state) => state.fetchUsage);
  const refresh = useCallback(() => fetchUsage(), [fetchUsage]);
  useEffect(() => {
    refresh();
    const onUpdate = () => refresh();
    window.addEventListener("chatty:ai-usage-updated", onUpdate);
    return () => window.removeEventListener("chatty:ai-usage-updated", onUpdate);
  }, [refresh]);
  return { usage, isLoading, error, refresh };
}
