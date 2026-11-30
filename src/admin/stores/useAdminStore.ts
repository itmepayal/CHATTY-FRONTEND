import { create } from "zustand";
import {
  adminApi,
  getStoredAdminToken,
  setStoredAdminToken,
} from "../services/adminApi";
import { resolvePostLoginDestination } from "../utils/postLoginRedirect";
import type {
  AdminUserProfile,
  DashboardOverview,
  RealtimeAdminFeedEvent,
} from "../types/admin.types";

interface MfaEnrollmentChallenge {
  enrollmentToken: string;
  qrCodeDataUrl: string;
  secret: string;
  email: string;
}

interface AdminStoreState {
  adminUser: AdminUserProfile | null;
  isCheckingAuth: boolean;
  isLoggingIn: boolean;
  twoFactorChallenge: { challengeToken: string; email: string } | null;
  mfaEnrollmentChallenge: MfaEnrollmentChallenge | null;
  authError: string | null;

  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;

  socketConnected: boolean;
  realtimeEvents: RealtimeAdminFeedEvent[];
  latestHealthHeartbeat: Record<string, unknown> | null;
  unreadAlertsCount: number;

  dashboard: DashboardOverview | null;
  dashboardLoading: boolean;
  dashboardError: string | null;

  checkAdminAuth: () => Promise<AdminUserProfile | null>;
  loginAdmin: (email: string, password: string) => Promise<string | null>;
  verifyAdmin2FA: (code: string, useRecoveryCode?: boolean) => Promise<string | null>;
  completeAdminMfaEnrollment: (code: string) => Promise<string | null>;
  clearTwoFactorChallenge: () => void;
  logoutAdmin: () => Promise<void>;

  toggleSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;

  setSocketConnected: (connected: boolean) => void;
  setLatestHealthHeartbeat: (payload: Record<string, unknown> | null) => void;
  pushRealtimeEvent: (event: string, payload: Record<string, unknown>) => void;
  clearUnreadAlerts: () => void;

  fetchDashboard: () => Promise<void>;
}

export const useAdminStore = create<AdminStoreState>((set, get) => ({
  adminUser: null,
  isCheckingAuth: true,
  isLoggingIn: false,
  twoFactorChallenge: null,
  mfaEnrollmentChallenge: null,
  authError: null,

  sidebarCollapsed: false,
  mobileSidebarOpen: false,

  socketConnected: false,
  realtimeEvents: [],
  latestHealthHeartbeat: null,
  unreadAlertsCount: 0,

  dashboard: null,
  dashboardLoading: false,
  dashboardError: null,

  checkAdminAuth: async () => {
    const token = getStoredAdminToken();
    if (!token) {
      set({ adminUser: null, isCheckingAuth: false });
      return null;
    }
    set({ isCheckingAuth: true, authError: null });
    try {
      const { admin } = await adminApi.me();
      set({ adminUser: admin, isCheckingAuth: false });
      return admin;
    } catch {
      setStoredAdminToken(null);
      set({ adminUser: null, isCheckingAuth: false });
      return null;
    }
  },

  loginAdmin: async (email, password) => {
    set({ isLoggingIn: true, authError: null });
    try {
      const data = await adminApi.login({ email, password });
      if (data.mfaEnrollmentRequired && data.enrollmentToken) {
        set({
          isLoggingIn: false,
          mfaEnrollmentChallenge: {
            enrollmentToken: data.enrollmentToken,
            qrCodeDataUrl: data.qrCodeDataUrl || "",
            secret: data.secret || "",
            email,
          },
          twoFactorChallenge: null,
        });
        return null;
      }
      if (data.twoFactorRequired && data.challengeToken) {
        set({
          isLoggingIn: false,
          twoFactorChallenge: { challengeToken: data.challengeToken, email },
          mfaEnrollmentChallenge: null,
        });
        return null;
      }
      if (data.admin) {
        set({
          adminUser: data.admin,
          isLoggingIn: false,
          twoFactorChallenge: null,
          mfaEnrollmentChallenge: null,
        });
        return resolvePostLoginDestination(data.admin);
      }
      set({ isLoggingIn: false, authError: "Unexpected login response." });
      return null;
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to authenticate administrator.";
      set({ isLoggingIn: false, authError: msg });
      return null;
    }
  },

  verifyAdmin2FA: async (code, useRecoveryCode = false) => {
    const challenge = get().twoFactorChallenge;
    if (!challenge) return null;
    set({ isLoggingIn: true, authError: null });
    try {
      const data = await adminApi.verify2FA({
        challengeToken: challenge.challengeToken,
        code,
        useRecoveryCode,
      });
      set({
        adminUser: data.admin || null,
        isLoggingIn: false,
        twoFactorChallenge: null,
      });
      return data.admin ? resolvePostLoginDestination(data.admin) : null;
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Invalid verification code.";
      set({ isLoggingIn: false, authError: msg });
      return null;
    }
  },

  completeAdminMfaEnrollment: async (code) => {
    const challenge = get().mfaEnrollmentChallenge;
    if (!challenge) return null;
    set({ isLoggingIn: true, authError: null });
    try {
      const data = await adminApi.enrollMfa({
        enrollmentToken: challenge.enrollmentToken,
        code,
      });
      set({
        adminUser: data.admin || null,
        isLoggingIn: false,
        mfaEnrollmentChallenge: null,
      });
      return data.admin ? resolvePostLoginDestination(data.admin) : null;
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Invalid verification code.";
      set({ isLoggingIn: false, authError: msg });
      return null;
    }
  },

  clearTwoFactorChallenge: () =>
    set({ twoFactorChallenge: null, mfaEnrollmentChallenge: null, authError: null }),

  logoutAdmin: async () => {
    try {
      await adminApi.logout();
    } finally {
      setStoredAdminToken(null);
      set({
        adminUser: null,
        twoFactorChallenge: null,
        mfaEnrollmentChallenge: null,
        dashboard: null,
        realtimeEvents: [],
        unreadAlertsCount: 0,
        socketConnected: false,
      });
    }
  },

  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),

  setSocketConnected: (connected) => set({ socketConnected: connected }),

  setLatestHealthHeartbeat: (payload) => set({ latestHealthHeartbeat: payload }),

  pushRealtimeEvent: (event, payload) =>
    set((s) => {
      const nowMs = Date.now();
      const latest = s.realtimeEvents[0];
      if (
        latest &&
        latest.event === event &&
        nowMs - new Date(latest.receivedAt).getTime() < 2000
      ) {
        return s;
      }
      const next: RealtimeAdminFeedEvent = {
        id: `${nowMs}-${Math.random().toString(36).slice(2, 8)}`,
        event,
        payload,
        receivedAt: new Date(nowMs).toISOString(),
      };
      return {
        realtimeEvents: [next, ...s.realtimeEvents].slice(0, 40),
        unreadAlertsCount: s.unreadAlertsCount + 1,
      };
    }),

  clearUnreadAlerts: () => set({ unreadAlertsCount: 0 }),

  fetchDashboard: async () => {
    set({ dashboardLoading: true, dashboardError: null });
    try {
      const data = await adminApi.getDashboard();
      set({ dashboard: data, dashboardLoading: false });
    } catch (err: any) {
      set({
        dashboardLoading: false,
        dashboardError:
          err?.response?.data?.message || err?.message || "Failed to load dashboard.",
      });
    }
  },
}));
