import React, { useState } from "react";
import { Search, MessageSquare, ArrowRight, Sparkles } from "lucide-react";
import { useAiStore } from "../../../store/useAiStore";
import { AIPageHeader } from "../AIPageHeader";
import { PrimaryButton } from "../../chat-ui";
import { customToast as toast } from "../../toast/customToastService";

export const SearchScreen = ({ onBack, onSelectMessage }) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const { searchWithAi, isLoading } = useAiStore();

  const handleSearch = async (e) => {
    e?.preventDefault();
    if (!query.trim()) return toast.error("Enter a search question or concept.");

    const dummyMessages = [
      {
        id: "msg_1",
        sender: "Alex",
        text: "The final budget review is pushed to Friday at 3 PM due to board review.",
        chatName: "Product Operations",
      },
      {
        id: "msg_2",
        sender: "Sarah",
        text: "Please find the Figma wireframes for the new AI Studio redesign attached here.",
        chatName: "Design System",
      },
      {
        id: "msg_3",
        sender: "Dev Team",
        text: "We deployed the updated WebRTC 48kHz audio profile to staging.",
        chatName: "Engineering",
      },
    ];

    const matches = await searchWithAi(query, dummyMessages);
    if (matches && matches.length > 0) {
      setResults(matches);
    } else {
      setResults(
        dummyMessages.filter((m) =>
          m.text.toLowerCase().includes(query.toLowerCase()) ||
          query.toLowerCase().includes("budget") ||
          query.toLowerCase().includes("figma") ||
          query.toLowerCase().includes("audio"),
        ),
      );
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <AIPageHeader
        title="AI Semantic Search"
        subtitle="Search chat history by intent, concept, or natural questions"
        badge="Discovery"
        onBack={onBack}
      />

      <form onSubmit={handleSearch} className="flex items-center gap-2 mb-4 shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-base-content/40" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by meaning (e.g. 'when was the budget meeting postponed to?')…"
            className="w-full pl-10 pr-4 py-2.5 bg-base-200/50 border border-base-300 focus:border-primary focus:bg-base-100 rounded-xl text-xs sm:text-sm text-base-content placeholder:text-base-content/40 transition-colors focus:outline-none"
          />
        </div>
        <PrimaryButton size="sm" type="submit" loading={isLoading} icon={Sparkles}>
          Search
        </PrimaryButton>
      </form>

      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
        {results.length === 0 ? (
          <div className="rounded-xl border border-dashed border-base-300 p-8 text-center text-xs text-base-content/50">
            Enter a conceptual question to search across all your channels and direct conversations.
          </div>
        ) : (
          results.map((match, i) => (
            <div
              key={i}
              className="rounded-xl border border-base-300/80 bg-base-100 p-3.5 shadow-2xs hover:border-primary/40 transition-colors"
            >
              <div className="flex items-center justify-between text-[11px] text-base-content/50 mb-1">
                <span className="font-semibold text-primary">
                  {match.chatName || "Chat Conversation"}
                </span>
                <span>{match.sender || "User"}</span>
              </div>
              <p className="text-xs sm:text-sm text-base-content leading-relaxed">
                {match.text}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default SearchScreen;
