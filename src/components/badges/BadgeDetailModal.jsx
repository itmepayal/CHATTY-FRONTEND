import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Award, Sparkles, CheckCircle2, Lock, Coins, ShieldCheck } from "lucide-react";
import { RARITY_STYLES } from "./BadgePill.jsx";
import BadgeIcon from "./BadgeIcon.jsx";
import IllustratedBadge from "./IllustratedBadge.jsx";
import { useBadgeStore } from "../../store/useBadgeStore.js";

const VISIBILITY_LABELS = {
  public: "Public (Everyone)",
  contacts: "Contacts Only",
  private: "Private (Only Me)",
  visible: "Visible on Profile",
};

export default function BadgeDetailModal({
  badge,
  isOwned = false,
  isFeatured = false,
  readOnly = false,
  visibilityStatus = null,
  onClose,
}) {
  const { setFeaturedBadge } = useBadgeStore();

  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && onClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!badge) return null;

  const rarity = (badge.rarity || "common").toLowerCase();
  const theme = RARITY_STYLES[rarity] || RARITY_STYLES.common;

  const handleToggleFeatured = async () => {
    if (isFeatured) {
      await setFeaturedBadge(null);
    } else {
      await setFeaturedBadge(badge._id || badge.id);
    }
  };

  return (
    <AnimatePresence>
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      >
        <motion.div
          onClick={(e) => e.stopPropagation()}
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-md overflow-hidden rounded-2xl bg-base-100 border border-base-300 shadow-xl"
        >
          {/* Neutral banner keeps the achievement artwork in focus. */}
          <div
            className="h-36 w-full bg-base-200/70 border-b border-base-300 relative flex items-center justify-center pt-2"
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full bg-base-100/60 hover:bg-base-100 text-base-content/70 hover:text-base-content transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Centered Illustrated Medal */}
            <div className="relative -bottom-4">
              <IllustratedBadge
                badge={badge}
                size="lg"
                showRibbon={true}
                isLocked={!isOwned}
                isFeatured={isFeatured}
              />
            </div>
          </div>

          {/* Modal Body */}
          <div className="pt-8 p-6 text-center">
            <h3 className="text-xl font-bold text-base-content">{badge.name}</h3>

            <div className="flex items-center justify-center gap-2 mt-2">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${theme.badgeBg} ${theme.badgeBorder} ${theme.text}`}
              >
                {rarity}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-base-200 border border-base-300 text-base-content/70 capitalize">
                {badge.category}
              </span>
            </div>

            {isOwned && badge.unlockedAt && (
              <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5">
                Unlocked on {new Date(badge.unlockedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
              </p>
            )}

            <p className="text-sm text-base-content/80 mt-2.5 leading-relaxed">
              {badge.description}
            </p>

            {/* How to Earn It + Progress Details */}
            {(() => {
              const target = Math.max(
                1,
                Number(badge.targetProgress ?? badge.requirementTarget ?? badge.criteria?.threshold ?? badge.criteria?.target ?? 1) || 1,
              );
              const current = isOwned
                ? target
                : Math.min(target, Math.max(0, Number(badge.currentProgress ?? 0) || 0));
              const remaining = Math.max(0, Number(badge.remainingProgress ?? target - current));
              const pct = isOwned
                ? 100
                : Math.min(100, Math.round(Number(badge.completionPercentage ?? badge.percentage ?? (current / target) * 100) || 0));
              const hasProgressData =
                isOwned || badge.currentProgress !== undefined || badge.percentage !== undefined;
              const statusLabel = isOwned ? "Earned" : current > 0 ? "In Progress" : "Locked";
              const requirementText =
                badge.requirementDescription ||
                badge.criteria?.description ||
                badge.description ||
                "Complete this milestone to earn the badge.";

              return (
                <>
                  {hasProgressData && (
                    <div className="mt-3.5 p-3 rounded-2xl bg-base-200/50 border border-base-300 text-left">
                      <div className="flex items-center justify-between text-xs font-bold text-base-content/80 mb-1">
                        <span>
                          {isOwned
                            ? `${target.toLocaleString()} / ${target.toLocaleString()} completed`
                            : `Progress: ${current.toLocaleString()} / ${target.toLocaleString()}`}
                        </span>
                        <span className={isOwned ? "text-emerald-500" : "text-primary"}>
                          {pct}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-base-300 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${isOwned ? "bg-emerald-500" : "bg-primary"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 p-3.5 rounded-2xl bg-base-200/60 border border-base-300 text-left space-y-2">
                    <span className="text-[11px] font-semibold text-base-content/50 uppercase tracking-wider block">
                      How to earn it
                    </span>
                    <p className="text-xs text-base-content/90 font-medium leading-relaxed">
                      {requirementText}
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-base-300/70 text-[11px]">
                      {badge.unlockCondition && (
                        <div className="col-span-2">
                          <span className="text-base-content/50 block">Requirement</span>
                          <span className="font-semibold text-base-content">{badge.unlockCondition}</span>
                        </div>
                      )}
                      <div>
                        <span className="text-base-content/50 block">Target</span>
                        <span className="font-semibold text-base-content">{target.toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-base-content/50 block">Status</span>
                        <span className="font-semibold text-base-content">{statusLabel}</span>
                      </div>
                      {hasProgressData && (
                        <>
                          <div>
                            <span className="text-base-content/50 block">Current Progress</span>
                            <span className="font-semibold text-base-content">
                              {current.toLocaleString()} / {target.toLocaleString()}
                            </span>
                          </div>
                          <div>
                            <span className="text-base-content/50 block">Remaining</span>
                            <span className="font-semibold text-base-content">
                              {isOwned ? "Completed" : `${remaining.toLocaleString()} left`}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}

            {/* Reward Information */}
            {(() => {
              const points = badge.rewards?.points;
              const bonusCoins = badge.rewards?.coins || badge.rewards?.bonusCoins || badge.rewards?.coinBonus || 0;
              if (points == null && !bonusCoins && !badge.rewards?.title) return null;
              return (
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-amber-500 bg-amber-500/10 border border-amber-500/20 py-1.5 px-3 rounded-xl">
                  {points != null && <span className="inline-flex items-center gap-1 text-violet-500">
                    <Sparkles className="w-3.5 h-3.5" />
                    +{Number(points).toLocaleString()} Achievement Points
                  </span>}
                  {bonusCoins > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-amber-500" />
                      +{bonusCoins} Bonus Coins
                    </span>
                  )}
                  {badge.rewards?.title && (
                    <span className="inline-flex items-center gap-1 text-primary">
                      <Award className="w-3.5 h-3.5" />
                      Title: {badge.rewards.title}
                    </span>
                  )}
                </div>
              );
            })()}

            {/* Visibility Status */}
            <div className="mt-2.5 px-3 py-2 rounded-xl bg-base-200/50 border border-base-300/70 flex items-center justify-between text-xs">
              <span className="text-base-content/60 font-medium">Visibility</span>
              <span className="font-semibold text-base-content">
                {VISIBILITY_LABELS[visibilityStatus] || (readOnly ? "Visible on Profile" : "Public (Everyone)")}
              </span>
            </div>

            {/* Contact profile details are read-only; owners can still showcase badges elsewhere. */}
            <div className="mt-6 pt-4 border-t border-base-300 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-xs text-base-content/70">
                {isOwned ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      Unlocked
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 text-base-content/40" />
                    <span className="text-base-content/60">Locked</span>
                  </>
                )}
              </div>

              {readOnly ? null : isOwned ? (
                <button
                  onClick={handleToggleFeatured}
                  className={`btn btn-sm rounded-xl font-medium ${
                    isFeatured
                      ? "btn-outline border-base-300 text-base-content/70 hover:btn-error"
                      : "btn-primary shadow-sm"
                  }`}
                >
                  {isFeatured ? "Remove from Profile" : "Showcase on Profile"}
                </button>
              ) : (
                <button
                  disabled
                  className="btn btn-sm btn-disabled rounded-xl text-xs opacity-60"
                >
                  Keep Chatting to Unlock
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
