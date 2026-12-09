import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";
import { useAuthStore } from "./useAuthStore.js";
import { getBrowserDeviceId, loadLocalConfig } from "../lib/appLockStorage.js";

export const PRIVACY_BOOL_KEYS = [
  "showOnlineStatus",
  "readReceipts",
  "typingIndicator",
  "silenceUnknownCallers",
  "appLockEnabled",
];

export const PRIVACY_VIS_KEYS = [
  "lastSeenVisibility",
  "onlineStatusVisibility",
  "profilePhotoVisibility",
  "aboutVisibility",
  "statusVisibility",
  "groupAddPermission",
  "whoCanAddMeToGroups",
];

export const PRIVACY_ARRAY_KEYS = [
  "lastSeenExceptions",
  "profilePhotoExceptions",
  "aboutExceptions",
  "statusExceptions",
  "statusIncluded",
  "groupAddExceptions",
  "lockedChats",
];

export const VALID_VISIBILITY = [
  "everyone",
  "contacts",
  "contacts_except",
  "nobody",
  "same_as_last_seen",
  "only_share_with",
];

export const DEFAULT_PRIVACY = {
  showOnlineStatus: true,
  onlineStatusVisibility: "everyone",
  readReceipts: true,
  typingIndicator: true,
  silenceUnknownCallers: false,
  appLockEnabled: false,
  chatLockEnabled: false,
  appLockTimeout: "immediately",
  lastSeenVisibility: "everyone",
  profilePhotoVisibility: "everyone",
  aboutVisibility: "everyone",
  statusVisibility: "contacts",
  groupAddPermission: "everyone",
  badgeVisibility: "public",
  version: 1,
  updatedAt: null,
  lastSeenExceptions: [],
  profilePhotoExceptions: [],
  aboutExceptions: [],
  statusExceptions: [],
  statusIncluded: [],
  groupAddExceptions: [],
  lockedChats: [],
};

const toList = (arr) => (Array.isArray(arr) ? arr.map(String) : []);

export const cleanPrivacy = (p = {}) => {
  const onlineStatusVisibility =
    p.onlineStatusVisibility ??
    (p.showOnlineStatus === false ? "nobody" : "everyone");
  return {
    showOnlineStatus: onlineStatusVisibility !== "nobody",
    onlineStatusVisibility,
    readReceipts: p.readReceipts !== false,
    typingIndicator: p.typingIndicator !== false,
    silenceUnknownCallers: Boolean(p.silenceUnknownCallers),
    appLockEnabled: Boolean(p.appLockEnabled),
    chatLockEnabled: Boolean(p.chatLockEnabled),
    appLockTimeout: p.appLockTimeout || "immediately",
    lastSeenVisibility: p.lastSeenVisibility ?? "everyone",
    profilePhotoVisibility: p.profilePhotoVisibility ?? "everyone",
    aboutVisibility: p.aboutVisibility ?? "everyone",
    statusVisibility: p.statusVisibility ?? "contacts",
    groupAddPermission: p.groupAddPermission ?? "everyone",
    badgeVisibility: ["public", "contacts", "private"].includes(p.badgeVisibility)
      ? p.badgeVisibility
      : "public",
    version: Number(p.version ?? p.privacyVersion ?? 1) || 1,
    updatedAt: p.updatedAt || p.privacyUpdatedAt || null,
    lastSeenExceptions: toList(p.lastSeenExceptions),
    profilePhotoExceptions: toList(p.profilePhotoExceptions),
    aboutExceptions: toList(p.aboutExceptions),
    statusExceptions: toList(p.statusExceptions),
    statusIncluded: toList(p.statusIncluded),
    groupAddExceptions: toList(p.groupAddExceptions),
    lockedChats: toList(p.lockedChats),
  };
};

let storeEpoch = 0;
let privacyChannel = null;

const getPrivacyBroadcastChannel = () => {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!privacyChannel) {
    try {
      privacyChannel = new BroadcastChannel("chatty-privacy-sync");
      privacyChannel.onmessage = (event) => {
        const msg = event?.data;
        if (msg?.type === "PRIVACY_SYNC" && msg.payload) {
          usePrivacyStore
            .getState()
            .applyRemotePrivacy(msg.payload, { fromBroadcast: true });
        }
      };
    } catch {
      return null;
    }
  }
  return privacyChannel;
};

const unwrapPrivacyPayload = (raw) => {
  if (!raw || typeof raw !== "object") return { data: null, version: 0, updatedAtMs: 0 };
  const body =
    raw.settings && typeof raw.settings === "object" ? raw.settings : raw;
  const version = Number(raw.version ?? body.version ?? body.privacyVersion ?? 0) || 0;
  const rawTs = raw.updatedAt ?? body.updatedAt ?? body.privacyUpdatedAt ?? null;
  const parsedTs = rawTs ? Date.parse(String(rawTs)) : 0;
  return {
    data: body,
    version,
    updatedAtMs: Number.isFinite(parsedTs) ? parsedTs : 0,
  };
};

export const usePrivacyStore = create((set, get) => ({
  privacy: DEFAULT_PRIVACY,
  privacyVersion: 0,
  lastUpdatedAt: 0,
  savingCount: 0,
  isLoading: false,
  isSaving: false,

  resetPrivacy: () => {
    storeEpoch += 1;
    set({
      privacy: { ...DEFAULT_PRIVACY },
      privacyVersion: 0,
      lastUpdatedAt: 0,
      savingCount: 0,
      isLoading: false,
      isSaving: false,
    });
  },

  applyRemotePrivacy: (incoming, opts = {}) => {
    if (!incoming || typeof incoming !== "object") return false;
    const { data, version, updatedAtMs } = unwrapPrivacyPayload(incoming);
    if (!data) return false;

    const currentVersion = get().privacyVersion || 0;
    const currentUpdatedAt = get().lastUpdatedAt || 0;
    if (version > 0 && currentVersion > 0) {
      if (version < currentVersion) return false;
      if (
        version === currentVersion &&
        updatedAtMs > 0 &&
        currentUpdatedAt > 0 &&
        updatedAtMs < currentUpdatedAt
      ) {
        return false;
      }
    } else if (updatedAtMs > 0 && currentUpdatedAt > 0 && updatedAtMs < currentUpdatedAt) {
      return false;
    }

    const epoch = storeEpoch;
    const prevLocked = get().privacy?.lockedChats || [];
    const nextLocked =
      data.lockedChats !== undefined ? toList(data.lockedChats) : prevLocked;

    const authUser = useAuthStore.getState().authUser;
    const uid = authUser?._id ?? authUser?.id ?? data?._id ?? data?.id;
    const localCfg = uid ? loadLocalConfig(String(uid)) : null;
    const localAppLockActive = Boolean(
      localCfg?.enabled === true && localCfg?.verifier,
    );

    const merged = cleanPrivacy({
      ...get().privacy,
      ...data,
      lockedChats: nextLocked,
      appLockEnabled: localAppLockActive,
      appLockTimeout: localCfg?.timeout || data.appLockTimeout || "immediately",
    });

    set({
      privacy: merged,
      privacyVersion: Math.max(currentVersion, version || merged.version || 0),
      lastUpdatedAt: Math.max(currentUpdatedAt, updatedAtMs || 0),
    });

    if (merged.badgeVisibility) {
      import("./useBadgeStore.js")
        .then(({ useBadgeStore }) => {
          useBadgeStore
            .getState()
            .syncVisibilityFromRemote?.(merged.badgeVisibility);
        })
        .catch(() => {});
    }

    if (!opts.fromBroadcast) {
      try {
        getPrivacyBroadcastChannel()?.postMessage({
          type: "PRIVACY_SYNC",
          payload: {
            settings: merged,
            version: Math.max(currentVersion, version || merged.version || 0),
            updatedAt: merged.updatedAt,
          },
        });
      } catch {
        /* ignore BroadcastChannel unavailable */
      }
    }

    import("./useAppLockStore.js")
      .then(({ useAppLockStore }) => {
        if (epoch !== storeEpoch) return;
        const currentAuth = useAuthStore.getState().authUser;
        const resolvedUid =
          currentAuth?._id ?? currentAuth?.id ?? data?._id ?? data?.id;
        if (resolvedUid && useAppLockStore.getState().activeUserId !== String(resolvedUid)) {
          useAppLockStore.getState().initAppLock(merged, String(resolvedUid));
        }
      })
      .catch(() => {});

    if (merged.typingIndicator === false) {
      import("./useChatStore.js")
        .then(({ useChatStore }) => {
          useChatStore.getState().emitTyping(false);
        })
        .catch(() => {});
      import("./useGroupStore.js")
        .then(({ useGroupStore }) => {
          useGroupStore.getState().emitTyping(false);
        })
        .catch(() => {});
    }
    return true;
  },

  fetchPrivacy: async () => {
    const epoch = storeEpoch;
    getPrivacyBroadcastChannel();
    set({ isLoading: true });
    try {
      const deviceId = getBrowserDeviceId();
      const res = await axiosInstance.get("/users/privacy", {
        params: { deviceId },
      });
      if (epoch !== storeEpoch) return;
      const data = res?.data?.data ?? {};
      const next = cleanPrivacy(data);
      const nextVersion = Number(data.version || next.version || 0);
      const nextTs = data.updatedAt ? Date.parse(String(data.updatedAt)) || 0 : 0;
      const curVersion = get().privacyVersion || 0;
      if (nextVersion > 0 && curVersion > 0 && nextVersion < curVersion) {
        return;
      }
      set({
        privacy: next,
        privacyVersion: Math.max(curVersion, nextVersion),
        lastUpdatedAt: Math.max(get().lastUpdatedAt || 0, nextTs),
      });
      if (next.badgeVisibility) {
        import("./useBadgeStore.js")
          .then(({ useBadgeStore }) => {
            useBadgeStore
              .getState()
              .syncVisibilityFromRemote?.(next.badgeVisibility);
          })
          .catch(() => {});
      }
      import("./useAppLockStore.js")
        .then(({ useAppLockStore }) => {
          if (epoch !== storeEpoch) return;
          const authUser = useAuthStore.getState().authUser;
          const uid = authUser?._id ?? authUser?.id;
          if (uid && useAppLockStore.getState().activeUserId !== String(uid)) {
            useAppLockStore.getState().initAppLock(next, String(uid));
          }
        })
        .catch(() => {});
    } catch (err) {
      console.error("[privacy] fetch failed:", err?.message);
    } finally {
      set({ isLoading: false });
    }
  },

  setPrivacy: async (keyOrPatch, value) => {
    let patch = {};
    if (typeof keyOrPatch === "string") {
      patch = { [keyOrPatch]: value };
    } else if (typeof keyOrPatch === "object" && keyOrPatch !== null) {
      patch = { ...keyOrPatch };
    } else {
      return false;
    }

    const prev = get().privacy;
    const prevVersion = get().privacyVersion || 0;
    const next = { ...prev, ...patch };
    const nextSavingCount = (get().savingCount || 0) + 1;
    set({ privacy: next, savingCount: nextSavingCount, isSaving: true });

    try {
      const res = await axiosInstance.patch("/users/privacy", patch);
      const saved = res?.data?.data ?? {};
      const cleaned = cleanPrivacy(saved);
      const savedVersion = Number(saved.version || cleaned.version || 0);
      const savedTs = saved.updatedAt ? Date.parse(String(saved.updatedAt)) || 0 : 0;
      if (savedVersion === 0 || savedVersion >= (get().privacyVersion || 0)) {
        set({
          privacy: cleaned,
          privacyVersion: Math.max(get().privacyVersion || 0, savedVersion),
          lastUpdatedAt: Math.max(get().lastUpdatedAt || 0, savedTs),
        });
        try {
          getPrivacyBroadcastChannel()?.postMessage({
            type: "PRIVACY_SYNC",
            payload: {
              settings: cleaned,
              version: savedVersion || prevVersion,
              updatedAt: cleaned.updatedAt,
            },
          });
        } catch {
          /* ignore BroadcastChannel unavailable */
        }
      }
      return true;
    } catch (err) {
      set({ privacy: prev });
      toast.error(
        err?.response?.data?.message || "Failed to save privacy setting.",
      );
      return false;
    } finally {
      const rem = Math.max(0, (get().savingCount || 1) - 1);
      set({ savingCount: rem, isSaving: rem > 0 });
    }
  },

  updateExceptions: async (key, ids = []) => {
    return get().setPrivacy(key, ids);
  },

  updateMultiplePrivacy: async (updates = {}) => {
    const valid = {};
    for (const [k, v] of Object.entries(updates)) {
      if (PRIVACY_BOOL_KEYS.includes(k) && typeof v === "boolean") {
        valid[k] = v;
      } else if (PRIVACY_VIS_KEYS.includes(k) && VALID_VISIBILITY.includes(v)) {
        valid[k] = v;
      } else if (PRIVACY_ARRAY_KEYS.includes(k) && Array.isArray(v)) {
        valid[k] = v;
      } else if (k === "appLockTimeout") {
        valid[k] = v;
      }
    }

    if (!Object.keys(valid).length) return;

    const prev = get().privacy;
    const next = { ...prev, ...valid };

    set({ privacy: next, isSaving: true });

    try {
      const res = await axiosInstance.patch("/users/privacy", valid);
      const saved = res?.data?.data ?? {};
      const cleaned = cleanPrivacy(saved);
      const savedVersion = Number(saved.version || cleaned.version || 0);
      set({
        privacy: cleaned,
        privacyVersion: Math.max(get().privacyVersion || 0, savedVersion),
      });
    } catch (err) {
      set({ privacy: prev });
      toast.error(
        err?.response?.data?.message || "Failed to update privacy settings.",
      );
    } finally {
      set({ isSaving: false });
    }
  },

  initFromUser: (user) => {
    if (!user) return;
    if (
      user.readReceipts === undefined &&
      user.showOnlineStatus === undefined &&
      user.typingIndicator === undefined &&
      user.lastSeenVisibility === undefined &&
      user.lockedChats === undefined &&
      user.appLockEnabled === undefined &&
      user.settings === undefined
    ) {
      get().fetchPrivacy();
      return;
    }
    const applied = get().applyRemotePrivacy(user);
    if (applied && user.lockedChats === undefined && !user.settings) {
      get().fetchPrivacy();
    }
  },
}));
