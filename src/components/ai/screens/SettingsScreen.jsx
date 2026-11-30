import React, { useState } from "react";
import { Download, ShieldAlert, Trash2, Plus, RefreshCw } from "lucide-react";
import { AIPageHeader } from "../AIPageHeader";
import { AIUsageCard } from "../AIUsageCard";
import { SecondaryButton } from "../../chat-ui";
import { useAiMemory } from "../../../hooks/useAiMemory.js";
import { getAiErrorMessage } from "../../../lib/aiErrors.js";

export const SettingsScreen = ({ onBack, initialTab }) => {
  const privacy = initialTab === "privacy";
  const { data, loading, error, load, setEnabled, saveItem, removeItem, exportData, purge } = useAiMemory();
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [options, setOptions] = useState({ history: true, memory: true, embeddings: true, tasksReminders: false });
  const [actionError, setActionError] = useState("");
  const [purgeResult, setPurgeResult] = useState(null);

  const handleSave = async (event) => {
    event.preventDefault(); setActionError("");
    try { await saveItem({ key, value }); setKey(""); setValue(""); }
    catch (err) { setActionError(getAiErrorMessage(err, "Could not save the preference.")); }
  };
  const handleRemove = async (id) => { setActionError(""); try { await removeItem(id); } catch (err) { setActionError(getAiErrorMessage(err, "Could not delete the preference.")); } };
  const handleExport = async () => { setActionError(""); try { await exportData(); } catch (err) { setActionError(getAiErrorMessage(err, "Could not export your AI data.")); } };
  const handlePurge = async () => {
    setActionError("");
    try { const result = await purge(options); setPurgeResult(result); setPurgeOpen(false); setConfirm(""); }
    catch (err) { setActionError(err?.response?.data?.message || "Purge failed. Retry after checking your connection."); }
  };

  return <div className="flex h-full min-h-0 flex-col">
    <AIPageHeader title={privacy ? "AI Memory & Privacy Purge" : "Monthly Quota & Usage"} subtitle={privacy ? "Review, export, and remove the AI data stored for your account" : "Token usage from the content-free AI usage ledger"} badge="Account" onBack={onBack} />
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
      {!privacy ? <>
        <AIUsageCard />
        <p className="rounded-lg border border-base-300 bg-base-200/30 p-3 text-xs text-base-content/60">Usage is counted by calendar month in Asia/Kolkata. The ledger keeps token totals and feature metadata only; it never stores prompts or message text.</p>
      </> : <>
        {error && <div role="alert" className="flex items-center justify-between rounded-lg bg-error/10 p-3 text-xs text-error">{error}<button onClick={load} className="inline-flex items-center gap-1 underline"><RefreshCw className="size-3" />Retry</button></div>}
        {actionError && <div role="alert" className="rounded-lg bg-error/10 p-3 text-xs text-error">{actionError}</div>}
        {purgeResult && <div role="status" className="rounded-lg border border-success/30 bg-success/10 p-3 text-xs">Deleted {purgeResult.deleted?.conversations || 0} conversations and {purgeResult.deleted?.memoryItems || 0} memory items. Remaining: {purgeResult.remaining?.conversations || 0} conversations and {purgeResult.remaining?.memoryItems || 0} memory items.</div>}
        {loading && !data ? <div className="animate-pulse space-y-3"><div className="h-10 rounded bg-base-200" /><div className="h-24 rounded bg-base-200" /></div> : data && <>
          <section className="rounded-2xl border border-base-300 bg-base-100 p-4">
            <div className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-sm font-bold"><ShieldAlert className="size-4 text-primary" />AI memory</h2><p className="mt-1 text-xs text-base-content/60">Only preferences you explicitly save are stored. When off, saved preferences are not injected into assistant prompts and new preferences cannot be saved.</p></div><label className="flex shrink-0 items-center gap-2 text-xs"><span>Memory {data.memoryEnabled ? "on" : "off"}</span><input type="checkbox" className="toggle toggle-primary toggle-sm" checked={Boolean(data.memoryEnabled)} onChange={(event) => setEnabled(event.target.checked)} aria-label="Enable AI memory" /></label></div>
          </section>
          <section className="rounded-2xl border border-base-300 bg-base-100 p-4">
            <h2 className="mb-3 text-sm font-bold">Stored AI data</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[["Conversations", data.counts?.conversations, data.sizes?.conversationsBytes], ["Memory items", data.counts?.memoryItems, data.sizes?.memoryBytes], ["Embeddings", data.counts?.embeddings, data.sizes?.embeddingsBytes]].map(([label, count, bytes]) => <div key={label} className="rounded-lg bg-base-200/50 p-3"><div className="text-[11px] text-base-content/55">{label}</div><div className="text-lg font-bold">{loading ? "…" : Number(count || 0).toLocaleString()}</div><div className="text-[10px] text-base-content/45">{bytes ? `${(bytes / 1024).toFixed(1)} KB` : "0 KB"}</div></div>)}</div>
            <p className="mt-2 text-[11px] text-base-content/55">Your AI-created tasks and reminders are separate data and are only included if selected during purge. The usage ledger is retained for quota integrity and contains no content.</p>
            <p className="mt-2 text-[11px] text-base-content/55">Personalization profile: {data.preferences?.preferredStyle || "default style"} · {data.preferences?.defaultLanguage || "default language"}{data.preferences?.customPersona ? ` · ${data.preferences.customPersona}` : ""}</p>
          </section>
          <section className="rounded-2xl border border-base-300 bg-base-100 p-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold">Saved preferences</h2><button type="button" className="btn btn-ghost btn-xs" onClick={handleExport}><Download className="size-3.5" />Export my AI data</button></div>
            {data.memories?.length ? <ul className="mb-3 divide-y divide-base-200">{data.memories.map((item) => <li key={item._id} className="flex items-start justify-between gap-3 py-2"><div><div className="text-xs font-semibold">{item.key}</div><div className="text-xs text-base-content/65">{item.value}</div></div><button type="button" aria-label={`Delete memory ${item.key}`} className="btn btn-ghost btn-xs text-error" onClick={() => handleRemove(item._id)}><Trash2 className="size-3.5" /></button></li>)}</ul> : <p className="mb-3 rounded-lg border border-dashed border-base-300 p-4 text-center text-xs text-base-content/55">No saved preferences.</p>}
            <form onSubmit={handleSave} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]"><input aria-label="Preference name" required maxLength={100} value={key} onChange={(event) => setKey(event.target.value)} placeholder="Preference (e.g. reply language)" className="input input-bordered input-sm" /><input aria-label="Preference value" required maxLength={500} value={value} onChange={(event) => setValue(event.target.value)} placeholder="Value (e.g. Hinglish)" className="input input-bordered input-sm" /><button disabled={!data.memoryEnabled} className="btn btn-primary btn-sm" type="submit"><Plus className="size-4" />Save</button></form>
          </section>
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/20 bg-base-100 p-4"><div><h2 className="text-sm font-bold text-error">Permanent deletion</h2><p className="text-xs text-base-content/60">Export your data first. Purge requires typing DELETE and lists each category before deletion.</p></div><SecondaryButton size="sm" icon={Trash2} className="text-error" onClick={() => { setPurgeOpen(true); setConfirm(""); }}>Choose data to purge</SecondaryButton></section>
        </>}
      </>}
    </div>
    {purgeOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="purge-title"><div className="w-full max-w-md space-y-3 rounded-2xl border border-base-300 bg-base-100 p-5 shadow-xl"><h2 id="purge-title" className="text-base font-bold">Choose data to permanently delete</h2><p className="text-xs text-base-content/60">The token usage ledger stays for quota integrity and contains no prompts or message content.</p>{[["history","AI conversation history"],["memory","Saved AI preference items and personalization profile"],["embeddings","Local AI search index/cache (none is stored on the server)"],["tasksReminders","AI-created tasks and reminders (separate user data)"]].map(([field,label]) => <label key={field} className="flex items-start gap-2 text-xs"><input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={options[field]} onChange={(event) => setOptions((current) => ({ ...current, [field]: event.target.checked }))} /><span>{label}</span></label>)}<label className="block text-xs font-semibold">Type DELETE to confirm<input autoFocus aria-label="Type DELETE to confirm purge" value={confirm} onChange={(event) => setConfirm(event.target.value)} className="input input-bordered input-sm mt-1 w-full" /></label><div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setPurgeOpen(false)}>Cancel</button><button type="button" className="btn btn-error btn-sm" disabled={confirm !== "DELETE" || !Object.values(options).some(Boolean)} onClick={handlePurge}>Delete selected data</button></div></div></div>}
  </div>;
};

export default SettingsScreen;
