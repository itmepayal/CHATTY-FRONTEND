import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Volume2, FileText, Play, Pause, Square, Copy, Check } from "lucide-react";
import { axiosInstance } from "../../../lib/axios";
import { AIPageHeader } from "../AIPageHeader";
import { PrimaryButton, SecondaryButton } from "../../chat-ui";
import { getAiErrorMessage } from "../../../lib/aiErrors.js";

const LIMIT = 2000;

const voiceKey = (voice) => voice.voiceURI || `${voice.name}::${voice.lang}`;

export function useSpeechSynthesis({ text, selectedVoiceKey, rate, pitch, volume }) {
  const [voices, setVoices] = useState([]);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const speakingRef = useRef(false);
  const voicesRef = useRef([]); const settingsRef = useRef({ text, selectedVoiceKey, rate, pitch, volume });
  const activeUtteranceRef = useRef(null); const chunksRef = useRef([]); const chunkIndexRef = useRef(0); const runIdRef = useRef(0);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  settingsRef.current = { text, selectedVoiceKey, rate, pitch, volume };
  speakingRef.current = speaking;
  const resolveVoice = useCallback(() => {
    const { selectedVoiceKey: key, text: source } = settingsRef.current;
    const available = voicesRef.current;
    if (key) return available.find((voice) => voiceKey(voice) === key) || available.find((voice) => `${voice.name}::${voice.lang}` === key) || null;
    const hindi = /[\u0900-\u097F]/.test(source || "");
    const preferred = hindi ? ["hi-IN", "hi"] : ["en-IN", "en-US", "en"];
    return available.find((voice) => preferred.some((lang) => voice.lang?.toLowerCase() === lang.toLowerCase())) || available.find((voice) => preferred.some((lang) => voice.lang?.toLowerCase().startsWith(lang.toLowerCase()))) || available[0] || null;
  }, []);
  const launchChunk = useCallback((runId) => {
    if (runId !== runIdRef.current) return;
    const chunks = chunksRef.current;
    while (chunkIndexRef.current < chunks.length && !chunks[chunkIndexRef.current].trim()) chunkIndexRef.current += 1;
    if (chunkIndexRef.current >= chunks.length) { activeUtteranceRef.current = null; setSpeaking(false); setPaused(false); return; }
    const { rate: currentRate, pitch: currentPitch, volume: currentVolume } = settingsRef.current;
    const voice = resolveVoice();
    const utterance = new SpeechSynthesisUtterance(chunks[chunkIndexRef.current].trim());
    utterance.voice = voice;
    utterance.lang = voice?.lang || (/[\u0900-\u097F]/.test(settingsRef.current.text || "") ? "hi-IN" : "en-IN");
    utterance.rate = currentRate; utterance.pitch = currentPitch; utterance.volume = currentVolume;
    activeUtteranceRef.current = utterance;
    utterance.onstart = () => { if (runId === runIdRef.current) setSpeaking(true); };
    utterance.onend = () => { if (runId !== runIdRef.current) return; chunkIndexRef.current += 1; launchChunk(runId); };
    utterance.onerror = () => { if (runId === runIdRef.current) { activeUtteranceRef.current = null; setSpeaking(false); setPaused(false); } };
    window.speechSynthesis.speak(utterance);
  }, [resolveVoice]);
  const cancel = useCallback(() => { runIdRef.current += 1; activeUtteranceRef.current = null; if (supported) window.speechSynthesis.cancel(); setSpeaking(false); setPaused(false); }, [supported]);
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const update = () => { const latest = synth.getVoices(); voicesRef.current = latest; setVoices(latest); };
    update(); synth.addEventListener("voiceschanged", update);
    return () => { synth.removeEventListener("voiceschanged", update); synth.cancel(); };
  }, [supported]);
  const speak = useCallback((text) => {
    if (!supported || !text.trim()) return;
    runIdRef.current += 1; window.speechSynthesis.cancel(); activeUtteranceRef.current = null;
    chunksRef.current = text.match(/[^.!?。！？]+[.!?。！？]*/g) || [text]; chunkIndexRef.current = 0;
    setSpeaking(true); setPaused(false); launchChunk(runIdRef.current);
  }, [launchChunk, supported]);
  useEffect(() => {
    if (!supported || !speakingRef.current) return;
    runIdRef.current += 1; const runId = runIdRef.current;
    window.speechSynthesis.cancel(); activeUtteranceRef.current = null; setPaused(false);
    launchChunk(runId);
  }, [selectedVoiceKey, rate, pitch, volume, launchChunk, supported]);
  const pause = useCallback(() => { if (supported) window.speechSynthesis.pause(); setPaused(true); }, [supported]);
  const resume = useCallback(() => { if (supported) window.speechSynthesis.resume(); setPaused(false); }, [supported]);
  return { voices, supported, speaking, paused, speak, pause, resume, cancel, resolveVoice };
}

export function useSpeechRecognition() {
  const recognitionRef = useRef(null); const listeningRef = useRef(false); const finalRef = useRef("");
  const [status, setStatus] = useState("idle"); const [transcript, setTranscript] = useState(""); const [interim, setInterim] = useState("");
  const [language, setLanguage] = useState("en-IN"); const [error, setError] = useState("");
  const stop = useCallback(() => { listeningRef.current = false; try { recognitionRef.current?.stop(); } catch { /* recognition may already have ended */ } recognitionRef.current = null; setStatus("idle"); setInterim(""); }, []);
  const start = useCallback(() => {
    const API = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!API) { setError("Speech recognition is not supported. Use Chrome or Edge."); setStatus("error"); return; }
    setError(""); setStatus("requesting"); listeningRef.current = true;
    const create = () => {
      if (!listeningRef.current) return;
      const rec = new API(); recognitionRef.current = rec; rec.continuous = true; rec.interimResults = true; rec.lang = language;
      rec.onstart = () => setStatus("listening");
      rec.onresult = (event) => {
        let partial = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const value = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalRef.current = `${finalRef.current}${finalRef.current && !/\s$/.test(finalRef.current) ? " " : ""}${value}`;
          else partial += value;
        }
        setTranscript(finalRef.current.slice(0, LIMIT)); setInterim(partial);
      };
      rec.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") { listeningRef.current = false; setError("Microphone access was denied. Allow microphone access in your browser settings."); setStatus("error"); }
        else if (event.error === "audio-capture") { listeningRef.current = false; setError("No microphone was found. Connect a microphone and try again."); setStatus("error"); }
        else if (event.error === "network") { setError("Recognition needs an internet connection."); }
        else if (event.error !== "no-speech" && event.error !== "aborted") { setError(`Recognition error: ${event.error}`); }
      };
      rec.onend = () => { if (listeningRef.current) { setTimeout(() => { if (listeningRef.current) create(); }, 250); } else { setStatus("idle"); setInterim(""); } };
      try { rec.start(); } catch { if (listeningRef.current) setTimeout(create, 300); }
    };
    create();
  }, [language]);
  useEffect(() => () => { listeningRef.current = false; try { recognitionRef.current?.abort(); } catch { /* recognition may already have ended */ } }, []);
  const edit = (value) => { setTranscript(value.slice(0, LIMIT)); finalRef.current = value.slice(0, LIMIT); };
  return { status, transcript, interim, language, setLanguage, error, start, stop, edit, clear: () => edit("") };
}

export function useSummarize(text) {
  const [result, setResult] = useState(null); const [loading, setLoading] = useState(false); const [error, setError] = useState(""); const controller = useRef(null);
  useEffect(() => { controller.current?.abort(); controller.current = null; setResult(null); setError(""); setLoading(false); }, [text]);
  useEffect(() => () => controller.current?.abort(), []);
  const run = async () => {
    controller.current?.abort(); const abort = new AbortController(); controller.current = abort; setLoading(true); setError("");
    try {
      const response = await axiosInstance.post("/ai/voice/summarize", { transcript: text, text }, { signal: abort.signal });
      const data = response.data?.data || response.data;
      if (typeof data.summary !== "string" || !Array.isArray(data.keyTakeaways) || !data.keyTakeaways.every((x) => typeof x === "string") || !Array.isArray(data.actionItems) || !data.actionItems.every((x) => typeof x === "string")) throw new Error("The summary service returned an invalid response.");
      setResult(data);
    } catch (e) { if (e.name !== "CanceledError" && e.name !== "AbortError") setError(getAiErrorMessage(e, "Unable to summarize this transcript.")); }
    finally { if (!abort.signal.aborted) setLoading(false); }
  };
  return { result, loading, error, run };
}

export const VoiceScreen = ({ onBack, onInsertIntoChat }) => {
  const [activeTab, setActiveTab] = useState("tts"); const [speechText, setSpeechText] = useState(""); const [summaryText, setSummaryText] = useState("");
  const [rate, setRate] = useState(1); const [pitch, setPitch] = useState(1); const [volume, setVolume] = useState(1); const [voiceSelection, setVoiceSelection] = useState(""); const [manualVoice, setManualVoice] = useState(false); const [copied, setCopied] = useState(false);
  const speech = useSpeechSynthesis({ text: speechText, selectedVoiceKey: voiceSelection, rate, pitch, volume }); const recognition = useSpeechRecognition(); const summary = useSummarize(summaryText);
  const cancelSpeech = speech.cancel; const stopRecognition = recognition.stop;
  const cancelAll = useCallback(() => { cancelSpeech(); stopRecognition(); }, [cancelSpeech, stopRecognition]);
  useEffect(() => () => cancelAll(), [cancelAll]);
  const detectedHindi = /[\u0900-\u097F]/.test(speechText);
  const autoVoice = speech.voices.find((voice) => voice.lang?.toLowerCase() === (detectedHindi ? "hi-in" : "en-in")) || speech.voices.find((voice) => voice.lang?.toLowerCase() === (detectedHindi ? "hi" : "en-us")) || speech.voices.find((voice) => voice.lang?.toLowerCase().startsWith(detectedHindi ? "hi" : "en")) || speech.voices[0];
  const selectedVoice = manualVoice ? (speech.voices.find((voice) => voiceKey(voice) === voiceSelection) || autoVoice) : autoVoice;
  const groupedVoices = speech.voices.reduce((groups, voice) => { const lang = voice.lang || "Unknown"; (groups[lang] ||= []).push(voice); return groups; }, {});
  const langOrder = Object.keys(groupedVoices).sort((a, b) => { const rank = (lang) => lang.toLowerCase().startsWith("hi-in") ? 0 : lang.toLowerCase().startsWith("en-in") ? 1 : 2; return rank(a) - rank(b) || a.localeCompare(b); });
  const summaryFormatted = summary.result ? `${summary.result.summary}\n\nKey takeaways:\n${summary.result.keyTakeaways.map((x) => `• ${x}`).join("\n")}${summary.result.actionItems.length ? `\n\nAction items:\n${summary.result.actionItems.map((x) => `• ${x}`).join("\n")}` : ""}` : "";
  const copy = async (value) => { await navigator.clipboard?.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const tabs = [{ id: "tts", label: "Speech Synthesizer", icon: Volume2 }, { id: "summarize", label: "Voice Note Summarizer", icon: FileText }, { id: "transcribe", label: "Audio Transcriber", icon: Mic }];
  return <div className="flex flex-col h-full min-h-0">
    <AIPageHeader title="AI Voice Studio" subtitle="Browser speech tools and transcript summaries" badge="Audio" onBack={onBack} />
    <div role="tablist" aria-label="Voice studio tools" className="flex gap-1.5 p-1 bg-base-200/60 rounded-xl mb-4 overflow-x-auto shrink-0">{tabs.map(({ id, label, icon: Icon }) => <button key={id} role="tab" aria-selected={activeTab === id} type="button" onClick={() => { cancelAll(); setActiveTab(id); }} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${activeTab === id ? "bg-base-100 text-primary shadow-xs" : "text-base-content/65 hover:text-base-content"}`}><Icon className="size-3.5" />{label}</button>)}</div>
    <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
      {activeTab === "tts" && <section className="space-y-3"><textarea aria-label="Text to speak" maxLength={LIMIT} rows={5} value={speechText} onChange={(e) => setSpeechText(e.target.value)} placeholder="Enter text to speak…" className="textarea textarea-bordered w-full text-sm focus-visible:outline-primary"/><div className="text-right text-xs text-base-content/50">{speechText.length} / {LIMIT}</div>
        {!speech.supported ? <p role="status" className="text-sm text-warning">Speech synthesis is not supported in this browser.</p> : <>
        <label className="text-xs block">Voice<select aria-label="Speech voice" className="select select-bordered select-sm w-full mt-1" value={manualVoice ? voiceSelection : (autoVoice ? voiceKey(autoVoice) : "")} onChange={(e) => { setVoiceSelection(e.target.value); setManualVoice(Boolean(e.target.value)); }}><option value="">Automatic ({autoVoice?.name || "system voice"})</option>{langOrder.map((lang) => <optgroup key={lang} label={lang}>{groupedVoices[lang].map((voice) => <option key={voiceKey(voice)} value={voiceKey(voice)}>{voice.name}</option>)}</optgroup>)}</select></label>
        {speechText && selectedVoice && (detectedHindi ? !selectedVoice.lang?.toLowerCase().startsWith("hi") : !selectedVoice.lang?.toLowerCase().startsWith("en")) && <p className="text-[11px] text-warning">Text language may not match this voice ({selectedVoice.lang}).</p>}
        {[["Rate", rate, setRate, .5, 2, .1], ["Pitch", pitch, setPitch, .5, 1.5, .1], ["Volume", volume, setVolume, 0, 1, .05]].map(([label, value, setter, min, max, step]) => <label key={label} className="block text-xs">{label}: {value}<input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(e) => setter(Number(e.target.value))} className="range range-primary range-xs w-full mt-2" /></label>)}
        <div className="flex flex-wrap gap-2 items-center">{speech.speaking && <span className="size-2 rounded-full bg-primary animate-pulse" aria-label="Speaking"/>}<PrimaryButton size="sm" icon={Play} disabled={!speechText.trim()} onClick={() => speech.speak(speechText)}>Play</PrimaryButton><SecondaryButton size="sm" icon={Pause} disabled={!speech.speaking || speech.paused} onClick={speech.pause}>Pause</SecondaryButton><SecondaryButton size="sm" icon={Play} disabled={!speech.paused} onClick={speech.resume}>Resume</SecondaryButton><SecondaryButton size="sm" icon={Square} disabled={!speech.speaking} onClick={speech.cancel}>Stop</SecondaryButton></div></>}</section>}
      {activeTab === "summarize" && <section className="space-y-3"><textarea aria-label="Transcript to summarize" maxLength={LIMIT} rows={6} value={summaryText} onChange={(e) => setSummaryText(e.target.value)} placeholder="Paste the voice note transcript…" className="textarea textarea-bordered w-full text-sm focus-visible:outline-primary"/><div className="text-right text-xs text-base-content/50">{summaryText.length} / {LIMIT}</div><div className="flex gap-2"><PrimaryButton size="sm" disabled={summaryText.trim().length < 20 || summary.loading} loading={summary.loading} onClick={summary.run}>Summarize Transcript</PrimaryButton>{summary.error && <SecondaryButton size="sm" onClick={summary.run}>Retry</SecondaryButton>}</div>{summary.error && <p role="alert" className="text-sm text-error">{summary.error}</p>}{summary.result && <article className="rounded-2xl border border-base-300 p-4 space-y-3"><p className="text-sm">{summary.result.summary}</p><div><h4 className="text-xs font-bold uppercase">Key takeaways</h4><ul className="list-disc pl-5 text-sm">{summary.result.keyTakeaways.map((x,i)=><li key={i}>{x}</li>)}</ul></div>{summary.result.actionItems.length > 0 && <div><h4 className="text-xs font-bold uppercase">Action items</h4><ul className="list-disc pl-5 text-sm text-primary">{summary.result.actionItems.map((x,i)=><li key={i}>{x}</li>)}</ul></div>}<div className="flex gap-2"><SecondaryButton size="sm" icon={copied ? Check : Copy} onClick={() => copy(summaryFormatted)}>Copy</SecondaryButton>{onInsertIntoChat && <PrimaryButton size="sm" onClick={() => onInsertIntoChat(summaryFormatted)}>Insert into Chat</PrimaryButton>}</div></article>}</section>}
      {activeTab === "transcribe" && <section className="space-y-3"><p className="text-xs text-base-content/60">Browser recognition needs internet and works on HTTPS or localhost. Audio may be sent to Google. Speaker identification is not available.</p><label className="text-xs">Language<select aria-label="Recognition language" className="select select-bordered select-sm w-full mt-1" value={recognition.language} onChange={(e) => recognition.setLanguage(e.target.value)}>{[["en-IN","English (India)"],["hi-IN","Hindi (India)"],["en-US","English (US)"],["en-GB","English (UK)"],["mr-IN","Marathi (India)"],["pa-IN","Punjabi (India)"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><div className="relative"><textarea aria-label="Editable transcript" maxLength={LIMIT} rows={7} value={recognition.transcript} onChange={(e) => recognition.edit(e.target.value)} placeholder="Your transcript will appear here…" className="textarea textarea-bordered w-full pr-12 text-sm focus-visible:outline-primary"/>{recognition.transcript && <button type="button" aria-label="Clear transcript" onClick={recognition.clear} className="btn btn-ghost btn-xs absolute right-3 top-3">×</button>}<p aria-live="polite" className="min-h-5 text-xs text-base-content/50">{recognition.interim && <span className="italic">{recognition.interim}</span>}</p></div><div className="flex justify-between text-xs text-base-content/50"><span>{recognition.status}</span><span>{recognition.transcript.length} / {LIMIT}</span></div><div className="flex flex-wrap gap-2">{recognition.status === "idle" || recognition.status === "error" ? <PrimaryButton size="sm" icon={Mic} onClick={recognition.start}>Start microphone</PrimaryButton> : <SecondaryButton size="sm" icon={Square} onClick={recognition.stop}>Stop microphone</SecondaryButton>}{recognition.transcript && <SecondaryButton size="sm" icon={copied ? Check : Copy} onClick={() => copy(recognition.transcript)}>Copy</SecondaryButton>}{onInsertIntoChat && recognition.transcript && <PrimaryButton size="sm" onClick={() => onInsertIntoChat(recognition.transcript)}>Summarize Transcript</PrimaryButton>}</div>{recognition.error && <p role="alert" className="text-sm text-error">{recognition.error}</p>}</section>}
    </div>
  </div>;
};

export default VoiceScreen;
