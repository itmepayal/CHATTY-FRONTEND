import React, { useMemo, useState } from "react";
import { Bell, Check, ChevronDown, Clock, ListTodo, Pencil, Plus, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import { useChatStore } from "../../../store/useChatStore.js";
import { useGroupStore } from "../../../store/useGroupStore.js";
import { useExtractTasks } from "../../../hooks/useExtractTasks.js";
import { useTasks } from "../../../hooks/useTasks.js";
import { useReminders } from "../../../hooks/useReminders.js";
import { useDetectReminders } from "../../../hooks/useDetectReminders.js";
import { getPermissionState, requestPermission } from "../../../services/notificationService.js";
import { axiosInstance } from "../../../lib/axios.js";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";

const taskStatus = (task) => ["done", "completed"].includes(task.status) ? "done" : ["open", "pending", "in_progress"].includes(task.status) ? "open" : "closed";
const dateValue = (date) => {
  if (!date) return "";
  const d = new Date(date); const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const localIso = (value) => value ? new Date(value).toISOString() : null;
const messageText = (m) => String(m?.text || m?.content || m?.message || "").trim();

export const ProductivityScreen = ({ onBack, initialTab = null, sourceChatId = null, sourceIsGroup = false }) => {
  const [inputText, setInputText] = useState("");
  const [selected, setSelected] = useState([]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editingReminder, setEditingReminder] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reminderTab, setReminderTab] = useState(["upcoming", "overdue", "completed"].includes(initialTab) ? initialTab : "upcoming");
  const [detectText, setDetectText] = useState("");
  const [selectedReminders, setSelectedReminders] = useState([]);
  const [reminderError, setReminderError] = useState("");
  const [reminderSaving, setReminderSaving] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(() => getPermissionState());
  const [pushSetupMessage, setPushSetupMessage] = useState("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const { tasks, loading, error: taskError, refresh, create, update, remove } = useTasks();
  const reminderApi = useReminders();
  const detector = useDetectReminders();
  const extraction = useExtractTasks();
  const directMessages = useChatStore((s) => s.messages);
  const selectedUser = useChatStore((s) => s.selectedUser);
  const chatUsers = useChatStore((s) => s.users);
  const setSelectedUser = useChatStore((s) => s.setSelectedUser);
  const groupMessages = useGroupStore((s) => s.groupMessages);
  const selectedGroup = useGroupStore((s) => s.selectedGroup);
  const availableGroups = useGroupStore((s) => s.groups);
  const selectGroup = useGroupStore((s) => s.selectGroup);

  const visibleReminders = useMemo(() => {
    const now = Date.now();
    return reminderApi.reminders.filter((r) => reminderTab === "completed" ? ["completed", "dismissed"].includes(r.status) : reminderTab === "overdue" ? (["scheduled", "snoozed", "missed", "fired"].includes(r.status) && new Date(r.remindAt).getTime() < now) : (["scheduled", "snoozed"].includes(r.status) && new Date(r.remindAt).getTime() >= now));
  }, [reminderApi.reminders, reminderTab]);
  const currentTranscript = useMemo(() => {
    const valid = sourceIsGroup ? String(selectedGroup?.id ?? selectedGroup?._id) === String(sourceChatId) ? groupMessages : [] : String(selectedUser?.id ?? selectedUser?._id) === String(sourceChatId) ? directMessages : [];
    return valid.slice(-30).map((m) => { const body = messageText(m); return body ? `${m.senderName || m.sender?.fullName || ""}: ${body}` : ""; }).filter(Boolean).join("\n").slice(-2000);
  }, [directMessages, groupMessages, selectedGroup, selectedUser, sourceChatId, sourceIsGroup]);

  const ordered = useMemo(() => tasks.filter((t) => taskStatus(t) === "open").sort((a, b) => {
    const ad = a.dueAt || a.dueDate; const bd = b.dueAt || b.dueDate;
    const ao = ad && new Date(ad) < new Date(); const bo = bd && new Date(bd) < new Date();
    if (ao !== bo) return ao ? -1 : 1;
    if (ad && bd) return new Date(ad) - new Date(bd);
    if (ad) return -1; if (bd) return 1;
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  }), [tasks]);
  const completed = useMemo(() => tasks.filter((t) => taskStatus(t) === "done").sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)), [tasks]);

  const handleExtract = async (text = inputText) => {
    const result = await extraction.extract({ text });
    if (result && !result.isEmpty) setSelected(result.tasks.map((_, i) => i));
  };
  const createFromChat = () => {
    const valid = sourceIsGroup
      ? String(selectedGroup?.id ?? selectedGroup?._id) === String(sourceChatId) ? groupMessages : []
      : String(selectedUser?.id ?? selectedUser?._id) === String(sourceChatId) ? directMessages : [];
    const transcript = valid.slice(-30).map((m) => {
      const sender = m.sender || m.senderId;
      const author = sender?.fullName || sender?.name || m.senderName || m.senderNameSnapshot || "";
      const body = messageText(m);
      return body ? `${author ? `${author}: ` : ""}${body}` : "";
    }).filter(Boolean).join("\n");
    if (!transcript) { setSaveError("There are no readable text messages in the current chat."); return; }
    const boundedTranscript = transcript.slice(0, 2000);
    if (boundedTranscript.trim().length < 15) { setSaveError("The current chat has too little readable text to extract tasks."); return; }
    setSaveError(""); setInputText(boundedTranscript); void handleExtract(boundedTranscript);
  };
  const saveSelected = async () => {
    const chosen = extraction.candidates.filter((_, i) => selected.includes(i));
    if (!chosen.length) return;
    setSaving(true); setSaveError("");
    try {
      for (const task of chosen) await create({ title: task.title, assignee: task.assignee, dueAt: task.dueAt, dueTextOriginal: task.dueText, priority: task.priority, sourceChatId: sourceChatId || null, description: task.dependsOn ? `Depends on: ${task.dependsOn}` : "" });
      extraction.markSaved(); setInputText(""); setSelected([]);
    } catch (e) { setSaveError(e?.response?.data?.message || "Could not save the selected tasks. Retry when the connection is available."); }
    finally { setSaving(false); }
  };
  const toggleDone = async (task) => { try { await update(task._id, { status: taskStatus(task) === "done" ? "open" : "done" }); } catch (e) { setSaveError(e?.response?.data?.message || "Could not update task."); } };
  const submitEdit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try { await update(editing._id, { title: String(form.get("title")).trim(), assignee: String(form.get("assignee") || "").trim() || null, dueAt: localIso(form.get("dueAt")), priority: form.get("priority") }); setEditing(null); }
    catch (err) { setSaveError(err?.response?.data?.message || "Could not update task."); }
  };
  const formatDue = (date) => new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(date));
  const toLocalField = (date) => { const d = new Date(date); const pad = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const detectFromChat = () => { if (!currentTranscript) { setReminderError("There are no readable text messages in the current chat."); return; } setDetectText(currentTranscript); setReminderError(""); void detector.detect({ text: currentTranscript, sourceChatId }); };
  const detect = async () => { const result = await detector.detect({ text: detectText, sourceChatId }); if (result) setSelectedReminders((result.reminders || []).map((_, i) => i)); };
  const addSelectedReminders = async () => { const candidates = detector.candidates.filter((_, i) => selectedReminders.includes(i)); setReminderSaving(true); setReminderError(""); try { for (const r of candidates) await reminderApi.create({ title: r.title, remindAt: r.remindAt, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Calcutta", originalPhrase: r.originalPhrase, dateAssumed: r.dateAssumed, timeAssumed: r.timeAssumed, recurrence: r.recurrence, sourceChatId, sourceChatType: sourceChatId ? sourceIsGroup ? "group" : "direct" : null }); detector.reset(); setDetectText(""); setSelectedReminders([]); } catch (e) { setReminderError(e?.response?.data?.message || "Could not save selected reminders."); } finally { setReminderSaving(false); } };
  const toggleTaskReminder = async (task) => { const existing = reminderApi.reminders.find((r) => String(r.taskId) === String(task._id) && ["scheduled", "snoozed"].includes(r.status)); try { if (existing) await reminderApi.remove(existing._id); else await reminderApi.create({ title: task.title, remindAt: task.dueAt || task.dueDate, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Calcutta", taskId: task._id, sourceChatId: task.sourceChatId || task.chatId || null, sourceChatType: (task.sourceChatId || task.chatId) ? (sourceIsGroup ? "group" : "direct") : null, originalPhrase: task.dueTextOriginal || "Task due date" }); } catch (e) { setReminderError(e?.response?.data?.message || "Could not update the task reminder."); } };
  const submitReminderEdit = async (e) => { e.preventDefault(); const data = new FormData(e.currentTarget); const frequency = String(data.get("recurrence")); try { await reminderApi.update(editingReminder._id, { title: String(data.get("title")).trim(), remindAt: new Date(data.get("remindAt")).toISOString(), recurrence: frequency === "none" ? null : { freq: frequency, interval: editingReminder.recurrence?.interval || 1, ...(editingReminder.recurrence?.byWeekday ? { byWeekday: editingReminder.recurrence.byWeekday } : {}) } }); setEditingReminder(null); } catch (e2) { setReminderError(e2?.response?.data?.message || "Could not edit reminder."); } };
  const openSourceChat = (reminder) => { if (reminder.sourceChatType === "group") { const target = (availableGroups || []).find((g) => String(g.id || g._id) === String(reminder.sourceChatId)); if (target) selectGroup(target); } else { const target = (chatUsers || []).find((u) => String(u.id || u._id) === String(reminder.sourceChatId)); if (target) setSelectedUser(target); } onBack?.(); };
  const enableReminderNotifications = async () => {
    setPushSetupMessage("");
    const permission = await requestPermission(); setNotificationPermission(permission);
    if (permission !== "granted") { setPushSetupMessage(permission === "denied" ? "Notifications are blocked. Enable them in your browser's site settings." : "Browser notifications are unavailable on this device."); return; }
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) { setPushSetupMessage("This browser does not support background push notifications. In-app reminders will still work."); return; }
      const { data } = await axiosInstance.get("/reminders/push-public-key"); const publicKey = data?.data?.publicKey;
      if (!publicKey) { setPushSetupMessage("Background push is not configured on this server yet. Browser alerts work while Chatty is open."); return; }
      const bytes = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
      const json = subscription.toJSON();
      await axiosInstance.post("/settings/notifications/push-subscription", { endpoint: json.endpoint, keys: json.keys, userAgent: navigator.userAgent });
      setPushEnabled(true);
      setPushSetupMessage("Background reminder notifications are enabled for this browser.");
    } catch (e) { setPushSetupMessage(e?.response?.data?.message || "Could not enable background notifications. In-app reminders will still work."); }
  };

  return <div className="flex h-full min-h-0 flex-col">
    <AIPageHeader title="AI Productivity & Tasks" subtitle="Action item extraction, task tracking, and temporal reminders" badge="Workflow" onBack={onBack} />
    <div className="flex-1 space-y-5 overflow-y-auto pr-1">
      {initialTab === "reminders" && <section aria-label="Detect reminders" className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Bell className="size-4 text-primary" /> Temporal Reminder Detector</h2>
        {!pushEnabled && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-base-300 bg-base-100 p-3"><p className="text-xs text-base-content/70">Allow notifications to receive reminder alerts. Background delivery needs push enabled by your browser and server.</p><button type="button" onClick={enableReminderNotifications} className="btn btn-ghost btn-xs">{notificationPermission === "denied" ? "Notifications blocked in browser settings" : notificationPermission === "granted" ? "Enable background notifications" : "Enable notifications"}</button></div>}{pushSetupMessage && <p role="status" className="mb-2 text-xs text-base-content/65">{pushSetupMessage}</p>}
        <label htmlFor="reminder-detection-input" className="mb-1 block text-xs text-base-content/70">Text containing dates or times</label>
        <textarea id="reminder-detection-input" value={detectText} onChange={(e) => setDetectText(e.target.value.slice(0, 2000))} maxLength={2000} rows={4} className="textarea textarea-bordered w-full text-sm" placeholder="Call the client tomorrow at 5 PM…" aria-label="Text to detect reminders" />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-base-content/55">{detectText.trim().length} / 2000 · Minimum 10 characters</span><div className="flex gap-2">{sourceChatId && <button type="button" onClick={detectFromChat} className="btn btn-ghost btn-sm" disabled={!currentTranscript}>Use current chat</button>}<button type="button" onClick={detect} disabled={detectText.trim().length < 10 || detector.status === "loading"} className="btn btn-primary btn-sm">{detector.status === "loading" ? "Detecting…" : "Detect Reminders"}</button></div></div>
        {detector.status === "loading" && <p role="status" className="mt-2 text-xs text-primary">Looking for dates and times…</p>}
        {detector.status === "error" && <div role="alert" className="mt-2 flex items-center justify-between rounded-lg border border-error/30 p-3 text-xs text-error">{detector.error}<button type="button" className="btn btn-ghost btn-xs" onClick={detect}>Retry</button></div>}
        {reminderError && <div role="alert" className="mt-2 flex items-center justify-between gap-2 text-xs text-error"><span>{reminderError}</span>{selectedReminders.length > 0 && <button type="button" className="btn btn-ghost btn-xs" onClick={addSelectedReminders}>Retry</button>}</div>}
        {detector.status === "empty" && <p role="status" className="mt-3 rounded-lg border border-base-300 p-3 text-xs text-base-content/70">No dates or times found in this text.</p>}
        {detector.status === "preview" && <div className="mt-3 space-y-2">{detector.candidates.map((r, i) => <div key={`${r.originalPhrase}-${i}`} className="flex gap-2 rounded-xl border border-base-300 bg-base-100 p-3"><input type="checkbox" aria-label={`Select ${r.title}`} checked={selectedReminders.includes(i)} onChange={() => setSelectedReminders((xs) => xs.includes(i) ? xs.filter((x) => x !== i) : [...xs, i])} className="checkbox checkbox-primary checkbox-sm mt-1" /><div className="min-w-0 flex-1 space-y-2"><input aria-label="Reminder title" value={r.title} onChange={(e) => detector.setCandidates((xs) => xs.map((x, idx) => idx === i ? { ...x, title: e.target.value } : x))} className="input input-bordered input-sm w-full" /><input aria-label="Reminder date and time" type="datetime-local" value={toLocalField(r.remindAt)} onChange={(e) => detector.setCandidates((xs) => xs.map((x, idx) => idx === i ? { ...x, remindAt: new Date(e.target.value).toISOString(), isPast: new Date(e.target.value) < new Date() } : x))} className="input input-bordered input-sm w-full" /><p className="rounded bg-warning/10 px-2 py-1 text-xs text-base-content/80"><strong>Original phrase:</strong> {r.originalPhrase}</p><div className="flex flex-wrap gap-1">{(r.dateAssumed || r.timeAssumed) && <span className="badge badge-warning badge-sm">{r.dateAssumed ? "Date assumed" : "Time assumed"}{r.dateAssumed && r.timeAssumed ? " · time assumed" : ""}</span>}{r.recurrence && <span className="badge badge-primary badge-sm">Repeats {r.recurrence.freq}</span>}{r.isPast && <span className="badge badge-error badge-sm">Past time</span>}</div></div></div>)}<button type="button" onClick={addSelectedReminders} disabled={!selectedReminders.length || reminderSaving} className="btn btn-primary btn-sm">{reminderSaving ? "Saving…" : `Add selected (${selectedReminders.length})`}</button></div>}
      </section>}

      <section aria-label="Extract action items">
        <label className="mb-1.5 block text-xs font-semibold text-base-content/75">Extract Action Items from Conversation / Notes</label>
        <AIPromptEditor value={inputText} onChange={setInputText} onSubmit={() => handleExtract()} loading={extraction.status === "extracting"} disabled={inputText.trim().length < 15} submitLabel="Extract Action Items" maxLength={2000} placeholder="Alex will deliver the API schema by Thursday 4 PM. Sarah should review with legal before Friday." extraControls={sourceChatId ? <button type="button" onClick={createFromChat} className="btn btn-ghost btn-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Sparkles className="size-3.5" /> Create from current chat</button> : null} />
        {inputText.trim().length > 0 && inputText.trim().length < 15 && <p className="mt-1 text-xs text-base-content/55">Enter at least 15 characters to extract tasks.</p>}
        {extraction.status === "extracting" && <p role="status" className="mt-2 text-xs text-primary">Extracting action items…</p>}
        {extraction.status === "error" && <div role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/5 p-3 text-xs text-error"><span>{extraction.error}</span><button type="button" onClick={() => handleExtract()} className="btn btn-ghost btn-xs"><RotateCcw className="size-3" /> Retry</button></div>}
        {saveError && <p role="alert" className="mt-2 text-xs text-error">{saveError}</p>}
        {extraction.status === "empty-result" && <p role="status" className="mt-2 rounded-xl border border-base-300 p-3 text-xs text-base-content/70">No action items found in this text.</p>}
        {extraction.status === "saved" && <p role="status" className="mt-2 rounded-xl border border-success/30 bg-success/5 p-3 text-xs text-success">Selected tasks saved.</p>}
        {extraction.status === "preview" && <div className="mt-3 rounded-xl border border-primary/25 bg-primary/5 p-3"><h3 className="mb-2 text-sm font-semibold">Review extracted tasks</h3><div className="space-y-2">{extraction.candidates.map((task, index) => <label key={`${task.title}-${index}`} className="flex cursor-pointer items-start gap-2 rounded-lg bg-base-100 p-2 text-sm"><input type="checkbox" className="checkbox checkbox-primary checkbox-sm mt-0.5" checked={selected.includes(index)} onChange={() => setSelected((s) => s.includes(index) ? s.filter((x) => x !== index) : [...s, index])} /><span className="min-w-0 flex-1"><span className="block">{task.title}</span><span className="text-xs text-base-content/60">{task.assignee || "Unassigned"} · {task.dueAt ? formatDue(task.dueAt) : "No deadline"} · {task.priority}</span>{task.dueAt && !task.dueText && <span className="block text-[11px] text-base-content/50">Date/time interpreted from the text</span>}</span></label>)}</div><button type="button" onClick={saveSelected} disabled={!selected.length || saving} className="btn btn-primary btn-sm mt-3"><Plus className="size-4" />{saving ? "Saving…" : "Add selected to tasks"}</button></div>}
      </section>


      <section aria-label="Active tasks">
        <div className="mb-2 flex items-center justify-between"><h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-base-content/75"><ListTodo className="size-3.5 text-primary" /> Active Action Items ({ordered.length})</h2>{loading && <span className="text-xs text-base-content/50">Loading…</span>}</div>
        {taskError && <div role="alert" className="mb-2 flex items-center justify-between rounded-xl bg-error/5 p-3 text-xs text-error">{taskError}<button type="button" onClick={() => refresh()} className="btn btn-ghost btn-xs">Retry</button></div>}
        {!loading && !ordered.length && <div className="rounded-xl border border-dashed border-base-300 p-6 text-center text-xs text-base-content/50">No active tasks yet. Extract action items above to add real tasks.</div>}
        <div className="space-y-2">{ordered.map((task) => { const due = task.dueAt || task.dueDate; const overdue = due && new Date(due) < new Date(); const linkedReminder = reminderApi.reminders.some((r) => String(r.taskId) === String(task._id) && ["scheduled", "snoozed"].includes(r.status)); return <article key={task._id} className="flex items-start gap-3 rounded-xl border border-base-300/80 bg-base-100 p-3 shadow-2xs"><button type="button" onClick={() => toggleDone(task)} aria-label={`Mark ${task.title} done`} className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-base-content/30 hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{taskStatus(task) === "done" && <Check className="size-3.5" />}</button><div className="min-w-0 flex-1"><p className="text-sm font-medium">{task.title}</p><div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-base-content/60"><span className="badge badge-ghost badge-xs">{task.assignee || "Unassigned"}</span>{due ? <span className="inline-flex items-center gap-1"><Clock className="size-3" />{formatDue(due)}</span> : <span>No deadline</span>}{overdue && <span className="badge badge-error badge-xs">Overdue</span>}<span className={`badge badge-xs capitalize ${task.priority === "high" ? "badge-error" : task.priority === "medium" ? "badge-warning" : "badge-ghost"}`}>{task.priority}</span></div></div>{due && <button type="button" onClick={() => void toggleTaskReminder(task)} aria-pressed={linkedReminder} aria-label={`${linkedReminder ? "Remove" : "Set"} reminder for ${task.title}`} className={`btn btn-ghost btn-xs ${linkedReminder ? "text-primary" : ""}`}><Bell className="size-3.5" />{linkedReminder ? "Reminder on" : "Remind me"}</button>}<button type="button" onClick={() => setEditing(task)} aria-label={`Edit ${task.title}`} className="btn btn-ghost btn-xs"><Pencil className="size-3.5" /></button><button type="button" onClick={async () => { if (window.confirm("Delete this task?")) { try { await remove(task._id); } catch (e) { setSaveError(e?.response?.data?.message || "Could not delete task."); } } }} aria-label={`Delete ${task.title}`} className="btn btn-ghost btn-xs text-error"><Trash2 className="size-3.5" /></button></article>; })}</div>
      </section>

      <section aria-label="Reminders" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-base-content/75"><Bell className="size-3.5 text-primary" /> Reminders</h2><div role="tablist" aria-label="Reminder status" className="tabs tabs-boxed tabs-xs"><button role="tab" aria-selected={reminderTab === "upcoming"} onClick={() => setReminderTab("upcoming")} className={`tab ${reminderTab === "upcoming" ? "tab-active" : ""}`}>Upcoming</button><button role="tab" aria-selected={reminderTab === "overdue"} onClick={() => setReminderTab("overdue")} className={`tab ${reminderTab === "overdue" ? "tab-active" : ""}`}>Overdue</button><button role="tab" aria-selected={reminderTab === "completed"} onClick={() => setReminderTab("completed")} className={`tab ${reminderTab === "completed" ? "tab-active" : ""}`}>Completed</button></div></div>
        {reminderApi.loading && <div role="status" className="animate-pulse rounded-xl bg-base-200 p-4 text-xs">Loading reminders…</div>}
        {reminderApi.error && <div role="alert" className="flex items-center justify-between rounded-xl bg-error/5 p-3 text-xs text-error">{reminderApi.error}<button type="button" onClick={() => reminderApi.refresh()} className="btn btn-ghost btn-xs">Retry</button></div>}
        {reminderError && <p role="alert" className="rounded-lg bg-error/5 p-2 text-xs text-error">{reminderError}</p>}
        {!reminderApi.loading && !reminderApi.error && !visibleReminders.length && <div className="rounded-xl border border-dashed border-base-300 p-5 text-center text-xs text-base-content/55">{reminderTab === "upcoming" ? "No upcoming reminders." : reminderTab === "overdue" ? "No overdue reminders." : "No completed reminders yet."} <span>Use Temporal Reminder Detector to add one.</span></div>}
        <div className="space-y-2">{visibleReminders.map((r) => <article key={r._id} className="flex flex-wrap items-center gap-2 rounded-xl border border-base-300/80 bg-base-100 p-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{r.title}</p><div className="mt-1 flex flex-wrap gap-x-2 text-[11px] text-base-content/60"><span>{formatDue(r.remindAt)}</span><span>{new Intl.RelativeTimeFormat(undefined,{numeric:"auto"}).format(Math.round((new Date(r.remindAt).getTime()-Date.now())/3600000),"hour")}</span>{r.recurrence && <span className="badge badge-primary badge-xs">{r.recurrence.freq}</span>}{r.status === "missed" && <span className="badge badge-error badge-xs">Missed</span>}{r.sourceChatId && <button type="button" onClick={() => openSourceChat(r)} className="text-primary hover:underline">Open source chat</button>}</div></div>{reminderTab !== "completed" && <><select aria-label={`Snooze ${r.title}`} className="select select-bordered select-xs" defaultValue="" onChange={(e) => { const preset = e.target.value; if (preset === "custom") { const value = window.prompt("Enter custom snooze time in ISO 8601 format"); if (value) { const until = new Date(value); if (Number.isNaN(until.getTime())) setReminderError("Enter a valid date and time."); else void reminderApi.snooze(r._id, { until: until.toISOString() }).catch((err) => setReminderError(err?.response?.data?.message || "Could not snooze reminder.")); } } else if (preset) void reminderApi.snooze(r._id, { preset }).catch((err) => setReminderError(err?.response?.data?.message || "Could not snooze reminder.")); e.target.value = ""; }}><option value="">Snooze</option><option value="10m">10 minutes</option><option value="1h">1 hour</option><option value="tomorrow">Tomorrow 9 AM</option><option value="custom">Custom time…</option></select><button type="button" onClick={() => void reminderApi.complete(r._id).catch((err) => setReminderError(err?.response?.data?.message || "Could not complete reminder."))} className="btn btn-ghost btn-xs" aria-label={`Complete ${r.title}`}><Check className="size-4" /></button><button type="button" onClick={() => setEditingReminder(r)} className="btn btn-ghost btn-xs" aria-label={`Edit ${r.title}`}><Pencil className="size-3.5" /></button></>}<button type="button" onClick={() => void reminderApi.remove(r._id).catch((err) => setReminderError(err?.response?.data?.message || "Could not delete reminder."))} className="btn btn-ghost btn-xs text-error" aria-label={`Delete ${r.title}`}><Trash2 className="size-3.5" /></button></article>)}</div>
      </section>

      {completed.length > 0 && <section><button type="button" aria-expanded={showCompleted} onClick={() => setShowCompleted((v) => !v)} className="mb-2 flex w-full items-center justify-between rounded-lg p-2 text-left text-xs font-semibold hover:bg-base-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Completed ({completed.length})<ChevronDown className={`size-4 transition-transform ${showCompleted ? "rotate-180" : ""}`} /></button>{showCompleted && <div className="space-y-2">{completed.map((task) => <article key={task._id} className="flex items-center gap-3 rounded-xl border border-base-200 bg-base-200/40 p-3 opacity-70"><button type="button" onClick={() => toggleDone(task)} aria-label={`Reopen ${task.title}`} className="flex size-5 items-center justify-center rounded-md border border-primary bg-primary text-primary-content"><Check className="size-3.5" /></button><span className="flex-1 text-sm line-through">{task.title}</span><button type="button" onClick={async () => { try { await remove(task._id); } catch (e) { setSaveError(e?.response?.data?.message || "Could not delete task."); } }} aria-label={`Delete ${task.title}`} className="btn btn-ghost btn-xs text-error"><Trash2 className="size-3.5" /></button></article>)}</div>}</section>}
    </div>
    {editingReminder && <div role="dialog" aria-modal="true" aria-labelledby="edit-reminder-heading" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"><form onSubmit={submitReminderEdit} className="w-full max-w-md space-y-3 rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 id="edit-reminder-heading" className="font-semibold">Edit reminder</h2><button type="button" onClick={() => setEditingReminder(null)} aria-label="Close edit reminder" className="btn btn-ghost btn-xs"><X className="size-4" /></button></div><label className="block text-xs">Title<input name="title" required maxLength={250} defaultValue={editingReminder.title} className="input input-bordered mt-1 w-full" /></label><label className="block text-xs">Date and time<input name="remindAt" type="datetime-local" required defaultValue={toLocalField(editingReminder.remindAt)} className="input input-bordered mt-1 w-full" /></label><label className="block text-xs">Repeat<select name="recurrence" defaultValue={editingReminder.recurrence?.freq || "none"} className="select select-bordered mt-1 w-full"><option value="none">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingReminder(null)} className="btn btn-ghost btn-sm">Cancel</button><button type="submit" className="btn btn-primary btn-sm">Save changes</button></div></form></div>}
    {editing && <div role="dialog" aria-modal="true" aria-labelledby="edit-task-heading" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"><form onSubmit={submitEdit} className="w-full max-w-md space-y-3 rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 id="edit-task-heading" className="font-semibold">Edit task</h2><button type="button" onClick={() => setEditing(null)} aria-label="Close edit task" className="btn btn-ghost btn-xs"><X className="size-4" /></button></div><label className="block text-xs">Title<input name="title" required maxLength={250} defaultValue={editing.title} className="input input-bordered mt-1 w-full" /></label><label className="block text-xs">Assignee<input name="assignee" maxLength={120} defaultValue={editing.assignee || ""} placeholder="Unassigned" className="input input-bordered mt-1 w-full" /></label><label className="block text-xs">Due date<input name="dueAt" type="datetime-local" defaultValue={dateValue(editing.dueAt || editing.dueDate)} className="input input-bordered mt-1 w-full" /></label><label className="block text-xs">Priority<select name="priority" defaultValue={editing.priority} className="select select-bordered mt-1 w-full"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="btn btn-ghost btn-sm">Cancel</button><button type="submit" className="btn btn-primary btn-sm">Save changes</button></div></form></div>}
  </div>;
};

export default ProductivityScreen;
