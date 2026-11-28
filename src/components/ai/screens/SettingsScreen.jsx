import React from "react";
import { Settings, ShieldAlert, Trash2, Zap, RefreshCw } from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { AIUsageCard } from "../AIUsageCard";
import { PrimaryButton, SecondaryButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

export const SettingsScreen = ({ onBack }) => {
  const { clearMemory, isLoading } = useAiStore();

  const handleWipeMemory = async () => {
    if (window.confirm("Are you sure you want to purge all AI session memory and personalization history? This cannot be undone.")) {
      await clearMemory();
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Usage & Settings"
        subtitle="Monthly quota consumption, style preferences, and GDPR privacy controls"
        badge="Account"
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto space-y-5 pr-1">
        {/* Real Quota meters */}
        <AIUsageCard />

        {/* Privacy & Memory Purge Card */}
        <div className="rounded-2xl border border-base-300/80 bg-base-100 p-4 sm:p-5 shadow-2xs">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-base-content flex items-center gap-2">
                <ShieldAlert className="size-4.5 text-error" />
                AI Memory & Privacy Purge
              </h4>
              <p className="text-xs text-base-content/65 leading-relaxed mt-1">
                Chatty AI adapts to your writing tone and conversation context. You can permanently wipe all stored memory vectors and conversation logs at any time.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-base-200 flex justify-end">
            <SecondaryButton
              size="sm"
              onClick={handleWipeMemory}
              loading={isLoading}
              icon={Trash2}
              className="text-error hover:bg-error/10 hover:text-error"
            >
              Wipe AI Memory & History
            </SecondaryButton>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsScreen;
