import React, { useEffect, useRef, useState } from "react";
import { FileText, MessageSquare, Calendar, Sparkles, RefreshCw, Copy, Check } from "lucide-react";
import { axiosInstance } from "../../../lib/axios";
import { AIPageHeader } from "../AIPageHeader";
import { PrimaryButton, IconButton } from "../../chat-ui";
import { getAiErrorMessage } from "../../../lib/aiErrors.js";

const LIMIT = 2000;
const errorText = (error) => getAiErrorMessage(error, "Could not generate the summary. Try again.");
const unwrap = (response) => response?.data?.data ?? response?.data;

export const SummarizationScreen = ({ onBack, onInsertIntoChat }) => {
  const [activeTab, setActiveTab] = useState("message");
  const [messageText, setMessageText] = useState(""); const [threadText, setThreadText] = useState("");
  const [messageResult, setMessageResult] = useState(null); const [threadResult, setThreadResult] = useState(null); const [dailyResult, setDailyResult] = useState(null);
  const [loading, setLoading] = useState(false); const [error, setError] = useState(""); const [copied, setCopied] = useState(false);
  const requestRef = useRef(null);
  const cancelRequest = () => { requestRef.current?.abort(); requestRef.current = null; };
  useEffect(() => () => { requestRef.current?.abort(); }, []);
  const switchTab = (id) => { cancelRequest(); setLoading(false); setError(""); setActiveTab(id); };

  const runRequest = async (kind) => {
    const input = kind === "message" ? messageText.trim() : threadText.trim();
    if (kind !== "daily" && (input.length < 20 || input.length > LIMIT)) return;
    cancelRequest(); const controller = new AbortController(); requestRef.current = controller;
    setLoading(true); setError("");
    try {
      let result;
      if (kind === "daily") {
        result = unwrap(await axiosInstance.get("/ai/daily-brief", { signal: controller.signal }));
        if (typeof result?.headline !== "string" || typeof result.isEmpty !== "boolean" || !["keyTakeaways", "urgent", "actionItems", "missedCalls"].every((key) => Array.isArray(result[key]))) throw new Error("The daily brief response was invalid.");
        if (!result.keyTakeaways.every((x) => typeof x === "string") || !result.urgent.every((x) => x && typeof x.from === "string" && typeof x.chat === "string" && typeof x.summary === "string") || !result.actionItems.every((x) => x && typeof x.task === "string" && typeof x.owner === "string" && (x.due == null || typeof x.due === "string")) || !result.missedCalls.every((x) => x && typeof x.from === "string" && typeof x.type === "string")) throw new Error("The daily brief response was invalid.");
        if (!controller.signal.aborted) setDailyResult(result);
      } else if (kind === "message") {
        result = unwrap(await axiosInstance.post("/ai/summarize", { text: input }, { signal: controller.signal }));
        if (typeof result?.summary !== "string" || !Array.isArray(result.keyPoints) || !result.keyPoints.every((x) => typeof x === "string")) throw new Error("The summary response was invalid.");
        if (!controller.signal.aborted) setMessageResult(result);
      } else {
        result = unwrap(await axiosInstance.post("/ai/conversation/digest", { text: input }, { signal: controller.signal }));
        if (typeof result?.problem !== "string" || !Array.isArray(result.decisions) || !result.decisions.every((x) => typeof x === "string") || !Array.isArray(result.actionItems) || !result.actionItems.every((x) => x && typeof x.task === "string" && typeof x.owner === "string" && (x.due == null || typeof x.due === "string"))) throw new Error("The thread digest response was invalid.");
        if (!controller.signal.aborted) setThreadResult(result);
      }
    } catch (caught) {
      if (!controller.signal.aborted) setError(errorText(caught));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
      if (requestRef.current === controller) requestRef.current = null;
    }
  };
  const editInput = (setter, clearResult) => (value) => { cancelRequest(); setLoading(false); setError(""); clearResult(null); setter(value.slice(0, LIMIT)); };
  const dailyText = (brief) => {
    if (brief.isEmpty) return "You're all caught up. No unread messages, mentions or pending tasks in the last 24 hours.";
    return [brief.headline, ...brief.keyTakeaways.map((x) => `• ${x}`), ...brief.urgent.map((x) => `Urgent — ${x.from} (${x.chat}): ${x.summary}`), ...brief.actionItems.map((x) => `Action item — ${x.task} (${x.owner}${x.due ? `, due ${x.due}` : ""})`), ...brief.missedCalls.map((x) => `Missed ${x.type} call from ${x.from}`)].join("\n");
  };
  const threadFormatted = threadResult && [`Problem: ${threadResult.problem}`, ...(threadResult.decisions.length ? [`Decisions:\n${threadResult.decisions.map((x) => `• ${x}`).join("\n")}`] : []), ...(threadResult.actionItems.length ? [`Action items:\n${threadResult.actionItems.map((x) => `• ${x.task} — ${x.owner}${x.due ? ` (due ${x.due})` : ""}`).join("\n")}`] : [])].join("\n\n");
  const messageFormatted = messageResult && [messageResult.summary, ...(messageResult.keyPoints.length ? [`Key takeaways:\n${messageResult.keyPoints.map((x) => `• ${x}`).join("\n")}`] : [])].join("\n\n");
  const copy = async (value) => { try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setError("Clipboard access failed. Please copy the text manually."); } };
  const tabs = [{ id: "message", label: "Message Condenser", icon: FileText }, { id: "conversation", label: "Thread Digest", icon: MessageSquare }, { id: "digest", label: "Daily Executive Brief", icon: Calendar }];
  return <div className="flex flex-col h-full min-h-0">
    <AIPageHeader title="AI Summarization" subtitle="Summaries grounded in your text and recent activity" badge="Productivity" onBack={onBack} />
    <div role="tablist" aria-label="Summarization tools" className="flex items-center gap-1.5 p-1 bg-base-200/60 rounded-xl mb-4 overflow-x-auto no-scrollbar shrink-0">{tabs.map(({ id, label, icon: Icon }) => <button key={id} role="tab" aria-selected={activeTab === id} type="button" onClick={() => switchTab(id)} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${activeTab === id ? "bg-base-100 text-primary shadow-xs font-bold" : "text-base-content/65 hover:text-base-content"}`}><Icon className="size-3.5" />{label}</button>)}</div>
    <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
      {activeTab === "digest" ? <>
        <div className="rounded-2xl border border-base-300/80 bg-base-100 p-5 space-y-3 shadow-2xs"><h4 className="text-sm font-bold flex items-center gap-2"><Calendar className="size-4.5 text-primary" />Generate Your Morning Executive Digest</h4><p className="text-xs text-base-content/65">Summary is generated from your recent messages.</p><PrimaryButton size="sm" onClick={() => runRequest("daily")} loading={loading} disabled={loading} icon={Sparkles}>Fetch Daily Briefing</PrimaryButton></div>
        {loading && <div aria-label="Loading daily brief" className="rounded-2xl border border-base-300 p-5 space-y-3 animate-pulse"><div className="h-4 w-2/3 rounded bg-base-300"/><div className="h-3 w-full rounded bg-base-200"/><div className="h-3 w-4/5 rounded bg-base-200"/></div>}
        {error && activeTab === "digest" && <div role="alert" className="rounded-xl border border-error/40 p-3 text-sm text-error">{error}<button type="button" onClick={() => runRequest("daily")} className="ml-3 underline focus-visible:outline focus-visible:outline-2">Retry</button></div>}
        {dailyResult && !loading && <article className="rounded-2xl border border-base-300/80 bg-base-100 overflow-hidden"><header className="flex justify-between items-center px-4 py-3 border-b border-base-200"><h3 className="font-semibold text-sm">Summary &amp; Key Takeaways</h3><div className="flex gap-1"><IconButton icon={copied ? Check : Copy} label={copied ? "Copied" : "Copy daily brief"} size="xs" variant="ghost" onClick={() => copy(dailyText(dailyResult))}/><IconButton icon={RefreshCw} label="Refresh daily brief" size="xs" variant="ghost" disabled={loading} onClick={() => { setDailyResult(null); runRequest("daily"); }}/></div></header><div className="p-4 space-y-4 text-sm">{dailyResult.isEmpty ? <p>{dailyText(dailyResult)}</p> : <><section><h4 className="font-semibold">Headline</h4><p>{dailyResult.headline}</p></section>{dailyResult.keyTakeaways.length > 0 && <section><h4 className="font-semibold">Key Takeaways</h4><ul className="list-disc pl-5">{dailyResult.keyTakeaways.map((item, i) => <li key={i}>{item}</li>)}</ul></section>}{dailyResult.urgent.length > 0 && <section><h4 className="font-semibold">Urgent</h4><ul className="space-y-1">{dailyResult.urgent.map((item, i) => <li key={i}><strong>{item.from}</strong> · {item.chat}: {item.summary}</li>)}</ul></section>}{dailyResult.actionItems.length > 0 && <section><h4 className="font-semibold">Action Items</h4><ul className="list-disc pl-5">{dailyResult.actionItems.map((item, i) => <li key={i}>{item.task} — {item.owner}{item.due ? ` · due ${new Date(item.due).toLocaleString()}` : ""}</li>)}</ul></section>}{dailyResult.missedCalls.length > 0 && <section><h4 className="font-semibold">Missed Calls</h4><ul className="list-disc pl-5">{dailyResult.missedCalls.map((item, i) => <li key={i}>{item.type} call from {item.from}{item.at ? ` · ${new Date(item.at).toLocaleTimeString()}` : ""}</li>)}</ul></section>}</>}<p className="text-xs text-base-content/50">Generated at {new Date(dailyResult.generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p><div className="pt-2 border-t border-base-200 flex justify-end"><PrimaryButton size="sm" disabled={!dailyResult} onClick={() => onInsertIntoChat?.(dailyText(dailyResult))}>Send Summary to Chat</PrimaryButton></div></div></article>}
      </> : <>
        <section className="rounded-2xl border border-base-300/80 bg-base-100 p-4 space-y-3"><div className="relative"><textarea aria-label={activeTab === "message" ? "Text to condense" : "Thread text to digest"} value={activeTab === "message" ? messageText : threadText} onChange={(e) => activeTab === "message" ? editInput(setMessageText, setMessageResult)(e.target.value) : editInput(setThreadText, setThreadResult)(e.target.value)} maxLength={LIMIT} rows={6} placeholder={activeTab === "message" ? "Paste the message or text you want condensed…" : "Paste the real conversation or thread text…"} className="textarea textarea-bordered w-full text-sm focus-visible:outline-primary"/></div><div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2"><span className="text-xs text-base-content/50">{(activeTab === "message" ? messageText : threadText).length} / {LIMIT}</span><PrimaryButton size="sm" disabled={loading || (activeTab === "message" ? messageText.trim().length : threadText.trim().length) < 20} loading={loading} onClick={() => runRequest(activeTab === "message" ? "message" : "thread")}>Generate Summary</PrimaryButton></div></section>
        {loading && <div aria-label="Generating summary" className="rounded-2xl border border-base-300 p-5 space-y-3 animate-pulse"><div className="h-4 w-2/3 rounded bg-base-300"/><div className="h-3 w-full rounded bg-base-200"/></div>}
        {error && <div role="alert" className="rounded-xl border border-error/40 p-3 text-sm text-error">{error}<button type="button" onClick={() => runRequest(activeTab === "message" ? "message" : "thread")} className="ml-3 underline focus-visible:outline focus-visible:outline-2">Retry</button></div>}
        {!loading && activeTab === "message" && messageResult && <ResultCard title="Message Summary" content={messageFormatted} onCopy={() => copy(messageFormatted)} copied={copied} onSend={onInsertIntoChat ? () => onInsertIntoChat(messageFormatted) : null}/>}
        {!loading && activeTab === "conversation" && threadResult && <ResultCard title="Thread Digest" content={threadFormatted} onCopy={() => copy(threadFormatted)} copied={copied} onSend={onInsertIntoChat ? () => onInsertIntoChat(threadFormatted) : null}/>}
      </>}
    </div>
  </div>;
};

const ResultCard = ({ title, content, onCopy, copied, onSend }) => <article className="rounded-2xl border border-base-300/80 bg-base-100 overflow-hidden"><header className="flex justify-between items-center px-4 py-3 border-b border-base-200"><h3 className="font-semibold text-sm">{title}</h3><IconButton icon={copied ? Check : Copy} label={copied ? "Copied" : "Copy summary"} size="xs" variant="ghost" onClick={onCopy}/></header><div className="p-4 text-sm whitespace-pre-wrap">{content}</div>{onSend && <div className="border-t border-base-200 p-3 flex justify-end"><PrimaryButton size="sm" onClick={onSend}>Send Summary to Chat</PrimaryButton></div>}</article>;

export default SummarizationScreen;
