import React, { useState } from "react";
import {
  ImageIcon,
  Smile,
  Sparkles,
  Layers,
  Download,
  Share2,
} from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";
import { AIGenerationPreview } from "../AIGenerationPreview";
import { PrimaryButton, SecondaryButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

const STYLES = [
  { id: "digital_art", label: "Digital Art" },
  { id: "vector", label: "Minimalist Vector" },
  { id: "3d", label: "3D Render" },
  { id: "anime", label: "Anime / Manga" },
  { id: "photo", label: "Photorealistic" },
];

const ASPECT_RATIOS = ["1:1", "16:9", "4:3"];

export const ImageScreen = ({ onBack, onInsertIntoChat }) => {
  const [activeTab, setActiveTab] = useState("generate");
  const [prompt, setPrompt] = useState("");
  const [selectedStyle, setSelectedStyle] = useState("digital_art");
  const [selectedRatio, setSelectedRatio] = useState("1:1");
  const [imageUrl, setImageUrl] = useState(null);

  const {
    generateImage,
    generateAvatar,
    generateSticker,
    removeBackground,
    generatedImages,
    isLoading,
  } = useAiStore();

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      return toast.error("Please enter a description or keyword.");
    }

    if (activeTab === "generate") {
      const res = await generateImage({
        prompt,
        style: selectedStyle,
        aspectRatio: selectedRatio,
      });
      if (res?.imageUrl) setImageUrl(res.imageUrl);
    } else if (activeTab === "avatar") {
      const res = await generateAvatar(prompt, "modern");
      if (res?.avatarUrl) setImageUrl(res.avatarUrl);
    } else if (activeTab === "sticker") {
      const res = await generateSticker(prompt, "happy");
      if (res?.stickerUrl) setImageUrl(res.stickerUrl);
    } else if (activeTab === "remove-bg") {
      const res = await removeBackground(prompt);
      if (res?.processedUrl) setImageUrl(res.processedUrl);
    }
  };

  const handleApplyToChat = () => {
    if (imageUrl && onInsertIntoChat) {
      onInsertIntoChat(imageUrl);
      toast.success("Image added to chat composer!");
    }
  };

  const tabs = [
    { id: "generate", label: "Text to Image", icon: ImageIcon },
    { id: "avatar", label: "DiceBear Avatar", icon: Smile },
    { id: "sticker", label: "Custom Sticker", icon: Sparkles },
    { id: "remove-bg", label: "Remove Background", icon: Layers },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Image Studio"
        subtitle="Text-to-image synthesis, procedural avatars, stickers, and cutouts"
        badge="Creative"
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
                setImageUrl(null);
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
        {/* Style & Aspect Ratio Controls */}
        {activeTab === "generate" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-base-200/40 rounded-xl border border-base-200">
            <div>
              <label className="text-[11px] font-bold text-base-content/70 block mb-1">
                Visual Art Style
              </label>
              <div className="flex flex-wrap gap-1">
                {STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStyle(st.id)}
                    className={`text-xs px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                      selectedStyle === st.id
                        ? "bg-primary text-primary-content border-primary font-bold shadow-2xs"
                        : "bg-base-100 border-base-300 text-base-content/75 hover:bg-base-200"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-base-content/70 block mb-1">
                Aspect Ratio
              </label>
              <div className="flex gap-1.5">
                {ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setSelectedRatio(ratio)}
                    className={`text-xs px-3 py-1 rounded-lg border transition-all cursor-pointer ${
                      selectedRatio === ratio
                        ? "bg-primary text-primary-content border-primary font-bold shadow-2xs"
                        : "bg-base-100 border-base-300 text-base-content/75 hover:bg-base-200"
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Prompt Input */}
        <AIPromptEditor
          value={prompt}
          onChange={setPrompt}
          onSubmit={handleGenerate}
          loading={isLoading}
          submitLabel={
            activeTab === "generate"
              ? "Synthesize Image"
              : activeTab === "avatar"
              ? "Generate Avatar"
              : activeTab === "sticker"
              ? "Create Sticker"
              : "Remove Background"
          }
          placeholder={
            activeTab === "generate"
              ? "Describe the visual scene in detail (e.g. 'A futuristic neon cyber workspace with holographic screens')…"
              : activeTab === "avatar"
              ? "Enter a username or character prompt (e.g. 'Alex Commander')…"
              : activeTab === "sticker"
              ? "Enter emotion or theme (e.g. 'happy dancing panda with coffee')…"
              : "Enter image URL to isolate subject and clear background…"
          }
        />

        {/* Output Preview */}
        {imageUrl && (
          <AIGenerationPreview
            title="Generated Image Preview"
            imageUrl={imageUrl}
            onRegenerate={handleGenerate}
            onApply={onInsertIntoChat ? handleApplyToChat : null}
            applyLabel="Send in Current Chat"
          />
        )}

        {/* Recent Generated Images Gallery */}
        {generatedImages && generatedImages.length > 0 && (
          <div className="pt-2">
            <h4 className="text-xs font-bold text-base-content/75 uppercase tracking-wider mb-2">
              Recent Studio Creations
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {generatedImages.slice(0, 4).map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => setImageUrl(item.imageUrl || item.url)}
                  className="group relative aspect-square rounded-xl overflow-hidden border border-base-300/80 bg-base-200 cursor-pointer hover:border-primary transition-all shadow-xs"
                >
                  <img
                    src={item.imageUrl || item.url}
                    alt="Recent"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImageScreen;
