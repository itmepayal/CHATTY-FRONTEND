import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";
import { io } from "socket.io-client";
import { usePrivacyStore } from "./usePrivacyStore.js";
import { useAppLockStore } from "./useAppLockStore.js";
import { useChatLockStore } from "./useChatLockStore.js";
import { useChatPrefsStore } from "./useChatPrefsStore.js";
import { useAppearanceStore } from "./useAppearanceStore.js";
import { useNotificationSettings } from "./useNotificationSettingsStore.js";
import { initE2EE, clearE2EECache } from "../lib/e2ee.js";
import { e2eeManager } from "../lib/e2ee/e2eeManager.js";
import { clearDeviceCache, getDeviceId } from "../lib/e2ee/e2eeDevice.js";
import { SOCKET_URL } from "../config/env.config.js";
import { resolvePostLoginDestination } from "../admin/utils/postLoginRedirect.ts";

const extractUser = (res) => res?.data?.data?.user ?? res?.data?.data;

const seedPrefs = (user) => {
  usePrivacyStore.getState().initFromUser(user);
  useChatPrefsStore.getState().initFromUser(user);
  useAppearanceStore.getState().initFromUser(user);
  useNotificationSettings.getState().initFromUser(user);
};

const MAX_SERVER_DISCONNECT_RETRIES = 3;
let serverDisconnectRetries = 0;

export const useAuthStore = create((set, get) => ({
  authUser: null,
  isSigninUp: false,
  isLoggingIn: false,
  isCheckingAuth: true,
  isUpdateProfile: false,
  isUpdatingAvatar: false,
  isChangingPassword: false,
  isFetchingUser: false,
  isDeletingAccount: false,
  deviceLinkDeniedNotice: null,
  onlineUsers: [],
  hiddenUsers: [],
  presenceMap: {},
  blockedUsersList: [],
  isFetchingBlocked: false,
  blockedFetchError: null,
  socket: null,

  twoFactorChallenge: null,
  mfaEnrollmentChallenge: null,
  isVerifyingTwoFactor: false,

  clearDeviceLinkDeniedNotice: () => set({ deviceLinkDeniedNotice: null }),

  checkAuth: async () => {
    try {
      const res = await axiosInstance.get("/auth/check", {
        withCredentials: true,
      });
      const user = extractUser(res);
      set({ authUser: user });
      seedPrefs(user);
      get().connectSocket();
      get().fetchBlockedUsers();
      const uid = user?._id ?? user?.id;
      if (uid) {
        console.log("[E2EE] checkAuth: initializing encryption for user", uid);
        initE2EE(uid)
          .then((s) => console.log("[E2EE] checkAuth: status ->", s))
          .catch((e) =>
            console.error("[E2EE] checkAuth: init error:", e?.message),
          );
      }
    } catch (error) {
      if (error?.response?.status !== 401) {
        console.error("[Auth] checkAuth error:", error);
      }
      set({ authUser: null });
      useAppLockStore.getState().reset?.();
      useChatLockStore.getState().reset?.();
      usePrivacyStore.getState().resetPrivacy?.();
    } finally {
      set({ isCheckingAuth: false });
    }
  },

  fetchCurrentUser: async ({ silent = false } = {}) => {
    if (!silent) set({ isFetchingUser: true });
    try {
      const res = await axiosInstance.get("/users/me", {
        withCredentials: true,
      });
      const user = extractUser(res);
      if (user) {
        set((state) => ({
          authUser: state.authUser
            ? {
                ...state.authUser,
                ...user,
                bio: user.bio ?? "",
                customStatus: user.customStatus ?? "",
              }
            : {
                ...user,
                bio: user.bio ?? "",
                customStatus: user.customStatus ?? "",
              },
        }));
      }
    } catch (error) {
      if (!silent) {
        console.error("Fetch current user error:", error);
        toast.error(error?.response?.data?.message || "Failed to load profile.");
      }
    } finally {
      if (!silent) set({ isFetchingUser: false });
    }
  },

  register: async (data) => {
    set({ isSigninUp: true });
    try {
      const res = await axiosInstance.post("/auth/register", data, {
        withCredentials: true,
      });
      const user = extractUser(res);
      set({ authUser: user });
      seedPrefs(user);
      toast.success("Account created successfully. Welcome aboard!");
      get().connectSocket();
      const uid = user?._id ?? user?.id;
      if (uid) {
        console.log("[E2EE] register: initializing encryption for user", uid);
        initE2EE(uid)
          .then((s) => console.log("[E2EE] register: status ->", s))
          .catch((e) =>
            console.error("[E2EE] register: init error:", e?.message),
          );
      }
    } catch (error) {
      console.error(error);
      const message =
        error?.response?.data?.message ||
        "Registration failed. Please try again.";
      toast.error(message);
    } finally {
      set({ isSigninUp: false });
    }
  },

  login: async (data) => {
    set({ isLoggingIn: true });
    try {
      const res = await axiosInstance.post("/auth/login", data, {
        withCredentials: true,
      });

      const resData = res?.data?.data;
      if (resData?.mfaEnrollmentRequired) {
        set({
          mfaEnrollmentChallenge: {
            enrollmentToken: resData.enrollmentToken,
            qrCodeDataUrl: resData.qrCodeDataUrl,
            secret: resData.secret,
            email: data.email,
          },
          twoFactorChallenge: null,
        });
        return { mfaEnrollmentRequired: true };
      }

      if (resData?.twoFactorRequired) {
        set({
          twoFactorChallenge: {
            challengeToken: resData.challengeToken,
            email: data.email,
          },
          mfaEnrollmentChallenge: null,
        });
        return { twoFactorRequired: true };
      }

      const user = extractUser(res) || res?.data?.data?.user;
      if (!user) throw new Error("Invalid response from server.");
      set({
        authUser: user,
        twoFactorChallenge: null,
        mfaEnrollmentChallenge: null,
        deviceLinkDeniedNotice: null,
      });
      seedPrefs(user);
      toast.success("Account login successful. Welcome aboard!");
      get().connectSocket();
      const uid = user?._id ?? user?.id;
      if (uid) {
        initE2EE(uid).catch((e) =>
          console.error("[E2EE] login: init error:", e?.message),
        );
      }
      return { destination: resolvePostLoginDestination(resData?.account || user) };
    } catch (error) {
      console.error("Login error:", error);
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Login failed. Please try again.";
      toast.error(message);
      throw error;
    } finally {
      set({ isLoggingIn: false });
    }
  },

  verifyTwoFactor: async ({ code, useRecoveryCode = false }) => {
    const { twoFactorChallenge } = get();
    if (!twoFactorChallenge?.challengeToken) {
      toast.error("No active 2FA challenge. Please log in again.");
      return null;
    }
    set({ isVerifyingTwoFactor: true });
    try {
      const res = await axiosInstance.post(
        "/auth/2fa/verify-login",
        {
          challengeToken: twoFactorChallenge.challengeToken,
          code,
          useRecoveryCode,
        },
        { withCredentials: true },
      );
      const resData = res?.data?.data;
      const user = extractUser(res) || resData?.user;
      if (!user) throw new Error("Invalid server response.");
      set({
        authUser: user,
        twoFactorChallenge: null,
        deviceLinkDeniedNotice: null,
      });
      seedPrefs(user);
      toast.success("Signed in successfully.");
      get().connectSocket();
      const uid = user?._id ?? user?.id;
      if (uid) {
        initE2EE(uid).catch((e) =>
          console.error("[E2EE] 2FA login: init error:", e?.message),
        );
      }
      return { destination: resolvePostLoginDestination(resData?.account || user) };
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        "Verification failed. Please try again.";
      toast.error(message);
      throw error;
    } finally {
      set({ isVerifyingTwoFactor: false });
    }
  },

  completeAdminMfaEnrollment: async ({ code }) => {
    const { mfaEnrollmentChallenge } = get();
    if (!mfaEnrollmentChallenge?.enrollmentToken) {
      toast.error("No active MFA enrollment session. Please log in again.");
      return null;
    }
    set({ isVerifyingTwoFactor: true });
    try {
      const res = await axiosInstance.post(
        "/auth/2fa/enroll-admin-mfa",
        {
          enrollmentToken: mfaEnrollmentChallenge.enrollmentToken,
          code,
        },
        { withCredentials: true },
      );
      const resData = res?.data?.data;
      const user = extractUser(res) || resData?.user;
      if (!user) throw new Error("Invalid server response.");
      set({ authUser: user, mfaEnrollmentChallenge: null });
      seedPrefs(user);
      toast.success("Mandatory admin 2FA enrolled and signed in.");
      const uid = user?.id || user?._id;
      if (uid) {
        initE2EE(uid).catch((e) =>
          console.error("E2EE init on MFA enroll failed:", e),
        );
      }
      get().connectSocket();
      return { destination: resolvePostLoginDestination(resData?.account || user) };
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        "MFA enrollment verification failed.";
      toast.error(message);
      throw error;
    } finally {
      set({ isVerifyingTwoFactor: false });
    }
  },

  clearTwoFactorChallenge: () =>
    set({ twoFactorChallenge: null, mfaEnrollmentChallenge: null }),

  logout: async () => {
    try {
      await import("../services/pushSubscriptionManager.js")
        .then(({ unregisterWebPushSubscription }) => unregisterWebPushSubscription())
        .catch(() => {});
      await axiosInstance.post("/auth/logout", {}, { withCredentials: true });
    } catch (error) {
      console.error("Logout network error:", error);
    } finally {
      get().disconnectSocket();
      clearE2EECache();
      import("../lib/e2ee/mlsCoordinator.js")
        .then(({ webMlsCoordinator }) => webMlsCoordinator.clearSession())
        .catch(() => {});
      useChatPrefsStore.getState().reset?.();
      useAppearanceStore.getState().reset?.();
      useNotificationSettings.getState().resetSettings?.();
      useAppLockStore.getState().reset?.();
      useChatLockStore.getState().reset?.();
      usePrivacyStore.getState().resetPrivacy?.();
      import("./useChatStore.js")
        .then(({ useChatStore }) => useChatStore.getState().resetOnLogout?.())
        .catch(() => {});
      import("./useGroupStore.js")
        .then(({ useGroupStore }) => useGroupStore.getState().resetOnLogout?.())
        .catch(() => {});
      console.log("[E2EE] logout: encryption cache cleared");
      set({ authUser: null, presenceMap: {} });
      toast.success("You have been logged out successfully.");
    }
  },

  setPresence: (userId, presence) => {
    if (!userId) return;
    const uid = String(userId);
    set((state) => {
      const prev = state.presenceMap?.[uid] || {};
      return {
        presenceMap: {
          ...state.presenceMap,
          [uid]: {
            ...prev,
            ...presence,
            lastSeen:
              presence?.lastSeen !== undefined
                ? presence.lastSeen
                : prev.lastSeen,
          },
        },
      };
    });
  },

  updateProfile: async (data) => {
    set({ isUpdateProfile: true });
    try {
      const res = await axiosInstance.patch("/users/profile", data, {
        withCredentials: true,
      });
      const updated = extractUser(res);
      if (updated) {
        set((state) => ({
          authUser: state.authUser
            ? {
                ...state.authUser,
                ...updated,
                bio:
                  updated.bio !== undefined
                    ? updated.bio
                    : typeof data?.bio === "string"
                      ? data.bio
                      : state.authUser.bio,
                customStatus:
                  updated.customStatus !== undefined
                    ? updated.customStatus
                    : typeof data?.customStatus === "string"
                      ? data.customStatus
                      : state.authUser.customStatus,
              }
            : updated,
        }));
      }
      toast.success("Profile updated successfully.");
    } catch (error) {
      console.error("Update profile error:", error);
      const message =
        error?.response?.data?.message || "Failed to update profile.";
      toast.error(message);
      throw error;
    } finally {
      set({ isUpdateProfile: false });
    }
  },

  changePassword: async ({ currentPassword, newPassword, confirmPassword }) => {
    set({ isChangingPassword: true });
    try {
      await axiosInstance.patch(
        "/auth/change-password",
        { currentPassword, newPassword, confirmPassword },
        { withCredentials: true },
      );
      toast.success("Password changed successfully.");
    } catch (error) {
      const message =
        error?.response?.data?.message || "Failed to change password.";
      toast.error(message);
      throw error;
    } finally {
      set({ isChangingPassword: false });
    }
  },

  updateAvatar: async (formData) => {
    set({ isUpdatingAvatar: true });
    try {
      const res = await axiosInstance.patch("/users/profile/avatar", formData, {
        withCredentials: true,
      });
      const updated = extractUser(res);
      if (updated) {
        set((state) => ({
          authUser: state.authUser
            ? { ...state.authUser, ...updated }
            : updated,
        }));
      }
      toast.success("Avatar updated successfully.");
    } catch (error) {
      console.error("Update avatar error:", error);
      const message =
        error?.response?.data?.message || "Failed to update avatar.";
      toast.error(message);
      throw error;
    } finally {
      set({ isUpdatingAvatar: false });
    }
  },

  deleteAvatar: async () => {
    set({ isUpdatingAvatar: true });
    try {
      const res = await axiosInstance.delete("/users/profile/avatar", {
        withCredentials: true,
      });
      const user = extractUser(res);
      set((state) => ({
        authUser: user ? user : { ...state.authUser, avatar: "" },
      }));
      toast.success("Avatar removed successfully.");
    } catch (error) {
      console.error("Delete avatar error:", error);
      toast.error(error?.response?.data?.message || "Failed to delete avatar.");
    } finally {
      set({ isUpdatingAvatar: false });
    }
  },

  fetchBlockedUsers: async () => {
    set({ isFetchingBlocked: true, blockedFetchError: null });
    try {
      const res = await axiosInstance.get("/users/blocked", {
        withCredentials: true,
      });
      const list = res?.data?.data || [];
      set({ blockedUsersList: list, blockedFetchError: null });
      return list;
    } catch (error) {
      console.error("Fetch blocked users error:", error);
      const msg =
        error?.response?.data?.message || "Failed to load blocked contacts.";
      set({ blockedFetchError: msg });
      return [];
    } finally {
      set({ isFetchingBlocked: false });
    }
  },

  blockUser: async (id) => {
    const strId = String(id);
    try {
      const res = await axiosInstance.post(
        `/users/${strId}/block`,
        {},
        { withCredentials: true },
      );
      const user = extractUser(res);
      set((state) => {
        const nextPresence = { ...(state.presenceMap || {}) };
        delete nextPresence[strId];
        return {
          authUser:
            user ||
            (state.authUser
              ? {
                  ...state.authUser,
                  blockedUsers: [
                    ...new Set([
                      ...(state.authUser.blockedUsers || []),
                      strId,
                    ]),
                  ],
                  favorites: (state.authUser.favorites || []).filter(
                    (f) => String(f) !== strId,
                  ),
                }
              : null),
          onlineUsers: state.onlineUsers.filter((u) => String(u) !== strId),
          presenceMap: nextPresence,
        };
      });
      toast.success("User blocked.");
      await get().fetchBlockedUsers();
      import("./useContactStore.js")
        .then(({ useContactStore }) => {
          useContactStore.getState().applyLocalBlockCleanup?.(strId);
        })
        .catch(() => {});
      import("./useStoryStore.js")
        .then(({ useStoryStore }) => {
          useStoryStore.getState().removeUserFromFeed?.(strId);
        })
        .catch(() => {});
      import("./useBadgeStore.js")
        .then(({ useBadgeStore }) => {
          useBadgeStore.getState().clearUserBadges?.(strId);
        })
        .catch(() => {});
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("chatty:relationship-invalidated", {
            detail: { userId: strId, isBlockedByMe: true },
          }),
        );
      }
      return true;
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to block user.");
      return false;
    }
  },

  unblockUser: async (id) => {
    const strId = String(id);
    try {
      const res = await axiosInstance.delete(`/users/${strId}/block`, {
        withCredentials: true,
      });
      const user = extractUser(res);
      set((state) => ({
        authUser:
          user ||
          (state.authUser
            ? {
                ...state.authUser,
                blockedUsers: (state.authUser.blockedUsers || []).filter(
                  (b) => String(b) !== strId,
                ),
              }
            : null),
        blockedUsersList: state.blockedUsersList.filter(
          (u) => String(u._id || u.id) !== strId,
        ),
      }));
      toast.success("User unblocked.");
      await get().fetchBlockedUsers();
      import("./useContactStore.js")
        .then(({ useContactStore }) => {
          useContactStore.getState().applyLocalUnblockCleanup?.(strId);
        })
        .catch(() => {});
      import("./useChatStore.js")
        .then(({ useChatStore }) => {
          useChatStore.getState().getUsers?.({ silent: true });
        })
        .catch(() => {});
      import("./useStoryStore.js")
        .then(({ useStoryStore }) => {
          useStoryStore.getState().fetchFeed?.();
        })
        .catch(() => {});
      return true;
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to unblock user.");
      return false;
    }
  },

  toggleFavorite: async (id, isFavorite) => {
    try {
      const res = isFavorite
        ? await axiosInstance.delete(`/users/${id}/favorite`, {
            withCredentials: true,
          })
        : await axiosInstance.post(
            `/users/${id}/favorite`,
            {},
            { withCredentials: true },
          );
      const updated = extractUser(res);
      if (updated) {
        set((state) => ({
          authUser: state.authUser
            ? { ...state.authUser, ...updated }
            : updated,
        }));
      }
      return true;
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Failed to update favorites.",
      );
      return false;
    }
  },

  deleteAccount: async ({ password, code, useRecoveryCode }) => {
    if (get().isDeletingAccount) return;
    set({ isDeletingAccount: true });
    try {
      await axiosInstance.delete("/auth/account", {
        data: {
          confirmation: "DELETE",
          password,
          ...(code !== undefined
            ? { code, useRecoveryCode: !!useRecoveryCode }
            : {}),
        },
        withCredentials: true,
      });
      const uid = get().authUser?._id ?? get().authUser?.id;
      get().disconnectSocket();
      set({ authUser: null, isDeletingAccount: false });
      useAppearanceStore.getState().reset();
      useAppLockStore.getState().reset?.();
      useChatLockStore.getState().reset?.();
      usePrivacyStore.getState().resetPrivacy?.();
      if (uid) {
        import("../lib/appLockStorage.js").then(({ clearUserLockConfig }) => {
          clearUserLockConfig(uid);
        });
      }
      toast.success("Your account has been permanently deleted.");
    } catch (error) {
      set({ isDeletingAccount: false });
      const message =
        error?.response?.data?.message ||
        "Failed to delete account. Please try again.";
      toast.error(message);
      throw error;
    }
  },

  connectSocket: () => {
    const { authUser, socket: existing } = get();
    if (!authUser) return;
    if (existing && (existing.connected || existing.active)) return;

    existing?.removeAllListeners();
    existing?.disconnect();

    set({ isSocketConnecting: true, isSocketConnected: false });

    const socket = io(SOCKET_URL, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      auth: (cb) => {
        cb({
          token: get().authUser?.token?.accessToken,
          deviceId: getDeviceId(),
        });
      },
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    socket.on("chat-preferences:updated", (payload) => {
      const authUid = get().authUser?._id ?? get().authUser?.id;
      if (!authUid || String(payload?.userId ?? "") !== String(authUid)) return;
      useChatPrefsStore.getState().applyRemoteUpdate(payload);
    });

    socket.on("connect", () => {
      console.log("socket connected:", socket.id);
      set({ isSocketConnected: true, isSocketConnecting: false });
      serverDisconnectRetries = 0;
      const devId = getDeviceId();
      if (devId) {
        socket.emit("device:identify", { deviceId: devId });
      }
      void useChatPrefsStore.getState().fetchChatPrefs();
      void useAppearanceStore.getState().fetchAppearance();
      window.dispatchEvent(new CustomEvent("chatty:socket-connected"));
      void e2eeManager.refreshPendingApprovalRequests();
      import("./useChatStore.js")
        .then(({ useChatStore }) => {
          useChatStore.getState().subscribeToMessage();
          useChatStore.getState().syncActiveChat?.();
        })
        .catch(() => {});
      import("./useGroupStore.js")
        .then(({ useGroupStore }) =>
          useGroupStore.getState().subscribeToGroups(),
        )
        .catch(() => {});
    });

    socket.io?.on("reconnect_attempt", () => {
      set({ isSocketConnecting: true });
    });

    socket.io?.on("reconnect", () => {
      set({ isSocketConnected: true, isSocketConnecting: false });
    });

    socket.on("connect_error", async (err) => {
      console.log("socket error:", err.message, err.description, err.context);
      set({ isSocketConnected: false });

      if (err.message?.includes("MAINTENANCE_MODE")) {
        socket.disconnect();
        import("./usePlatformConfigStore.js")
          .then(({ usePlatformConfigStore }) =>
            usePlatformConfigStore.getState().fetchPublicConfig({ force: true }),
          )
          .catch(() => {});
        window.dispatchEvent(new CustomEvent("chatty:maintenance-mode"));
        return;
      }

      const isSessionRevoked =
        err.message?.includes("Session revoked") ||
        err.message?.includes("Invalid session") ||
        err.message?.includes("session owner mismatch") ||
        err.message?.includes("token version invalidated") ||
        err.message?.includes("User not found");

      const isUnauthorized =
        err.message?.includes("Unauthorized") ||
        err.message?.includes("Forbidden");

      if (isSessionRevoked || isUnauthorized) {
        // Prevent infinite reconnection attempts with a revoked session
        socket.disconnect();

        // Attempt silent session refresh once
        try {
          const refreshRes = await axiosInstance.post(
            "/auth/refresh",
            {},
            { withCredentials: true },
          );
          if (refreshRes?.status === 200) {
            console.log(
              "[socket] Session refreshed successfully, reconnecting socket...",
            );
            const newTokens = refreshRes.data?.data?.token;
            if (newTokens) {
              set((state) => ({
                authUser: state.authUser
                  ? { ...state.authUser, token: newTokens }
                  : null,
              }));
            }
            get().connectSocket();
            return;
          }
        } catch (refreshErr) {
          console.warn(
            "[socket] Session refresh failed after connect_error:",
            refreshErr?.message,
          );
        }

        // Refresh failed: session was permanently revoked or expired
        get().disconnectSocket();
        set({ authUser: null });
        try {
          useAppLockStore.getState().reset?.();
          useChatLockStore.getState().reset?.();
          usePrivacyStore.getState().resetPrivacy?.();
          useAppearanceStore.getState().reset?.();
          clearE2EECache();
          import("./useChatStore.js").then(({ useChatStore }) => {
            useChatStore.setState({
              messages: [],
              selectedUser: null,
              users: [],
            });
          });
          import("./useGroupStore.js").then(({ useGroupStore }) => {
            useGroupStore.setState({
              groupMessages: [],
              selectedGroup: null,
              groups: [],
            });
          });
        } catch {
          void 0;
        }
        toast.error(
          "Your session has expired or was revoked. Please sign in again.",
        );
      }
    });

    socket.on("getOnlineUsers", (payload) => {
      if (Array.isArray(payload)) {
        set({ onlineUsers: payload.map(String), hiddenUsers: [] });
      } else {
        set({
          onlineUsers: (payload?.online || []).map(String),
          hiddenUsers: (payload?.hidden || []).map(String),
        });
      }
    });

    const handlePresence = ({ userId, isOnline, lastSeen }) => {
      if (!userId) return;
      const uid = String(userId);
      set((state) => {
        const setIds = new Set(state.onlineUsers.map(String));
        if (isOnline) {
          setIds.add(uid);
        } else {
          setIds.delete(uid);
        }
        const prevPresence = state.presenceMap?.[uid] || {};
        const updatedLastSeen = isOnline
          ? prevPresence.lastSeen
          : lastSeen !== undefined
            ? lastSeen
            : prevPresence.lastSeen;
        return {
          onlineUsers: Array.from(setIds),
          presenceMap: {
            ...state.presenceMap,
            [uid]: {
              isOnline: Boolean(isOnline),
              lastSeen: updatedLastSeen,
            },
          },
        };
      });
      window.dispatchEvent(
        new CustomEvent("chatty:presence-updated", {
          detail: { userId: uid, isOnline, lastSeen },
        }),
      );
    };

    socket.on("presence:updated", handlePresence);
    socket.on("user-online", (payload) =>
      handlePresence({ userId: payload?.userId ?? payload, isOnline: true }),
    );
    socket.on("user-offline", (payload) =>
      handlePresence({
        userId: payload?.userId ?? payload,
        isOnline: false,
        lastSeen: payload?.lastSeen,
      }),
    );
    socket.on("user:online", (payload) =>
      handlePresence({ userId: payload?.userId ?? payload, isOnline: true }),
    );
    socket.on("user:offline", (payload) =>
      handlePresence({
        userId: payload?.userId ?? payload,
        isOnline: false,
        lastSeen: payload?.lastSeen,
      }),
    );
    socket.on("last-seen-update", (payload) =>
      handlePresence({
        userId: payload?.userId ?? payload,
        isOnline: false,
        lastSeen: payload?.lastSeen,
      }),
    );

    const handlePrivacyUpdate = (settings) => {
      usePrivacyStore.getState().applyRemotePrivacy(settings);
    };
    socket.on("privacy:settings-updated", handlePrivacyUpdate);
    socket.on("privacy:update", handlePrivacyUpdate);
    socket.on("privacy:updated", handlePrivacyUpdate);
    socket.on("settings:updated", handlePrivacyUpdate);
    socket.on("settings:sync", handlePrivacyUpdate);
    socket.on("security:updated", (payload) => {
      const chatLockEnabled = payload?.security?.chatLockEnabled;
      if (typeof chatLockEnabled === "boolean") {
        usePrivacyStore.getState().applyRemotePrivacy({
          chatLockEnabled,
          version: payload?.version,
          updatedAt: payload?.updatedAt,
        });
      }
    });

    const handleBadgeVisibilityUpdate = (payload) => {
      const authUid = get().authUser?._id ?? get().authUser?.id ?? null;
      const eventUserId = payload?.userId ? String(payload.userId) : "";
      const vis = payload?.badgeVisibility || payload?.visibility;
      import("./useBadgeStore.js")
        .then(({ useBadgeStore }) => {
          useBadgeStore
            .getState()
            .handleRealtimeVisibilityUpdate?.(payload, authUid);
        })
        .catch(() => {});
      if (
        vis &&
        (!eventUserId || !authUid || eventUserId === String(authUid))
      ) {
        usePrivacyStore.getState().applyRemotePrivacy({
          badgeVisibility: vis,
          version: payload?.version,
          updatedAt: payload?.updatedAt,
        });
      }
    };
    socket.on("badge:visibility:updated", handleBadgeVisibilityUpdate);
    socket.on("badge:visibility-updated", handleBadgeVisibilityUpdate);

    const handleNotificationsUpdate = (payload) => {
      useNotificationSettings.getState().handleSocketUpdate(payload);
    };
    socket.on("settings:notifications:updated", handleNotificationsUpdate);
    socket.on("connect", () => {
      socket.emit("settings:subscribe");
      useNotificationSettings.getState().loadSettings();
      import("./usePrivacyStore.js")
        .then(({ usePrivacyStore }) => {
          usePrivacyStore.getState().fetchPrivacy?.();
        })
        .catch(() => {});
      get().fetchBlockedUsers?.();
      import("./usePlatformConfigStore.js")
        .then(({ usePlatformConfigStore }) => {
          usePlatformConfigStore.getState().fetchPublicConfig({ force: true });
        })
        .catch(() => {});
    });

    const handleRelationsSync = ({ blockedUsers, favorites }) => {
      const blockedSet = new Set(
        Array.isArray(blockedUsers) ? blockedUsers.map(String) : [],
      );
      set((state) => {
        const nextPresence = { ...(state.presenceMap || {}) };
        for (const bid of blockedSet) {
          delete nextPresence[bid];
        }
        return {
          authUser: state.authUser
            ? {
                ...state.authUser,
                ...(blockedUsers
                  ? { blockedUsers: Array.from(blockedSet) }
                  : {}),
                ...(favorites ? { favorites: favorites.map(String) } : {}),
              }
            : state.authUser,
          ...(blockedUsers
            ? {
                onlineUsers: state.onlineUsers.filter(
                  (u) => !blockedSet.has(String(u)),
                ),
                presenceMap: nextPresence,
              }
            : {}),
        };
      });
      get().fetchBlockedUsers();
      for (const bid of blockedSet) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("chatty:relationship-invalidated", {
              detail: { userId: bid, isBlockedByMe: true },
            }),
          );
        }
      }
    };
    socket.on("relationsUpdated", handleRelationsSync);
    socket.on("blocked-contacts:updated", handleRelationsSync);
    socket.on("contact:relationship-invalidated", ({ userId }) => {
      const uid = String(userId || "");
      if (!uid) return;
      set((state) => {
        const nextPresence = { ...(state.presenceMap || {}) };
        delete nextPresence[uid];
        return {
          onlineUsers: state.onlineUsers.filter((u) => String(u) !== uid),
          presenceMap: nextPresence,
        };
      });
      import("./useStoryStore.js")
        .then(({ useStoryStore }) => {
          useStoryStore.getState().removeUserFromFeed?.(uid);
        })
        .catch(() => {});
      import("./useBadgeStore.js")
        .then(({ useBadgeStore }) => {
          useBadgeStore.getState().clearUserBadges?.(uid);
        })
        .catch(() => {});
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("chatty:relationship-invalidated", {
            detail: { userId: uid, isBlockedByMe: false },
          }),
        );
      }
    });

    socket.on("user:profile-updated", ({ userId }) => {
      const meId = String(get().authUser?._id ?? get().authUser?.id ?? "");
      if (meId && userId && String(userId) === meId) {
        get().fetchCurrentUser({ silent: true });
      }
      window.dispatchEvent(
        new CustomEvent("chatty:profile-updated", { detail: { userId } }),
      );
    });

    socket.on("session:revoked", ({ sessionId }) => {
      console.log("[security] session revoked:", sessionId);
      let currentSessionId = null;
      try {
        const token = get().authUser?.token?.accessToken;
        const payload = token?.split(".")?.[1];
        if (payload) {
          const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
          currentSessionId = JSON.parse(atob(normalized)).sessionId || null;
        }
      } catch {
        currentSessionId = null;
      }
      if (!sessionId || String(sessionId) !== String(currentSessionId || "")) {
        return;
      }
      window.dispatchEvent(
        new CustomEvent("chatty:session-revoked", { detail: { sessionId } }),
      );
      get().disconnectSocket();
      set({ authUser: null });
      try {
        useAppLockStore.getState().reset?.();
        useChatLockStore.getState().reset?.();
        usePrivacyStore.getState().resetPrivacy?.();
        useAppearanceStore.getState().reset?.();
        clearE2EECache();
        import("./useChatStore.js").then(({ useChatStore }) => {
          useChatStore.setState({
            messages: [],
            selectedUser: null,
            users: [],
          });
        });
        import("./useGroupStore.js").then(({ useGroupStore }) => {
          useGroupStore.setState({
            groupMessages: [],
            selectedGroup: null,
            groups: [],
          });
        });
      } catch {
        void 0;
      }
      toast.error("Your session was revoked. Please sign in again.");
    });

    socket.on("session:revoke-others", ({ keepSessionId }) => {
      console.log("[security] other sessions revoked, keep:", keepSessionId);
      window.dispatchEvent(new CustomEvent("chatty:sessions-changed"));
    });

    socket.on("e2ee:device:revoked", ({ deviceId }) => {
      console.log("[e2ee] device revoked:", deviceId);
      e2eeManager.handleDeviceRevocation(deviceId);
      window.dispatchEvent(
        new CustomEvent("chatty:device-revoked", { detail: { deviceId } }),
      );
    });

    socket.on("e2ee:device:rotated", ({ deviceId }) => {
      console.log("[e2ee] device rotated:", deviceId);
      clearDeviceCache();
      window.dispatchEvent(
        new CustomEvent("chatty:device-rotated", { detail: { deviceId } }),
      );
    });

    socket.on("e2ee:device:registered", (data) => {
      console.log("[e2ee] device registered:", data?.deviceId);
      clearDeviceCache();
      window.dispatchEvent(
        new CustomEvent("chatty:device-registered", { detail: data }),
      );
    });

    socket.on("e2ee:device-link:requested", (data) => {
      console.log(
        "[e2ee] incoming device-link requested:",
        data?.linkSessionId,
      );
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-requested", { detail: data }),
      );
    });

    socket.on("e2ee:device-link:connecting", (data) => {
      console.log("[e2ee] device-link connecting:", data?.linkSessionId);
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-connecting", { detail: data }),
      );
    });

    socket.on("e2ee:device-link:approved", (data) => {
      console.log("[e2ee] device-link approved:", data?.linkSessionId);
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-approved", { detail: data }),
      );
    });

    socket.on("e2ee:device-link:completed", (data) => {
      console.log("[e2ee] device-link completed:", data?.deviceId);
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-completed", { detail: data }),
      );
    });

    socket.on("e2ee:device-link:cancelled", (data) => {
      console.log("[e2ee] device-link cancelled:", data?.linkSessionId);
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-cancelled", { detail: data }),
      );
    });

    socket.on("device:link_requested", (data) => {
      e2eeManager.enqueuePendingApprovalRequest(data);
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-v2-requested", { detail: data }),
      );
    });

    socket.on("device:link_approved", (data) => {
      if (data?.requestId) {
        void e2eeManager
          .consumeNewDeviceApproval(
            data.requestId,
            data.encryptedPayload,
            data.challengeNonce || null,
          )
          .catch(() => {});
      }
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-v2-approved", { detail: data }),
      );
    });

    socket.on("device:link_denied", (data) => {
      const deniedMsg =
        data?.message || "Request was denied from your other device.";
      void e2eeManager.handleNewDeviceLinkDenied(deniedMsg);
      set({ deviceLinkDeniedNotice: deniedMsg });
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-v2-denied", { detail: data }),
      );
      get().disconnectSocket();
      set({ authUser: null });
      clearE2EECache();
    });

    socket.on("device:link_expired", (data) => {
      void e2eeManager.handleNewDeviceLinkExpired();
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-v2-expired", { detail: data }),
      );
    });

    socket.on("device:link_request_resolved", (data) => {
      if (data?.requestId) {
        e2eeManager.removePendingApprovalRequest(data.requestId);
      }
      window.dispatchEvent(
        new CustomEvent("chatty:device-link-v2-resolved", { detail: data }),
      );
    });

    socket.on("device:revoked", (data) => {
      if (!data?.deviceId || data.deviceId === getDeviceId()) {
        void e2eeManager.handleDeviceRevocation(data?.deviceId || getDeviceId());
      }
      window.dispatchEvent(
        new CustomEvent("chatty:device-revoked", { detail: data }),
      );
      window.dispatchEvent(new CustomEvent("chatty:sessions-changed"));
    });

    socket.on("e2ee:backup:updated", (data) => {
      console.log("[e2ee] backup updated:", data);
      window.dispatchEvent(
        new CustomEvent("chatty:e2ee-backup-updated", { detail: data }),
      );
    });

    socket.on("e2ee:reset", (data) => {
      console.log("[e2ee] identity reset event received:", data);
      e2eeManager.handleRemoteReset();
      window.dispatchEvent(
        new CustomEvent("chatty:e2ee-reset", { detail: data }),
      );
    });

    socket.on("e2ee:device:changed", (data) => {
      import("../lib/e2ee/mlsCoordinator.js")
        .then(({ webMlsCoordinator }) => webMlsCoordinator.handleDeviceChangedEvent(data))
        .catch(() => clearDeviceCache());
    });

    for (const mlsEvent of [
      "e2ee:mls:proposal",
      "e2ee:mls:commit",
      "e2ee:mls:welcome",
      "e2ee:mls:message",
    ]) {
      socket.on(mlsEvent, (data) => {
        import("../lib/e2ee/mlsCoordinator.js")
          .then(({ webMlsCoordinator }) =>
            webMlsCoordinator.handleMlsSocketEvent(mlsEvent, data),
          )
          .catch(() => {});
      });
    }

    socket.on("disconnect", async (reason) => {
      console.log("[socket] disconnected:", reason);
      set({ isSocketConnected: false, isSocketConnecting: false });

      if (reason !== "io server disconnect") return;

      if (get().socket !== socket) return;

      try {
        await axiosInstance.get("/auth/check", { withCredentials: true });

        if (get().socket !== socket) return;

        if (serverDisconnectRetries >= MAX_SERVER_DISCONNECT_RETRIES) {
          console.error(
            "[socket] server baar baar disconnect kar raha hai. Backend socket auth middleware check karo.",
          );
          return;
        }

        serverDisconnectRetries += 1;
        socket.connect();
      } catch (err) {
        if (err?.response?.status === 401) {
          get().disconnectSocket();
          set({ authUser: null });
        } else {
          console.error("[socket] session check failed:", err?.message);
        }
      }
    });

    set({ socket });
  },

  disconnectSocket: () => {
    const socket = get().socket;
    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
    }
    serverDisconnectRetries = 0;
    set({
      socket: null,
      isSocketConnecting: false,
      isSocketConnected: false,
      onlineUsers: [],
      hiddenUsers: [],
      blockedUsersList: [],
      blockedFetchError: null,
    });
    import("./useChatStore.js")
      .then(({ useChatStore }) =>
        useChatStore.getState().unSubscribeFromMessage(),
      )
      .catch(() => {});
    import("./useGroupStore.js")
      .then(({ useGroupStore }) =>
        useGroupStore.getState().unsubscribeFromGroups(),
      )
      .catch(() => {});
  },
}));
