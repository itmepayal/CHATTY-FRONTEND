import React, { useState } from "react";
import { Copy, Check, Download, Share2, RefreshCw } from "lucide-react";
import { IconButton, PrimaryButton, SecondaryButton } from "../chat-ui";
import { customToast as toast } from "../toast/customToastService";

export const AIGenerationPreview = ({
  title = "Generated Output",
  content,
  imageUrl,
  onRegenerate,
  onApply,
  applyLabel = "Insert into Chat",
  diffChanges = [],
  className = "",
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const textToCopy = typeof content === "string" ? content : imageUrl || "";
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      toast.success("Copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy.");
    }
  };

  const handleDownloadImage = () => {
    if (!imageUrl) return;
    const a = document.createElement("a");
    a.href = imageUrl;
    a.download = `chatty-ai-image-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className={`flex flex-col rounded-2xl border border-base-300/80 bg-base-100 overflow-hidden shadow-2xs ${className}`}
    >
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-base-200/80 bg-base-200/40">
        <h4 className="text-xs font-semibold text-base-content/80 tracking-tight">
          {title}
        </h4>
        <div className="flex items-center gap-1">
          {content && (
            <IconButton
              icon={copied ? Check : Copy}
              label={copied ? "Copied" : "Copy to clipboard"}
              size="xs"
              variant={copied ? "primary" : "ghost"}
              onClick={handleCopy}
            />
          )}
          {imageUrl && (
            <IconButton
              icon={Download}
              label="Download image"
              size="xs"
              variant="ghost"
              onClick={handleDownloadImage}
            />
          )}
          {onRegenerate && (
            <IconButton
              icon={RefreshCw}
              label="Regenerate"
              size="xs"
              variant="ghost"
              onClick={onRegenerate}
            />
          )}
        </div>
      </div>

      <div className="p-4 bg-base-100 min-h-[100px] flex items-center justify-center">
        {imageUrl ? (
          <div className="relative group max-w-md mx-auto rounded-xl overflow-hidden border border-base-300/60 shadow-xs bg-base-200">
            <img
              src={imageUrl}
              alt="Generated result"
              className="w-full h-auto object-cover max-h-[380px]"
            />
          </div>
        ) : diffChanges && diffChanges.length > 0 ? (
          <div className="w-full text-xs sm:text-sm leading-relaxed p-1">
            {diffChanges.map((part, idx) => {
              if (part.added) {
                return (
                  <span
                    key={idx}
                    className="bg-success/20 text-success font-semibold px-1 py-0.5 rounded"
                  >
                    {part.value}
                  </span>
                );
              }
              if (part.removed) {
                return (
                  <span
                    key={idx}
                    className="bg-error/20 text-error line-through px-1 py-0.5 rounded opacity-75"
                  >
                    {part.value}
                  </span>
                );
              }
              return <span key={idx}>{part.value}</span>;
            })}
          </div>
        ) : (
          <div className="w-full text-xs sm:text-sm leading-relaxed text-base-content whitespace-pre-wrap select-text">
            {content || (
              <span className="text-base-content/40 italic">
                Output will appear here once generated.
              </span>
            )}
          </div>
        )}
      </div>

      {onApply && (
        <div className="px-4 py-2.5 border-t border-base-200/80 bg-base-200/20 flex items-center justify-end gap-2">
          <PrimaryButton size="sm" onClick={onApply}>
            {applyLabel}
          </PrimaryButton>
        </div>
      )}
    </div>
  );
};

export default AIGenerationPreview;
