import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Moon, Palette, Search, Sun, X } from "lucide-react";
import { isThemeDark } from "../../config/appearance.config.js";
import {
  ALL_CHATTY_THEMES,
  applyAndPersistChattyTheme,
} from "../utils/themeSync";

interface AdminThemeSelectorProps {
  currentTheme: string;
  onThemeChange: (theme: string) => void;
  compact?: boolean;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  originY: "top" | "bottom";
}

type ThemeFilterMode = "all" | "light" | "dark";

export const AdminThemeSelector: React.FC<AdminThemeSelectorProps> = ({
  currentTheme,
  onThemeChange,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<ThemeFilterMode>("all");
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const darkActive = isThemeDark(currentTheme);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const width = Math.min(480, Math.max(260, vw - margin * 2));
    const rawLeft = rect.right - width;
    const left = Math.max(margin, Math.min(rawLeft, vw - width - margin));

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openAbove = spaceBelow < 280 && spaceAbove > spaceBelow;
    const availableV = Math.max(200, openAbove ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(460, availableV);

    if (openAbove) {
      setCoords({
        bottom: vh - rect.top + 8,
        left,
        width,
        maxHeight,
        originY: "bottom",
      });
    } else {
      setCoords({
        top: rect.bottom + 8,
        left,
        width,
        maxHeight,
        originY: "top",
      });
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setSearch("");
      return;
    }

    updatePosition();
    const focusTimer = setTimeout(() => searchRef.current?.focus(), 40);

    const onWindowChange = () => updatePosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    window.addEventListener("resize", onWindowChange);
    window.addEventListener("scroll", onWindowChange, true);
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);

    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("resize", onWindowChange);
      window.removeEventListener("scroll", onWindowChange, true);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open, updatePosition]);

  const counts = useMemo(() => {
    let dark = 0;
    let light = 0;
    for (const t of ALL_CHATTY_THEMES) {
      if (isThemeDark(t)) dark += 1;
      else light += 1;
    }
    return { total: ALL_CHATTY_THEMES.length, light, dark };
  }, []);

  const filteredThemes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_CHATTY_THEMES.filter((t) => {
      if (filterMode === "dark" && !isThemeDark(t)) return false;
      if (filterMode === "light" && isThemeDark(t)) return false;
      if (q && !t.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filterMode, search]);

  const selectTheme = (themeName: string) => {
    applyAndPersistChattyTheme(themeName);
    onThemeChange(themeName);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`btn btn-ghost btn-sm rounded-xl border transition-colors ${
          open
            ? "border-primary/40 bg-primary/10 text-primary"
            : "border-base-300/80 bg-base-200/40 hover:bg-base-200 text-base-content/80"
        } ${compact ? "btn-square" : "px-2.5 gap-2"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`UI theme: ${currentTheme}. Click to switch theme`}
        title={`Active UI Theme: ${currentTheme} (click to change)`}
      >
        <Palette className="size-4 shrink-0" />
        {!compact && (
          <span className="hidden xl:inline text-xs font-medium capitalize max-w-32 truncate">
            <span className="text-base-content/50 font-normal mr-1">Theme:</span>
            {currentTheme}
          </span>
        )}
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={popoverRef}
                role="dialog"
                aria-label="Theme selector"
                initial={{
                  opacity: 0,
                  y: coords.originY === "top" ? -6 : 6,
                  scale: 0.98,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: coords.originY === "top" ? -4 : 4,
                  scale: 0.98,
                }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                style={{
                  position: "fixed",
                  top: coords.top,
                  bottom: coords.bottom,
                  left: coords.left,
                  width: coords.width,
                  maxHeight: coords.maxHeight,
                  zIndex: 80,
                }}
                className="flex flex-col rounded-2xl bg-base-100 text-base-content border border-base-300 shadow-2xl overflow-hidden"
              >
                {/* Header */}
                <div className="px-3.5 py-2.5 border-b border-base-300/80 flex items-center justify-between gap-2 shrink-0 bg-base-200/35">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-base-content/65">
                      Theme
                    </span>
                    <span className="badge badge-xs badge-primary badge-outline capitalize font-semibold truncate">
                      {currentTheme}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => selectTheme(darkActive ? "light" : "dark")}
                      className="btn btn-ghost btn-xs rounded-lg gap-1 text-[11px]"
                      title={`Switch quickly to ${darkActive ? "light" : "dark"}`}
                    >
                      {darkActive ? (
                        <>
                          <Sun className="size-3" />
                          <span>Light</span>
                        </>
                      ) : (
                        <>
                          <Moon className="size-3" />
                          <span>Dark</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                      className="btn btn-ghost btn-xs btn-circle"
                      aria-label="Close theme selector"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* Search & Mode Filter */}
                <div className="px-3 py-2 border-b border-base-300/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1" role="tablist" aria-label="Filter themes">
                    {[
                      { id: "all" as const, label: `All (${counts.total})` },
                      { id: "light" as const, label: `Light (${counts.light})` },
                      { id: "dark" as const, label: `Dark (${counts.dark})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={filterMode === tab.id}
                        onClick={() => setFilterMode(tab.id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          filterMode === tab.id
                            ? "bg-primary text-primary-content"
                            : "bg-base-200/70 text-base-content/70 hover:bg-base-200"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative flex-1 min-w-32">
                    <Search className="size-3 text-base-content/45 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      ref={searchRef}
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter themes..."
                      aria-label="Filter themes by name"
                      className="input input-xs input-bordered w-full pl-7 rounded-lg text-xs"
                    />
                  </div>
                </div>

                {/* Responsive Theme Swatch Grid */}
                <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
                  {filteredThemes.length === 0 ? (
                    <div className="py-8 text-center space-y-2">
                      <p className="text-xs text-base-content/60">
                        No themes match "{search.trim()}".
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearch("");
                          setFilterMode("all");
                        }}
                        className="btn btn-xs btn-outline rounded-lg"
                      >
                        Reset filter
                      </button>
                    </div>
                  ) : (
                    <div
                      className="grid grid-cols-2 sm:grid-cols-3 gap-1.5"
                      role="listbox"
                      aria-label="Available themes"
                    >
                      {filteredThemes.map((t) => {
                        const selected = currentTheme === t;
                        return (
                          <button
                            key={t}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => selectTheme(t)}
                            className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer admin-focus-ring ${
                              selected
                                ? "border-primary bg-primary/10 ring-1 ring-primary/30 shadow-2xs"
                                : "border-base-300/75 bg-base-100 hover:bg-base-200/60 hover:border-base-content/25"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                data-theme={t}
                                className="shrink-0 flex items-center gap-0.5 px-1.5 py-1 rounded-md bg-base-100 border border-base-content/15 shadow-2xs"
                                aria-hidden="true"
                              >
                                <span className="size-2 rounded-full bg-primary inline-block" />
                                <span className="size-2 rounded-full bg-secondary inline-block" />
                                <span className="size-2 rounded-full bg-accent inline-block" />
                              </span>
                              <span
                                className={`text-xs capitalize truncate ${
                                  selected
                                    ? "font-bold text-primary"
                                    : "font-medium text-base-content"
                                }`}
                              >
                                {t}
                              </span>
                            </div>

                            {selected && (
                              <Check className="size-3.5 text-primary shrink-0" strokeWidth={2.5} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
};
