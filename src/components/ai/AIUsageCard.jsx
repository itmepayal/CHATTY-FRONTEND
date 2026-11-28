import React, { useEffect } from "react";
import { BarChart2, Zap, Image, Mic, ShieldCheck, RefreshCw } from "lucide-react";
import { useAiStore } from "../../store/useAiStore";
import { IconButton } from "../chat-ui";

export const AIUsageCard = ({ compact = false, className = "" }) => {
  const { usage, fetchUsage, isLoading } = useAiStore();

  useEffect(() => {
    fetchUsage();
  }, [fetchUsage]);

  const textTokens = usage?.textTokens || 0;
  const imageCount = usage?.imageCount || 0;
  const audioMinutes = usage?.audioMinutes || 0;
  const moderationCount = usage?.moderationCount || 0;
  const month = usage?.month || new Date().toISOString().slice(0, 7);

  // Default monthly free tier limits
  const LIMITS = {
    text: 100000,
    images: 100,
    audio: 60,
    moderation: 500,
  };

  const textPct = Math.min(100, Math.round((textTokens / LIMITS.text) * 100));
  const imgPct = Math.min(100, Math.round((imageCount / LIMITS.images) * 100));
  const audioPct = Math.min(100, Math.round((audioMinutes / LIMITS.audio) * 100));

  if (compact) {
    return (
      <div
        className={`flex items-center justify-between rounded-xl border border-base-300/80 bg-base-100 px-3.5 py-2.5 shadow-2xs ${className}`}
      >
        <div className="flex items-center gap-2">
          <Zap className="size-4 text-primary" />
          <span className="text-xs font-semibold text-base-content">
            Monthly Quota:
          </span>
          <span className="text-xs text-base-content/70 tabular-nums">
            {textTokens.toLocaleString()} / {LIMITS.text.toLocaleString()} tokens
          </span>
        </div>
        <div className="w-20 bg-base-200 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-primary h-full rounded-full transition-all duration-300"
            style={{ width: `${Math.max(4, textPct)}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-base-300/80 bg-base-100 p-4 sm:p-5 shadow-2xs ${className}`}
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-xl bg-primary/12 text-primary border border-primary/20">
            <BarChart2 className="size-4.5" />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-base-content">
              AI Quota & Usage
            </h3>
            <p className="text-xs text-base-content/60">
              Billing cycle: {month}
            </p>
          </div>
        </div>
        <IconButton
          icon={RefreshCw}
          label="Refresh usage data"
          size="xs"
          loading={isLoading}
          onClick={fetchUsage}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Metric 1: Text & Assistant */}
        <div className="rounded-xl border border-base-200 bg-base-200/40 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-base-content/75">
            <span className="flex items-center gap-1.5">
              <Zap className="size-3.5 text-primary" />
              Text & Assistant
            </span>
            <span className="tabular-nums font-bold text-base-content">
              {textPct}%
            </span>
          </div>
          <div className="w-full bg-base-300/70 rounded-full h-2 overflow-hidden">
            <div
              className="bg-primary h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.max(4, textPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-base-content/50 tabular-nums">
            {textTokens.toLocaleString()} / {LIMITS.text.toLocaleString()} tokens
          </p>
        </div>

        {/* Metric 2: Image Studio */}
        <div className="rounded-xl border border-base-200 bg-base-200/40 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-base-content/75">
            <span className="flex items-center gap-1.5">
              <Image className="size-3.5 text-secondary" />
              Images & Stickers
            </span>
            <span className="tabular-nums font-bold text-base-content">
              {imgPct}%
            </span>
          </div>
          <div className="w-full bg-base-300/70 rounded-full h-2 overflow-hidden">
            <div
              className="bg-secondary h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.max(4, imgPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-base-content/50 tabular-nums">
            {imageCount} / {LIMITS.images} renders
          </p>
        </div>

        {/* Metric 3: Voice & Speech */}
        <div className="rounded-xl border border-base-200 bg-base-200/40 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-base-content/75">
            <span className="flex items-center gap-1.5">
              <Mic className="size-3.5 text-accent" />
              Voice Synthesis
            </span>
            <span className="tabular-nums font-bold text-base-content">
              {audioPct}%
            </span>
          </div>
          <div className="w-full bg-base-300/70 rounded-full h-2 overflow-hidden">
            <div
              className="bg-accent h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.max(4, audioPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-base-content/50 tabular-nums">
            {audioMinutes} / {LIMITS.audio} minutes
          </p>
        </div>
      </div>
    </div>
  );
};

export default AIUsageCard;
