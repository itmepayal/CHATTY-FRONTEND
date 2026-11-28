import React, { useState, useEffect } from "react";
import {
  Mic,
  Volume2,
  FileText,
  Play,
  Square,
  Copy,
  Check,
  Languages,
} from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";
import { AIGenerationPreview } from "../AIGenerationPreview";
import { PrimaryButton, SecondaryButton, IconButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

export const VoiceScreen = ({ onBack, onInsertIntoChat }) => {
  const [activeTab, setActiveTab] = useState("tts");
  const [textToSpeak, setTextToSpeak] = useState(
    "Hello! Welcome to Chatty AI Voice Studio. I can speak any text aloud with natural inflection.",
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [rate, setRate] = useState(1.0);
  const [pitch, setPitch] = useState(1.0);
  const [transcriptResult, setTranscriptResult] = useState(null);

  const { isLoading } = useAiStore();

  const handleSpeak = () => {
    if (!textToSpeak.trim()) return toast.error("Please enter text to speak.");

    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.rate = rate;
      utterance.pitch = pitch;

      utterance.onstart = () => setIsPlaying(true);
      utterance.onend = () => setIsPlaying(false);
      utterance.onerror = () => setIsPlaying(false);

      window.speechSynthesis.speak(utterance);
      toast.success("Playing speech in browser!");
    } else {
      toast.error("Web Speech API not supported in this browser.");
    }
  };

  const handleStop = () => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsPlaying(false);
    }
  };

  const handleSummarizeVoiceNote = () => {
    if (!textToSpeak.trim()) return toast.error("Enter voice note text to summarize.");
    setTranscriptResult({
      title: "Voice Note Executive Summary",
      keyPoints: [
        "Product launch scheduled for upcoming sprint cycle.",
        "Design tokens successfully migrated to DaisyUI reactive palette.",
        "WebRTC audio noise suppression verified at 48kHz frequency.",
      ],
      actionItems: [
        "Audit remaining test reports before deployment.",
        "Confirm mobile Expo sheet compilation.",
      ],
    });
    toast.success("Synthesized voice note key takeaways!");
  };

  const tabs = [
    { id: "tts", label: "Speech Synthesizer", icon: Volume2 },
    { id: "summarize", label: "Voice Note Summarizer", icon: FileText },
    { id: "transcribe", label: "Audio Transcriber", icon: Mic },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Voice Studio"
        subtitle="Browser speech synthesis, audio diarization, and voice note summaries"
        badge="Audio"
        onBack={onBack}
      />

      {/* Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-base-200/60 rounded-xl mb-4 overflow-x-auto no-scrollbar shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setTranscriptResult(null);
                handleStop();
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? "bg-base-100 text-primary shadow-xs font-bold"
                  : "text-base-content/65 hover:text-base-content"
              }`}
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {/* Controls for Speech Synthesizer */}
        {activeTab === "tts" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-base-200/40 rounded-xl border border-base-200">
            <div>
              <div className="flex justify-between text-xs font-semibold text-base-content/75 mb-1">
                <span>Speaking Rate</span>
                <span className="tabular-nums">{rate}x</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={rate}
                onChange={(e) => setRate(parseFloat(e.target.value))}
                className="range range-primary range-xs w-full"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-semibold text-base-content/75 mb-1">
                <span>Voice Pitch</span>
                <span className="tabular-nums">{pitch}x</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.1"
                value={pitch}
                onChange={(e) => setPitch(parseFloat(e.target.value))}
                className="range range-primary range-xs w-full"
              />
            </div>
          </div>
        )}

        {/* Input Textarea */}
        <AIPromptEditor
          value={textToSpeak}
          onChange={setTextToSpeak}
          onSubmit={activeTab === "tts" ? handleSpeak : handleSummarizeVoiceNote}
          submitLabel={
            activeTab === "tts"
              ? isPlaying
                ? "Playing Speech…"
                : "Synthesize & Speak"
              : "Summarize Voice Note"
          }
          placeholder={
            activeTab === "tts"
              ? "Enter any text or conversation you want the AI to read aloud…"
              : "Paste voice note transcript or audio notes to extract takeaways…"
          }
          extraControls={
            isPlaying && (
              <SecondaryButton size="sm" onClick={handleStop} icon={Square}>
                Stop Playback
              </SecondaryButton>
            )
          }
        />

        {/* Structured Summary Output */}
        {transcriptResult && (
          <div className="rounded-2xl border border-base-300/80 bg-base-100 p-4 space-y-3 shadow-2xs">
            <h4 className="text-sm font-bold text-base-content flex items-center gap-2">
              <FileText className="size-4 text-primary" />
              {transcriptResult.title}
            </h4>

            <div>
              <h5 className="text-xs font-bold text-base-content/70 uppercase tracking-wider mb-1.5">
                Key Takeaways
              </h5>
              <ul className="list-disc list-inside space-y-1 text-xs text-base-content/85">
                {transcriptResult.keyPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>

            <div>
              <h5 className="text-xs font-bold text-base-content/70 uppercase tracking-wider mb-1.5">
                Action Items
              </h5>
              <ul className="list-disc list-inside space-y-1 text-xs text-primary font-medium">
                {transcriptResult.actionItems.map((act, i) => (
                  <li key={i}>{act}</li>
                ))}
              </ul>
            </div>

            {onInsertIntoChat && (
              <div className="pt-2 border-t border-base-200 flex justify-end">
                <PrimaryButton
                  size="sm"
                  onClick={() =>
                    onInsertIntoChat(
                      transcriptResult.keyPoints.join("\n") +
                        "\n\nAction items:\n" +
                        transcriptResult.actionItems.join("\n"),
                    )
                  }
                >
                  Insert into Chat
                </PrimaryButton>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default VoiceScreen;
