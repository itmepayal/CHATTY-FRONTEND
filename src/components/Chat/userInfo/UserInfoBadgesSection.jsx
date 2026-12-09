import { useEffect, useState } from "react";
import { Award, Loader2, RefreshCw } from "lucide-react";
import { useBadgeStore } from "../../../store/useBadgeStore.js";
import AchievementCard from "../../badges/AchievementCard.jsx";
import BadgeDetailModal from "../../badges/BadgeDetailModal.jsx";
import { Section } from "./UserInfoUI.jsx";

export default function UserInfoBadgesSection({ userId }) {
  const [selectedAward, setSelectedAward] = useState(null);
  const userKey = String(userId || "");
  const [requestedUserId, setRequestedUserId] = useState("");
  const data = useBadgeStore((state) => state.userBadgesMap[userKey]);
  const status = useBadgeStore((state) => state.userBadgeStatusMap[userKey]);
  const fetchUserBadges = useBadgeStore((state) => state.fetchUserBadges);

  useEffect(() => {
    if (!userKey) return;
    setRequestedUserId(userKey);
    fetchUserBadges(userKey);
  }, [userKey, fetchUserBadges]);

  useEffect(() => setSelectedAward(null), [userId]);

  const badges = Array.isArray(data?.badges) ? data.badges : [];
  const retry = () => fetchUserBadges(userKey);
  const isLoading = requestedUserId !== userKey || Boolean(status?.loading);

  return (
    <>
      <div className="border-t border-base-300" />
      <Section title="Badges & Achievements" aside={badges.length ? `${badges.length} earned` : undefined}>
        {isLoading ? (
          <div className="flex items-center gap-2 py-2 text-xs text-base-content/60" role="status">
            <Loader2 className="size-4 animate-spin text-primary" />
            Loading badges…
          </div>
        ) : status?.error ? (
          <div className="flex items-center justify-between gap-3 py-2">
            <p className="text-xs text-base-content/60" role="alert">{status.error}</p>
            <button type="button" onClick={retry} className="btn btn-ghost btn-xs gap-1" aria-label="Retry loading badges">
              <RefreshCw className="size-3.5" /> Retry
            </button>
          </div>
        ) : data?.visibility === "hidden" ? (
          <p className="py-2 text-xs text-base-content/60">This user's badges aren't available to you.</p>
        ) : badges.length ? (
          <div className="grid grid-cols-1 gap-3">
            {badges.map((item) => {
              const badge = item.badge || item;
              if (!badge?._id && !item._id) return null;
              const target = badge.criteria?.threshold ?? badge.criteria?.target ?? 1;
              const featured = Boolean(
                item.isFeatured ||
                  (data?.featuredBadge &&
                    (data.featuredBadge._id === badge._id ||
                      data.featuredBadge.slug === badge.slug)),
              );
              return (
                <AchievementCard
                  key={String(item._id || badge._id || badge.slug)}
                  badge={{ ...badge, unlockedAt: item.unlockedAt || badge.unlockedAt }}
                  state="unlocked"
                  currentProgress={target}
                  targetProgress={target}
                  percentage={100}
                  unlockedAt={item.unlockedAt || badge.unlockedAt}
                  isFeatured={featured}
                  onClick={() => setSelectedAward(item)}
                />
              );
            })}
          </div>
        ) : data ? (
          <div className="flex items-center gap-2 py-2 text-xs text-base-content/55">
            <Award className="size-4" /> No badges earned yet.
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 py-2">
            <p className="text-xs text-base-content/60">Badges couldn't be loaded.</p>
            <button type="button" onClick={retry} className="btn btn-ghost btn-xs gap-1" aria-label="Retry loading badges">
              <RefreshCw className="size-3.5" /> Retry
            </button>
          </div>
        )}
      </Section>
      {selectedAward ? (
        <BadgeDetailModal
          badge={{
            ...(selectedAward.badge || selectedAward),
            unlockedAt: selectedAward.unlockedAt || selectedAward.badge?.unlockedAt,
          }}
          isOwned
          isFeatured={Boolean(
            selectedAward.isFeatured ||
              (data?.featuredBadge &&
                (data.featuredBadge._id === (selectedAward.badge || selectedAward)._id ||
                  data.featuredBadge.slug === (selectedAward.badge || selectedAward).slug)),
          )}
          readOnly
          visibilityStatus={data?.visibility || "visible"}
          onClose={() => setSelectedAward(null)}
        />
      ) : null}
    </>
  );
}
