import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";

const pendingViewRequests = new Set();
let activeUploadController = null;

const patchFeedStories = (feed = [], storyId, updater) =>
  feed.map((group) => {
    if (!Array.isArray(group.stories)) return group;
    let changed = false;
    let hasUnseen = false;
    const updatedStories = group.stories.map((s) => {
      let nextStory = s;
      if (s._id === storyId) {
        nextStory = updater(s);
        changed = true;
      }
      if (!nextStory.hasViewed && !group.isSelf) {
        hasUnseen = true;
      }
      return nextStory;
    });
    return changed ? { ...group, stories: updatedStories, hasUnseen } : group;
  });

const syncMyStoriesIntoFeed = (feed = [], myStories = []) => {
  if (!Array.isArray(myStories) || myStories.length === 0) return feed;
  const byId = new Map(myStories.map((s) => [String(s._id), s]));
  return feed.map((group) => {
    if (!group.isSelf || !Array.isArray(group.stories)) return group;
    return {
      ...group,
      stories: group.stories.map((s) => {
        const fresh = byId.get(String(s._id));
        if (!fresh) return s;
        return {
          ...s,
          viewCount: fresh.viewCount ?? s.viewCount ?? 0,
          uniqueViewers: fresh.uniqueViewers ?? fresh.viewCount ?? s.uniqueViewers ?? 0,
          reactionCounts: fresh.reactionCounts ?? s.reactionCounts,
        };
      }),
    };
  });
};

export const useStoryStore = create((set, get) => ({
  feed: [],
  myStories: [],
  myStoriesLoading: false,
  isMyStoriesOpen: false,
  activeUserIndex: 0,
  activeStoryIndex: 0,
  isViewerOpen: false,
  isCreatorOpen: false,
  isViewersModalOpen: false,
  storyForViewers: null,
  viewersList: [],
  viewersTotalCount: 0,
  viewersLoading: false,
  viewersError: null,
  viewersPage: 1,
  hasMoreViewers: false,
  isLoading: false,
  isUploading: false,
  uploadProgress: 0,
  isPaused: false,

  setCreatorOpen: (open) => set({ isCreatorOpen: open }),
  setMyStoriesOpen: (open) => {
    set({ isMyStoriesOpen: open });
    if (open) get().fetchMyStories();
  },
  setViewersModalOpen: (open) =>
    set((state) => ({
      isViewersModalOpen: open,
      ...(open ? {} : { viewersError: null }),
      ...(open ? { storyForViewers: state.storyForViewers } : {}),
    })),
  setPaused: (paused) => set({ isPaused: paused }),

  // Fetch the active stories feed
  fetchFeed: async () => {
    set({ isLoading: true });
    try {
      const res = await axiosInstance.get("/stories/feed");
      if (res.data?.data) {
        set((state) => ({
          feed: syncMyStoriesIntoFeed(res.data.data, state.myStories),
        }));
      }
    } catch (err) {
      console.error("[storyStore] fetchFeed error:", err?.response?.data || err);
    } finally {
      set({ isLoading: false });
    }
  },

  // Fetch the current user's active stories with remaining lifetime
  fetchMyStories: async () => {
    set({ myStoriesLoading: true });
    try {
      const res = await axiosInstance.get("/stories/my");
      if (res.data?.data) {
        const myStories = res.data.data;
        set((state) => ({
          myStories,
          feed: syncMyStoriesIntoFeed(state.feed, myStories),
          storyForViewers: state.storyForViewers
            ? myStories.find((s) => s._id === state.storyForViewers._id) ||
              state.storyForViewers
            : null,
        }));
      }
    } catch (err) {
      console.error("[storyStore] fetchMyStories error:", err?.response?.data || err);
    } finally {
      set({ myStoriesLoading: false });
    }
  },

  // Open the full-screen story viewer
  openViewer: (userIndex = 0, storyIndex = 0) => {
    const { feed } = get();
    if (!feed || !feed.length) return;

    let validUserIdx = userIndex;
    if (validUserIdx < 0 || validUserIdx >= feed.length) {
      validUserIdx = 0;
    }
    let targetGroup = feed[validUserIdx];
    if (!targetGroup || !targetGroup.stories || targetGroup.stories.length === 0) {
      const firstValidIdx = feed.findIndex((g) => g.stories && g.stories.length > 0);
      if (firstValidIdx === -1) return;
      validUserIdx = firstValidIdx;
      targetGroup = feed[validUserIdx];
    }

    let targetStoryIndex = storyIndex;
    if (targetStoryIndex < 0 || targetStoryIndex >= targetGroup.stories.length) {
      targetStoryIndex = 0;
    }

    set({
      activeUserIndex: validUserIdx,
      activeStoryIndex: targetStoryIndex,
      isViewerOpen: true,
      isPaused: false,
    });

    const currentStory = targetGroup.stories?.[targetStoryIndex];
    if (currentStory && !currentStory.hasViewed && !targetGroup.isSelf) {
      get().recordView(currentStory._id);
    }
  },

  // Open viewer directly for a specific story of the logged-in user
  openMyStoryViewer: (storyId) => {
    const { feed, myStories } = get();
    let updatedFeed = syncMyStoriesIntoFeed(feed, myStories);
    let myIndex = updatedFeed.findIndex((g) => g.isSelf);
    if (myIndex === -1 && myStories && myStories.length > 0) {
      const selfGroup = {
        user: myStories[0]?.user || { fullName: "My Story" },
        stories: myStories,
        isSelf: true,
        hasUnseen: false,
      };
      updatedFeed = [selfGroup, ...updatedFeed];
      myIndex = 0;
    }
    if (updatedFeed !== feed) {
      set({ feed: updatedFeed });
    }
    if (myIndex >= 0 && updatedFeed[myIndex]?.stories) {
      const storyIdx = updatedFeed[myIndex].stories.findIndex((s) => s._id === storyId);
      get().openViewer(myIndex, Math.max(0, storyIdx));
      // Background refresh ensures freshest owner counts
      get().fetchMyStories();
    }
  },

  closeViewer: () => {
    set({
      isViewerOpen: false,
      isPaused: false,
      isViewersModalOpen: false,
      storyForViewers: null,
      viewersError: null,
    });
  },

  // Advance to next story / next user
  nextStory: () => {
    const { feed, activeUserIndex, activeStoryIndex } = get();
    if (!feed || !feed.length || activeUserIndex < 0 || activeUserIndex >= feed.length) {
      get().closeViewer();
      return;
    }

    const currentUserGroup = feed[activeUserIndex];
    if (!currentUserGroup || !currentUserGroup.stories || currentUserGroup.stories.length === 0) {
      let nextUserIdx = activeUserIndex + 1;
      while (
        nextUserIdx < feed.length &&
        (!feed[nextUserIdx]?.stories || feed[nextUserIdx].stories.length === 0)
      ) {
        nextUserIdx++;
      }
      if (nextUserIdx < feed.length) {
        set({ activeUserIndex: nextUserIdx, activeStoryIndex: 0, isPaused: false });
        const nextGroup = feed[nextUserIdx];
        const firstStory = nextGroup.stories?.[0];
        if (firstStory && !firstStory.hasViewed && !nextGroup.isSelf) {
          get().recordView(firstStory._id);
        }
      } else {
        get().closeViewer();
      }
      return;
    }

    if (activeStoryIndex < currentUserGroup.stories.length - 1) {
      const nextStoryIdx = activeStoryIndex + 1;
      set({ activeStoryIndex: nextStoryIdx, isPaused: false });
      const nextStory = currentUserGroup.stories[nextStoryIdx];
      if (nextStory && !nextStory.hasViewed && !currentUserGroup.isSelf) {
        get().recordView(nextStory._id);
      }
    } else {
      let nextUserIdx = activeUserIndex + 1;
      while (
        nextUserIdx < feed.length &&
        (!feed[nextUserIdx]?.stories || feed[nextUserIdx].stories.length === 0)
      ) {
        nextUserIdx++;
      }
      if (nextUserIdx < feed.length) {
        set({
          activeUserIndex: nextUserIdx,
          activeStoryIndex: 0,
          isPaused: false,
        });
        const nextGroup = feed[nextUserIdx];
        const firstStory = nextGroup.stories?.[0];
        if (firstStory && !firstStory.hasViewed && !nextGroup.isSelf) {
          get().recordView(firstStory._id);
        }
      } else {
        get().closeViewer();
      }
    }
  },

  // Go to previous story / previous user
  prevStory: () => {
    const { feed, activeUserIndex, activeStoryIndex } = get();
    if (!feed || !feed.length) return;

    if (activeStoryIndex > 0) {
      set({ activeStoryIndex: activeStoryIndex - 1, isPaused: false });
    } else if (activeUserIndex > 0) {
      let prevUserIdx = activeUserIndex - 1;
      while (
        prevUserIdx >= 0 &&
        (!feed[prevUserIdx]?.stories || feed[prevUserIdx].stories.length === 0)
      ) {
        prevUserIdx--;
      }
      if (prevUserIdx >= 0) {
        const prevGroup = feed[prevUserIdx];
        const lastStoryIdx = Math.max(0, (prevGroup.stories?.length || 1) - 1);
        set({
          activeUserIndex: prevUserIdx,
          activeStoryIndex: lastStoryIdx,
          isPaused: false,
        });
      } else {
        set({ activeStoryIndex: 0, isPaused: false });
      }
    } else {
      set({ activeStoryIndex: 0, isPaused: false });
    }
  },

  // Record a view using server-authoritative count with in-flight deduplication
  recordView: async (storyId) => {
    if (!storyId || pendingViewRequests.has(storyId)) return;
    pendingViewRequests.add(storyId);
    try {
      const res = await axiosInstance.post(`/stories/${storyId}/view`);
      const serverData = res?.data?.data || {};
      const serverViewCount =
        typeof serverData.viewCount === "number" ? serverData.viewCount : undefined;

      set((state) => ({
        feed: patchFeedStories(state.feed, storyId, (s) => ({
          ...s,
          hasViewed: true,
          ...(typeof serverViewCount === "number" && s.viewCount !== undefined
            ? { viewCount: serverViewCount, uniqueViewers: serverViewCount }
            : {}),
        })),
      }));
    } catch {
      // Fail silently for view tracking
    } finally {
      pendingViewRequests.delete(storyId);
    }
  },

  // React to a story
  reactToStory: async (storyId, emoji) => {
    if (!storyId || !emoji) return;
    try {
      await axiosInstance.post(`/stories/${storyId}/react`, { emoji });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to send reaction.");
    }
  },

  // Reply to a story
  replyToStory: async (storyId, text) => {
    if (!storyId || !text?.trim()) return;
    try {
      await axiosInstance.post(`/stories/${storyId}/reply`, { text: text.trim() });
      toast.success("Reply sent to direct chat!");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to send reply.");
    }
  },

  // Cancel an active story upload cleanly
  cancelUpload: () => {
    if (activeUploadController) {
      activeUploadController.abort();
      activeUploadController = null;
    }
    set({ isUploading: false, uploadProgress: 0 });
  },

  // Create a new story
  createStory: async (formData) => {
    if (get().isUploading) return;
    const controller = new AbortController();
    activeUploadController = controller;
    set({ isUploading: true, uploadProgress: 5 });
    try {
      const res = await axiosInstance.post("/stories", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        signal: controller.signal,
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.round((progressEvent.loaded * 92) / progressEvent.total);
            set({ uploadProgress: Math.min(95, Math.max(5, percent)) });
          }
        },
      });
      if (res.data?.data) {
        set({ uploadProgress: 100 });
        toast.success("Story posted successfully!");
        set({ isCreatorOpen: false, uploadProgress: 0 });
        await Promise.all([get().fetchFeed(), get().fetchMyStories()]);
        return res.data.data;
      }
    } catch (err) {
      const isCanceled =
        err?.name === "CanceledError" ||
        err?.code === "ERR_CANCELED" ||
        controller.signal.aborted;
      if (isCanceled) {
        toast.info("Story upload canceled.");
        throw err;
      }
      const msg = err?.response?.data?.message || "Failed to publish story.";
      toast.error(msg);
      throw err;
    } finally {
      if (activeUploadController === controller) {
        activeUploadController = null;
      }
      set({ isUploading: false, uploadProgress: 0 });
    }
  },

  // Delete a story
  deleteStory: async (storyId) => {
    if (!storyId) return;
    try {
      await axiosInstance.delete(`/stories/${storyId}`);
      toast.success("Story deleted.");
      await Promise.all([get().fetchFeed(), get().fetchMyStories()]);
      const { isViewerOpen, feed, activeUserIndex, activeStoryIndex } = get();
      if (isViewerOpen) {
        if (!feed || feed.length === 0) {
          get().closeViewer();
          return;
        }
        const group = feed[activeUserIndex];
        if (!group || !group.stories || group.stories.length === 0) {
          let nextUserIdx = activeUserIndex;
          while (
            nextUserIdx < feed.length &&
            (!feed[nextUserIdx]?.stories || feed[nextUserIdx].stories.length === 0)
          ) {
            nextUserIdx++;
          }
          if (nextUserIdx < feed.length) {
            set({ activeUserIndex: nextUserIdx, activeStoryIndex: 0 });
          } else {
            let prevUserIdx = activeUserIndex - 1;
            while (
              prevUserIdx >= 0 &&
              (!feed[prevUserIdx]?.stories || feed[prevUserIdx].stories.length === 0)
            ) {
              prevUserIdx--;
            }
            if (prevUserIdx >= 0) {
              const prevGroup = feed[prevUserIdx];
              set({
                activeUserIndex: prevUserIdx,
                activeStoryIndex: Math.max(0, prevGroup.stories.length - 1),
              });
            } else {
              get().closeViewer();
            }
          }
        } else {
          const clampedIdx = Math.min(activeStoryIndex, group.stories.length - 1);
          set({ activeStoryIndex: Math.max(0, clampedIdx) });
        }
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete story.");
    }
  },

  // Fetch viewers for a story (owner only) and synchronize server count everywhere
  fetchStoryViewers: async (story, page = 1) => {
    if (!story || !story._id) return;
    set({
      storyForViewers: story,
      isViewersModalOpen: true,
      viewersLoading: true,
      viewersError: null,
      viewersPage: page,
      ...(page === 1
        ? {
            viewersList: [],
            viewersTotalCount: story.viewCount ?? story.uniqueViewers ?? 0,
          }
        : {}),
    });
    try {
      const res = await axiosInstance.get(`/stories/${story._id}/viewers?page=${page}&limit=50`);
      const payload = res.data?.data;
      if (payload) {
        const newViewers = payload.viewers || [];
        const authoritativeTotal =
          typeof payload.totalViews === "number"
            ? payload.totalViews
            : typeof payload.uniqueViewers === "number"
              ? payload.uniqueViewers
              : newViewers.length;

        set((state) => {
          const mergedViewers =
            page === 1
              ? newViewers
              : [
                  ...state.viewersList,
                  ...newViewers.filter(
                    (nv) =>
                      !state.viewersList.some(
                        (existing) => existing.user?._id === nv.user?._id
                      )
                  ),
                ];

          return {
            viewersList: mergedViewers,
            viewersTotalCount: authoritativeTotal,
            hasMoreViewers: Boolean(payload.hasMore),
            storyForViewers:
              state.storyForViewers?._id === story._id
                ? {
                    ...state.storyForViewers,
                    viewCount: authoritativeTotal,
                    uniqueViewers: authoritativeTotal,
                  }
                : state.storyForViewers,
            myStories: state.myStories.map((s) =>
              s._id === story._id
                ? { ...s, viewCount: authoritativeTotal, uniqueViewers: authoritativeTotal }
                : s
            ),
            feed: patchFeedStories(state.feed, story._id, (s) => ({
              ...s,
              viewCount: authoritativeTotal,
              uniqueViewers: authoritativeTotal,
            })),
          };
        });
      }
    } catch (err) {
      const msg = err?.response?.data?.message || "Failed to load viewers.";
      set({ viewersError: msg });
      toast.error(msg);
    } finally {
      set({ viewersLoading: false });
    }
  },

  loadMoreViewers: async () => {
    const { storyForViewers, viewersPage, viewersLoading, hasMoreViewers } = get();
    if (!storyForViewers || viewersLoading || !hasMoreViewers) return;
    await get().fetchStoryViewers(storyForViewers, viewersPage + 1);
  },

  // Real-time socket event subscription
  subscribeToSocketEvents: (socket) => {
    if (!socket) return () => {};

    const handleNewStory = () => {
      get().fetchFeed();
      get().fetchMyStories();
    };

    const handleStoryDeleted = ({ storyId }) => {
      set((state) => {
        const newFeed = state.feed
          .map((group) => ({
            ...group,
            stories: group.stories.filter((s) => s._id !== storyId),
          }))
          .filter((group) => group.stories.length > 0);
        const newMyStories = state.myStories.filter((s) => s._id !== storyId);

        let nextActiveUser = state.activeUserIndex;
        let nextActiveStory = state.activeStoryIndex;
        let nextIsOpen = state.isViewerOpen;

        if (state.isViewerOpen) {
          if (newFeed.length === 0) {
            nextIsOpen = false;
          } else {
            if (nextActiveUser >= newFeed.length) {
              nextActiveUser = newFeed.length - 1;
            }
            const group = newFeed[nextActiveUser];
            if (!group || group.stories.length === 0) {
              nextIsOpen = false;
            } else if (nextActiveStory >= group.stories.length) {
              nextActiveStory = Math.max(0, group.stories.length - 1);
            }
          }
        }

        const closingDeletedViewersModal = state.storyForViewers?._id === storyId;

        return {
          feed: newFeed,
          myStories: newMyStories,
          activeUserIndex: nextActiveUser,
          activeStoryIndex: nextActiveStory,
          isViewerOpen: nextIsOpen,
          ...(closingDeletedViewersModal
            ? {
                isViewersModalOpen: false,
                storyForViewers: null,
                viewersList: [],
                viewersTotalCount: 0,
              }
            : {}),
        };
      });
    };

    const handleStoryViewed = ({ storyId, viewer, viewedAt, viewCount, uniqueViewers }) => {
      set((state) => {
        const resolveNextCount = (currentCount = 0) => {
          if (typeof uniqueViewers === "number") return uniqueViewers;
          if (typeof viewCount === "number") return viewCount;
          return (Number(currentCount) || 0) + 1;
        };

        const updatedMyStories = state.myStories.map((s) => {
          if (s._id !== storyId) return s;
          const nextCount = resolveNextCount(s.viewCount);
          return { ...s, viewCount: nextCount, uniqueViewers: nextCount };
        });

        const updatedFeed = patchFeedStories(state.feed, storyId, (s) => {
          const nextCount = resolveNextCount(s.viewCount);
          return { ...s, viewCount: nextCount, uniqueViewers: nextCount };
        });

        const isViewingSameStory = state.storyForViewers?._id === storyId;
        let nextViewersList = state.viewersList;
        let nextTotalCount = state.viewersTotalCount;
        let nextStoryForViewers = state.storyForViewers;

        if (isViewingSameStory) {
          nextTotalCount = resolveNextCount(state.viewersTotalCount);
          nextStoryForViewers = {
            ...state.storyForViewers,
            viewCount: nextTotalCount,
            uniqueViewers: nextTotalCount,
          };
          if (viewer) {
            const alreadyInList = state.viewersList.some(
              (v) => v.user?._id === viewer._id
            );
            if (!alreadyInList) {
              nextViewersList = [{ user: viewer, viewedAt, reaction: null }, ...state.viewersList];
            }
          }
        }

        return {
          myStories: updatedMyStories,
          feed: updatedFeed,
          viewersList: nextViewersList,
          viewersTotalCount: nextTotalCount,
          storyForViewers: nextStoryForViewers,
        };
      });
    };

    const handleStoryReaction = ({ storyId, viewer, emoji, reactedAt, viewCount }) => {
      set((state) => {
        const updateReactionCounts = (prevCounts = {}) => {
          const counts = { ...prevCounts };
          counts[emoji] = (counts[emoji] || 0) + 1;
          return counts;
        };

        const updatedMyStories = state.myStories.map((s) => {
          if (s._id !== storyId) return s;
          const nextCount = typeof viewCount === "number" ? viewCount : s.viewCount;
          return {
            ...s,
            viewCount: nextCount,
            uniqueViewers: nextCount,
            reactionCounts: updateReactionCounts(s.reactionCounts),
          };
        });

        const updatedFeed = patchFeedStories(state.feed, storyId, (s) => ({
          ...s,
          viewCount: typeof viewCount === "number" ? viewCount : s.viewCount,
          uniqueViewers: typeof viewCount === "number" ? viewCount : s.uniqueViewers,
          reactionCounts: updateReactionCounts(s.reactionCounts),
        }));

        if (state.storyForViewers?._id === storyId && viewer) {
          const exists = state.viewersList.some((v) => v.user?._id === viewer._id);
          const updatedList = exists
            ? state.viewersList.map((v) =>
                v.user?._id === viewer._id ? { ...v, reaction: emoji, reactedAt } : v
              )
            : [{ user: viewer, viewedAt: reactedAt, reaction: emoji, reactedAt }, ...state.viewersList];

          const nextTotal =
            typeof viewCount === "number"
              ? viewCount
              : exists
                ? state.viewersTotalCount
                : state.viewersTotalCount + 1;

          return {
            myStories: updatedMyStories,
            feed: updatedFeed,
            viewersList: updatedList,
            viewersTotalCount: nextTotal,
          };
        }

        return { myStories: updatedMyStories, feed: updatedFeed };
      });
    };

    const handleReconnect = () => {
      get().fetchFeed();
      get().fetchMyStories();
      const { isViewersModalOpen, storyForViewers } = get();
      if (isViewersModalOpen && storyForViewers?._id) {
        get().fetchStoryViewers(storyForViewers, 1);
      }
    };

    const handleUserRemovedOrBlocked = (payload) => {
      const removedId = String(payload?.userId || payload?.contactId || "");
      if (removedId) {
        get().removeUserFromFeed(removedId);
      }
      get().fetchFeed();
    };

    socket.on("story:new", handleNewStory);
    socket.on("story:deleted", handleStoryDeleted);
    socket.on("story:viewed", handleStoryViewed);
    socket.on("story:reaction", handleStoryReaction);
    socket.on("contact:blocked", handleUserRemovedOrBlocked);
    socket.on("contact:removed", handleUserRemovedOrBlocked);
    socket.on("contact:relationship-invalidated", handleUserRemovedOrBlocked);
    socket.on("relationsUpdated", handleReconnect);
    socket.on("connect", handleReconnect);

    return () => {
      socket.off("story:new", handleNewStory);
      socket.off("story:deleted", handleStoryDeleted);
      socket.off("story:viewed", handleStoryViewed);
      socket.off("story:reaction", handleStoryReaction);
      socket.off("contact:blocked", handleUserRemovedOrBlocked);
      socket.off("contact:removed", handleUserRemovedOrBlocked);
      socket.off("contact:relationship-invalidated", handleUserRemovedOrBlocked);
      socket.off("relationsUpdated", handleReconnect);
      socket.off("connect", handleReconnect);
    };
  },

  removeUserFromFeed: (userId) => {
    if (!userId) return;
    const targetStr = String(userId);
    set((state) => {
      const newFeed = state.feed.filter(
        (group) => String(group.user?._id || group.user?.id || "") !== targetStr,
      );
      const viewingRemoved =
        state.isViewerOpen &&
        state.feed[state.activeUserIndex] &&
        String(
          state.feed[state.activeUserIndex].user?._id ||
            state.feed[state.activeUserIndex].user?.id ||
            "",
        ) === targetStr;
      return {
        feed: newFeed,
        ...(viewingRemoved
          ? { isViewerOpen: false, activeUserIndex: 0, activeStoryIndex: 0 }
          : {}),
      };
    });
  },
}));
