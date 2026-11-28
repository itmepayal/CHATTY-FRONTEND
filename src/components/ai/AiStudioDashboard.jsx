import React, { useState, useMemo } from "react";
import {
  Search,
  Sparkles,
  Zap,
  Wand2,
  PenTool,
  Image as ImageIcon,
  Mic,
  Languages,
  CheckSquare,
  ArrowRight,
  Filter,
} from "lucide-react";
import { AI_STUDIO_CATEGORIES } from "./AIToolCategories";
import { usePlatformConfigStore } from "../../store/usePlatformConfigStore";
import { AIToolCard } from "./AIToolCard";
import { AIUsageCard } from "./AIUsageCard";
import AssistantScreen from "./screens/AssistantScreen";
import WritingScreen from "./screens/WritingScreen";
import ImageScreen from "./screens/ImageScreen";
import VoiceScreen from "./screens/VoiceScreen";
import TranslationScreen from "./screens/TranslationScreen";
import SummarizationScreen from "./screens/SummarizationScreen";
import ProductivityScreen from "./screens/ProductivityScreen";
import GroupAssistantScreen from "./screens/GroupAssistantScreen";
import SearchScreen from "./screens/SearchScreen";
import SettingsScreen from "./screens/SettingsScreen";

export const AiStudioDashboard = ({
  initialScreen = null,
  initialTab = null,
  onInsertIntoChat = null,
}) => {
  const [currentScreen, setCurrentScreen] = useState(initialScreen);
  const [currentTab, setCurrentTab] = useState(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const aiAssistantEnabled = usePlatformConfigStore(
    (s) => s.config.aiAssistantEnabled !== false,
  );

  // Flattened tool list for search
  const allTools = useMemo(() => {
    return AI_STUDIO_CATEGORIES.flatMap((cat) =>
      cat.tools.map((t) => ({ ...t, categoryTitle: cat.shortTitle, categoryId: cat.id })),
    );
  }, []);

  // Filtered tools based on search and selected category
  const filteredTools = useMemo(() => {
    let list = allTools;
    if (selectedCategory !== "all") {
      list = list.filter((t) => t.categoryId === selectedCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.desc.toLowerCase().includes(q) ||
          t.tags?.some((tag) => tag.toLowerCase().includes(q)) ||
          t.categoryTitle.toLowerCase().includes(q),
      );
    }
    return list;
  }, [allTools, selectedCategory, searchQuery]);

  const handleSelectTool = (tool) => {
    setCurrentScreen(tool.screen);
    setCurrentTab(tool.tab || null);
  };

  if (!aiAssistantEnabled) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <div className="max-w-md w-full rounded-2xl border border-base-300 bg-base-200/40 p-6 space-y-3">
          <div className="badge badge-warning badge-outline font-semibold">
            AI Assistant Paused
          </div>
          <h2 className="text-lg font-bold text-base-content">
            AI Studio is temporarily disabled
          </h2>
          <p className="text-xs sm:text-sm text-base-content/70 leading-relaxed">
            AI Assistant features are currently disabled by platform administrators.
            Regular messaging, groups, and media sharing continue operating normally.
          </p>
        </div>
      </div>
    );
  }

  // Render individual screen if one is selected
  if (currentScreen === "assistant") {
    return (
      <AssistantScreen
        onBack={() => setCurrentScreen(null)}
        onInsertIntoChat={onInsertIntoChat}
      />
    );
  }
  if (currentScreen === "writing") {
    return (
      <WritingScreen
        initialTab={currentTab || "correct"}
        onBack={() => setCurrentScreen(null)}
        onInsertIntoChat={onInsertIntoChat}
      />
    );
  }
  if (currentScreen === "image") {
    return (
      <ImageScreen
        onBack={() => setCurrentScreen(null)}
        onInsertIntoChat={onInsertIntoChat}
      />
    );
  }
  if (currentScreen === "voice") {
    return (
      <VoiceScreen
        onBack={() => setCurrentScreen(null)}
        onInsertIntoChat={onInsertIntoChat}
      />
    );
  }
  if (currentScreen === "translation") {
    return (
      <TranslationScreen
        onBack={() => setCurrentScreen(null)}
        onInsertIntoChat={onInsertIntoChat}
      />
    );
  }
  if (currentScreen === "summarization") {
    return (
      <SummarizationScreen
        onBack={() => setCurrentScreen(null)}
        onInsertIntoChat={onInsertIntoChat}
      />
    );
  }
  if (currentScreen === "productivity") {
    return (
      <ProductivityScreen
        onBack={() => setCurrentScreen(null)}
        onInsertIntoChat={onInsertIntoChat}
      />
    );
  }
  if (currentScreen === "group-assistant") {
    return (
      <GroupAssistantScreen
        onBack={() => setCurrentScreen(null)}
        onInsertIntoChat={onInsertIntoChat}
      />
    );
  }
  if (currentScreen === "search") {
    return (
      <SearchScreen
        onBack={() => setCurrentScreen(null)}
      />
    );
  }
  if (currentScreen === "settings") {
    return (
      <SettingsScreen
        onBack={() => setCurrentScreen(null)}
      />
    );
  }

  // Quick Action Buttons
  const quickActions = [
    {
      label: "Fix Grammar",
      icon: Wand2,
      onClick: () => {
        setCurrentScreen("writing");
        setCurrentTab("correct");
      },
    },
    {
      label: "Rewrite Tone",
      icon: PenTool,
      onClick: () => {
        setCurrentScreen("writing");
        setCurrentTab("rewrite");
      },
    },
    {
      label: "Generate Image",
      icon: ImageIcon,
      onClick: () => {
        setCurrentScreen("image");
      },
    },
    {
      label: "Voice Speech",
      icon: Mic,
      onClick: () => {
        setCurrentScreen("voice");
      },
    },
    {
      label: "Translate Text",
      icon: Languages,
      onClick: () => {
        setCurrentScreen("translation");
      },
    },
  ];

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Dashboard Top Header */}
      <div className="pb-4 mb-4 border-b border-base-200/80 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-xl bg-primary/12 text-primary border border-primary/20 shadow-2xs">
                <Sparkles className="size-4.5" />
              </span>
              <h1 className="text-lg sm:text-xl font-bold text-base-content tracking-tight">
                Chatty AI Studio
              </h1>
              <span className="badge badge-sm bg-primary/15 text-primary border border-primary/30 font-bold px-2 rounded-full">
                82 Tools
              </span>
            </div>
            <p className="text-xs text-base-content/65 mt-1 leading-relaxed">
              Explore intelligent writing, creative image generation, voice synthesis, translations, and productivity automation.
            </p>
          </div>

          <AIUsageCard compact className="shrink-0" />
        </div>

        {/* Search & Quick Actions Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-base-content/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search AI capabilities (e.g. 'grammar', 'avatar', 'translation', 'tasks')…"
              className="w-full pl-10 pr-4 py-2 bg-base-200/50 border border-base-300 focus:border-primary focus:bg-base-100 rounded-xl text-xs sm:text-sm text-base-content placeholder:text-base-content/40 transition-colors focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 py-0.5">
            <span className="text-[11px] font-bold text-base-content/50 uppercase tracking-wider hidden lg:inline mr-1">
              Quick:
            </span>
            {quickActions.map((qa, i) => {
              const Icon = qa.icon;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={qa.onClick}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-base-300/80 bg-base-100 hover:bg-base-200 hover:border-primary/40 text-xs font-medium text-base-content/80 whitespace-nowrap transition-colors cursor-pointer shadow-2xs"
                >
                  <Icon className="size-3.5 text-primary" />
                  <span>{qa.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Pill Filters */}
        <div className="flex items-center gap-1.5 mt-3 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              selectedCategory === "all"
                ? "bg-primary text-primary-content font-bold shadow-2xs"
                : "bg-base-200/70 text-base-content/75 hover:bg-base-200"
            }`}
          >
            All Categories ({allTools.length})
          </button>
          {AI_STUDIO_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? "bg-primary text-primary-content font-bold shadow-2xs"
                    : "bg-base-200/70 text-base-content/75 hover:bg-base-200"
                }`}
              >
                <Icon className="size-3.5" />
                <span>{cat.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Feature Cards Grid */}
      <div className="flex-1 overflow-y-auto pr-1">
        {filteredTools.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-base-300 p-12 text-center select-none my-6">
            <Sparkles className="size-8 mx-auto text-base-content/30 mb-2" />
            <h3 className="text-sm font-semibold text-base-content">
              No matching AI tools found
            </h3>
            <p className="text-xs text-base-content/60 mt-1">
              Try adjusting your search query or reset category filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("all");
              }}
              className="btn btn-ghost btn-xs text-primary mt-3"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 pb-6">
            {filteredTools.map((tool) => (
              <AIToolCard
                key={tool.id}
                tool={tool}
                categoryTitle={tool.categoryTitle}
                onSelect={handleSelectTool}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AiStudioDashboard;
