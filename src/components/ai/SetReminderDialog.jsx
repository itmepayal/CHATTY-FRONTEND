import React, { useState } from "react";
import { Bell, X } from "lucide-react";
import { axiosInstance } from "../../lib/axios.js";

const pad = (v) => String(v).padStart(2, "0");
const localValue = (date) => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
const nextAt = (preset) => {
  const d = new Date();
  if (preset === "1h") d.setHours(d.getHours() + 1, d.getMinutes(), 0, 0);
  else if (preset === "tonight") { d.setHours(20, 0, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); }
  else d.setDate(d.getDate() + 1), d.setHours(9, 0, 0, 0);
  return d;
};

export const SetReminderDialog = ({ message, sourceChatId, sourceChatType = "direct", onClose }) => {
  const source = String(message?.text || message?.content || message?.message || "").trim();
  const [title, setTitle] = useState(source.slice(0, 120) || "Chat message reminder");
  const [time, setTime] = useState(() => localValue(nextAt("1h")));
  const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  const save = async (e) => { e.preventDefault(); setSaving(true); setError(""); try { await axiosInstance.post("/reminders", { title: title.trim(), remindAt: new Date(time).toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Calcutta", sourceChatId, sourceChatType, sourceMessageId: message?.id || message?._id || null, originalPhrase: source.slice(0, 500) }); onClose(); } catch (e2) { setError(e2?.response?.data?.message || "Could not save this reminder."); } finally { setSaving(false); } };
  return <div role="dialog" aria-modal="true" aria-labelledby="set-reminder-heading" className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4"><form onSubmit={save} className="w-full max-w-sm space-y-3 rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 id="set-reminder-heading" className="flex items-center gap-2 font-semibold"><Bell className="size-4 text-primary" /> Set reminder</h2><button type="button" onClick={onClose} aria-label="Close set reminder" className="btn btn-ghost btn-xs"><X className="size-4" /></button></div><p className="line-clamp-2 rounded-lg bg-base-200 p-2 text-xs text-base-content/70">{source || "Reminder linked to this message"}</p><label className="block text-xs">Reminder title<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={250} className="input input-bordered mt-1 w-full" /></label><div className="flex flex-wrap gap-1.5"><button type="button" onClick={() => setTime(localValue(nextAt("1h")))} className="btn btn-ghost btn-xs">In 1 hour</button><button type="button" onClick={() => setTime(localValue(nextAt("tonight")))} className="btn btn-ghost btn-xs">Tonight 8 PM</button><button type="button" onClick={() => setTime(localValue(nextAt("tomorrow")))} className="btn btn-ghost btn-xs">Tomorrow 9 AM</button></div><label className="block text-xs">Date and time<input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} required className="input input-bordered mt-1 w-full" /></label>{error && <p role="alert" className="text-xs text-error">{error}</p>}<div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-ghost btn-sm">Cancel</button><button type="submit" disabled={saving || !title.trim()} className="btn btn-primary btn-sm">{saving ? "Saving…" : "Save reminder"}</button></div></form></div>;
};
export default SetReminderDialog;
