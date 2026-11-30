import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  ImageIcon,
  ImageOff,
  Layers,
  Smile,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIPromptEditor } from "../AIPromptEditor";
import { AIGenerationPreview } from "../AIGenerationPreview";
import { customToast as toast } from "../../toast/customToastService";

export const AI_IMAGE_STYLES = [
  { id: "digital-art", label: "Digital Art" },
  { id: "minimalist-vector", label: "Minimalist Vector" },
  { id: "3d-render", label: "3D Render" },
  { id: "anime-manga", label: "Anime / Manga" },
  { id: "photorealistic", label: "Photorealistic" },
  { id: "cinematic", label: "Cinematic" },
  { id: "fantasy", label: "Fantasy" },
  { id: "cyberpunk", label: "Cyberpunk" },
  { id: "watercolor", label: "Watercolor" },
  { id: "pixel-art", label: "Pixel Art" },
];

export const AI_ASPECT_RATIOS = ["1:1", "16:9", "4:3", "3:4", "9:16", "21:9"];

export const AI_QUALITY_PRESETS = [
  { id: "fast", label: "Fast" },
  { id: "balanced", label: "Balanced" },
  { id: "high", label: "High Quality" },
];

export const ImageScreen = ({ onBack, onInsertIntoChat }) => {
  const [activeTab, setActiveTab] = useState("generate");
  const [prompt, setPrompt] = useState("");
  const [selectedStyle, setSelectedStyle] = useState("digital-art");
  const [selectedRatio, setSelectedRatio] = useState("1:1");
  const [selectedQuality, setSelectedQuality] = useState("balanced");
  const [selectedItem, setSelectedItem] = useState(null);
  const [previewBroken, setPreviewBroken] = useState(false);
  const [brokenIds, setBrokenIds] = useState({});
  const [genError, setGenError] = useState(null);
  const abortRef = useRef(null);

  const {
    generateImage,
    cancelImageGeneration,
    generateAvatar,
    generateSticker,
    removeBackground,
    fetchRecentImages,
    deleteRecentImage,
    downloadRecentImage,
    generatedImages,
    recentImagesLoading,
    imageJobStatus,
    isLoading,
  } = useAiStore();

  useEffect(() => {
    fetchRecentImages(12);
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [fetchRecentImages]);

  const handleGenerate = async (forceRegenerate = false) => {
    if (isLoading) return;
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      return toast.error("Please enter a description or keyword.");
    }

    setGenError(null);
    setPreviewBroken(false);

    if (activeTab === "generate") {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      const res = await generateImage({
        prompt: cleanPrompt,
        style: selectedStyle,
        aspectRatio: selectedRatio,
        quality: selectedQuality,
        forceRegenerate: Boolean(forceRegenerate),
        signal: controller.signal,
      });
      if (res?.imageUrl) {
        setSelectedItem(res);
      } else if (!controller.signal.aborted) {
        setGenError("Unable to generate image. Please check provider status or try again.");
      }
    } else if (activeTab === "avatar") {
      const res = await generateAvatar(cleanPrompt, "modern");
      if (res?.avatarUrl || res?.url) {
        setSelectedItem({ imageUrl: res.avatarUrl || res.url, prompt: cleanPrompt });
      }
    } else if (activeTab === "sticker") {
      const res = await generateSticker(cleanPrompt, "happy");
      if (res?.stickerUrl || res?.url) {
        setSelectedItem({ imageUrl: res.stickerUrl || res.url, prompt: cleanPrompt });
      }
    } else if (activeTab === "remove-bg") {
      const res = await removeBackground(cleanPrompt);
      if (res?.processedUrl || res?.url) {
        setSelectedItem({ imageUrl: res.processedUrl || res.url, prompt: cleanPrompt });
      }
    }
  };

  const handleApplyToChat = () => {
    const url = selectedItem?.imageUrl || selectedItem?.url;
    if (url && onInsertIntoChat) {
      onInsertIntoChat(url);
      toast.success("Image added to chat composer!");
    }
  };

  const handleDownloadRecent = async (e, item) => {
    e.stopPropagation();
    await downloadRecentImage(item);
  };

  const handleDeleteRecent = async (e, id) => {
    e.stopPropagation();
    const ok = await deleteRecentImage(id);
    if (ok && selectedItem?.id === id) {
      setSelectedItem(null);
    }
  };

  const previewUrl = selectedItem?.imageUrl || selectedItem?.url || null;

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
        subtitle="Free community Stable Diffusion / SDXL synthesis via AI Horde, avatars, stickers, and cutouts"
        badge="Free AI Horde"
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
                setSelectedItem(null);
                setGenError(null);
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
        {/* Style & Aspect Ratio Controls (isolated from prompt state) */}
        {activeTab === "generate" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-base-200/40 rounded-xl border border-base-200">
            <div>
              <label className="text-[11px] font-bold text-base-content/70 block mb-1.5">
                Visual Art Style
              </label>
              <div className="flex flex-wrap gap-1.5">
                {AI_IMAGE_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={isLoading}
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
              <label className="text-[11px] font-bold text-base-content/70 block mb-1.5">
                Aspect Ratio
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {AI_ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    disabled={isLoading}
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

              <label className="text-[11px] font-bold text-base-content/70 block mb-1.5">
                Speed &amp; Quality Preset
              </label>
              <div className="flex flex-wrap gap-1.5">
                {AI_QUALITY_PRESETS.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setSelectedQuality(q.id)}
                    className={`text-xs px-3 py-1 rounded-lg border transition-all cursor-pointer ${
                      selectedQuality === q.id
                        ? "bg-primary text-primary-content border-primary font-bold shadow-2xs"
                        : "bg-base-100 border-base-300 text-base-content/75 hover:bg-base-200"
                    }`}
                  >
                    {q.label}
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
          maxLength={2000}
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
              ? "Describe the image you want..."
              : activeTab === "avatar"
              ? "Enter a username or character prompt (e.g. 'Alex Commander')…"
              : activeTab === "sticker"
              ? "Enter emotion or theme (e.g. 'happy dancing panda with coffee')…"
              : "Enter image URL to isolate subject and clear background…"
          }
        />

        {/* Error Alert */}
        {genError && !isLoading && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-error/35 bg-error/10 px-3.5 py-2.5 text-xs text-error"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>{genError}</span>
          </div>
        )}

        {/* Generating Skeleton + Queue Status + Cancel */}
        {isLoading && activeTab === "generate" && (
          <div className="rounded-2xl border border-base-300/80 bg-base-100 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-base-content">
                  Status: {imageJobStatus?.status || "QUEUED"}
                </p>
                <p className="text-[11px] text-primary">
                  {imageJobStatus?.queuePosition != null
                    ? `Queue position #${imageJobStatus.queuePosition}${imageJobStatus.waitTimeSec != null ? ` • Est. wait ~${imageJobStatus.waitTimeSec}s` : ""}`
                    : "Waiting for available AI Horde worker..."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  cancelImageGeneration();
                }}
                className="btn btn-xs btn-outline btn-error rounded-lg"
              >
                Cancel
              </button>
            </div>
            <div className="h-60 w-full max-w-md mx-auto bg-base-200 rounded-xl animate-pulse" />
          </div>
        )}

        {/* Output Preview */}
        {!isLoading && previewUrl && !previewBroken && (
          <AIGenerationPreview
            title={
              selectedItem?.model
                ? `Generated Image Preview (${selectedItem.model})`
                : "Generated Image Preview"
            }
            imageUrl={previewUrl}
            onRegenerate={() => handleGenerate(true)}
            onApply={onInsertIntoChat ? handleApplyToChat : null}
            applyLabel="Send in Current Chat"
          />
        )}

        {!isLoading && previewUrl && previewBroken && (
          <div className="rounded-2xl border border-base-300 p-6 flex flex-col items-center gap-2 text-xs text-base-content/60">
            <ImageOff className="size-6" />
            <span>Unable to load generated image preview.</span>
          </div>
        )}

        {/* Recent Generated Images Gallery */}
        <div className="pt-2">
          <h4 className="text-xs font-bold text-base-content/75 uppercase tracking-wider mb-2">
            Recent Studio Creations
          </h4>

          {recentImagesLoading && (!generatedImages || generatedImages.length === 0) ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="aspect-square rounded-xl bg-base-200 animate-pulse" />
              ))}
            </div>
          ) : !generatedImages || generatedImages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-base-300 p-6 text-center text-xs text-base-content/55">
              No creations yet
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {generatedImages.slice(0, 12).map((item, idx) => {
                const key = item.id || item._id || idx;
                const src = item.imageUrl || item.url;
                const isBroken = !src || Boolean(brokenIds[key]);

                return (
                  <div
                    key={key}
                    onClick={() => {
                      if (src && !isBroken) {
                        setPreviewBroken(false);
                        setSelectedItem(item);
                      }
                    }}
                    className="group relative aspect-square rounded-xl overflow-hidden border border-base-300/80 bg-base-200 cursor-pointer hover:border-primary transition-all shadow-xs"
                    title={item.prompt || "Generated creation"}
                  >
                    {isBroken ? (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-base-content/45 text-[11px] p-2 text-center">
                        <ImageOff className="size-5" />
                        <span>Preview unavailable</span>
                      </div>
                    ) : (
                      <img
                        src={src}
                        alt={item.prompt || "AI Studio creation"}
                        loading="lazy"
                        onError={() =>
                          setBrokenIds((prev) => ({ ...prev, [key]: true }))
                        }
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-end gap-1">
                      {!isBroken && (
                        <button
                          type="button"
                          onClick={(e) => handleDownloadRecent(e, item)}
                          className="btn btn-xs btn-circle bg-base-100/90 border-0 text-base-content"
                          aria-label="Download creation"
                        >
                          <Download className="size-3" />
                        </button>
                      )}
                      {item.id && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteRecent(e, item.id)}
                          className="btn btn-xs btn-circle bg-error/90 border-0 text-error-content"
                          aria-label="Delete creation"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImageScreen;
