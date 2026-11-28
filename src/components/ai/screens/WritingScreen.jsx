import React, { useState } from "react";
import {
  Wand2,
  PenTool,
  FileText,
  Mail,
  Copy,
  Check,
  RotateCcw,
} from "lucide-react";
import { useAiStore, AI_TONES } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";
import { AIGenerationPreview } from "../AIGenerationPreview";
import { PrimaryButton, SecondaryButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

export const WritingScreen = ({ initialTab = "correct", onBack, onInsertIntoChat }) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [inputText, setInputText] = useState("");
  const [selectedTone, setSelectedTone] = useState("professional");
  const [output, setOutput] = useState(null);
  const [diffChanges, setDiffChanges] = useState([]);

  // Email form state
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");

  const {
    correctEnglish,
    rewriteText,
    composeMessage,
    generateEmail,
    isLoading,
  } = useAiStore();

  const handleExecute = async () => {
    if (!inputText.trim()) {
      return toast.error("Please enter some text or bullet points.");
    }

    if (activeTab === "correct") {
      const res = await correctEnglish(inputText);
      if (res?.value) {
        setOutput(res.value);
        setDiffChanges(res.changes || []);
      }
    } else if (activeTab === "rewrite") {
      const res = await rewriteText(inputText, selectedTone);
      if (res?.value) {
        setOutput(res.value);
        setDiffChanges([]);
      }
    } else if (activeTab === "compose") {
      const res = await composeMessage({
        intent: inputText,
        tone: selectedTone,
      });
      if (res) {
        setOutput(res);
        setDiffChanges([]);
      }
    } else if (activeTab === "email") {
      const res = await generateEmail({
        recipient: recipient || "Team",
        subject: subject || "Project Update",
        points: inputText,
        tone: selectedTone,
      });
      if (res) {
        setOutput(res);
        setDiffChanges([]);
      }
    }
  };

  const handleApply = () => {
    if (output && onInsertIntoChat) {
      onInsertIntoChat(output);
      toast.success("Inserted into message composer!");
    }
  };

  const tabs = [
    { id: "correct", label: "Grammar Corrector", icon: Wand2 },
    { id: "rewrite", label: "7-Tone Rewriter", icon: PenTool },
    { id: "compose", label: "Draft from Intent", icon: FileText },
    { id: "email", label: "Executive Email", icon: Mail },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Writing Studio"
        subtitle="Grammar diff correction, tone transformations, and rapid drafting"
        badge="Essential"
        onBack={onBack}
      />

      {/* Sub Navigation Tabs */}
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
                setOutput(null);
                setDiffChanges([]);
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
        {/* Email Extra Fields */}
        {activeTab === "email" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-base-200/40 rounded-xl border border-base-200">
            <div>
              <label className="text-[11px] font-bold text-base-content/70 block mb-1">
                Recipient / Audience
              </label>
              <input
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="e.g. Engineering Lead, Client, All Staff"
                className="input input-bordered input-sm w-full bg-base-100 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-base-content/70 block mb-1">
                Subject Line
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Q4 Release Plan Review"
                className="input input-bordered input-sm w-full bg-base-100 text-xs rounded-lg"
              />
            </div>
          </div>
        )}

        {/* Tone Selector (for rewrite, compose, email) */}
        {activeTab !== "correct" && (
          <div>
            <label className="text-xs font-semibold text-base-content/75 block mb-1.5">
              Select Desired Tone
            </label>
            <div className="flex flex-wrap gap-1.5">
              {AI_TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => setSelectedTone(tone)}
                  className={`text-xs capitalize px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                    selectedTone === tone
                      ? "bg-primary text-primary-content border-primary font-bold shadow-2xs"
                      : "bg-base-100 border-base-300 text-base-content/75 hover:bg-base-200"
                  }`}
                >
                  {tone}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Prompt Editor */}
        <AIPromptEditor
          value={inputText}
          onChange={setInputText}
          onSubmit={handleExecute}
          loading={isLoading}
          submitLabel={
            activeTab === "correct"
              ? "Fix Grammar & Spelling"
              : activeTab === "rewrite"
              ? `Rewrite as ${selectedTone}`
              : activeTab === "compose"
              ? "Compose Message"
              : "Generate Email"
          }
          placeholder={
            activeTab === "correct"
              ? "Paste any rough draft with spelling mistakes or grammar typos here…"
              : activeTab === "rewrite"
              ? "Enter the message you would like to polish or re-phrase…"
              : activeTab === "compose"
              ? "Write rough bullet points or intent (e.g. 'tell team project launch is delayed to friday')…"
              : "List the key points to cover in the email…"
          }
        />

        {/* Output Preview */}
        {output && (
          <AIGenerationPreview
            title={
              activeTab === "correct"
                ? "Corrected Version (Diff Highlights)"
                : `Rewritten (${selectedTone})`
            }
            content={output}
            diffChanges={diffChanges}
            onRegenerate={handleExecute}
            onApply={onInsertIntoChat ? handleApply : null}
            applyLabel="Insert into Message Composer"
          />
        )}
      </div>
    </div>
  );
};

export default WritingScreen;
