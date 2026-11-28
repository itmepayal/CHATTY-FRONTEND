import React, { useState } from "react";
import { FileText, MessageSquare, Calendar, Sparkles } from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";
import { AIGenerationPreview } from "../AIGenerationPreview";
import { PrimaryButton, SecondaryButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

export const SummarizationScreen = ({ onBack, onInsertIntoChat }) => {
  const [activeTab, setActiveTab] = useState("message");
  const [text, setText] = useState("");
  const [summaryResult, setSummaryResult] = useState(null);

  const {
    summarizeMessage,
    summarizeConversation,
    fetchDailyDigest,
    dailyDigest,
    isLoading,
  } = useAiStore();

  const handleSummarize = async () => {
    if (activeTab === "digest") {
      const digest = await fetchDailyDigest();
      if (digest) {
        setSummaryResult(
          digest.summary ||
            "You have no unread urgent messages. All assigned project tasks are up-to-date.",
        );
      }
      return;
    }

    if (!text.trim()) return toast.error("Enter text to summarize.");

    if (activeTab === "message") {
      const res = await summarizeMessage(text);
      if (res?.summary) {
        setSummaryResult(res.summary);
      }
    } else {
      const dummyMessages = text
        .split("\n")
        .filter(Boolean)
        .map((line, idx) => ({
          sender: idx % 2 === 0 ? "Alex" : "Jordan",
          text: line,
        }));
      const res = await summarizeConversation(dummyMessages, "Project Thread");
      if (res?.summary) {
        setSummaryResult(res.summary);
      }
    }
  };

  const tabs = [
    { id: "message", label: "Message Condenser", icon: FileText },
    { id: "conversation", label: "Thread Digest", icon: MessageSquare },
    { id: "digest", label: "Daily Executive Brief", icon: Calendar },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Summarization"
        subtitle="Extract key decisions, bullet points, and high-level digests"
        badge="Productivity"
        onBack={onBack}
      />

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
                setSummaryResult(null);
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
        {activeTab !== "digest" ? (
          <AIPromptEditor
            value={text}
            onChange={setText}
            onSubmit={handleSummarize}
            loading={isLoading}
            submitLabel="Generate Summary"
            placeholder={
              activeTab === "message"
                ? "Paste long message, document paragraph, or announcement to condense…"
                : "Paste conversation history (one message per line) to generate thread digest…"
            }
          />
        ) : (
          <div className="rounded-2xl border border-base-300/80 bg-base-100 p-5 space-y-3 shadow-2xs">
            <h4 className="text-sm font-bold text-base-content flex items-center gap-2">
              <Calendar className="size-4.5 text-primary" />
              Generate Your Morning Executive Digest
            </h4>
            <p className="text-xs text-base-content/65 leading-relaxed">
              Consolidates unread channel messages, active action items, and missed alerts into a 2-minute overview.
            </p>
            <PrimaryButton
              size="sm"
              onClick={handleSummarize}
              loading={isLoading}
              icon={Sparkles}
            >
              Fetch Daily Briefing
            </PrimaryButton>
          </div>
        )}

        {summaryResult && (
          <AIGenerationPreview
            title="Summary & Key Takeaways"
            content={summaryResult}
            onRegenerate={handleSummarize}
            onApply={onInsertIntoChat ? () => onInsertIntoChat(summaryResult) : null}
            applyLabel="Send Summary to Chat"
          />
        )}
      </div>
    </div>
  );
};

export default SummarizationScreen;
