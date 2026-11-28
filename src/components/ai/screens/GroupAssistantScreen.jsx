import React, { useState } from "react";
import { UsersRound, Megaphone, HelpCircle, Sparkles } from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";
import { AIGenerationPreview } from "../AIGenerationPreview";
import { PrimaryButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

export const GroupAssistantScreen = ({ onBack, onInsertIntoChat }) => {
  const [activeTab, setActiveTab] = useState("concierge");
  const [question, setQuestion] = useState("");
  const [announcementTopic, setAnnouncementTopic] = useState("");
  const [result, setResult] = useState(null);

  const { communityAssistant, createAnnouncement, isLoading } = useAiStore();

  const handleExecute = async () => {
    if (activeTab === "concierge") {
      if (!question.trim()) return toast.error("Enter a member question.");
      const guidelines =
        "1. Be respectful to all members. 2. No spam or self-promotion without permission. 3. Use relevant channels for technical discussions.";
      const res = await communityAssistant(question, guidelines);
      if (res) setResult(res);
    } else {
      if (!announcementTopic.trim()) {
        return toast.error("Enter announcement topic and key details.");
      }
      const res = await createAnnouncement(
        announcementTopic,
        "Please review guidelines and submit feedback before tomorrow.",
      );
      if (res) setResult(res);
    }
  };

  const tabs = [
    { id: "concierge", label: "Community Guidelines Concierge", icon: HelpCircle },
    { id: "announcement", label: "Announcement Creator", icon: Megaphone },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Group & Community Assistant"
        subtitle="Member concierges, moderation rules, and broadcast announcements"
        badge="Community"
        onBack={onBack}
      />

      <div className="flex items-center gap-1.5 p-1 bg-base-200/60 rounded-xl mb-4 shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setResult(null);
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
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
        <AIPromptEditor
          value={activeTab === "concierge" ? question : announcementTopic}
          onChange={activeTab === "concierge" ? setQuestion : setAnnouncementTopic}
          onSubmit={handleExecute}
          loading={isLoading}
          submitLabel={
            activeTab === "concierge"
              ? "Consult Guidelines"
              : "Generate Broadcast Announcement"
          }
          placeholder={
            activeTab === "concierge"
              ? "Ask a member question (e.g. 'Can I post external project links in general chat?')…"
              : "Describe announcement event or update (e.g. 'Scheduled server maintenance Saturday 2 AM')…"
          }
        />

        {result && (
          <AIGenerationPreview
            title={
              activeTab === "concierge"
                ? "Community Concierge Response"
                : "Formatted Broadcast Announcement"
            }
            content={result}
            onRegenerate={handleExecute}
            onApply={onInsertIntoChat ? () => onInsertIntoChat(result) : null}
            applyLabel="Send to Group Channel"
          />
        )}
      </div>
    </div>
  );
};

export default GroupAssistantScreen;
