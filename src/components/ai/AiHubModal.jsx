import React from "react";
import { ModalLayout, ModalHeader, ModalBody } from "../chat-ui";
import { Sparkles } from "lucide-react";
import AiStudioDashboard from "./AiStudioDashboard";

export const AiHubModal = ({ open, onClose, initialTab = null, onInsertIntoChat = null, sourceChatId = null, sourceIsGroup = false }) => {
  if (!open) return null;

  return (
    <ModalLayout
      open={open}
      onClose={onClose}
      size="xl"
      centered
      className="max-w-5xl! w-full"
      containerClassName="p-2 sm:p-4"
    >
      <div className="flex flex-col h-[85vh] max-h-[820px] bg-base-100 rounded-2xl sm:rounded-3xl border border-base-300/80 overflow-hidden shadow-2xl">
        <ModalHeader
          title="Chatty AI Studio"
          subtitle="Explore multi-modal AI assistance, writing, voice, and productivity"
          icon={Sparkles}
          onClose={onClose}
          className="border-b border-base-200/80 px-4 sm:px-6 py-3.5 shrink-0 bg-base-100"
        />

        <div className="flex-1 min-h-0 overflow-hidden p-4 sm:p-6 bg-base-100">
          <AiStudioDashboard
            initialScreen={initialTab === "chat" ? "assistant" : initialTab}
            onClose={onClose}
            sourceChatId={sourceChatId}
            sourceIsGroup={sourceIsGroup}
            onInsertIntoChat={(content) => {
              if (onInsertIntoChat) {
                onInsertIntoChat(content);
                onClose();
              }
            }}
          />
        </div>
      </div>
    </ModalLayout>
  );
};

export default AiHubModal;
