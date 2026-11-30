import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  RotateCcw,
  Menu,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { SETTINGS_SPRING } from "./settingsTokens";
import { useSlidingSidebarStore } from "../../../store/useSlidingSidebarStore.js";

export default function SettingsHeader({
  onBack,
  backLabel = null,
  title = "Settings",
  subtitle = "Personalize your appearance, privacy, chat experience, notifications, and encryption",
  changedCount = 0,
  onResetAll = null,
  confirmReset = false,
  isSaving = false,
  isSaved = false,
  actions = null,
  className = "",
}) {
  return (
    <header
      className={`sticky top-0 z-30 border-b border-base-300/80 bg-base-100/90 backdrop-blur-xl pt-[env(safe-area-inset-top)] ${className}`}
    >
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-2.5 sm:py-0">
        {/* Left Side: Back + Menu + Title + Subtitle */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          {onBack && (
            <motion.button
              type="button"
              onClick={onBack}
              whileHover={{ x: -2 }}
              whileTap={{ scale: 0.92 }}
              className="flex size-9 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-base-300 bg-base-100 text-base-content/80 shadow-xs transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
              aria-label={backLabel ? `Back to ${backLabel}` : "Go back"}
              title="Go back (Esc)"
            >
              <ArrowLeft className="size-4.5 sm:size-5" />
            </motion.button>
          )}

          <button
            type="button"
            onClick={() => useSlidingSidebarStore.getState().openMobile()}
            className="flex size-9 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-base-300 bg-base-100 text-base-content/80 shadow-xs transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
            aria-label="Open navigation menu"
            title="Navigation Menu (Cmd+B)"
          >
            <Menu className="size-4.5 sm:size-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base sm:text-lg lg:text-xl font-bold tracking-tight text-base-content">
                {title}
              </h1>
              {backLabel && (
                <span className="hidden md:inline-flex badge badge-ghost badge-sm text-base-content/50">
                  {backLabel}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="hidden sm:block text-xs text-base-content/60 truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Right Side: Saved / Saving status + Reset All + Actions + Esc */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto sm:ml-0">
          {/* Real-time Save / Sync Status */}
          {isSaving ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-primary font-medium px-2 py-1 rounded-lg bg-primary/10">
              <Loader2 className="size-3.5 animate-spin" />
              <span className="hidden sm:inline">Saving…</span>
            </span>
          ) : isSaved ? (
            <span className="inline-flex items-center gap-1 text-xs text-success font-medium px-2 py-1 rounded-lg bg-success/10">
              <CheckCircle2 className="size-3.5" />
              <span className="hidden sm:inline">Saved</span>
            </span>
          ) : changedCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs text-warning font-semibold px-2 py-1 rounded-lg bg-warning/10">
              <AlertCircle className="size-3.5" />
              <span className="tabular-nums">{changedCount} unsaved</span>
            </span>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-base-content/50">
              <CheckCircle2 className="size-3.5 text-success/70" />
              <span>All saved</span>
            </span>
          )}

          {actions}

          <kbd className="kbd kbd-sm hidden lg:inline-flex text-base-content/50 border-base-300 bg-base-200/50">
            Esc
          </kbd>

          {/* Reset All Changes Button */}
          <AnimatePresence>
            {changedCount > 0 && onResetAll && (
              <motion.button
                key="reset-button"
                type="button"
                onClick={onResetAll}
                initial={{ opacity: 0, scale: 0.85, x: 10 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.85, x: 10 }}
                transition={SETTINGS_SPRING}
                whileTap={{ scale: 0.94 }}
                className={`btn btn-xs sm:btn-sm rounded-xl font-semibold shrink-0 gap-1.5 transition-all cursor-pointer ${
                  confirmReset
                    ? "btn-error shadow-xs"
                    : "btn-ghost border border-base-300/80 text-base-content/75 hover:bg-base-200"
                }`}
              >
                <RotateCcw className="size-3.5" />
                <span className="hidden sm:inline">
                  {confirmReset
                    ? "Click again to confirm"
                    : "Reset to defaults"}
                </span>
                <span className="sm:hidden text-xs">
                  {confirmReset ? "Confirm?" : "Reset"}
                </span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
