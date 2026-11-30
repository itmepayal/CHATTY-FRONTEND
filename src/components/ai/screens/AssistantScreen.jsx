import React, { useState, useEffect, useRef } from "react";
import {
  Send,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  Volume2,
  Bot,
  User,
  Sparkles,
  Loader2,
} from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { IconButton, PrimaryButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

const SUGGESTED_PROMPTS = [
  "How can I politely decline a meeting invitation?",
  "Summarize the key points for a project kickoff announcement.",
  "Help me draft a concise follow-up message.",
  "What are best practices for asynchronous team communication?",
];

export const AssistantScreen = ({ onBack, onInsertIntoChat }) => {
  const { chatWithAi, isLoading } = useAiStore();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hello! I am your Chatty AI Assistant. How can I help you write, create, brainstorm, or organize your day?",
    },
  ]);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSend = async (textToSend) => {
    const text = (textToSend || input).trim();
    if (!text || isLoading) return;
    setInput("");

    const newMsgs = [...messages, { role: "user", content: text }];
    setMessages(newMsgs);

    const res = await chatWithAi(text);
    if (res?.reply) {
      setMessages([...newMsgs, { role: "assistant", content: res.reply }]);
    } else {
      setMessages([
        ...newMsgs,
        {
          role: "assistant",
          content: `I received your prompt: "${text}". How would you like me to refine this?`,
        },
      ]);
    }
  };

  const handleClear = () => {
    setMessages([
      {
        role: "assistant",
        content: "Conversation cleared. What would you like to work on next?",
      },
    ]);
    toast.success("Conversation cleared.");
  };

  const handleCopyMessage = (content) => {
    navigator.clipboard.writeText(content);
    toast.success("Message copied!");
  };

  const handleSpeak = (text) => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
      toast.success("Playing speech…");
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Assistant"
        subtitle="Conversational assistant with persistent memory & contextual reasoning"
        badge="Interactive"
        onBack={onBack}
        actions={
          <IconButton
            icon={Trash2}
            label="Clear conversation"
            size="sm"
            variant="ghost"
            onClick={handleClear}
          />
        }
      />

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 py-1">
        {messages.map((m, idx) => {
          const isUser = m.role === "user";
          return (
            <div
              key={idx}
              className={`flex items-start gap-2.5 ${
                isUser ? "flex-row-reverse" : "flex-row"
              }`}
            >
              <span
                className={`flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                  isUser
                    ? "bg-primary text-primary-content shadow-xs"
                    : "bg-base-200 text-primary border border-base-300"
                }`}
              >
                {isUser ? <User className="size-4" /> : <Bot className="size-4" />}
              </span>

              <div
                className={`group relative max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed ${
                  isUser
                    ? "bg-primary text-primary-content font-medium rounded-tr-xs shadow-xs"
                    : "bg-base-200/70 text-base-content border border-base-300/80 rounded-tl-xs"
                }`}
              >
                <div className="whitespace-pre-wrap">{m.content}</div>

                {/* Message Hover Actions */}
                {!isUser && (
                  <div className="flex items-center gap-1 mt-2 pt-1.5 border-t border-base-300/60 opacity-80 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(m.content)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-base-content/60 hover:text-primary transition-colors cursor-pointer mr-2"
                    >
                      <Copy className="size-3" /> Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSpeak(m.content)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-base-content/60 hover:text-primary transition-colors cursor-pointer mr-2"
                    >
                      <Volume2 className="size-3" /> Speak
                    </button>
                    {onInsertIntoChat && (
                      <button
                        type="button"
                        onClick={() => onInsertIntoChat(m.content)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Insert into Chat
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-xl bg-base-200 text-primary border border-base-300">
              <Bot className="size-4" />
            </span>
            <div className="flex items-center gap-2 bg-base-200/70 border border-base-300/80 px-3.5 py-2 rounded-2xl rounded-tl-xs text-xs text-base-content/70">
              <Loader2 className="size-3.5 animate-spin text-primary" />
              <span>Thinking…</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Prompts (when only greeting) */}
      {messages.length <= 1 && (
        <div className="py-2 shrink-0">
          <p className="text-[11px] font-semibold text-base-content/50 uppercase tracking-wider mb-1.5">
            Suggested Prompts
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_PROMPTS.map((prompt, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSend(prompt)}
                className="text-xs bg-base-200/80 hover:bg-base-200 hover:text-primary text-base-content/80 border border-base-300/80 rounded-xl px-2.5 py-1.5 transition-colors cursor-pointer text-left"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer Input Bar */}
      <div className="pt-3 border-t border-base-200 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            placeholder="Ask Chatty AI anything… (Press Enter to send)"
            className="flex-1 bg-base-200/50 border border-base-300 focus:border-primary focus:bg-base-100 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-base-content placeholder:text-base-content/40 transition-colors focus:outline-none"
          />
          <PrimaryButton
            size="sm"
            type="submit"
            disabled={isLoading || !input.trim()}
            icon={Send}
          >
            Send
          </PrimaryButton>
        </form>
      </div>
    </div>
  );
};

export default AssistantScreen;
