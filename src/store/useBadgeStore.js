import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";

const userBadgeRequestVersions = new Map();

export const useBadgeStore = create((set, get) => ({
  activeUserId: null,
  catalog: [],
  categories: [],
  myBadges: [],
  achievements: [],
  achieved: [],
  inProgress: [],
  stats: {
    totalBadges: 0,
    unlockedCount: 0,
    inProgressCount: 0,
    lockedCount: 0,
    completionPercentage: 0,
    totalCompletionPercent: 0,
    streak: 1,
    activityStreak: 1,
    totalPoints: 0,
    achievementPoints: 0,
    totalAvailablePoints: 0,
    featuredBadge: null,
    badgeVisibility: "public",
  },
  userBadgesMap: {}, // userId -> { badges: [], featuredBadge: null }
  userBadgeStatusMap: {}, // userId -> { loading, error }
  featuredBadge: null,
  badgeVisibility: "public",
  loading: false,
  loadingCatalog: false,
  achievementsLoading: false,
  hasLoadedOverview: false,
  catalogError: null,
  myBadgesError: null,
  achievementsError: null,
  selectedBadge: null,
  unlockedCelebration: null, // { badge, rewardCoins }

  // Admin audit state
  auditLogs: [],
  auditLogsPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },

  setSelectedBadge: (badge) => set({ selectedBadge: badge }),
  setUnlockedCelebration: (item) => set({ unlockedCelebration: item }),
  dismissCelebration: () => set({ unlockedCelebration: null }),

  setActiveUser: (uid) => {
    const next = uid ? String(uid) : null;
    const prev = get().activeUserId;
    if (prev && next && prev !== next) {
      get().reset();
    }
    set({ activeUserId: next });
  },

  reset: () => {
    userBadgeRequestVersions.clear();
    set({
      activeUserId: null,
      catalog: [],
      categories: [],
      myBadges: [],
      achievements: [],
      achieved: [],
      inProgress: [],
      stats: {
        totalBadges: 0,
        unlockedCount: 0,
        inProgressCount: 0,
        lockedCount: 0,
        completionPercentage: 0,
        totalCompletionPercent: 0,
        streak: 1,
        activityStreak: 1,
        totalPoints: 0,
        achievementPoints: 0,
        totalAvailablePoints: 0,
        featuredBadge: null,
        badgeVisibility: "public",
      },
      userBadgesMap: {},
      userBadgeStatusMap: {},
      featuredBadge: null,
      badgeVisibility: "public",
      loading: false,
      loadingCatalog: false,
      achievementsLoading: false,
      hasLoadedOverview: false,
      catalogError: null,
      myBadgesError: null,
      achievementsError: null,
      selectedBadge: null,
      unlockedCelebration: null,
      auditLogs: [],
      auditLogsPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    });
  },

  fetchCatalog: async () => {
    set({ loadingCatalog: true, catalogError: null });
    try {
      const res = await axiosInstance.get("/badges");
      if (res.data?.success) {
        set({
          catalog: res.data.data.badges || [],
          categories: res.data.data.categories || [],
          catalogError: null,
          hasLoadedOverview: true,
        });
      }
    } catch (err) {
      set({
        catalogError:
          err?.response?.data?.message || "Failed to load badge catalog.",
      });
    } finally {
      set({ loadingCatalog: false });
    }
  },

  fetchMyBadges: async () => {
    set({ loading: true, myBadgesError: null });
    try {
      const res = await axiosInstance.get("/badges/my");
      if (res.data?.success) {
        set({
          myBadges: res.data.data.badges || [],
          featuredBadge: res.data.data.featuredBadge || null,
          badgeVisibility: res.data.data.badgeVisibility || "public",
          myBadgesError: null,
        });
      }
    } catch (err) {
      set({
        myBadgesError:
          err?.response?.data?.message || "Failed to load earned badges.",
      });
    } finally {
      set({ loading: false });
    }
  },

  fetchMyAchievements: async () => {
    set({ achievementsLoading: true, achievementsError: null });
    try {
      const res = await axiosInstance.get("/badges/achievements");
      if (res.data?.success) {
        const rawAchievements = res.data.data.achievements || [];
        const achieved = res.data.data.achieved || rawAchievements.filter((a) => a.isUnlocked);
        const inProgress = res.data.data.inProgress || rawAchievements.filter((a) => !a.isUnlocked && a.currentProgress > 0);
        set({
          achievements: rawAchievements,
          achieved,
          inProgress,
          stats: res.data.data.stats || get().stats,
          featuredBadge: res.data.data.stats?.featuredBadge || get().featuredBadge,
          badgeVisibility: res.data.data.stats?.badgeVisibility || get().badgeVisibility,
          achievementsError: null,
          hasLoadedOverview: true,
        });
      }
    } catch (err) {
      set({
        achievementsError:
          err?.response?.data?.message || "Failed to load achievement progress.",
      });
    } finally {
      set({ achievementsLoading: false });
    }
  },

  clearUserBadges: (userId) => {
    if (!userId) return;
    const key = String(userId);
    set((state) => {
      const nextMap = { ...state.userBadgesMap };
      const nextStatus = { ...state.userBadgeStatusMap };
      delete nextMap[key];
      delete nextStatus[key];
      return {
        userBadgesMap: nextMap,
        userBadgeStatusMap: nextStatus,
      };
    });
  },

  fetchUserBadges: async (userId) => {
    if (!userId) return null;
    const key = String(userId);
    const version = (userBadgeRequestVersions.get(key) || 0) + 1;
    userBadgeRequestVersions.set(key, version);
    set((state) => ({
      userBadgeStatusMap: {
        ...state.userBadgeStatusMap,
        [key]: { loading: true, error: null },
      },
    }));
    try {
      const res = await axiosInstance.get(`/badges/user/${userId}`);
      if (res.data?.success) {
        const data = res.data.data;
        if (userBadgeRequestVersions.get(key) === version) {
          set((state) => ({
            userBadgesMap: { ...state.userBadgesMap, [key]: data },
            userBadgeStatusMap: {
              ...state.userBadgeStatusMap,
              [key]: { loading: false, error: null },
            },
          }));
        }
        return data;
      }
      throw new Error("The badge response was unavailable.");
    } catch {
      if (userBadgeRequestVersions.get(key) === version) {
        set((state) => ({
          userBadgeStatusMap: {
            ...state.userBadgeStatusMap,
            [key]: {
              loading: false,
              error: "Badges couldn't be loaded. Please try again.",
            },
          },
        }));
      }
    }
    return null;
  },

  setFeaturedBadge: async (badgeId) => {
    try {
      const targetId = badgeId || "none";
      const res = await axiosInstance.post(`/badges/featured/${targetId}`);
      if (res.data?.success) {
        const newFeatured = res.data.data.featuredBadge || null;
        const matchFeatured = (b) =>
          Boolean(
            newFeatured &&
              ((newFeatured._id && String(b?._id) === String(newFeatured._id)) ||
                (newFeatured.slug && b?.slug === newFeatured.slug)),
          );
        set((state) => ({
          featuredBadge: newFeatured,
          myBadges: (state.myBadges || []).map((entry) => {
            const b = entry?.badge || entry;
            return { ...entry, isFeatured: matchFeatured(b) };
          }),
          achievements: (state.achievements || []).map((ach) => ({
            ...ach,
            isFeatured: matchFeatured(ach),
          })),
          stats: {
            ...state.stats,
            featuredBadge: newFeatured,
          },
          userBadgesMap: {},
        }));
        import("./useAuthStore.js")
          .then(({ useAuthStore }) => {
            const auth = useAuthStore.getState();
            if (auth?.authUser) {
              useAuthStore.setState({
                authUser: { ...auth.authUser, featuredBadge: newFeatured },
              });
            }
          })
          .catch(() => {});
        toast.success(
          newFeatured
            ? `Featured badge updated to "${newFeatured.name}"`
            : "Featured badge cleared",
        );
        return true;
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to update featured badge";
      toast.error(msg);
      return false;
    }
  },

  syncVisibilityFromRemote: (visibility) => {
    if (!["public", "contacts", "private"].includes(visibility)) return;
    if (get().badgeVisibility === visibility) return;
    set((state) => ({
      badgeVisibility: visibility,
      stats: { ...state.stats, badgeVisibility: visibility },
    }));
  },

  handleRealtimeVisibilityUpdate: (payload, currentUserId = null) => {
    const eventUserId = payload?.userId ? String(payload.userId) : "";
    const vis = payload?.badgeVisibility || payload?.visibility;
    const isSelf =
      !eventUserId ||
      (currentUserId && String(eventUserId) === String(currentUserId));

    if (isSelf) {
      if (["public", "contacts", "private"].includes(vis)) {
        get().syncVisibilityFromRemote(vis);
      }
      return;
    }

    const state = get();
    if (state.userBadgesMap[eventUserId] || state.userBadgeStatusMap[eventUserId]) {
      void get().fetchUserBadges(eventUserId);
    } else {
      get().clearUserBadges(eventUserId);
    }
  },

  refreshCachedUserBadges: () => {
    const keys = Object.keys(get().userBadgesMap || {});
    for (const userId of keys) {
      void get().fetchUserBadges(userId);
    }
  },

  updateVisibility: async (visibility) => {
    if (!["public", "contacts", "private"].includes(visibility)) return false;
    const previous = get().badgeVisibility;
    set((state) => ({
      badgeVisibility: visibility,
      stats: { ...state.stats, badgeVisibility: visibility },
    }));
    try {
      const res = await axiosInstance.patch("/badges/visibility", { visibility });
      if (res.data?.success) {
        const savedVisibility = res.data?.data?.visibility || visibility;
        set((state) => ({
          badgeVisibility: savedVisibility,
          stats: { ...state.stats, badgeVisibility: savedVisibility },
        }));
        import("./usePrivacyStore.js")
          .then(({ usePrivacyStore }) => {
            usePrivacyStore
              .getState()
              .applyRemotePrivacy({
                badgeVisibility: savedVisibility,
                version: res.data?.data?.version,
                updatedAt: res.data?.data?.updatedAt,
              });
          })
          .catch(() => {});
        toast.success(`Badge visibility set to ${savedVisibility}`);
        return true;
      }
      set((state) => ({
        badgeVisibility: previous,
        stats: { ...state.stats, badgeVisibility: previous },
      }));
      return false;
    } catch (err) {
      set((state) => ({
        badgeVisibility: previous,
        stats: { ...state.stats, badgeVisibility: previous },
      }));
      toast.error(err.response?.data?.message || "Failed to update visibility");
      return false;
    }
  },

  handleRealtimeFeaturedUpdate: (payload, currentUserId = null) => {
    const eventUserId = payload?.userId ? String(payload.userId) : "";
    const isRemoteUser =
      Boolean(eventUserId) &&
      (!currentUserId ? payload?.featuredBadge === undefined : eventUserId !== String(currentUserId));

    if (isRemoteUser) {
      const state = get();
      if (state.userBadgesMap[eventUserId] || state.userBadgeStatusMap[eventUserId]) {
        void get().fetchUserBadges(eventUserId);
      } else {
        get().clearUserBadges(eventUserId);
      }
      return;
    }

    const newFeatured = payload?.featuredBadge || null;
    const matchFeatured = (b) =>
      Boolean(
        newFeatured &&
          ((newFeatured._id && String(b?._id) === String(newFeatured._id)) ||
            (newFeatured.slug && b?.slug === newFeatured.slug)),
      );
    set((state) => ({
      featuredBadge: newFeatured,
      myBadges: (state.myBadges || []).map((entry) => {
        const b = entry?.badge || entry;
        return { ...entry, isFeatured: matchFeatured(b) };
      }),
      achievements: (state.achievements || []).map((ach) => ({
        ...ach,
        isFeatured: matchFeatured(ach),
      })),
      stats: {
        ...state.stats,
        featuredBadge: newFeatured,
      },
    }));
    import("./useAuthStore.js")
      .then(({ useAuthStore }) => {
        const auth = useAuthStore.getState();
        if (auth?.authUser) {
          useAuthStore.setState({
            authUser: { ...auth.authUser, featuredBadge: newFeatured },
          });
        }
      })
      .catch(() => {});
  },

  handleRealtimeUnlock: (payload) => {
    if (!payload?.badge) return;
    const unlockedAt = payload.unlockedAt || new Date().toISOString();
    set((state) => {
      const exists = state.myBadges.some(
        (b) =>
          b.badge?.slug === payload.badge.slug ||
          (payload.badge._id && String(b.badge?._id) === String(payload.badge._id)),
      );
      const updatedMyBadges = exists
        ? state.myBadges
        : [
            {
              _id: payload.userBadge?._id || `ub-${Date.now()}`,
              badge: payload.badge,
              badgeId: payload.badge._id,
              badgeSlug: payload.badge.slug,
              slug: payload.badge.slug,
              name: payload.badge.name,
              description: payload.badge.description,
              icon: payload.badge.icon,
              imageUrl: payload.badge.imageUrl || "",
              category: payload.badge.category,
              rarity: payload.badge.rarity,
              color: payload.badge.color,
              rewards: payload.badge.rewards,
              isFeatured: false,
              unlockedAt,
            },
            ...state.myBadges,
          ];

      const nextAchievements = state.achievements.map((ach) => {
        if (ach.slug === payload.badge.slug || (payload.badge._id && String(ach._id) === String(payload.badge._id))) {
          const target = ach.targetProgress ?? ach.criteria?.threshold ?? 1;
          return {
            ...ach,
            isUnlocked: true,
            unlockedAt,
            currentProgress: target,
            targetProgress: target,
            percentage: 100,
          };
        }
        return ach;
      });
      const achieved = nextAchievements.filter((a) => a.isUnlocked);
      const inProgress = nextAchievements.filter((a) => !a.isUnlocked && a.currentProgress > 0);
      const total = state.stats?.totalBadges || state.catalog.length || nextAchievements.length || 0;
      const unlockedCount = Math.max(updatedMyBadges.length, achieved.length);
      const completionPercentage = total > 0 ? Math.round((unlockedCount / total) * 100) : 0;

      return {
        myBadges: updatedMyBadges,
        achievements: nextAchievements,
        achieved,
        inProgress,
        stats: {
          ...state.stats,
          totalBadges: total,
          unlockedCount,
          inProgressCount: inProgress.length,
          completionPercentage,
          totalCompletionPercent: completionPercentage,
        },
        unlockedCelebration: {
          badge: payload.badge,
          rewardCoins: payload.rewardCoins || 0,
          points: payload.points || payload.badge?.points || 0,
        },
      };
    });
    void get().fetchMyBadges();
    void get().fetchMyAchievements();
  },

  handleRealtimeRevoke: (payload) => {
    if (!payload?.badgeSlug && !payload?.badgeId) return;
    set((state) => {
      const matchesTarget = (slug, id) =>
        (payload.badgeSlug && slug === payload.badgeSlug) ||
        (payload.badgeId && String(id) === String(payload.badgeId));

      const nextMyBadges = state.myBadges.filter((item) => {
        const slug = item.badge?.slug || item.badgeSlug || item.slug;
        const id = item.badge?._id || item.badgeId;
        return !matchesTarget(slug, id);
      });
      const currentFeatured = state.featuredBadge;
      const featuredCleared =
        currentFeatured && matchesTarget(currentFeatured.slug, currentFeatured._id);

      const nextAchievements = state.achievements.map((ach) => {
        if (matchesTarget(ach.slug, ach._id)) {
          return {
            ...ach,
            isUnlocked: false,
            isFeatured: false,
            unlockedAt: null,
          };
        }
        return ach;
      });
      const achieved = nextAchievements.filter((a) => a.isUnlocked);
      const inProgress = nextAchievements.filter((a) => !a.isUnlocked && a.currentProgress > 0);
      const total = state.stats?.totalBadges || state.catalog.length || nextAchievements.length || 0;
      const unlockedCount = nextMyBadges.length;
      const completionPercentage = total > 0 ? Math.round((unlockedCount / total) * 100) : 0;

      return {
        myBadges: nextMyBadges,
        featuredBadge: featuredCleared ? null : currentFeatured,
        achievements: nextAchievements,
        achieved,
        inProgress,
        stats: {
          ...state.stats,
          unlockedCount,
          inProgressCount: inProgress.length,
          completionPercentage,
          totalCompletionPercent: completionPercentage,
          featuredBadge: featuredCleared ? null : state.stats?.featuredBadge,
        },
      };
    });
    void get().fetchMyBadges();
    void get().fetchMyAchievements();
  },

  handleRealtimeCatalogUpdate: () => {
    get().fetchCatalog();
    get().fetchMyAchievements();
  },

  handleRealtimeProgress: (progressData) => {
    if (!progressData?.badgeSlug) return;
    const current = progressData.current ?? progressData.currentProgress ?? 0;
    const target = progressData.target ?? progressData.targetProgress ?? 1;
    const percent = progressData.percent ?? progressData.percentage ?? (target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0);
    const isCompleted = progressData.isCompleted ?? (current >= target);

    set((state) => {
      const nextAchievements = state.achievements.map((ach) => {
        if (ach.slug === progressData.badgeSlug) {
          return {
            ...ach,
            currentProgress: current,
            targetProgress: target,
            percentage: percent,
            isUnlocked: isCompleted,
            progress: {
              current,
              target,
              percent,
              isCompleted,
            },
          };
        }
        return ach;
      });
      const achieved = nextAchievements.filter((a) => a.isUnlocked);
      const inProgress = nextAchievements.filter((a) => !a.isUnlocked && a.currentProgress > 0);
      return {
        achievements: nextAchievements,
        achieved,
        inProgress,
        stats: {
          ...state.stats,
          unlockedCount: achieved.length || state.stats?.unlockedCount || 0,
          inProgressCount: inProgress.length,
        },
      };
    });
  },

  fetchAuditLogs: async (page = 1) => {
    try {
      const res = await axiosInstance.get("/badges/admin/audit-logs", { params: { page } });
      if (res.data?.success) {
        set({
          auditLogs: res.data.data.logs || [],
          auditLogsPagination: res.data.data.pagination || get().auditLogsPagination,
        });
      }
    } catch (err) {
      console.error("fetchAuditLogs error:", err);
    }
  },

  adminAwardBadge: async ({ userId, badgeSlug, reason }) => {
    try {
      const res = await axiosInstance.post("/badges/admin/award", { userId, badgeSlug, reason });
      if (res.data?.success) {
        toast.success("Badge awarded successfully!");
        get().fetchAuditLogs();
        get().fetchCatalog();
        return true;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to award badge");
      return false;
    }
  },

  adminRevokeBadge: async ({ userId, badgeSlug, reason }) => {
    try {
      const res = await axiosInstance.post("/badges/admin/revoke", { userId, badgeSlug, reason });
      if (res.data?.success) {
        toast.success("Badge revoked successfully.");
        get().fetchAuditLogs();
        get().fetchCatalog();
        return true;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to revoke badge");
      return false;
    }
  },

  adminCreateBadge: async (badgeData) => {
    try {
      const res = await axiosInstance.post("/badges/admin/create", badgeData);
      if (res.data?.success) {
        toast.success(`Badge "${badgeData.name}" created!`);
        get().fetchCatalog();
        get().fetchAuditLogs();
        return res.data.data;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create badge");
      return null;
    }
  },
}));
