import type React from "react";

declare module "../../lib/axios.js" {
  import type { AxiosInstance } from "axios";
  export const axiosInstance: AxiosInstance;
}

declare module "../../store/useAuthStore.js" {
  export interface AuthUser {
    _id: string;
    id?: string;
    email: string;
    fullName: string;
    username?: string;
    role?: "user" | "admin";
    status?: "active" | "suspended" | "deactivated";
    twoFactorEnabled?: boolean;
    loginAlerts?: boolean;
    avatar?: { url?: string; public_id?: string } | string;
    createdAt?: string;
    lastSeen?: string;
  }

  export interface AuthState {
    authUser: AuthUser | null;
    isCheckingAuth: boolean;
    isLoggingIn: boolean;
    twoFactorChallenge: { challengeToken: string; email: string } | null;
    onlineUsers: string[];
    socket: unknown;
    login: (data: { email: string; password: string }) => Promise<void>;
    logout: () => Promise<void>;
    checkAuth: () => Promise<void>;
    clearTwoFactorChallenge?: () => void;
  }

  export const useAuthStore: {
    <T = AuthState>(selector?: (state: AuthState) => T): T;
    getState: () => AuthState;
  };
}

declare module "../../store/useAppearanceStore.js" {
  export interface AppearanceSettings {
    theme: string;
    fontSize: "sm" | "md" | "lg";
    bubbleStyle: "rounded" | "soft" | "sharp";
    density: "comfortable" | "compact";
    showTimestamps: boolean;
    timeFormat: "12h" | "24h";
  }

  export interface AppearanceStore {
    appearance: AppearanceSettings;
    isLoading: boolean;
    isSaving: boolean;
    setAppearance: (key: keyof AppearanceSettings, value: string | boolean) => Promise<void>;
    fetchAppearance: () => Promise<void>;
  }

  export const applyTheme: (theme: string) => void;
  export const useAppearanceStore: {
    <T = AppearanceStore>(selector?: (state: AppearanceStore) => T): T;
    getState: () => AppearanceStore;
    setState: (
      partial:
        | Partial<AppearanceStore>
        | ((state: AppearanceStore) => Partial<AppearanceStore>),
    ) => void;
  };
}

declare module "../../config/appearance.config.js" {
  export const THEMES_LIST: readonly string[];
  export const DARK_THEMES: Set<string>;
  export const isThemeDark: (theme: string) => boolean;
}

declare module "../../components/common/ChattyLogo" {
  export const ChattyLogo: React.FC<{ className?: string; animated?: boolean }>;
}

declare module "../../components/common/ChattyLogo.jsx" {
  export const ChattyLogo: React.FC<{ className?: string; animated?: boolean }>;
}

declare module "../../components/security/TwoFactorModal" {
  export const TwoFactorLoginModal: React.FC<{ onClose?: () => void }>;
}

declare module "../../config/env.config.js" {
  export const API_URL: string;
  export const SOCKET_URL: string;
  export const IS_DEV: boolean;
  export const IS_PROD: boolean;
}

declare module "../../constants/index.js" {
  export const THEME: readonly string[];
}
