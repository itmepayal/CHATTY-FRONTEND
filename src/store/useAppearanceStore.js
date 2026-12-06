import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";
import { THEME } from "../constants/index.js";

const VALID_THEMES = new Set(THEME);

export const APPEARANCE_DEFAULTS = {
  theme: "light",
  fontSize: "md",
  bubbleStyle: "rounded",
  density: "comfortable",
  showTimestamps: true,
  timeFormat: "12h",
};

const VALID_VALUES = {
  theme: VALID_THEMES,
  fontSize: new Set(["sm", "md", "lg"]),
  bubbleStyle: new Set(["rounded", "soft", "sharp"]),
  density: new Set(["comfortable", "compact", "cozy"]),
  showTimestamps: new Set([true, false]),
  timeFormat: new Set(["12h", "24h"]),
};

const THEME_CACHE_PREFIX = "chatty-theme:";
const PENDING_THEME_PREFIX = "chatty-theme-pending:";
let activeUserId = null;
let fetchSequence = 0;

const getCachedTheme = (userId = activeUserId) => {
  if (!userId) return APPEARANCE_DEFAULTS.theme;
  try {
    const t = localStorage.getItem(`${THEME_CACHE_PREFIX}${userId}`);
    return VALID_THEMES.has(t) ? t : APPEARANCE_DEFAULTS.theme;
  } catch {
    return APPEARANCE_DEFAULTS.theme;
  }
};

const revisions = Object.fromEntries(
  Object.keys(APPEARANCE_DEFAULTS).map((key) => [key, 0]),
);
const saveQueues = Object.create(null);
let confirmedAppearance = { ...APPEARANCE_DEFAULTS, theme: getCachedTheme() };
let pendingSaves = 0;

export const applyTheme = (theme, userId = activeUserId) => {
  if (!VALID_THEMES.has(theme)) return;
  document.documentElement.setAttribute("data-theme", theme);
  try {
    if (userId) localStorage.setItem(`${THEME_CACHE_PREFIX}${userId}`, theme);
  } catch {
    // Local storage may be unavailable in restricted browser contexts.
  }
};

const queueSave = (key, value) => {
  const userId = activeUserId;
  const queueKey = `${userId ?? "anonymous"}:${key}`;
  const request = (saveQueues[queueKey] ?? Promise.resolve())
    .catch(() => {})
    .then(() => {
      if (userId && activeUserId !== userId) throw new Error("Appearance update belongs to a previous account.");
      return axiosInstance.patch("/users/appearance", { [key]: value });
    });
  saveQueues[queueKey] = request;
  return request;
};

export const useAppearanceStore = create((set, get) => ({
  appearance: { ...APPEARANCE_DEFAULTS, theme: getCachedTheme() },
  isLoading: false,
  isSaving: false,

  fetchAppearance: async () => {
    const requestSequence = ++fetchSequence;
    const requestUserId = activeUserId;
    set({ isLoading: true });
    try {
      if (requestUserId) {
        let pendingTheme = null;
        try {
          pendingTheme = localStorage.getItem(`${PENDING_THEME_PREFIX}${requestUserId}`);
        } catch {
          // Continue with the server read when local storage is unavailable.
        }
        if (VALID_THEMES.has(pendingTheme)) {
          set({ appearance: { ...get().appearance, theme: pendingTheme } });
          applyTheme(pendingTheme, requestUserId);
          try {
            const pendingRes = await axiosInstance.patch("/users/appearance", { theme: pendingTheme });
            if (requestSequence !== fetchSequence || requestUserId !== activeUserId) return;
            const saved = pendingRes?.data?.data?.appearance ?? pendingRes?.data?.data ?? {};
            const merged = { ...confirmedAppearance, ...saved, theme: saved.theme ?? pendingTheme };
            confirmedAppearance = merged;
            set({ appearance: merged });
            applyTheme(merged.theme, requestUserId);
            localStorage.removeItem(`${PENDING_THEME_PREFIX}${requestUserId}`);
            return;
          } catch (err) {
            if (!err?.response) return;
            try {
              localStorage.removeItem(`${PENDING_THEME_PREFIX}${requestUserId}`);
            } catch {
              // Ignore cache cleanup failures; the server remains authoritative.
            }
            set({ appearance: { ...get().appearance, theme: confirmedAppearance.theme } });
            applyTheme(confirmedAppearance.theme, requestUserId);
          }
        }
      }
      const res = await axiosInstance.get("/users/appearance", {
        withCredentials: true,
      });
      if (requestSequence !== fetchSequence || requestUserId !== activeUserId) return;
      const data = res?.data?.data?.appearance ?? res?.data?.data ?? {};
      if (data.density === "cozy") data.density = "comfortable";
      const merged = { ...APPEARANCE_DEFAULTS, ...data };
      confirmedAppearance = merged;
      set({ appearance: merged });
      applyTheme(merged.theme);
    } catch (err) {
      if (requestSequence === fetchSequence && requestUserId === activeUserId) {
        console.error("[appearance] fetch failed:", err?.message);
      }
    } finally {
      if (requestSequence === fetchSequence) set({ isLoading: false });
    }
  },

  setAppearance: async (key, value) => {
    let normalized = value;
    if (key === "density" && normalized === "cozy") {
      normalized = "comfortable";
    }
    if (!VALID_VALUES[key]?.has(normalized)) return;

    const revision = ++revisions[key];
    const userId = activeUserId;

    set({ appearance: { ...get().appearance, [key]: normalized } });
    if (key === "theme") applyTheme(normalized);

    pendingSaves += 1;
    set({ isSaving: true });
    try {
      const res = await queueSave(key, normalized);
      const saved = res?.data?.data?.appearance ?? res?.data?.data ?? {};
      if (activeUserId === userId && revisions[key] === revision) {
        const savedVal = saved[key] === "cozy" ? "comfortable" : (saved[key] ?? normalized);
        confirmedAppearance = {
          ...confirmedAppearance,
          [key]: savedVal,
        };
        const appearance = {
          ...get().appearance,
          [key]: confirmedAppearance[key],
        };
        set({ appearance });
        if (key === "theme") applyTheme(appearance.theme);
        if (key === "theme" && userId) {
          try {
            localStorage.removeItem(`${PENDING_THEME_PREFIX}${userId}`);
          } catch {
            // Ignore local cache cleanup failures after a successful save.
          }
        }
      }
    } catch (err) {
      if (activeUserId === userId && revisions[key] === revision) {
        if (key === "theme" && userId && !err?.response) {
          try {
            localStorage.setItem(`${PENDING_THEME_PREFIX}${userId}`, normalized);
          } catch {
            // Keep the optimistic theme in memory when cache writes fail.
          }
          toast.info("Theme saved offline. It will sync when you reconnect.");
          return;
        }
        const appearance = {
          ...get().appearance,
          [key]: confirmedAppearance[key],
        };
        set({ appearance });
        if (key === "theme") applyTheme(appearance.theme);
        toast.error(
          err?.response?.data?.message || "Failed to save appearance setting.",
        );
      }
    } finally {
      pendingSaves = Math.max(0, pendingSaves - 1);
      set({ isSaving: pendingSaves > 0 });
    }
  },

  resetAppearance: async () => {
    const userId = activeUserId;
    Object.keys(revisions).forEach((k) => revisions[k]++);

    const previous = { ...confirmedAppearance };
    const defaults = { ...APPEARANCE_DEFAULTS };
    set({ appearance: defaults });
    applyTheme(defaults.theme);

    pendingSaves += 1;
    set({ isSaving: true });
    try {
      const res = await axiosInstance.patch("/users/appearance", defaults);
      if (activeUserId !== userId) return;
      const saved = res?.data?.data?.appearance ?? res?.data?.data ?? {};
      confirmedAppearance = { ...defaults, ...saved };
      if (userId) {
        try {
          localStorage.removeItem(`${PENDING_THEME_PREFIX}${userId}`);
        } catch {
          // Ignore local cache cleanup failures after a successful reset.
        }
      }
      set({ appearance: confirmedAppearance });
      applyTheme(confirmedAppearance.theme);
    } catch (err) {
      if (activeUserId !== userId) return;
      confirmedAppearance = previous;
      set({ appearance: previous });
      applyTheme(previous.theme);
      toast.error(err?.response?.data?.message || "Couldn't reset appearance.");
    } finally {
      pendingSaves = Math.max(0, pendingSaves - 1);
      set({ isSaving: pendingSaves > 0 });
    }
  },

  reset: () => {
    fetchSequence++;
    const previousUserId = activeUserId;
    activeUserId = null;
    if (previousUserId) {
      try {
        localStorage.removeItem(`${THEME_CACHE_PREFIX}${previousUserId}`);
        localStorage.removeItem(`${PENDING_THEME_PREFIX}${previousUserId}`);
      } catch {
        // Ignore unavailable local storage during logout.
      }
    }
    Object.keys(revisions).forEach((k) => revisions[k]++);
    Object.keys(saveQueues).forEach((k) => delete saveQueues[k]);
    const theme = APPEARANCE_DEFAULTS.theme;
    confirmedAppearance = { ...APPEARANCE_DEFAULTS, theme };
    pendingSaves = 0;
    set({
      appearance: { ...APPEARANCE_DEFAULTS, theme },
      isSaving: false,
      isLoading: false,
    });
    document.documentElement.setAttribute("data-theme", theme);
  },

  applyRemoteAppearance: (raw) => {
    const data = raw?.appearance ?? raw;
    if (!data || typeof data !== "object") return;
    const rawTheme = data.theme;
    if (!VALID_THEMES.has(rawTheme)) return;
    if (activeUserId) {
      try {
        if (localStorage.getItem(`${PENDING_THEME_PREFIX}${activeUserId}`)) return;
      } catch {
        // Use the incoming appearance if pending state cannot be read locally.
      }
    }
    const merged = {
      ...confirmedAppearance,
      ...data,
      theme: rawTheme,
    };
    confirmedAppearance = merged;
    set({ appearance: merged });
    applyTheme(merged.theme);
    if (activeUserId) {
      try {
        localStorage.setItem(`${THEME_CACHE_PREFIX}${activeUserId}`, merged.theme);
      } catch {
        // The server remains authoritative when local caching is unavailable.
      }
    }
  },

  initFromUser: (user) => {
    if (!user) return;

    const nextUserId = String(user._id ?? user.id ?? "");
    if (nextUserId && nextUserId !== activeUserId) {
      fetchSequence++;
      const previousUserId = activeUserId;
      activeUserId = nextUserId;
      if (previousUserId) {
        try {
          localStorage.removeItem(`${THEME_CACHE_PREFIX}${previousUserId}`);
          localStorage.removeItem(`${PENDING_THEME_PREFIX}${previousUserId}`);
        } catch {
          // Ignore unavailable local storage during account switching.
        }
      }
      Object.keys(revisions).forEach((key) => revisions[key]++);
      Object.keys(saveQueues).forEach((key) => delete saveQueues[key]);
    }

    const rawTheme = user.theme ?? user.appearanceTheme;
    if (rawTheme === undefined) {
      get().fetchAppearance();
      return;
    }

    const rawFontSize = user.fontSize ?? user.appearanceFontSize;
    const rawBubbleStyle = user.bubbleStyle ?? user.appearanceBubbleStyle;
    const rawDensity = user.density ?? user.appearanceDensity;
    const rawTimestamps = user.showTimestamps ?? user.appearanceTimestamps;
    const rawTimeFormat = user.timeFormat ?? user.appearanceTimeFormat;

    const normalizedDensity =
      rawDensity === "cozy" ? "comfortable" : rawDensity;

    const merged = {
      theme: VALID_THEMES.has(rawTheme)
        ? rawTheme
        : APPEARANCE_DEFAULTS.theme,
      fontSize: VALID_VALUES.fontSize.has(rawFontSize)
        ? rawFontSize
        : APPEARANCE_DEFAULTS.fontSize,
      bubbleStyle: VALID_VALUES.bubbleStyle.has(rawBubbleStyle)
        ? rawBubbleStyle
        : APPEARANCE_DEFAULTS.bubbleStyle,
      density: VALID_VALUES.density.has(normalizedDensity)
        ? (normalizedDensity === "cozy" ? "comfortable" : normalizedDensity)
        : APPEARANCE_DEFAULTS.density,
      showTimestamps: rawTimestamps !== false,
      timeFormat: VALID_VALUES.timeFormat.has(rawTimeFormat)
        ? rawTimeFormat
        : APPEARANCE_DEFAULTS.timeFormat,
    };
    confirmedAppearance = merged;
    set({ appearance: merged });
    applyTheme(merged.theme);
    get().fetchAppearance();
  },
}));
