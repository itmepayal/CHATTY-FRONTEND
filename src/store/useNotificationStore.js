import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";
import {
  playMessageSound,
  triggerVibration,
  showReminderNotification,
} from "../services/notificationService.js";
import { useNotificationSettingsStore } from "./useNotificationSettingsStore.js";

export const useNotificationStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,
  categoryCounts: {
    message: 0,
    group: 0,
    call: 0,
    contact: 0,
    story: 0,
    community: 0,
    security: 0,
    system: 0,
  },
  loading: false,
  loadingMore: false,
  error: null,
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
  hasMore: false,
  categoryFilter: "all",
  activeTab: "all", // "all" | "unread"
  searchQuery: "",
  isDropdownOpen: false,
  isCenterModalOpen: false,

  setDropdownOpen: (open) => set({ isDropdownOpen: open }),
  setCenterModalOpen: (open) => set({ isCenterModalOpen: open }),
  setCategoryFilter: (category) => {
    set({ categoryFilter: category, page: 1 });
    get().fetchNotifications({ category, page: 1 });
  },
  setActiveTab: (tab) => {
    set({ activeTab: tab, page: 1 });
    get().fetchNotifications({ unreadOnly: tab === "unread", page: 1 });
  },
  setSearchQuery: (query) => {
    set({ searchQuery: query });
  },

  fetchNotifications: async (overrides = {}) => {
    set({ loading: true, error: null });
    const { categoryFilter, activeTab, searchQuery, page, limit } = get();

    const category =
      overrides.category !== undefined ? overrides.category : categoryFilter;
    const unreadOnly =
      overrides.unreadOnly !== undefined
        ? overrides.unreadOnly
        : activeTab === "unread";
    const q = overrides.search !== undefined ? overrides.search : searchQuery;
    const p = overrides.page || page || 1;

    try {
      const params = {
        page: p,
        limit,
      };
      if (category && category !== "all") params.category = category;
      if (unreadOnly) params.unreadOnly = true;
      if (q && q.trim()) params.search = q.trim();

      const res = await axiosInstance.get("/notifications", { params });
      const data = res?.data?.data || res?.data || {};

      const items = data.items || [];
      const curPage = data.page || p;
      const totPages = data.totalPages || 1;
      const append = Boolean(overrides.append) && curPage > 1;
      set((state) => {
        const merged = append
          ? [
              ...state.notifications,
              ...items.filter(
                (i) =>
                  !state.notifications.some(
                    (e) => String(e.id || e._id) === String(i.id || i._id),
                  ),
              ),
            ]
          : items;
        return {
          notifications: merged,
          total: data.total ?? merged.length,
          page: curPage,
          totalPages: totPages,
          hasMore: curPage < totPages,
          unreadCount: data.unreadCount ?? state.unreadCount,
          categoryCounts: {
            ...state.categoryCounts,
            ...(data.categoryCounts || {}),
          },
          loading: false,
          loadingMore: false,
        };
      });
    } catch (err) {
      console.warn("[notificationStore] fetch error:", err?.message);
      set({
        loading: false,
        loadingMore: false,
        error: err?.message || "Failed to fetch notifications",
      });
    }
  },

  loadMoreNotifications: async () => {
    const { loading, loadingMore, page, totalPages } = get();
    if (loading || loadingMore || page >= totalPages) return;
    set({ loadingMore: true });
    await get().fetchNotifications({ page: page + 1, append: true });
  },

  markNotificationOpened: async (notificationId) => {
    if (!notificationId) return;
    get().markAsRead(notificationId);
    try {
      await axiosInstance.post(`/notifications/${notificationId}/opened`);
    } catch {
      void 0;
    }
  },

  bulkMarkAsRead: async (ids = []) => {
    const clean = Array.isArray(ids) ? ids.filter(Boolean) : [];
    if (clean.length === 0) return;
    set((state) => ({
      notifications: state.notifications.map((n) =>
        clean.includes(String(n.id || n._id)) ? { ...n, isRead: true } : n,
      ),
    }));
    try {
      const res = await axiosInstance.patch("/notifications/mark-read-batch", { ids: clean });
      const d = res?.data?.data;
      if (d) {
        set((state) => ({
          unreadCount: typeof d.unreadCount === "number" ? d.unreadCount : state.unreadCount,
          categoryCounts: d.categoryCounts
            ? { ...state.categoryCounts, ...d.categoryCounts }
            : state.categoryCounts,
        }));
      }
      toast.success("Selected notifications marked as read");
    } catch {
      toast.error("Failed to update selected notifications");
    }
  },

  bulkDeleteNotifications: async (ids = []) => {
    const clean = Array.isArray(ids) ? ids.filter(Boolean) : [];
    if (clean.length === 0) return;
    set((state) => ({
      notifications: state.notifications.filter(
        (n) => !clean.includes(String(n.id || n._id)),
      ),
    }));
    try {
      const res = await axiosInstance.delete("/notifications/bulk-delete", {
        data: { ids: clean },
      });
      const d = res?.data?.data;
      if (d) {
        set((state) => ({
          unreadCount: typeof d.unreadCount === "number" ? d.unreadCount : state.unreadCount,
          categoryCounts: d.categoryCounts
            ? { ...state.categoryCounts, ...d.categoryCounts }
            : state.categoryCounts,
        }));
      }
      toast.success("Selected notifications deleted");
    } catch {
      toast.error("Failed to delete selected notifications");
    }
  },

  fetchUnreadCount: async () => {
    try {
      const res = await axiosInstance.get("/notifications/unread-count");
      const data = res?.data?.data || res?.data || {};
      set({
        unreadCount: data.count || 0,
        categoryCounts: {
          ...get().categoryCounts,
          ...(data.categoryCounts || {}),
        },
      });
    } catch (err) {
      console.warn("[notificationStore] fetchUnreadCount error:", err?.message);
    }
  },

  markAsRead: async (notificationId) => {
    if (!notificationId) return;

    // Optimistic local update
    set((state) => {
      const target = state.notifications.find(
        (n) => n.id === notificationId || n._id === notificationId,
      );
      if (!target || target.isRead) return state;

      const cat = target.category || "system";
      return {
        notifications: state.notifications.map((n) =>
          n.id === notificationId || n._id === notificationId
            ? { ...n, isRead: true }
            : n,
        ),
        unreadCount: Math.max(0, state.unreadCount - 1),
        categoryCounts: {
          ...state.categoryCounts,
          [cat]: Math.max(0, (state.categoryCounts[cat] || 1) - 1),
        },
      };
    });

    try {
      await axiosInstance.patch(`/notifications/${notificationId}/read`);
    } catch (err) {
      console.warn("[notificationStore] markAsRead error:", err?.message);
    }
  },

  markAsUnread: async (notificationId) => {
    if (!notificationId) return;

    // Optimistic local update
    set((state) => {
      const target = state.notifications.find(
        (n) => n.id === notificationId || n._id === notificationId,
      );
      if (!target || !target.isRead) return state;

      const cat = target.category || "system";
      return {
        notifications: state.notifications.map((n) =>
          n.id === notificationId || n._id === notificationId
            ? { ...n, isRead: false }
            : n,
        ),
        unreadCount: state.unreadCount + 1,
        categoryCounts: {
          ...state.categoryCounts,
          [cat]: (state.categoryCounts[cat] || 0) + 1,
        },
      };
    });

    try {
      await axiosInstance.patch(`/notifications/${notificationId}/unread`);
    } catch (err) {
      console.warn("[notificationStore] markAsUnread error:", err?.message);
    }
  },

  markAllAsRead: async (category = null) => {
    // Optimistic local update
    set((state) => {
      const isFiltered = category && category !== "all";
      const clearedCount = isFiltered
        ? state.categoryCounts[category] || 0
        : state.unreadCount;

      return {
        notifications: state.notifications.map((n) =>
          !isFiltered || n.category === category ? { ...n, isRead: true } : n,
        ),
        unreadCount: Math.max(0, state.unreadCount - clearedCount),
        categoryCounts: isFiltered
          ? { ...state.categoryCounts, [category]: 0 }
          : Object.keys(state.categoryCounts).reduce((acc, k) => {
              acc[k] = 0;
              return acc;
            }, {}),
      };
    });

    try {
      const params = category && category !== "all" ? { category } : {};
      await axiosInstance.patch("/notifications/read-all", {}, { params });
      toast.success("Marked notifications as read");
    } catch (err) {
      console.warn("[notificationStore] markAllAsRead error:", err?.message);
      toast.error("Failed to mark all as read");
    }
  },

  clearReadNotifications: async (category = null) => {
    // Optimistic clear read notifications
    set((state) => ({
      notifications: state.notifications.filter((n) => {
        if (!n.isRead) return true;
        if (category && category !== "all" && n.category !== category)
          return true;
        return false;
      }),
    }));

    try {
      const params = category && category !== "all" ? { category } : {};
      await axiosInstance.delete("/notifications/clear-read", { params });
      toast.success("Read notifications cleared");
    } catch (err) {
      console.warn(
        "[notificationStore] clearReadNotifications error:",
        err?.message,
      );
      toast.error("Failed to clear read notifications");
    }
  },

  deleteNotification: async (notificationId) => {
    if (!notificationId) return;

    const current = get().notifications.find(
      (n) => n.id === notificationId || n._id === notificationId,
    );
    const wasUnread = current && !current.isRead;
    const cat = current?.category || "system";

    // Optimistic removal
    set((state) => ({
      notifications: state.notifications.filter(
        (n) => n.id !== notificationId && n._id !== notificationId,
      ),
      unreadCount: wasUnread
        ? Math.max(0, state.unreadCount - 1)
        : state.unreadCount,
      categoryCounts: wasUnread
        ? {
            ...state.categoryCounts,
            [cat]: Math.max(0, (state.categoryCounts[cat] || 1) - 1),
          }
        : state.categoryCounts,
    }));

    try {
      await axiosInstance.delete(`/notifications/${notificationId}`);
    } catch (err) {
      console.warn(
        "[notificationStore] deleteNotification error:",
        err?.message,
      );
      toast.error("Failed to delete notification");
    }
  },

  clearAllNotifications: async (category = null) => {
    // Optimistic clear
    set((state) => ({
      notifications:
        category && category !== "all"
          ? state.notifications.filter((n) => n.category !== category)
          : [],
      unreadCount:
        category && category !== "all"
          ? Math.max(
              0,
              state.unreadCount - (state.categoryCounts[category] || 0),
            )
          : 0,
      categoryCounts:
        category && category !== "all"
          ? { ...state.categoryCounts, [category]: 0 }
          : Object.keys(state.categoryCounts).reduce((acc, k) => {
              acc[k] = 0;
              return acc;
            }, {}),
    }));

    try {
      const params = category && category !== "all" ? { category } : {};
      await axiosInstance.delete("/notifications/clear-all", { params });
      toast.success("Notifications cleared");
    } catch (err) {
      console.warn(
        "[notificationStore] clearAllNotifications error:",
        err?.message,
      );
      toast.error("Failed to clear notifications");
    }
  },

  // Socket event binding
  bindSocketEvents: (socket) => {
    if (!socket) return;

    const handleNewNotification = (notification) => {
      if (notification?.type === "reminder_fired") {
        void showReminderNotification({ id: String(notification.id || notification._id || ""), title: notification.title, body: notification.body, data: notification.data || {} });
      }
      const settingsStore = useNotificationSettingsStore.getState();
      const settings = settingsStore?.settings || {};
      const preferences = settingsStore?.preferences || {};

      const isSecurity = notification?.category === "security";
      const isMasterDisabled =
        settings.masterEnabled === false || preferences.masterEnabled === false;

      // In-app notifications list update (deduplicate by id/_id)
      if (settings.inAppNotifications !== false || isSecurity) {
        const incomingId = String(notification?.id || notification?._id || "");
        set((state) => {
          const exists =
            incomingId &&
            state.notifications.some(
              (n) => String(n?.id || n?._id || "") === incomingId,
            );
          if (exists) return state;
          return {
            notifications: [notification, ...state.notifications],
            unreadCount: state.unreadCount + 1,
            categoryCounts: {
              ...state.categoryCounts,
              [notification.category]:
                (state.categoryCounts[notification.category] || 0) + 1,
            },
          };
        });
      }

      // Check sound and vibration if not silent
      if (!notification.silent) {
        const canAlert = !isMasterDisabled || isSecurity;

        if (canAlert && settings.soundEnabled) {
          playMessageSound({
            volume: settings.soundVolume,
            soundEnabled: true,
            masterEnabled: true,
            force: isSecurity,
          });
        }

        if (canAlert && settings.vibrationEnabled) {
          triggerVibration();
        }
      }
    };

    const handleCountUpdated = ({ count, categoryCounts }) => {
      set((state) => ({
        unreadCount: typeof count === "number" ? count : state.unreadCount,
        categoryCounts: categoryCounts
          ? { ...state.categoryCounts, ...categoryCounts }
          : state.categoryCounts,
      }));
    };

    const handleNotificationRead = ({ id }) => {
      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === id || n._id === id ? { ...n, isRead: true } : n,
        ),
      }));
    };

    const handleNotificationUnread = ({ id }) => {
      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === id || n._id === id ? { ...n, isRead: false } : n,
        ),
      }));
    };

    const handleNotificationDeleted = ({ id }) => {
      set((state) => ({
        notifications: state.notifications.filter(
          (n) => n.id !== id && n._id !== id,
        ),
      }));
    };

    const handleNotificationCleared = ({ category }) => {
      set((state) => ({
        notifications:
          category && category !== "all"
            ? state.notifications.filter((n) => n.category !== category)
            : [],
      }));
    };

    socket.off("notification:new", handleNewNotification);
    socket.off("notification:count:updated", handleCountUpdated);
    socket.off("notification:read", handleNotificationRead);
    socket.off("notification:unread", handleNotificationUnread);
    socket.off("notification:deleted", handleNotificationDeleted);
    socket.off("notification:cleared", handleNotificationCleared);

    socket.on("notification:new", handleNewNotification);
    socket.on("notification:count:updated", handleCountUpdated);
    socket.on("notification:read", handleNotificationRead);
    socket.on("notification:unread", handleNotificationUnread);
    socket.on("notification:deleted", handleNotificationDeleted);
    socket.on("notification:cleared", handleNotificationCleared);
  },
}));
