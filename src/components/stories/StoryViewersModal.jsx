import { useEffect, useMemo, useState } from "react";
import { X, Eye, Clock, Search, RefreshCw, AlertCircle, ShieldCheck, Loader2 } from "lucide-react";
import { useStoryStore } from "../../store/useStoryStore.js";

const DEFAULT_AVATAR = "/avatar.png";

const formatTimeAgo = (dateStr) => {
  if (!dateStr) return "";
  const now = new Date();
  const past = new Date(dateStr);
  const diffSecs = Math.max(0, Math.floor((now - past) / 1000));
  if (diffSecs < 60) return "Just now";
  const diffMins = Math.floor(diffSecs / 60);
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return "Yesterday";
};

export const StoryViewersModal = () => {
  const {
    isViewersModalOpen,
    setViewersModalOpen,
    storyForViewers,
    viewersList,
    viewersTotalCount,
    viewersLoading,
    viewersError,
    hasMoreViewers,
    fetchStoryViewers,
    loadMoreViewers,
  } = useStoryStore();

  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!isViewersModalOpen) {
      setSearchQuery("");
      return;
    }
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setViewersModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isViewersModalOpen, setViewersModalOpen]);

  const resolvedTotal = viewersTotalCount || storyForViewers?.viewCount || viewersList.length;

  const filteredViewers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return viewersList;
    return viewersList.filter((viewer) => {
      const fullName = viewer.user?.fullName?.toLowerCase() || "";
      const username = viewer.user?.username?.toLowerCase() || "";
      return fullName.includes(q) || username.includes(q);
    });
  }, [viewersList, searchQuery]);

  if (!isViewersModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Story Viewers"
      onClick={() => setViewersModalOpen(false)}
      className="fixed inset-0 z-70 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-base-100 rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-base-300 max-h-[82vh] text-base-content"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-base-200/80 px-5 py-4 bg-base-200/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
              <Eye className="size-4 text-primary" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-base-content truncate">Story Viewers</h3>
                <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/25 text-xs font-bold tabular-nums">
                  {resolvedTotal}
                </span>
              </div>
              <p className="text-[11px] text-base-content/60 truncate">
                Unique viewers recorded for this story
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setViewersModalOpen(false)}
            aria-label="Close story viewers"
            className="p-1.5 rounded-full text-base-content/60 hover:text-base-content hover:bg-base-200 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Search bar when more than 5 viewers */}
        {viewersList.length > 5 && !viewersError && (
          <div className="px-4 pt-3 pb-1 border-b border-base-200/60">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-base-200/60 border border-base-300 focus-within:border-primary/60 transition-colors">
              <Search className="size-3.5 text-base-content/50 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter viewers by name or username..."
                className="w-full bg-transparent text-xs text-base-content placeholder-base-content/50 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Viewers List */}
        <div className="overflow-y-auto p-3 space-y-1.5 grow min-h-[200px]">
          {viewersLoading && viewersList.length === 0 ? (
            <div className="space-y-2 p-1" aria-busy="true">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-base-200/50 animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-full bg-base-300/70" />
                    <div className="space-y-1.5">
                      <div className="h-3 w-28 rounded bg-base-300/70" />
                      <div className="h-2.5 w-16 rounded bg-base-300/50" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : viewersError ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 gap-2.5 text-center">
              <AlertCircle className="size-8 text-error/80" />
              <p className="text-xs font-semibold text-base-content">Could not load viewers</p>
              <p className="text-[11px] text-base-content/60 max-w-xs">{viewersError}</p>
              {storyForViewers && (
                <button
                  type="button"
                  onClick={() => fetchStoryViewers(storyForViewers, 1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/15 hover:bg-primary/25 border border-primary/30 text-xs font-semibold text-primary transition-colors cursor-pointer"
                >
                  <RefreshCw className="size-3.5" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          ) : filteredViewers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-1.5 text-center text-base-content/60">
              <Eye className="size-8 stroke-[1.5] mb-1 opacity-40 text-primary" />
              <p className="text-xs font-semibold text-base-content">
                {searchQuery ? "No matching viewers" : "No views yet"}
              </p>
              <p className="text-[11px] text-base-content/60 max-w-xs">
                {searchQuery
                  ? "Try clearing your search filter."
                  : "When contacts view your story, their unique view and reaction will appear here."}
              </p>
            </div>
          ) : (
            <>
              {filteredViewers.map((viewer, index) => {
                const avatar =
                  viewer.user?.avatar?.url ||
                  (typeof viewer.user?.avatar === "string" ? viewer.user.avatar : "") ||
                  viewer.user?.profilePic ||
                  DEFAULT_AVATAR;
                const name = viewer.user?.fullName || viewer.user?.username || "Unknown";

                return (
                  <div
                    key={viewer.user?._id || index}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-base-200/70 border border-transparent hover:border-base-300/70 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="size-10 rounded-full overflow-hidden bg-base-200 ring-1 ring-base-300 shrink-0">
                        <img
                          src={avatar}
                          alt={name}
                          className="size-full object-cover"
                          onError={(e) => {
                            e.currentTarget.src = DEFAULT_AVATAR;
                          }}
                        />
                      </div>

                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-semibold text-base-content truncate">
                          {name}
                        </span>
                        <span className="text-[10px] text-base-content/60 flex items-center gap-1">
                          <Clock className="size-2.5 text-primary" />
                          {formatTimeAgo(viewer.viewedAt)}
                        </span>
                      </div>
                    </div>

                    {viewer.reaction && (
                      <div
                        title={`Reacted ${viewer.reaction}`}
                        className="text-lg px-2.5 py-1 rounded-full bg-base-200 border border-base-300 shrink-0 shadow-2xs"
                      >
                        <span>{viewer.reaction}</span>
                      </div>
                    )}
                  </div>
                );
              })}

              {hasMoreViewers && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    disabled={viewersLoading}
                    onClick={loadMoreViewers}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-base-200 hover:bg-base-300 border border-base-300 text-xs font-semibold text-base-content transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {viewersLoading ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        <span>Loading...</span>
                      </>
                    ) : (
                      <span>Load more viewers</span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-base-200/80 px-4 py-2.5 bg-base-200/40 flex items-center justify-center gap-1.5">
          <ShieldCheck className="size-3.5 text-primary/80 shrink-0" />
          <span className="text-[11px] text-base-content/65">
            Viewer identities are private and only visible to you
          </span>
        </div>
      </div>
    </div>
  );
};

export default StoryViewersModal;
