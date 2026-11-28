import React, { useState } from "react";
import { Languages, ArrowLeftRight, Copy, Check } from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";
import { AIGenerationPreview } from "../AIGenerationPreview";
import { PrimaryButton, SecondaryButton, IconButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

const COMMON_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi (हिंदी)" },
  { code: "es", label: "Spanish (Español)" },
  { code: "fr", label: "French (Français)" },
  { code: "de", label: "German (Deutsch)" },
  { code: "ar", label: "Arabic (العربية)" },
  { code: "zh", label: "Chinese (中文)" },
  { code: "ja", label: "Japanese (日本語)" },
  { code: "ru", label: "Russian (Русский)" },
  { code: "pt", label: "Portuguese (Português)" },
];

export const TranslationScreen = ({ onBack, onInsertIntoChat }) => {
  const [activeMode, setActiveMode] = useState("multi");
  const [sourceText, setSourceText] = useState("");
  const [targetLang, setTargetLang] = useState("hi");
  const [sourceLang, setSourceLang] = useState("en");
  const [translatedText, setTranslatedText] = useState("");

  const { translateMessage, hinglishToEnglish, isLoading } = useAiStore();

  const handleTranslate = async () => {
    if (!sourceText.trim()) return toast.error("Enter text to translate.");

    if (activeMode === "multi") {
      const res = await translateMessage(sourceText, targetLang);
      if (res) setTranslatedText(res);
    } else {
      const res = await hinglishToEnglish(sourceText);
      if (res?.value) setTranslatedText(res.value);
    }
  };

  const handleSwap = () => {
    const temp = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(temp);
    if (translatedText) {
      setSourceText(translatedText);
      setTranslatedText(sourceText);
    }
  };

  const handleApply = () => {
    if (translatedText && onInsertIntoChat) {
      onInsertIntoChat(translatedText);
      toast.success("Inserted into message composer!");
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Translation"
        subtitle="50+ language translation, auto-detection, and Hinglish conversion"
        badge="Global"
        onBack={onBack}
      />

      {/* Mode Selector */}
      <div className="flex items-center gap-1.5 p-1 bg-base-200/60 rounded-xl mb-4 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveMode("multi");
            setTranslatedText("");
          }}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeMode === "multi"
              ? "bg-base-100 text-primary shadow-xs font-bold"
              : "text-base-content/65 hover:text-base-content"
          }`}
        >
          <Languages className="size-3.5" />
          <span>Multi-Language (50+)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMode("hinglish");
            setTranslatedText("");
          }}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeMode === "hinglish"
              ? "bg-base-100 text-primary shadow-xs font-bold"
              : "text-base-content/65 hover:text-base-content"
          }`}
        >
          <span>Hinglish → Clean English</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {/* Language Pickers (Multi mode) */}
        {activeMode === "multi" && (
          <div className="flex items-center justify-between gap-2 p-3 bg-base-200/40 rounded-xl border border-base-200">
            <div className="flex-1">
              <label className="text-[11px] font-bold text-base-content/70 block mb-1">
                Source Language
              </label>
              <select
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value)}
                className="select select-bordered select-sm w-full bg-base-100 text-xs rounded-lg"
              >
                <option value="auto">Auto Detect</option>
                {COMMON_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-5 shrink-0">
              <IconButton
                icon={ArrowLeftRight}
                label="Swap languages"
                size="sm"
                variant="ghost"
                onClick={handleSwap}
              />
            </div>

            <div className="flex-1">
              <label className="text-[11px] font-bold text-base-content/70 block mb-1">
                Target Language
              </label>
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="select select-bordered select-sm w-full bg-base-100 text-xs rounded-lg"
              >
                {COMMON_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Input */}
        <AIPromptEditor
          value={sourceText}
          onChange={setSourceText}
          onSubmit={handleTranslate}
          loading={isLoading}
          submitLabel={
            activeMode === "multi" ? "Translate Message" : "Convert to English"
          }
          placeholder={
            activeMode === "multi"
              ? "Paste any text or message to translate…"
              : "Type Hinglish text (e.g. 'Bhai kal meeting me time pe aana zaroori hai')…"
          }
        />

        {/* Output */}
        {translatedText && (
          <AIGenerationPreview
            title="Translation Output"
            content={translatedText}
            onRegenerate={handleTranslate}
            onApply={onInsertIntoChat ? handleApply : null}
            applyLabel="Insert into Message Composer"
          />
        )}
      </div>
    </div>
  );
};

export default TranslationScreen;
