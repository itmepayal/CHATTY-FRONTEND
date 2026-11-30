import { useCallback, useEffect, useRef, useState } from "react";
import { axiosInstance } from "../lib/axios.js";
import { getAiErrorMessage } from "../lib/aiErrors.js";

const messageOf = (error) => getAiErrorMessage(error, "Task extraction failed. Please try again.");

export const useExtractTasks = () => {
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [candidates, setCandidates] = useState([]);
  const [isEmpty, setIsEmpty] = useState(false);
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const extract = useCallback(async ({ text }) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus("extracting"); setError(""); setCandidates([]); setIsEmpty(false);
    try {
      const response = await axiosInstance.post("/ai/extract-tasks", {
        text,
        timezone: "Asia/Calcutta",
        currentDateTime: new Date().toISOString(),
      }, { signal: controller.signal });
      if (controller.signal.aborted) return null;
      const data = response.data?.data ?? response.data;
      setCandidates(data.tasks || []);
      setIsEmpty(Boolean(data.isEmpty));
      setStatus(data.isEmpty ? "empty-result" : "preview");
      return data;
    } catch (e) {
      if (e?.code === "ERR_CANCELED" || controller.signal.aborted) return null;
      setError(messageOf(e)); setStatus("error"); return null;
    }
  }, []);

  return { status, error, candidates, isEmpty, extract, markSaved: () => { setStatus("saved"); setCandidates([]); setIsEmpty(false); }, reset: () => { controllerRef.current?.abort(); setStatus("idle"); setError(""); setCandidates([]); setIsEmpty(false); } };
};

export default useExtractTasks;
