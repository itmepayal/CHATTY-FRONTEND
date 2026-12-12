import { useEffect } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { CustomToastContainer } from "./components/toast";

import Navbar from "./components/Navbar";
import HomePage from "./pages/HomePage";
import SettingsPage from "./pages/SettingsPage";
import ProfilePage from "./pages/ProfilePage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import LandingPage from "./pages/LandingPage";
import UserProfileRoute from "./pages/UserProfileRoute";
import SavedMessagesPage from "./pages/SavedMessagesPage";
import FavoritesContactsPage from "./pages/FavoritesContactsPage";
import AiStudioPage from "./pages/AiStudioPage";
import GiftsPage from "./pages/GiftsPage";
import StorePage from "./pages/StorePage";
import { registerProtocolHandlerIfSupported } from "./utils/deepLink";

import { useAuthStore } from "./store/useAuthStore";
import { useChatStore } from "./store/useChatStore";
import { useAppearanceStore } from "./store/useAppearanceStore.js";
import { useGroupStore } from "./store/useGroupStore";
import ChattyLoader from "./components/common/ChattyLoader";

import { CallProvider } from "./context/CallContext";
import CallUI from "./components/Call/CallUI";

import useGroupCallListeners from "./hooks/useGroupCallListeners";
import GroupCallModal from "./components/group/common/GroupCallModal.jsx";
import IncomingGroupCall from "./components/group/common/IncomingGroupCall.jsx";

import LiveLocationSender from "./components/Location/LiveLocationSender.jsx";
import { useApplySettings } from "./hooks/useApplySettings.js";
import AppLockScreen from "./components/settings/privacy/AppLockScreen.jsx";
import { useAppLockStore } from "./store/useAppLockStore.js";
import { isAppLockActiveSync } from "./lib/appLockStorage.js";
import { usePrivacyStore } from "./store/usePrivacyStore.js";
import { useChatLockStore } from "./store/useChatLockStore.js";
import { useNotificationStore } from "./store/useNotificationStore.js";
import { ensureWebPushSubscribed } from "./services/pushSubscriptionManager.js";
import { navigateForNotification } from "./utils/notificationNavigation.js";
import { useSlidingSidebarStore } from "./store/useSlidingSidebarStore.js";
import SlidingSidebar from "./components/Sidebar/SlidingSidebar.jsx";
import GiftAnimationOverlay from "./components/Chat/gift/GiftAnimationOverlay.jsx";
import AchievementUnlockModal from "./components/badges/AchievementUnlockModal.jsx";
import { useBadgeStore } from "./store/useBadgeStore.js";
import { useGiftStore } from "./store/useGiftStore.js";
import {
  usePlatformConfigStore,
  getRetryBackoffDelayMs,
} from "./store/usePlatformConfigStore.js";
import { MaintenanceScreen } from "./components/common/MaintenanceScreen.jsx";
import { RegistrationGuard } from "./components/common/RegistrationGuard.jsx";
import StoryViewerModal from "./components/stories/StoryViewerModal.jsx";
import StoryCreatorModal from "./components/stories/StoryCreatorModal.jsx";
import StoryViewersModal from "./components/stories/StoryViewersModal.jsx";
import MyStoriesModal from "./components/stories/MyStoriesModal.jsx";
import AdminRoutes from "./admin/routes/AdminRoutes";
import { useE2EE } from "./hooks/useE2EE.js";
import DeviceLinkRequestScreen from "./components/e2ee/DeviceLinkRequestScreen.jsx";
import DeviceLinkApprovalModal from "./components/e2ee/DeviceLinkApprovalModal.jsx";
import { resolvePostLoginDestination } from "./admin/utils/postLoginRedirect";

const AuthRedirect = () => {
  const [searchParams] = useSearchParams();
  const authUser = useAuthStore((s) => s.authUser);
  const rawRedirect = searchParams.get("redirect");
  return (
    <Navigate
      to={resolvePostLoginDestination(authUser, rawRedirect)}
      replace
    />
  );
};

const App = () => {
  useApplySettings();
  const { authUser, checkAuth, isCheckingAuth } = useAuthStore();
  const socket = useAuthStore((s) => s.socket);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const isAdminRoute = pathname.startsWith("/admin");
  const isAdminUser =
    authUser?.role === "admin" ||
    (Array.isArray(authUser?.adminRoles) && authUser.adminRoles.length > 0);
  const isAdminSession = isAdminRoute || isAdminUser;
  const isAppLocked = useAppLockStore((s) => s.isLocked && s.isConfigured);
  const isAppLockInitializing = useAppLockStore((s) => s.isInitializing);
  const lockCheckUid = authUser?._id ?? authUser?.id;
  const activeLockUid = useAppLockStore((s) => s.activeUserId);
  const needsSyncLockCheck = Boolean(
    lockCheckUid &&
      !isAdminRoute &&
      String(activeLockUid || "") !== String(lockCheckUid) &&
      isAppLockActiveSync(lockCheckUid),
  );

  useEffect(() => {
    registerProtocolHandlerIfSupported();
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      const onSwMessage = (event) => {
        if (event.data?.type === "CHATTY_NOTIFICATION_CLICK") {
          const data = event.data.data || {};
          if (data.callId) {
            window.dispatchEvent(
              new CustomEvent("chatty:push-call-action", {
                detail: {
                  callId: String(data.callId),
                  action: event.data.action || "open",
                  callerId: data.callerId || null,
                  callerName: data.callerName || "Incoming call",
                  callerAvatar: data.callerAvatar || "",
                  callType: data.callType || (data.isVideo ? "video" : "audio"),
                },
              }),
            );
          }
          void navigateForNotification(
            {
              id: data.notificationId,
              category: data.category,
              type: data.type,
              data,
            },
            { navigate },
          );
        }
      };
      navigator.serviceWorker.addEventListener("message", onSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      };
    }
  }, [navigate]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    const uid = authUser?._id ?? authUser?.id;
    if (uid) {
      useAppLockStore.getState().initAppLock(null, String(uid));
      useBadgeStore.getState().setActiveUser?.(String(uid));
      usePrivacyStore.getState().fetchPrivacy?.();
      void ensureWebPushSubscribed({ requestPermissionIfNeeded: false });
    } else {
      useAppLockStore.getState().reset?.();
      useChatLockStore.getState().reset?.();
      usePrivacyStore.getState().resetPrivacy?.();
      useBadgeStore.getState().reset?.();
      useGiftStore.getState().reset?.();
    }
  }, [authUser]);

  // Cold-start URL deep linking from background push click (/chat?user=..., ?group=..., ?storyId=..., ?tab=...)
  useEffect(() => {
    if (!authUser || !search || isAppLocked || isAppLockInitializing || needsSyncLockCheck) return;
    const params = new URLSearchParams(search);
    const peerId = params.get("user");
    const groupId = params.get("group");
    const storyId = params.get("storyId");
    const tab = params.get("tab");
    const callId = params.get("callId");
    const callAction = params.get("callAction");
    if (!peerId && !groupId && !storyId && !tab && !callId) return;

    if (callId) {
      window.dispatchEvent(
        new CustomEvent("chatty:push-call-action", {
          detail: {
            callId,
            action: callAction || "open",
          },
        }),
      );
    }

    void navigateForNotification({
      category: peerId
        ? "message"
        : groupId
          ? "group"
          : storyId
            ? "story"
            : tab === "requests"
              ? "contact"
              : tab === "calls" || callId
                ? "call"
                : "system",
      data: {
        peerId: peerId || undefined,
        groupId: groupId || undefined,
        storyId: storyId || undefined,
        callId: callId || undefined,
      },
    });
  }, [authUser, search, isAppLocked, isAppLockInitializing, needsSyncLockCheck]);

  useEffect(() => {
    if (!socket || !authUser) return;
    useChatStore.getState().subscribeToMessage();
    useGroupStore.getState().subscribeToGroups();
    useNotificationStore.getState().bindSocketEvents(socket);
    useNotificationStore.getState().fetchUnreadCount();

    const currentUserId = String(authUser?._id ?? authUser?.id ?? "");
    const onBadgeUnlocked = (data) =>
      useBadgeStore.getState().handleRealtimeUnlock(data);
    const onBadgeProgress = (data) =>
      useBadgeStore.getState().handleRealtimeProgress(data);
    const onBadgeRevoked = (data) =>
      useBadgeStore.getState().handleRealtimeRevoke(data);
    const onBadgeCatalogUpdated = () =>
      useBadgeStore.getState().handleRealtimeCatalogUpdate();
    const onBadgeFeaturedUpdated = (data) =>
      useBadgeStore.getState().handleRealtimeFeaturedUpdate?.(data, currentUserId);
    const onUserProfileUpdatedBadgeSync = (payload) => {
      const uid = payload?.userId ? String(payload.userId) : "";
      if (!uid || uid === currentUserId) return;
      const store = useBadgeStore.getState();
      if (store.userBadgesMap?.[uid] || store.userBadgeStatusMap?.[uid]) {
        void store.fetchUserBadges(uid);
      }
    };
    const onSocketReconnectBadges = () => {
      useBadgeStore.getState().refreshCachedUserBadges?.();
      void useGiftStore.getState().fetchWallet();
    };
    const onGiftReceived = (data) => {
      if (data?.gift) {
        useGiftStore.getState().setCelebrationGift(data.gift);
        void useGiftStore.getState().fetchReceivedHistory();
        void useGiftStore.getState().fetchWallet();
        void useGiftStore.getState().fetchTransactions({ page: 1 });
      }
    };
    const onGiftWalletUpdated = (data) => {
      if (data) {
        useGiftStore.getState().applyRealtimeWalletUpdate?.(data);
        void useGiftStore.getState().fetchWallet();
      }
    };
    const onWalletTransactionCreated = (data) => {
      if (data) {
        useGiftStore.getState().applyRealtimeTransaction?.(data);
      }
    };
    const onGiftSent = (data) => {
      if (data?.wallet) {
        useGiftStore.getState().applyRealtimeWalletUpdate?.(data.wallet);
      }
      if (data?.transaction) {
        useGiftStore.getState().applyRealtimeTransaction?.(data.transaction);
      }
      void useGiftStore.getState().fetchSentHistory();
    };
    const onAppearanceUpdated = (payload) => {
      const eventUserId = String(payload?.userId ?? "");
      const currentUserId = String(authUser?._id ?? authUser?.id ?? "");
      if (eventUserId && currentUserId && eventUserId !== currentUserId) return;
      useAppearanceStore.getState().applyRemoteAppearance(payload);
    };
    const onRelationshipBadgeInvalidate = (payload) => {
      const targetUid = payload?.userId || payload?.contactId || payload?.blockedUserId;
      if (targetUid) useBadgeStore.getState().clearUserBadges?.(String(targetUid));
    };

    socket.on("badge:unlocked", onBadgeUnlocked);
    socket.on("achievement:completed", onBadgeUnlocked);
    socket.on("badge:progress", onBadgeProgress);
    socket.on("achievement:progress", onBadgeProgress);
    socket.on("badge:revoked", onBadgeRevoked);
    socket.on("badge:catalog:updated", onBadgeCatalogUpdated);
    socket.on("badge:featured:updated", onBadgeFeaturedUpdated);
    socket.on("user:profile-updated", onUserProfileUpdatedBadgeSync);
    socket.on("connect", onSocketReconnectBadges);
    socket.on("contact:blocked", onRelationshipBadgeInvalidate);
    socket.on("contact:removed", onRelationshipBadgeInvalidate);
    socket.on("relationship:invalidated", onRelationshipBadgeInvalidate);
    socket.on("message:gift:received", onGiftReceived);
    socket.on("gift:received", onGiftReceived);
    socket.on("gift:sent", onGiftSent);
    socket.on("gift:wallet:updated", onGiftWalletUpdated);
    socket.on("wallet:balance-updated", onGiftWalletUpdated);
    socket.on("wallet:transaction-created", onWalletTransactionCreated);
    socket.on("settings:appearance:updated", onAppearanceUpdated);

    return () => {
      useChatStore.getState().unSubscribeFromMessage();
      useGroupStore.getState().unsubscribeFromGroups();
      socket.off("badge:unlocked", onBadgeUnlocked);
      socket.off("achievement:completed", onBadgeUnlocked);
      socket.off("badge:progress", onBadgeProgress);
      socket.off("achievement:progress", onBadgeProgress);
      socket.off("badge:revoked", onBadgeRevoked);
      socket.off("badge:catalog:updated", onBadgeCatalogUpdated);
      socket.off("badge:featured:updated", onBadgeFeaturedUpdated);
      socket.off("user:profile-updated", onUserProfileUpdatedBadgeSync);
      socket.off("connect", onSocketReconnectBadges);
      socket.off("contact:blocked", onRelationshipBadgeInvalidate);
      socket.off("contact:removed", onRelationshipBadgeInvalidate);
      socket.off("relationship:invalidated", onRelationshipBadgeInvalidate);
      socket.off("message:gift:received", onGiftReceived);
      socket.off("gift:received", onGiftReceived);
      socket.off("gift:sent", onGiftSent);
      socket.off("gift:wallet:updated", onGiftWalletUpdated);
      socket.off("wallet:balance-updated", onGiftWalletUpdated);
      socket.off("wallet:transaction-created", onWalletTransactionCreated);
      socket.off("settings:appearance:updated", onAppearanceUpdated);
    };
  }, [socket, authUser]);

  useEffect(() => {
    if (!authUser) return undefined;
    const refreshAppearance = () => {
      if (document.visibilityState === "visible") {
        void useAppearanceStore.getState().fetchAppearance();
      }
    };
    window.addEventListener("focus", refreshAppearance);
    window.addEventListener("online", refreshAppearance);
    document.addEventListener("visibilitychange", refreshAppearance);
    return () => {
      window.removeEventListener("focus", refreshAppearance);
      window.removeEventListener("online", refreshAppearance);
      document.removeEventListener("visibilitychange", refreshAppearance);
    };
  }, [authUser]);

  useGroupCallListeners();

  // Global keyboard shortcut: Cmd+B / Ctrl+B to toggle Sliding Sidebar
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        useSlidingSidebarStore.getState().toggleCollapse();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const deviceLinkDeniedNotice = useAuthStore((s) => s.deviceLinkDeniedNotice);
  const clearDeviceLinkDeniedNotice = useAuthStore(
    (s) => s.clearDeviceLinkDeniedNotice,
  );
  const {
    isRestoreRequired,
    isBackupMissing,
    isMismatch,
    isDeviceRevoked,
    newDeviceLinkState,
  } = useE2EE();
  const needsDeviceApprovalGate =
    Boolean(authUser) &&
    !isAdminRoute &&
    (isDeviceRevoked ||
      isRestoreRequired ||
      isBackupMissing ||
      isMismatch ||
      newDeviceLinkState === "denied");
  const platformConfig = usePlatformConfigStore((s) => s.config);
  const platformStatus = usePlatformConfigStore((s) => s.status);
  const retryCount = usePlatformConfigStore((s) => s.retryCount);
  const fetchPublicConfig = usePlatformConfigStore((s) => s.fetchPublicConfig);
  const showNavbar = pathname === "/" || pathname === "/landing";

  useEffect(() => {
    if (isAdminRoute || platformStatus !== "error") return;
    const delayMs = getRetryBackoffDelayMs(retryCount);
    const timer = setTimeout(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        fetchPublicConfig({ force: true, isRetry: true });
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [isAdminRoute, platformStatus, retryCount, fetchPublicConfig]);

  useEffect(() => {
    fetchPublicConfig();
    const onMaint = (e) => {
      if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) {
        return;
      }
      usePlatformConfigStore
        .getState()
        .setMaintenanceFromResponse(e?.detail?.message, e?.detail?.maintenanceEndAt);
    };
    const onRegDisabled = () => {
      usePlatformConfigStore.getState().setRegistrationDisabledFromResponse();
    };
    const revalidate = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        fetchPublicConfig({ force: true });
      }
    };
    window.addEventListener("chatty:maintenance-mode", onMaint);
    window.addEventListener("chatty:registration-disabled", onRegDisabled);
    window.addEventListener("focus", revalidate);
    window.addEventListener("online", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    const pollMs = platformConfig.maintenanceMode ? 4000 : socket?.connected ? 45000 : 30000;
    const intervalId = setInterval(() => {
      if (!isAdminRoute && document.visibilityState === "visible") {
        fetchPublicConfig({ force: true });
      }
    }, pollMs);
    return () => {
      window.removeEventListener("chatty:maintenance-mode", onMaint);
      window.removeEventListener("chatty:registration-disabled", onRegDisabled);
      window.removeEventListener("focus", revalidate);
      window.removeEventListener("online", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
      clearInterval(intervalId);
    };
  }, [fetchPublicConfig, isAdminRoute, platformConfig.maintenanceMode, socket?.connected]);

  useEffect(() => {
    if (isAdminRoute) return undefined;

    const deadlines = [];
    if (platformConfig.registrationEnabled === false && platformConfig.registrationReopenAt) {
      deadlines.push(new Date(platformConfig.registrationReopenAt).getTime());
    }
    if (platformConfig.maintenanceMode === true && platformConfig.maintenanceEndAt) {
      deadlines.push(new Date(platformConfig.maintenanceEndAt).getTime());
    }

    const validDeadlines = deadlines.filter((ms) => Number.isFinite(ms));
    if (validDeadlines.length === 0) return undefined;

    const earliestMs = Math.min(...validDeadlines);
    const delayMs = earliestMs - Date.now() + 300;
    if (delayMs > 86400000) return undefined;

    const boundaryTimer = setTimeout(() => {
      fetchPublicConfig({ force: true });
    }, Math.max(300, delayMs));

    return () => clearTimeout(boundaryTimer);
  }, [
    isAdminRoute,
    fetchPublicConfig,
    platformConfig.registrationEnabled,
    platformConfig.registrationReopenAt,
    platformConfig.maintenanceMode,
    platformConfig.maintenanceEndAt,
  ]);

  useEffect(() => {
    if (!isAdminRoute) {
      fetchPublicConfig();
    }
  }, [pathname, isAdminRoute, fetchPublicConfig]);

  useEffect(() => {
    if (!socket) return;
    const onPlatformSettings = (payload) => {
      usePlatformConfigStore.getState().applyPublicConfig(payload);
    };
    socket.on("platform:settings_updated", onPlatformSettings);
    socket.on("platform:settings:updated", onPlatformSettings);
    socket.on("platform:public-settings-updated", onPlatformSettings);
    return () => {
      socket.off("platform:settings_updated", onPlatformSettings);
      socket.off("platform:settings:updated", onPlatformSettings);
      socket.off("platform:public-settings-updated", onPlatformSettings);
    };
  }, [socket]);

  const handleRetryPlatform = async () => {
    const next = await fetchPublicConfig({ force: true });
    if (next && !next.maintenanceMode && !useAuthStore.getState().authUser) {
      await useAuthStore.getState().checkAuth();
    }
  };

  if (isCheckingAuth && !authUser && !isAdminRoute) {
    return <ChattyLoader />;
  }

  if (platformConfig.maintenanceMode === true && !isAdminSession) {
    return (
      <>
        <MaintenanceScreen
          message={platformConfig.maintenanceMessage}
          endAt={platformConfig.maintenanceEndAt}
          onRetry={handleRetryPlatform}
        />
        <CustomToastContainer position="top-right" />
      </>
    );
  }

  // Defensive DOM protection: If App Lock is active, render only the lock screen
  if (authUser && (isAppLocked || needsSyncLockCheck) && !isAdminRoute) {
    return (
      <div className="min-h-screen bg-base-100 text-base-content">
        <AppLockScreen />
        <CustomToastContainer position="top-right" />
        <GiftAnimationOverlay />
        <AchievementUnlockModal />
      </div>
    );
  }

  // Gate new untrusted devices until approved by a trusted device or fallback restore
  if (!isAdminRoute && (deviceLinkDeniedNotice || needsDeviceApprovalGate)) {
    return (
      <div className="min-h-screen bg-base-100 text-base-content">
        <DeviceLinkRequestScreen
          deniedNotice={deviceLinkDeniedNotice}
          onClearDeniedNotice={clearDeviceLinkDeniedNotice}
        />
        <CustomToastContainer position="top-right" />
      </div>
    );
  }

  return (
    <CallProvider socket={socket}>
      <div className="min-h-screen bg-base-100 text-base-content">
        {showNavbar && <Navbar />}

        <Routes>
          <Route path="/" element={<LandingPage />} />

          <Route path="/landing" element={<LandingPage />} />

          <Route
            path="/login"
            element={!authUser ? <LoginPage /> : <AuthRedirect />}
          />

          <Route
            path="/register"
            element={
              !authUser ? (
                <RegistrationGuard>
                  <RegisterPage />
                </RegistrationGuard>
              ) : (
                <AuthRedirect />
              )
            }
          />

          <Route path="/user/:username" element={<UserProfileRoute />} />

          <Route path="/u/:username" element={<UserProfileRoute />} />

          <Route path="/profile/:username" element={<UserProfileRoute />} />

          <Route
            path="/chat"
            element={authUser ? <HomePage /> : <Navigate to="/login" replace />}
          />

          <Route
            path="/saved"
            element={authUser ? <SavedMessagesPage /> : <Navigate to="/login" replace />}
          />

          <Route
            path="/gifts"
            element={authUser ? <GiftsPage defaultTab="store" /> : <Navigate to="/login" replace />}
          />

          <Route
            path="/store"
            element={authUser ? <StorePage /> : <Navigate to="/login" replace />}
          />

          <Route
            path="/stickers"
            element={authUser ? <StorePage /> : <Navigate to="/login" replace />}
          />

          <Route
            path="/wallet"
            element={authUser ? <GiftsPage defaultTab="wallet" /> : <Navigate to="/login" replace />}
          />

          <Route path="/favorites" element={authUser ? <FavoritesContactsPage /> : <Navigate to="/login" replace />} />

          <Route
            path="/ai"
            element={authUser ? <AiStudioPage /> : <Navigate to="/login" replace />}
          />

          <Route
            path="/ai-studio"
            element={<Navigate to="/ai" replace />}
          />

          <Route
            path="/profile"
            element={
              authUser ? <ProfilePage /> : <Navigate to="/login" replace />
            }
          />

          <Route
            path="/settings"
            element={
              authUser ? <SettingsPage /> : <Navigate to="/login" replace />
            }
          />

          <Route
            path="/settings/:section"
            element={
              authUser ? <SettingsPage /> : <Navigate to="/login" replace />
            }
          />

          <Route
            path="/forgot-password"
            element={
              !authUser ? <ForgotPasswordPage /> : <Navigate to="/" replace />
            }
          />

          <Route
            path="/reset-password/:token"
            element={
              !authUser ? <ResetPasswordPage /> : <Navigate to="/" replace />
            }
          />

          <Route path="/admin/*" element={<AdminRoutes />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <CustomToastContainer position="top-right" />
        <GiftAnimationOverlay />
        <AchievementUnlockModal />

        {authUser && !isAdminRoute && (
          <>
            {pathname !== "/chat" && <SlidingSidebar mobileOnly />}
            <LiveLocationSender />
            <CallUI />
            <GroupCallModal />
            <IncomingGroupCall />
            <AppLockScreen />
            <DeviceLinkApprovalModal />
            <StoryViewerModal />
            <StoryCreatorModal />
            <StoryViewersModal />
            <MyStoriesModal />
          </>
        )}
      </div>
    </CallProvider>
  );
};

export default App;
