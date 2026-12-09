import { create } from "zustand";
import { usePrivacyStore } from "./usePrivacyStore.js";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";
import {
  hashPinPbkdf2,
  verifyPinPbkdf2,
  isPlatformBiometricsAvailable,
  registerBiometrics,
  authenticateWithBiometrics,
} from "../lib/appLockCrypto.js";
import {
  TIMEOUT_MS,
  isValidUserId,
  isSessionUnlocked,
  setSessionUnlocked,
  clearSessionUnlock,
  loadLocalConfig,
  saveLocalConfig,
  loadLockoutState,
  saveLockoutState,
  getLockoutDurationSeconds,
  setAppLockActiveSync,
  getBrowserDeviceId,
  getStorageKeys,
} from "../lib/appLockStorage.js";

let lastActiveTime = Date.now();
let listenerAttached = false;
let lockoutTimer = null;
let idleIntervalTimer = null;
let initEpoch = 0;

function cascadeLockChats() {
  import("./useChatLockStore.js")
    .then(({ useChatLockStore }) => {
      useChatLockStore.getState().lockAll?.();
    })
    .catch(() => {});
}

export const useAppLockStore = create((set, get) => ({
  status: "inactive",
  isInitializing: false,
  isLocked: false,
  isUnlockedThisSession: false,
  isConfigured: false,
  unlockToken: null,
  autoLockDuration: "immediately",
  biometricsEnabled: false,
  biometricsSupported: false,
  failedAttempts: 0,
  lockoutUntil: 0,
  remainingCooldownSeconds: 0,
  activeUserId: null,

  getAppLockStatus: () => {
    const s = get();
    if (s.remainingCooldownSeconds > 0) return "error";
    if (s.isConfigured) return "active";
    return "inactive";
  },

  reset: () => {
    initEpoch += 1;
    if (lockoutTimer) {
      clearInterval(lockoutTimer);
      lockoutTimer = null;
    }
    if (idleIntervalTimer) {
      clearInterval(idleIntervalTimer);
      idleIntervalTimer = null;
    }
    const currentUid = get().activeUserId;
    if (currentUid) {
      clearSessionUnlock(currentUid);
    }
    cascadeLockChats();
    set({
      status: "inactive",
      isInitializing: false,
      isLocked: false,
      isUnlockedThisSession: false,
      isConfigured: false,
      unlockToken: null,
      autoLockDuration: "immediately",
      biometricsEnabled: false,
      biometricsSupported: false,
      failedAttempts: 0,
      lockoutUntil: 0,
      remainingCooldownSeconds: 0,
      activeUserId: null,
    });
  },

  initAppLock: async (userPrivacy, currentUserId) => {
    const myEpoch = ++initEpoch;
    let uid = currentUserId;
    if (!uid) {
      try {
        const { useAuthStore } = await import("./useAuthStore.js");
        const authUser = useAuthStore.getState().authUser;
        uid = authUser?._id ?? authUser?.id;
      } catch {
        // Ignore auth hydration lookup failure during lock init.
      }
    }

    if (myEpoch !== initEpoch) return;

    if (!isValidUserId(uid)) {
      get().reset();
      return;
    }

    const safeUid = String(uid).trim();

    // Synchronously hydrate local lock state BEFORE any async check (e.g., WebAuthn probe)
    // so protected routes and deep links never mount before App Lock engages.
    const localConfig = loadLocalConfig(safeUid);
    const isConfigured = Boolean(
      localConfig?.enabled === true && localConfig?.verifier,
    );
    setAppLockActiveSync(safeUid, isConfigured);

    const autoLockDuration = localConfig?.timeout || "immediately";
    const biometricsEnabled = Boolean(localConfig?.biometricsEnabled);
    const lockout = loadLockoutState(safeUid);
    const now = Date.now();
    const remainingMs = Math.max(0, lockout.lockoutUntil - now);
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    const unlocked = isConfigured
      ? isSessionUnlocked(safeUid, autoLockDuration)
      : false;

    set({
      activeUserId: safeUid,
      isInitializing: true,
      status: isConfigured ? "active" : "inactive",
      isConfigured,
      autoLockDuration,
      biometricsEnabled,
      failedAttempts: lockout.failedAttempts,
      lockoutUntil: lockout.lockoutUntil,
      remainingCooldownSeconds: remainingSeconds,
      isLocked: isConfigured ? !unlocked : false,
      isUnlockedThisSession: isConfigured ? unlocked : false,
    });

    if (isConfigured && !unlocked) {
      cascadeLockChats();
    }
    if (remainingSeconds > 0) {
      get().startCooldownTimer(remainingSeconds);
    }

    const biometricsSupported = await isPlatformBiometricsAvailable();
    if (myEpoch !== initEpoch) return;
    set({ biometricsSupported, isInitializing: false });

    const engageLockFromLifecycle = () => {
      const state = get();
      if (!isValidUserId(state.activeUserId)) return;
      const cfg = loadLocalConfig(state.activeUserId);
      if (!cfg?.enabled || !cfg?.verifier) return;
      setSessionUnlocked(state.activeUserId, false);
      cascadeLockChats();
      set({ isLocked: true, isUnlockedThisSession: false, unlockToken: null });
    };

    if (!idleIntervalTimer && typeof window !== "undefined") {
      idleIntervalTimer = setInterval(() => {
        const state = get();
        if (
          !isValidUserId(state.activeUserId) ||
          !state.isConfigured ||
          state.isLocked
        ) {
          return;
        }
        const cfg = loadLocalConfig(state.activeUserId);
        if (!cfg?.enabled || !cfg?.verifier) return;
        const durationSetting = cfg.timeout || "immediately";
        const maxIdle = TIMEOUT_MS[durationSetting] ?? 0;
        if (maxIdle > 0 && Date.now() - lastActiveTime >= maxIdle) {
          engageLockFromLifecycle();
        }
      }, 5000);
      idleIntervalTimer?.unref?.();
    }

    if (!listenerAttached && typeof window !== "undefined") {
      listenerAttached = true;
      const handleActivity = () => {
        lastActiveTime = Date.now();
      };
      const handleVisibilityChange = () => {
        const state = get();
        if (!isValidUserId(state.activeUserId)) return;
        const cfg = loadLocalConfig(state.activeUserId);
        if (!cfg?.enabled || !cfg?.verifier) return;
        const durationSetting = cfg.timeout || "immediately";
        const maxIdle = TIMEOUT_MS[durationSetting] ?? 0;

        if (document.visibilityState === "hidden") {
          lastActiveTime = Date.now();
          if (durationSetting === "immediately") {
            engageLockFromLifecycle();
          }
        } else if (document.visibilityState === "visible") {
          const idleElapsed = Date.now() - lastActiveTime;
          if (durationSetting === "immediately" || idleElapsed >= maxIdle) {
            engageLockFromLifecycle();
          }
        }
      };
      const handlePageHide = () => {
        const state = get();
        if (!isValidUserId(state.activeUserId)) return;
        const cfg = loadLocalConfig(state.activeUserId);
        if (!cfg?.enabled || !cfg?.verifier) return;
        if ((cfg.timeout || "immediately") === "immediately") {
          engageLockFromLifecycle();
        }
      };
      const handleStorageSync = (e) => {
        const state = get();
        if (!isValidUserId(state.activeUserId)) return;
        const { configKey, lockoutKey } = getStorageKeys(state.activeUserId);
        if (e.key === configKey) {
          const cfg = loadLocalConfig(state.activeUserId);
          const active = Boolean(cfg?.enabled === true && cfg?.verifier);
          if (!active) {
            setSessionUnlocked(state.activeUserId, false);
            set({
              status: "inactive",
              isConfigured: false,
              isLocked: false,
              isUnlockedThisSession: false,
              biometricsEnabled: false,
              autoLockDuration: "immediately",
              unlockToken: null,
            });
          } else {
            const timeoutSetting = cfg.timeout || "immediately";
            const unlocked = isSessionUnlocked(
              state.activeUserId,
              timeoutSetting,
            );
            if (!unlocked) cascadeLockChats();
            set({
              status: "active",
              isConfigured: true,
              autoLockDuration: timeoutSetting,
              biometricsEnabled: Boolean(cfg.biometricsEnabled),
              isLocked: !unlocked,
              isUnlockedThisSession: unlocked,
            });
          }
        } else if (e.key === lockoutKey) {
          const lo = loadLockoutState(state.activeUserId);
          const rem = Math.ceil(
            Math.max(0, lo.lockoutUntil - Date.now()) / 1000,
          );
          set({
            failedAttempts: lo.failedAttempts,
            lockoutUntil: lo.lockoutUntil,
            remainingCooldownSeconds: rem,
          });
          if (rem > 0) {
            get().startCooldownTimer(rem);
          }
        }
      };

      window.addEventListener("mousemove", handleActivity, { passive: true });
      window.addEventListener("keydown", handleActivity, { passive: true });
      window.addEventListener("touchstart", handleActivity, { passive: true });
      window.addEventListener("pagehide", handlePageHide);
      document.addEventListener("visibilitychange", handleVisibilityChange);
      window.addEventListener("storage", handleStorageSync);
    }
  },

  startCooldownTimer: (seconds) => {
    if (lockoutTimer) clearInterval(lockoutTimer);
    set({ remainingCooldownSeconds: seconds });

    lockoutTimer = setInterval(() => {
      const current = get().remainingCooldownSeconds;
      if (current <= 1) {
        clearInterval(lockoutTimer);
        lockoutTimer = null;
        set({ remainingCooldownSeconds: 0, lockoutUntil: 0 });
        const uid = get().activeUserId;
        if (isValidUserId(uid)) {
          saveLockoutState(uid, {
            failedAttempts: get().failedAttempts,
            lockoutUntil: 0,
          });
        }
      } else {
        set({ remainingCooldownSeconds: current - 1 });
      }
    }, 1000);
  },

  unlock: async (enteredPin) => {
    const { activeUserId, remainingCooldownSeconds } = get();
    if (!isValidUserId(activeUserId)) return false;

    if (remainingCooldownSeconds > 0) {
      toast.error(`App is locked. Try again in ${remainingCooldownSeconds}s`);
      return false;
    }

    // Preserve string representation (e.g. leading zeros "0123")
    const pin =
      typeof enteredPin === "string" ? enteredPin : String(enteredPin ?? "");
    if (!/^\d{4,6}$/.test(pin)) {
      toast.error("Please enter a valid 4 to 6 digit PIN.");
      return false;
    }

    const deviceId = getBrowserDeviceId();
    const localCfg = loadLocalConfig(activeUserId);
    let localMatch = null;
    if (localCfg?.verifier) {
      localMatch = await verifyPinPbkdf2(pin, localCfg.verifier);
    }

    const completeLocalUnlock = (unlockToken = null) => {
      const autoLockDuration =
        localCfg?.timeout || get().autoLockDuration || "immediately";
      const timeoutMs = TIMEOUT_MS[autoLockDuration] ?? 0;

      setSessionUnlocked(activeUserId, true, timeoutMs);
      saveLockoutState(activeUserId, { failedAttempts: 0, lockoutUntil: 0 });
      set({
        unlockToken,
        isLocked: false,
        isUnlockedThisSession: true,
        failedAttempts: 0,
        lockoutUntil: 0,
        remainingCooldownSeconds: 0,
      });
      lastActiveTime = Date.now();
    };

    const recordFailedAttempt = () => {
      const newAttempts = get().failedAttempts + 1;
      const cooldownSecs = getLockoutDurationSeconds(newAttempts);
      const lockoutUntil =
        cooldownSecs > 0 ? Date.now() + cooldownSecs * 1000 : 0;

      saveLockoutState(activeUserId, {
        failedAttempts: newAttempts,
        lockoutUntil,
      });
      set({ failedAttempts: newAttempts, lockoutUntil });

      if (cooldownSecs > 0) {
        get().startCooldownTimer(cooldownSecs);
        toast.error(
          `Too many failed attempts. Locked for ${cooldownSecs} seconds.`,
        );
      } else {
        const rem = Math.max(0, 5 - newAttempts);
        toast.error(
          rem > 0
            ? `Incorrect PIN. ${rem} attempt${rem === 1 ? "" : "s"} before lockout.`
            : "Incorrect PIN.",
        );
      }
    };

    // If this browser has a local PBKDF2 verifier and it rejects the PIN, fail immediately
    if (localMatch === false) {
      recordFailedAttempt();
      return false;
    }

    try {
      const res = await axiosInstance.post("/users/lock/verify", {
        pin,
        scope: "app",
        deviceId,
        platform: "web",
      });

      const unlockToken = res.data?.data?.unlockToken ?? null;
      completeLocalUnlock(unlockToken);

      // Ensure local PBKDF2 verifier exists for offline convenience
      if (!localCfg?.verifier) {
        try {
          const cfg = localCfg || {
            enabled: true,
            timeout: get().autoLockDuration || "immediately",
            biometricsEnabled: Boolean(get().biometricsEnabled),
          };
          const { verifier } = await hashPinPbkdf2(pin);
          cfg.verifier = verifier;
          saveLocalConfig(activeUserId, cfg);
          setAppLockActiveSync(activeUserId, true);
        } catch {
          // Non-fatal: server unlock succeeded even if local verifier hydration failed.
        }
      }

      return true;
    } catch (err) {
      const status = err.response?.status;
      if (status === 429) {
        const remaining = err.response?.data?.remainingSeconds || 30;
        get().startCooldownTimer(remaining);
        toast.error(
          `Too many failed attempts. Locked for ${remaining} seconds.`,
        );
        return false;
      }

      // Offline / 5xx / unseeded device record (400): trust verified local PBKDF2 match
      if (localMatch === true && (!status || status >= 500 || status === 400)) {
        if (status === 400) {
          // Best-effort sync this browser's device record on server without blocking unlock
          axiosInstance
            .post("/users/lock/setup", {
              pin,
              timeout: localCfg?.timeout || get().autoLockDuration || "immediately",
              deviceId,
              platform: "web",
            })
            .catch(() => {});
        }
        completeLocalUnlock(null);
        return true;
      }

      recordFailedAttempt();
      return false;
    }
  },

  unlockWithBiometrics: async () => {
    const { activeUserId, biometricsEnabled, remainingCooldownSeconds } = get();
    if (
      !isValidUserId(activeUserId) ||
      remainingCooldownSeconds > 0 ||
      !biometricsEnabled
    ) {
      return false;
    }

    try {
      const cfg = loadLocalConfig(activeUserId);
      const verified = await authenticateWithBiometrics(cfg?.credentialId);
      if (verified) {
        const autoLockDuration =
          cfg?.timeout || get().autoLockDuration || "immediately";
        const timeoutMs = TIMEOUT_MS[autoLockDuration] ?? 0;
        setSessionUnlocked(activeUserId, true, timeoutMs);
        saveLockoutState(activeUserId, { failedAttempts: 0, lockoutUntil: 0 });
        set({
          isLocked: false,
          isUnlockedThisSession: true,
          failedAttempts: 0,
          lockoutUntil: 0,
          remainingCooldownSeconds: 0,
        });
        lastActiveTime = Date.now();
        toast.success("Unlocked with Biometrics");
        return true;
      }
      return false;
    } catch (err) {
      console.warn("[appLock] Biometrics failed:", err);
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "AbortError") {
        toast.info("Biometric verification canceled. Use your PIN to unlock.");
      } else {
        toast.error("Biometric verification failed. Please enter PIN.");
      }
      return false;
    }
  },

  lockNow: () => {
    const { activeUserId, isConfigured } = get();
    if (!isValidUserId(activeUserId) || !isConfigured) return;

    const cfg = loadLocalConfig(activeUserId);
    if (cfg?.enabled && cfg?.verifier) {
      setSessionUnlocked(activeUserId, false);
      cascadeLockChats();
      set({ isLocked: true, isUnlockedThisSession: false, unlockToken: null });
    }
  },

  setupPin: async (pin, duration = "immediately") => {
    try {
      const normalizedPin = typeof pin === "string" ? pin : String(pin ?? "");
      if (!/^\d{4,6}$/.test(normalizedPin)) {
        toast.error("PIN must be 4 to 6 digits.");
        return false;
      }

      let { activeUserId } = get();
      if (!isValidUserId(activeUserId)) {
        const { useAuthStore } = await import("./useAuthStore.js");
        const authUser = useAuthStore.getState().authUser;
        const uid = authUser?._id ?? authUser?.id;
        if (isValidUserId(uid)) {
          activeUserId = String(uid).trim();
          set({ activeUserId });
        } else {
          toast.error("User session not found. Please log in first.");
          return false;
        }
      }

      const deviceId = getBrowserDeviceId();

      // 1. Call device-scoped server setup FIRST
      await axiosInstance.post("/users/lock/setup", {
        pin: normalizedPin,
        timeout: duration,
        deviceId,
        platform: "web",
      });

      // 2. Hash PIN locally for browser-local verification & offline unlock
      const { verifier } = await hashPinPbkdf2(normalizedPin);

      const newConfig = {
        enabled: true,
        verifier,
        timeout: duration,
        biometricsEnabled: get().biometricsEnabled,
      };

      saveLocalConfig(activeUserId, newConfig);
      setAppLockActiveSync(activeUserId, true);
      const timeoutMs = TIMEOUT_MS[duration] ?? 0;
      setSessionUnlocked(activeUserId, true, timeoutMs);

      // 3. Update local privacy store state
      usePrivacyStore.setState((s) => ({
        privacy: {
          ...s.privacy,
          appLockEnabled: true,
          appLockTimeout: duration,
        },
      }));

      set({
        status: "active",
        isLocked: false,
        isUnlockedThisSession: true,
        isConfigured: true,
        autoLockDuration: duration,
      });

      toast.success("App lock PIN configured successfully.");
      return true;
    } catch (err) {
      console.error("[appLock] setupPin error:", err);
      const msg = err.response?.data?.message || "Failed to configure PIN.";
      toast.error(msg);
      return false;
    }
  },

  changePin: async (currentPin, newPin) => {
    const { activeUserId } = get();
    if (!isValidUserId(activeUserId)) return false;

    const curPin =
      typeof currentPin === "string" ? currentPin : String(currentPin ?? "");
    const nxtPin =
      typeof newPin === "string" ? newPin : String(newPin ?? "");
    if (!/^\d{4,6}$/.test(curPin) || !/^\d{4,6}$/.test(nxtPin)) {
      toast.error("PIN must be 4 to 6 digits.");
      return false;
    }

    const deviceId = getBrowserDeviceId();

    try {
      // 1. Verify current PIN locally first if available
      const existingCfg = loadLocalConfig(activeUserId);
      if (existingCfg?.verifier) {
        const localOk = await verifyPinPbkdf2(curPin, existingCfg.verifier);
        if (!localOk) {
          toast.error("Current PIN is incorrect.");
          return false;
        }
      }

      // 2. Verify current PIN against server for this device
      try {
        await axiosInstance.post("/users/lock/verify", {
          pin: curPin,
          scope: "app",
          deviceId,
          platform: "web",
        });
      } catch (verifyErr) {
        const st = verifyErr?.response?.status;
        if (!(st === 400 && existingCfg?.verifier)) {
          throw verifyErr;
        }
      }

      // 3. Setup new PIN on server for this device
      await axiosInstance.post("/users/lock/setup", {
        pin: nxtPin,
        timeout: existingCfg?.timeout || get().autoLockDuration || "immediately",
        deviceId,
        platform: "web",
      });

      const { verifier } = await hashPinPbkdf2(nxtPin);
      const cfg = existingCfg || { enabled: true };
      cfg.verifier = verifier;
      saveLocalConfig(activeUserId, cfg);
      setAppLockActiveSync(activeUserId, true);
      toast.success("PIN changed successfully.");
      return true;
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to change PIN.";
      toast.error(msg);
      return false;
    }
  },

  disablePin: async (enteredPin) => {
    try {
      const { activeUserId } = get();
      if (!isValidUserId(activeUserId)) return false;

      const pin =
        typeof enteredPin === "string" ? enteredPin : String(enteredPin ?? "");
      const existingCfg = loadLocalConfig(activeUserId);
      if (existingCfg?.verifier) {
        const localOk = await verifyPinPbkdf2(pin, existingCfg.verifier);
        if (!localOk) {
          toast.error("Incorrect PIN.");
          return false;
        }
      }

      const deviceId = getBrowserDeviceId();

      // 1. Call device-scoped server disable endpoint with step-up PIN
      try {
        await axiosInstance.post("/users/lock/disable", {
          pin,
          deviceId,
          platform: "web",
        });
      } catch (err) {
        if (!(err?.response?.status === 400 && existingCfg?.verifier)) {
          throw err;
        }
      }

      saveLocalConfig(activeUserId, null);
      setAppLockActiveSync(activeUserId, false);
      clearSessionUnlock(activeUserId);

      usePrivacyStore.setState((s) => ({
        privacy: {
          ...s.privacy,
          appLockEnabled: false,
        },
      }));

      set({
        unlockToken: null,
        status: "inactive",
        isLocked: false,
        isUnlockedThisSession: false,
        isConfigured: false,
      });

      cascadeLockChats();

      toast.success("App lock disabled.");
      return true;
    } catch (err) {
      console.error("[appLock] disablePin error:", err);
      const msg = err.response?.data?.message || "Failed to disable App lock.";
      toast.error(msg);
      return false;
    }
  },

  updateAutoLockDuration: async (duration) => {
    const { activeUserId } = get();
    if (!isValidUserId(activeUserId)) return false;

    const cfg = loadLocalConfig(activeUserId);
    if (!cfg?.enabled || !cfg?.verifier) {
      toast.error("Please configure an App Lock PIN first.");
      return false;
    }

    cfg.timeout = duration;
    saveLocalConfig(activeUserId, cfg);

    await usePrivacyStore.getState().setPrivacy({
      appLockTimeout: duration,
      deviceId: getBrowserDeviceId(),
    });

    if (get().isUnlockedThisSession) {
      setSessionUnlocked(activeUserId, true, TIMEOUT_MS[duration] ?? 0);
    }

    set({ autoLockDuration: duration });
    toast.success(
      `Auto-lock set to ${duration === "immediately" ? "immediately" : duration}`,
    );
    return true;
  },

  toggleBiometrics: async (enable, userEmail) => {
    const { activeUserId } = get();
    if (!isValidUserId(activeUserId)) return false;

    const cfg = loadLocalConfig(activeUserId);
    if (!cfg) return false;

    if (enable) {
      try {
        const credentialId = await registerBiometrics(activeUserId, userEmail);
        cfg.biometricsEnabled = true;
        cfg.credentialId = credentialId;
        saveLocalConfig(activeUserId, cfg);
        set({ biometricsEnabled: true });
        toast.success("Biometric unlock enabled.");
        return true;
      } catch (err) {
        console.error("[appLock] Biometrics registration failed:", err);
        toast.error("Could not enable biometrics on this device.");
        return false;
      }
    } else {
      cfg.biometricsEnabled = false;
      saveLocalConfig(activeUserId, cfg);
      set({ biometricsEnabled: false });
      toast.success("Biometric unlock disabled.");
      return true;
    }
  },

  recoverWithPassword: async (password) => {
    try {
      const deviceId = getBrowserDeviceId();
      await axiosInstance.post("/users/lock/disable", {
        password,
        deviceId,
        platform: "web",
      });

      const { activeUserId } = get();
      if (isValidUserId(activeUserId)) {
        saveLocalConfig(activeUserId, null);
        setAppLockActiveSync(activeUserId, false);
        saveLockoutState(activeUserId, {
          failedAttempts: 0,
          lockoutUntil: 0,
        });
        clearSessionUnlock(activeUserId);
      }

      usePrivacyStore.setState((s) => ({
        privacy: {
          ...s.privacy,
          appLockEnabled: false,
        },
      }));

      if (lockoutTimer) {
        clearInterval(lockoutTimer);
        lockoutTimer = null;
      }

      set({
        unlockToken: null,
        status: "inactive",
        isLocked: false,
        isUnlockedThisSession: false,
        isConfigured: false,
        failedAttempts: 0,
        lockoutUntil: 0,
        remainingCooldownSeconds: 0,
      });

      cascadeLockChats();

      toast.success("App lock has been reset with your account password.");
      return true;
    } catch (err) {
      const msg = err?.response?.data?.message || "Invalid account password.";
      toast.error(msg);
      return false;
    }
  },
}));
