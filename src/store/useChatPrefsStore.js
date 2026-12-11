/**
 * useChatPrefsStore — backend-authoritative chat UI preferences.
 *
 * Three booleans mirror identical fields in the User MongoDB document:
 *   enterToSend  (default true)  — Enter sends, Shift+Enter newlines
 *   largeEmoji   (default true)  — emoji-only messages render large
 *   autoScroll   (default true)  — auto-scroll when near the bottom
 *
 * Pattern:
 *  • optimistic local update
 *  • PATCH to /users/chat-prefs
 *  • partial update safety (updating one key does not overwrite another)
 *  • revert key on failure
 *  • init from the authUser object (fetched on login / checkAuth)
 */
import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";

const CHAT_PREF_KEYS = ["enterToSend", "largeEmoji", "autoScroll"];

export const DEFAULT_PREFS = {
  enterToSend: true,
  largeEmoji: true,
  autoScroll: true,
};

let pendingSaves = 0;
let fetchSequence = 0;
let mutationSequence = 0;
const keyRevision = Object.fromEntries(CHAT_PREF_KEYS.map((key) => [key, 0]));

const normalizeSnapshot = (raw) => {
  const value = raw && typeof raw === "object" ? raw : {};
  return {
    prefs: {
      enterToSend: value.enterToSend !== undefined ? Boolean(value.enterToSend) : DEFAULT_PREFS.enterToSend,
      largeEmoji: value.largeEmoji !== undefined ? Boolean(value.largeEmoji) : DEFAULT_PREFS.largeEmoji,
      autoScroll: value.autoScroll !== undefined ? Boolean(value.autoScroll) : DEFAULT_PREFS.autoScroll,
    },
    version: Number.isFinite(Number(value.version)) ? Math.max(0, Number(value.version)) : 0,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : null,
  };
};

export const useChatPrefsStore = create((set, get) => ({
  prefs: DEFAULT_PREFS,
  version: 0,
  updatedAt: null,
  activeUserId: null,
  isLoading: false,
  isSaving: false,

  /** Fetch from server. Called once when Settings page mounts. */
  fetchChatPrefs: async () => {
    const sequence = ++fetchSequence;
    set({ isLoading: true });
    try {
      const res = await axiosInstance.get("/users/chat-prefs");
      if (sequence === fetchSequence) get().applySnapshot(res?.data?.data ?? {});
    } catch (err) {
      console.error("[chatPrefs] fetch failed:", err?.message);
    } finally {
      if (sequence === fetchSequence) set({ isLoading: false });
    }
  },

  applySnapshot: (raw, options = {}) => {
    const snapshot = normalizeSnapshot(raw);
    const state = get();
    if (snapshot.version < state.version) return false;
    const prefs = { ...snapshot.prefs };
    if (options.revisionsAtStart) {
      for (const key of CHAT_PREF_KEYS) {
        if (keyRevision[key] > options.revisionsAtStart[key]) prefs[key] = state.prefs[key];
      }
    }
    set({ prefs, version: snapshot.version, updatedAt: snapshot.updatedAt });
    return true;
  },

  applyRemoteUpdate: (payload) => {
    const eventUserId = payload?.userId ? String(payload.userId) : "";
    const authUser = get().activeUserId;
    if (!eventUserId || (authUser && authUser !== eventUserId)) return false;
    fetchSequence += 1;
    set({ isLoading: false });
    get().applySnapshot({
      ...(payload?.preferences ?? {}),
      version: payload?.version,
      updatedAt: payload?.updatedAt,
    });
    return true;
  },

  /**
   * Persist one preference key.
   * Optimistically updates the store; reverts only that key on server failure.
   */
  setChatPref: async (key, value) => {
    if (!CHAT_PREF_KEYS.includes(key)) return;
    if (typeof value !== "boolean") return;

    const before = get();
    const prevValue = before.prefs[key];
    const startVersion = before.version;
    const requestUserId = before.activeUserId;
    const revisionsAtStart = { ...keyRevision };
    const revision = ++mutationSequence;
    keyRevision[key] = revision;

    // Optimistic update
    set((state) => ({ prefs: { ...state.prefs, [key]: value } }));

    pendingSaves += 1;
    set({ isSaving: true });
    try {
      const res = await axiosInstance.patch("/users/chat-prefs", { [key]: value });
      const saved = res?.data?.data ?? {};
      if (get().activeUserId === requestUserId) get().applySnapshot(saved, { revisionsAtStart });
    } catch (err) {
      if (get().activeUserId === requestUserId && keyRevision[key] === revision && get().version <= startVersion) {
        set((state) => ({ prefs: { ...state.prefs, [key]: prevValue } }));
      }
      if (get().activeUserId === requestUserId) {
        toast.error(err?.response?.data?.message || "Failed to save chat preference.");
      }
    } finally {
      pendingSaves = Math.max(0, pendingSaves - 1);
      set({ isSaving: pendingSaves > 0 });
    }
  },

  /** Batch update multiple preferences simultaneously */
  setChatPrefs: async (updates) => {
    if (!updates || typeof updates !== "object" || Array.isArray(updates)) return;

    const validUpdates = {};
    for (const [k, v] of Object.entries(updates)) {
      if (CHAT_PREF_KEYS.includes(k) && typeof v === "boolean") {
        validUpdates[k] = v;
      }
    }
    if (!Object.keys(validUpdates).length) return;

    const before = get();
    const prevPrefs = { ...before.prefs };
    const startVersion = before.version;
    const requestUserId = before.activeUserId;
    const revisionsAtStart = { ...keyRevision };
    const requestRevisions = {};
    for (const key of Object.keys(validUpdates)) {
      const revision = ++mutationSequence;
      keyRevision[key] = revision;
      requestRevisions[key] = revision;
    }
    set((state) => ({ prefs: { ...state.prefs, ...validUpdates } }));

    pendingSaves += 1;
    set({ isSaving: true });
    try {
      const res = await axiosInstance.patch("/users/chat-prefs", validUpdates);
      const saved = res?.data?.data ?? {};
      if (get().activeUserId === requestUserId) get().applySnapshot(saved, { revisionsAtStart });
    } catch (err) {
      if (get().activeUserId === requestUserId && get().version <= startVersion) {
        set((state) => {
          const prefs = { ...state.prefs };
          for (const key of Object.keys(requestRevisions)) {
            if (keyRevision[key] === requestRevisions[key]) prefs[key] = prevPrefs[key];
          }
          return { prefs };
        });
      }
      if (get().activeUserId === requestUserId) {
        toast.error(err?.response?.data?.message || "Failed to save chat preferences.");
      }
    } finally {
      pendingSaves = Math.max(0, pendingSaves - 1);
      set({ isSaving: pendingSaves > 0 });
    }
  },

  /**
   * Initialise from the authUser object (returned by login / checkAuth).
   * Called by useAuthStore so no extra network request is needed on first load.
   */
  initFromUser: (user) => {
    if (!user) return;
    const userId = String(user._id ?? user.id ?? "");
    if (get().activeUserId && userId && get().activeUserId !== userId) {
      fetchSequence += 1;
      pendingSaves = 0;
      for (const key of CHAT_PREF_KEYS) keyRevision[key] = 0;
    }
    const snapshot = normalizeSnapshot(user);
    if (snapshot.version < get().version && get().activeUserId === userId) return;
    set({
      prefs: snapshot.prefs,
      version: snapshot.version,
      updatedAt: snapshot.updatedAt,
      activeUserId: userId || get().activeUserId,
    });
  },

  /** Clean reset (used on logout) */
  reset: () => {
    fetchSequence += 1;
    pendingSaves = 0;
    for (const key of CHAT_PREF_KEYS) keyRevision[key] = 0;
    set({ prefs: DEFAULT_PREFS, version: 0, updatedAt: null, activeUserId: null, isLoading: false, isSaving: false });
  },
}));
