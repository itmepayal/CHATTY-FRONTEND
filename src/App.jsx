import { useEffect } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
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
import AiStudioPage from "./pages/AiStudioPage";
import { registerProtocolHandlerIfSupported } from "./utils/deepLink";

import { useAuthStore } from "./store/useAuthStore";
import { useChatStore } from "./store/useChatStore";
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
import { usePrivacyStore } from "./store/usePrivacyStore.js";
import { useChatLockStore } from "./store/useChatLockStore.js";
import { useNotificationStore } from "./store/useNotificationStore.js";
import { useSlidingSidebarStore } from "./store/useSlidingSidebarStore.js";
import SlidingSidebar from "./components/Sidebar/SlidingSidebar.jsx";
import GiftAnimationOverlay from "./components/Chat/gift/GiftAnimationOverlay.jsx";
import AchievementUnlockModal from "./components/badges/AchievementUnlockModal.jsx";
import { useBadgeStore } from "./store/useBadgeStore.js";
import { useGiftStore } from "./store/useGiftStore.js";
import { usePlatformConfigStore } from "./store/usePlatformConfigStore.js";
import { Link } from "react-router-dom";
import StoryViewerModal from "./components/stories/StoryViewerModal.jsx";
import StoryCreatorModal from "./components/stories/StoryCreatorModal.jsx";
import StoryViewersModal from "./components/stories/StoryViewersModal.jsx";
import MyStoriesModal from "./components/stories/MyStoriesModal.jsx";
import AdminRoutes from "./admin/routes/AdminRoutes";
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
  const { pathname } = useLocation();

  useEffect(() => {
    registerProtocolHandlerIfSupported();
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "CHATTY_NOTIFICATION_CLICK") {
          const data = event.data.data || {};
          if (data.peerId) {
            useChatStore.getState().setSelectedUser({ _id: data.peerId });
          } else if (data.groupId) {
            useGroupStore.getState().selectGroup({ _id: data.groupId });
          }
        }
      });
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    const uid = authUser?._id ?? authUser?.id;
    if (uid) {
      useAppLockStore.getState().initAppLock(null, String(uid));
      usePrivacyStore.getState().fetchPrivacy?.();
    } else {
      useAppLockStore.getState().reset?.();
      useChatLockStore.getState().reset?.();
      usePrivacyStore.getState().resetPrivacy?.();
    }
  }, [authUser?._id, authUser?.id]);

  useEffect(() => {
    if (!socket || !authUser) return;
    useChatStore.getState().subscribeToMessage();
    useGroupStore.getState().subscribeToGroups();
    useNotificationStore.getState().bindSocketEvents(socket);
    useNotificationStore.getState().fetchUnreadCount();

    const onBadgeUnlocked = (data) =>
      useBadgeStore.getState().handleRealtimeUnlock(data);
    const onBadgeProgress = (data) =>
      useBadgeStore.getState().handleRealtimeProgress(data);
    const onGiftReceived = (data) => {
      if (data?.gift) {
        useGiftStore.getState().setCelebrationGift(data.gift);
        useGiftStore.getState().fetchReceivedHistory();
        useGiftStore.getState().fetchWallet();
      }
    };
    const onGiftWalletUpdated = (data) => {
      if (data) {
        useGiftStore.getState().fetchWallet();
      }
    };

    socket.on("badge:unlocked", onBadgeUnlocked);
    socket.on("achievement:completed", onBadgeUnlocked);
    socket.on("badge:progress", onBadgeProgress);
    socket.on("achievement:progress", onBadgeProgress);
    socket.on("message:gift:received", onGiftReceived);
    socket.on("gift:wallet:updated", onGiftWalletUpdated);

    return () => {
      useChatStore.getState().unSubscribeFromMessage();
      useGroupStore.getState().unsubscribeFromGroups();
      socket.off("badge:unlocked", onBadgeUnlocked);
      socket.off("achievement:completed", onBadgeUnlocked);
      socket.off("badge:progress", onBadgeProgress);
      socket.off("achievement:progress", onBadgeProgress);
      socket.off("message:gift:received", onGiftReceived);
      socket.off("gift:wallet:updated", onGiftWalletUpdated);
    };
  }, [socket, authUser]);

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

  const isAdminRoute = pathname.startsWith("/admin");
  const isAppLocked = useAppLockStore((s) => s.isLocked && s.isConfigured);
  const platformConfig = usePlatformConfigStore((s) => s.config);
  const fetchPublicConfig = usePlatformConfigStore((s) => s.fetchPublicConfig);
  const showNavbar = pathname === "/" || pathname === "/landing";

  useEffect(() => {
    fetchPublicConfig();
    const onMaint = (e) => {
      usePlatformConfigStore
        .getState()
        .setMaintenanceFromResponse(e?.detail?.message);
    };
    window.addEventListener("chatty:maintenance-mode", onMaint);
    return () => window.removeEventListener("chatty:maintenance-mode", onMaint);
  }, [fetchPublicConfig]);

  useEffect(() => {
    if (!socket) return;
    const onPlatformSettings = (payload) => {
      usePlatformConfigStore.getState().applyPublicConfig(payload);
    };
    socket.on("platform:settings:updated", onPlatformSettings);
    return () => {
      socket.off("platform:settings:updated", onPlatformSettings);
    };
  }, [socket]);

  if (isCheckingAuth && !authUser && !isAdminRoute) {
    return <ChattyLoader />;
  }

  if (platformConfig.maintenanceMode && !isAdminRoute) {
    return (
      <div className="min-h-screen bg-base-200/50 text-base-content flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-base-100 border border-base-300 shadow-xl p-6 sm:p-8 text-center space-y-4">
          <div className="badge badge-warning badge-outline font-semibold">
            Scheduled Maintenance
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            Chatty is temporarily offline for maintenance
          </h1>
          <p className="text-sm text-base-content/75 leading-relaxed">
            {platformConfig.maintenanceMessage ||
              "Chatty is undergoing scheduled maintenance. Please try again shortly."}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={fetchPublicConfig}
              className="btn btn-sm btn-primary rounded-xl"
            >
              Retry Connection
            </button>
            <Link to="/admin/login" className="btn btn-sm btn-ghost rounded-xl">
              Admin Recovery
            </Link>
          </div>
        </div>
        <CustomToastContainer position="top-right" />
      </div>
    );
  }

  // Defensive DOM protection: If App Lock is active, render only the lock screen
  if (authUser && isAppLocked && !isAdminRoute) {
    return (
      <div className="min-h-screen bg-base-100 text-base-content">
        <AppLockScreen />
        <CustomToastContainer position="top-right" />
        <GiftAnimationOverlay />
        <AchievementUnlockModal />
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
            element={!authUser ? <RegisterPage /> : <AuthRedirect />}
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
