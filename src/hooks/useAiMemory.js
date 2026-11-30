import { useCallback, useEffect, useState } from "react";
import { axiosInstance } from "../lib/axios.js";
import { getAiErrorMessage } from "../lib/aiErrors.js";

const unwrap = (response) => response?.data?.data ?? {};

export async function clearAiClientCaches() {
  try {
    Object.keys(localStorage).filter((key) => /^(chatty-ai-|ai-)/i.test(key)).forEach((key) => localStorage.removeItem(key));
  } catch { /* storage may be unavailable */ }
  try {
    const dbs = await indexedDB.databases?.();
    await Promise.all((dbs || []).filter((db) => /(^|[-_])(ai|search-index)([-_]|$)/i.test(db.name || "")).map((db) => new Promise((resolve) => {
      const request = indexedDB.deleteDatabase(db.name);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    })));
  } catch { /* IndexedDB may be unavailable */ }
  window.dispatchEvent(new CustomEvent("chatty:ai-data-purged"));
  const { useAiStore } = await import("../store/useAiStore.js");
  useAiStore.setState({ conversations: [], activeConversation: null, result: null });
}

export function useAiMemory() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(unwrap(await axiosInstance.get("/ai/memory"))); }
    catch (e) { setError(getAiErrorMessage(e, "Could not load AI privacy data.")); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const setEnabled = useCallback(async (memoryEnabled) => {
    try { await axiosInstance.patch("/ai/memory/settings", { memoryEnabled }); await load(); return true; }
    catch (e) { setError(getAiErrorMessage(e, "Could not update memory setting.")); return false; }
  }, [load]);
  const saveItem = useCallback(async ({ key, value }) => {
    await axiosInstance.post("/ai/memory/items", { key, value }); await load();
  }, [load]);
  const removeItem = useCallback(async (id) => {
    await axiosInstance.delete(`/ai/memory/items/${id}`); await load();
  }, [load]);
  const exportData = useCallback(async () => {
    const payload = unwrap(await axiosInstance.get("/ai/memory/export"));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "chatty-ai-data.json"; anchor.click();
    URL.revokeObjectURL(url);
  }, []);
  const purge = useCallback(async (options) => {
    const result = unwrap(await axiosInstance.delete("/ai/memory", { data: { confirmation: "DELETE", ...options } }));
    await clearAiClientCaches();
    if (options?.tasksReminders) {
      const { useAiStore } = await import("../store/useAiStore.js");
      useAiStore.setState({ tasks: [], dailyDigest: null });
    }
    await load();
    return result;
  }, [load]);
  return { data, loading, error, load, setEnabled, saveItem, removeItem, exportData, purge };
}
