import { useCallback, useEffect, useState } from "react";
import { axiosInstance } from "../lib/axios.js";

const unwrap = (r) => r.data?.data ?? r.data;
const errorText = (e) => e?.response?.data?.message || e?.message || "Reminder request failed.";
export const useReminders = () => {
  const [reminders, setReminders] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const refresh = useCallback(async (signal) => { setLoading(true); setError(""); try { setReminders(unwrap(await axiosInstance.get("/reminders", { signal })) || []); } catch (e) { if (e?.code !== "ERR_CANCELED") setError(errorText(e)); } finally { if (!signal?.aborted) setLoading(false); } }, []);
  useEffect(() => { const c = new AbortController(); void refresh(c.signal); return () => c.abort(); }, [refresh]);
  const create = useCallback(async (data) => { const saved = unwrap(await axiosInstance.post("/reminders", data)); setReminders((rows) => rows.some((r) => r._id === saved._id) ? rows : [saved, ...rows]); return saved; }, []);
  const update = useCallback(async (id, data) => { const saved = unwrap(await axiosInstance.patch(`/reminders/${id}`, data)); setReminders((rows) => rows.map((r) => r._id === id ? saved : r)); return saved; }, []);
  const remove = useCallback(async (id) => { await axiosInstance.delete(`/reminders/${id}`); setReminders((rows) => rows.filter((r) => r._id !== id)); }, []);
  const action = useCallback(async (id, endpoint, data = {}) => { const saved = unwrap(await axiosInstance.post(`/reminders/${id}/${endpoint}`, data)); setReminders((rows) => rows.map((r) => r._id === id ? saved : r)); return saved; }, []);
  return { reminders, loading, error, refresh, create, update, remove, snooze: (id, data) => action(id, "snooze", data), complete: (id) => action(id, "complete") };
};
export default useReminders;
