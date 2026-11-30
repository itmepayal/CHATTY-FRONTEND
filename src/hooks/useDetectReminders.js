import { useCallback, useEffect, useRef, useState } from "react";
import { axiosInstance } from "../lib/axios.js";
import { getAiErrorMessage } from "../lib/aiErrors.js";

const errorText = (e) => getAiErrorMessage(e, "Reminder detection failed.");
export const useDetectReminders = () => {
  const [status, setStatus] = useState("idle"); const [error, setError] = useState(""); const [candidates, setCandidates] = useState([]); const controllerRef = useRef(null);
  useEffect(() => () => controllerRef.current?.abort(), []);
  const detect = useCallback(async ({ text, sourceChatId }) => {
    controllerRef.current?.abort(); const controller = new AbortController(); controllerRef.current = controller;
    setStatus("loading"); setError(""); setCandidates([]);
    try { const response = await axiosInstance.post("/ai/detect-reminders", { text, sourceChatId, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Calcutta", currentDateTime: new Date().toISOString() }, { signal: controller.signal }); const data = response.data?.data ?? response.data; if (controller.signal.aborted) return null; setCandidates(data.reminders || []); setStatus(data.isEmpty ? "empty" : "preview"); return data; }
    catch (e) { if (e?.code === "ERR_CANCELED" || controller.signal.aborted) return null; setError(errorText(e)); setStatus("error"); return null; }
  }, []);
  const reset = useCallback(() => { controllerRef.current?.abort(); setStatus("idle"); setError(""); setCandidates([]); }, []);
  return { status, error, candidates, detect, reset, setCandidates };
};
export default useDetectReminders;
