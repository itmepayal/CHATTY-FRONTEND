import { useCallback, useEffect, useState } from "react";
import { axiosInstance } from "../lib/axios.js";

const dataOf = (response) => response.data?.data ?? response.data;
const errorOf = (error) => error?.response?.data?.message || error?.message || "Task request failed.";

export const useTasks = () => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async (signal) => {
    setLoading(true); setError("");
    try { const res = await axiosInstance.get("/tasks", { signal }); setTasks(dataOf(res) || []); }
    catch (e) { if (e?.code !== "ERR_CANCELED") setError(errorOf(e)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => { const controller = new AbortController(); refresh(controller.signal); return () => controller.abort(); }, [refresh]);
  const create = useCallback(async (task) => { const res = await axiosInstance.post("/tasks", task); const saved = dataOf(res); setTasks((prev) => prev.some((x) => x._id === saved._id) ? prev : [saved, ...prev]); return saved; }, []);
  const update = useCallback(async (id, patch) => { const res = await axiosInstance.patch(`/tasks/${id}`, patch); const saved = dataOf(res); setTasks((prev) => prev.map((x) => x._id === id ? saved : x)); return saved; }, []);
  const remove = useCallback(async (id) => { await axiosInstance.delete(`/tasks/${id}`); setTasks((prev) => prev.filter((x) => x._id !== id)); }, []);
  return { tasks, loading, error, refresh, create, update, remove };
};

export default useTasks;
