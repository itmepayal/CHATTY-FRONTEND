import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";

export const DEFAULT_PUBLIC_CONFIG = {
  maintenanceMode: null,
  maintenanceMessage:
    "Chatty is temporarily unavailable due to scheduled maintenance.",
  maintenanceEndAt: null,
  registrationEnabled: null,
  registrationReopenAt: null,
  aiAssistantEnabled: null,
  storiesEnabled: null,
  callsEnabled: null,
  maxGroupSize: 256,
  configVersion: 0,
  updatedAt: null,
};

export function normalizePublicConfig(raw = {}) {
  if (!raw || typeof raw !== "object") return {};
  const out = { ...raw };
  if (raw.maintenance && typeof raw.maintenance === "object") {
    if (raw.maintenance.enabled !== undefined && out.maintenanceMode === undefined) {
      out.maintenanceMode = Boolean(raw.maintenance.enabled);
    }
    if (raw.maintenance.message !== undefined && out.maintenanceMessage === undefined) {
      out.maintenanceMessage = raw.maintenance.message;
    }
    if (
      raw.maintenance.endAt !== undefined &&
      out.maintenanceEndAt === undefined
    ) {
      out.maintenanceEndAt = raw.maintenance.endAt ?? null;
    }
  }
  if (raw.registration && typeof raw.registration === "object") {
    if (raw.registration.open !== undefined && out.registrationEnabled === undefined) {
      out.registrationEnabled = raw.registration.open === true;
    }
    if (
      raw.registration.reopenAt !== undefined &&
      out.registrationReopenAt === undefined
    ) {
      out.registrationReopenAt = raw.registration.reopenAt ?? null;
    }
  }
  if (raw.version !== undefined && out.configVersion === undefined) {
    out.configVersion = Number(raw.version) || 1;
  }
  return out;
}

let lastFetchAt = 0;
let inFlightPromise = null;

const LEGACY_PERSIST_KEYS = [
  "chatty-platform-config",
  "chatty_platform_config",
  "platform-config",
  "platformConfig",
];

export function clearLegacyPlatformStorage() {
  for (const store of [
    typeof localStorage !== "undefined" ? localStorage : null,
    typeof sessionStorage !== "undefined" ? sessionStorage : null,
  ]) {
    if (!store) continue;
    for (const key of LEGACY_PERSIST_KEYS) {
      try {
        store.removeItem(key);
      } catch {
        void 0;
      }
    }
  }
}

clearLegacyPlatformStorage();

export function isStaleConfigVersion(state, incoming) {
  if (!state?.loaded) return false;
  const currentVersion = Number(state.config?.configVersion ?? 0);
  const incomingVersion = Number(incoming?.configVersion ?? incoming?.version ?? 0);
  if (currentVersion > 0 && incomingVersion > 0 && incomingVersion < currentVersion) {
    return true;
  }
  return false;
}

const channel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("chatty-platform-config")
    : null;
channel?.unref?.();

const broadcastConfig = (payload) => {
  try {
    channel?.postMessage({ type: "PUBLIC_CONFIG_UPDATED", payload });
  } catch {
    void 0;
  }
};

export function getRetryBackoffDelayMs(retryCount = 0) {
  const step = Math.max(0, Number(retryCount) || 0);
  return Math.min(30000, Math.round(5000 * Math.pow(2, Math.min(step, 4))));
}

export const usePlatformConfigStore = create((set, get) => ({
  config: DEFAULT_PUBLIC_CONFIG,
  status: "loading", // "loading" | "ready" | "error"
  loaded: false,
  loading: true,
  retrying: false,
  retryCount: 0,
  error: null,

  fetchPublicConfig: async ({ force = false, isRetry = false } = {}) => {
    const now = Date.now();
    if (!force && inFlightPromise) {
      return inFlightPromise;
    }
    if (!force && get().loaded && now - lastFetchAt < 1000) {
      return get().config;
    }

    set((state) => ({
      loading: true,
      retrying: isRetry || state.status === "error",
      error: state.status === "error" ? state.error : null,
      status: state.loaded
        ? state.status
        : state.status === "error"
          ? "error"
          : "loading",
    }));

    inFlightPromise = axiosInstance
      .get("/settings/public", {
        params: { _t: Date.now() },
        ...(typeof fetch === "function"
          ? { adapter: "fetch", fetchOptions: { cache: "no-store" } }
          : {}),
      })
      .then((res) => {
        const rawSettings = res?.data?.data?.settings;
        if (rawSettings && typeof rawSettings === "object") {
          const settings = normalizePublicConfig(rawSettings);
          const currentState = get();
          if (isStaleConfigVersion(currentState, settings)) {
            return currentState.config;
          }
          const merged = {
            ...DEFAULT_PUBLIC_CONFIG,
            ...settings,
            maintenanceMode: Boolean(settings.maintenanceMode),
            registrationEnabled: settings.registrationEnabled === true,
            aiAssistantEnabled: settings.aiAssistantEnabled !== false,
            storiesEnabled: settings.storiesEnabled !== false,
            callsEnabled: settings.callsEnabled !== false,
          };
          lastFetchAt = Date.now();
          set({
            config: merged,
            status: "ready",
            loaded: true,
            loading: false,
            retrying: false,
            retryCount: 0,
            error: null,
          });
          return merged;
        }
        throw new Error("Invalid public configuration payload.");
      })
      .catch((err) => {
        const message =
          err?.response?.data?.message ||
          err?.message ||
          "Unable to load platform status.";
        set((state) => ({
          status: state.loaded ? state.status : "error",
          loading: false,
          retrying: false,
          retryCount: state.retryCount + 1,
          error: message,
        }));
        return null;
      })
      .finally(() => {
        inFlightPromise = null;
      });

    return inFlightPromise;
  },

  applyPublicConfig: (next, { broadcast = true } = {}) => {
    if (!next || typeof next !== "object") return;
    const normalized = normalizePublicConfig(next);
    set((state) => {
      if (isStaleConfigVersion(state, normalized)) {
        return state;
      }
      const merged = {
        ...state.config,
        ...normalized,
        ...(normalized.maintenanceMode !== undefined
          ? { maintenanceMode: Boolean(normalized.maintenanceMode) }
          : {}),
        ...(normalized.registrationEnabled !== undefined
          ? { registrationEnabled: normalized.registrationEnabled === true }
          : {}),
        ...(normalized.callsEnabled !== undefined
          ? { callsEnabled: normalized.callsEnabled !== false }
          : {}),
      };
      if (broadcast) {
        broadcastConfig(merged);
      }
      const isComplete =
        merged.maintenanceMode !== null && merged.registrationEnabled !== null;
      return {
        config: merged,
        status: isComplete ? "ready" : state.status,
        loaded: isComplete ? true : state.loaded,
        loading: false,
        retrying: false,
        retryCount: isComplete ? 0 : state.retryCount,
        error: null,
      };
    });
  },

  setMaintenanceFromResponse: (message, endAt = undefined) => {
    set((state) => {
      const next = {
        ...state.config,
        maintenanceMode: true,
        ...(typeof message === "string" && message.trim()
          ? { maintenanceMessage: message.trim() }
          : {}),
        ...(endAt !== undefined
          ? { maintenanceEndAt: endAt || null }
          : {}),
      };
      return {
        config: next,
        loading: false,
      };
    });
    get().fetchPublicConfig({ force: true });
  },

  setRegistrationDisabledFromResponse: () => {
    set((state) => {
      const next = {
        ...state.config,
        registrationEnabled: false,
      };
      broadcastConfig(next);
      return {
        config: next,
        status: "ready",
        loaded: true,
        loading: false,
      };
    });
    get().fetchPublicConfig({ force: true });
  },
}));

if (channel) {
  channel.onmessage = (event) => {
    if (event?.data?.type === "PUBLIC_CONFIG_UPDATED" && event.data.payload) {
      usePlatformConfigStore
        .getState()
        .applyPublicConfig(event.data.payload, { broadcast: false });
    }
  };
}
