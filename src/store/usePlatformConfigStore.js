import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";

const DEFAULT_PUBLIC_CONFIG = {
  maintenanceMode: false,
  maintenanceMessage: "Chatty is undergoing scheduled maintenance.",
  registrationEnabled: true,
  aiAssistantEnabled: true,
  storiesEnabled: true,
  callsEnabled: true,
  maxGroupSize: 256,
  configVersion: 1,
};

export const usePlatformConfigStore = create((set) => ({
  config: DEFAULT_PUBLIC_CONFIG,
  loaded: false,

  fetchPublicConfig: async () => {
    try {
      const res = await axiosInstance.get("/settings/public");
      const settings = res?.data?.data?.settings;
      if (settings && typeof settings === "object") {
        set({
          config: { ...DEFAULT_PUBLIC_CONFIG, ...settings },
          loaded: true,
        });
      }
    } catch {
      // Keep safe defaults on transient failure; backend remains authoritative
    }
  },

  applyPublicConfig: (next) => {
    if (!next || typeof next !== "object") return;
    set((state) => ({
      config: { ...state.config, ...next },
      loaded: true,
    }));
  },

  setMaintenanceFromResponse: (message) => {
    set((state) => ({
      config: {
        ...state.config,
        maintenanceMode: true,
        maintenanceMessage:
          typeof message === "string" && message.trim()
            ? message.trim()
            : state.config.maintenanceMessage,
      },
      loaded: true,
    }));
  },
}));
