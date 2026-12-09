/**
 * Device-local storage and lockout persistence for App Lock.
 * Strict per-user scoping. No global or unauthenticated fallbacks.
 */

const STORAGE_KEY_PREFIX = "chatty:app_lock";
export const SESSION_UNLOCKED_KEY = "chatty:app_unlocked";
const DEVICE_ID_STORAGE_KEY = "chatty:device_id";
let memoryFallbackDeviceId = null;

function generateUuidV4() {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Stable per-browser device identifier used to isolate device-specific App Lock state
 * from mobile or other browser instances.
 */
export function getBrowserDeviceId() {
  try {
    if (typeof localStorage !== "undefined") {
      // Unify with E2EE device identity so X-Device-Id matches Socket.IO and DeviceKey records
      const e2eeId = localStorage.getItem("chatty_e2ee_device_id");
      if (e2eeId && /^[A-Za-z0-9._:-]{8,128}$/.test(e2eeId.trim()) && e2eeId.trim() !== "device-session-fallback") {
        localStorage.setItem(DEVICE_ID_STORAGE_KEY, e2eeId.trim());
        return e2eeId.trim();
      }
      const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (existing && /^[A-Za-z0-9._:-]{8,128}$/.test(existing.trim()) && existing.trim() !== "device-session-fallback") {
        localStorage.setItem("chatty_e2ee_device_id", existing.trim());
        return existing.trim();
      }
      const created = generateUuidV4();
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
      localStorage.setItem("chatty_e2ee_device_id", created);
      return created;
    }
  } catch {}
  if (!memoryFallbackDeviceId) {
    memoryFallbackDeviceId = generateUuidV4();
  }
  return memoryFallbackDeviceId;
}

export const TIMEOUT_MS = {
  immediately: 0,
  "30s": 30 * 1000,
  "1m": 60 * 1000,
  "5m": 5 * 60 * 1000,
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
};

export function isValidUserId(userId) {
  if (!userId) return false;
  const str = String(userId).trim();
  return Boolean(str && str !== "default" && str !== "undefined" && str !== "null");
}

export function getSessionUnlockedKey(userId) {
  if (isValidUserId(userId)) {
    return `${STORAGE_KEY_PREFIX}:unlocked:${String(userId).trim()}`;
  }
  return SESSION_UNLOCKED_KEY;
}

export function isSessionUnlocked(userId, autoLockDuration = null) {
  if (autoLockDuration === "immediately") return false;
  try {
    if (typeof sessionStorage === "undefined") return false;
    const key = getSessionUnlockedKey(userId);
    const val = sessionStorage.getItem(key);
    if (!val) return false;
    if (val === "true") return true;
    const exp = Number(val);
    if (exp && exp > Date.now()) return true;
    return false;
  } catch {
    return false;
  }
}

export function setSessionUnlocked(userId, unlocked, timeoutMs = null) {
  try {
    if (typeof sessionStorage === "undefined") return;
    const key = getSessionUnlockedKey(userId);
    if (unlocked && timeoutMs && timeoutMs > 0) {
      sessionStorage.setItem(key, String(Date.now() + timeoutMs));
    } else {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(SESSION_UNLOCKED_KEY);
    }
  } catch (err) {
    console.error("[appLock] setSessionUnlocked error:", err);
  }
}

export function clearSessionUnlock(userId) {
  setSessionUnlocked(userId, false);
}

export function isAppLockActiveSync(userId) {
  if (!isValidUserId(userId) || typeof localStorage === "undefined") {
    return false;
  }
  try {
    // Device-local lock MUST require an actual local verifier in this browser.
    // Never activate lock from an orphaned ":active:" flag or remote device setting.
    const cfg = loadLocalConfig(userId);
    return Boolean(cfg?.enabled === true && cfg?.verifier);
  } catch {
    return false;
  }
}

export function setAppLockActiveSync(userId, active) {
  if (!isValidUserId(userId) || typeof localStorage === "undefined") {
    return;
  }
  try {
    const uid = String(userId).trim();
    const key = `${STORAGE_KEY_PREFIX}:active:${uid}`;
    if (active) {
      const cfg = loadLocalConfig(userId);
      if (cfg?.enabled === true && cfg?.verifier) {
        localStorage.setItem(key, "true");
      } else {
        localStorage.removeItem(key);
      }
    } else {
      localStorage.removeItem(key);
    }
  } catch (err) {
    console.error("[appLock] setAppLockActiveSync error:", err);
  }
}

export function getStorageKeys(userId) {
  if (!isValidUserId(userId)) {
    return { configKey: null, lockoutKey: null };
  }
  const uid = String(userId).trim();
  return {
    configKey: `${STORAGE_KEY_PREFIX}:config:${uid}`,
    lockoutKey: `${STORAGE_KEY_PREFIX}:lockout:${uid}`,
  };
}

export function loadLocalConfig(userId) {
  if (!isValidUserId(userId) || typeof localStorage === "undefined") {
    return null;
  }
  try {
    const { configKey } = getStorageKeys(userId);
    if (!configKey) return null;

    const raw = localStorage.getItem(configKey);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.enabled === true && parsed.verifier) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocalConfig(userId, config) {
  if (!isValidUserId(userId) || typeof localStorage === "undefined") {
    return;
  }
  try {
    const { configKey } = getStorageKeys(userId);
    if (!configKey) return;

    if (!config) {
      localStorage.removeItem(configKey);
    } else {
      const serialized = JSON.stringify(config);
      localStorage.setItem(configKey, serialized);
    }
  } catch (err) {
    console.error("[appLock] saveLocalConfig error:", err);
  }
}

export function clearUserLockConfig(userId) {
  if (!isValidUserId(userId) || typeof localStorage === "undefined") {
    return;
  }
  try {
    const uid = String(userId).trim();
    const { configKey, lockoutKey } = getStorageKeys(userId);
    if (configKey) localStorage.removeItem(configKey);
    if (lockoutKey) localStorage.removeItem(lockoutKey);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}:active:${uid}`);
    clearSessionUnlock(userId);
  } catch (err) {
    console.error("[appLock] clearUserLockConfig error:", err);
  }
}

export function loadLockoutState(userId) {
  if (!isValidUserId(userId) || typeof localStorage === "undefined") {
    return { failedAttempts: 0, lockoutUntil: 0 };
  }
  try {
    const { lockoutKey } = getStorageKeys(userId);
    if (!lockoutKey) return { failedAttempts: 0, lockoutUntil: 0 };

    const raw = localStorage.getItem(lockoutKey);
    if (!raw) return { failedAttempts: 0, lockoutUntil: 0 };

    const parsed = JSON.parse(raw);
    return {
      failedAttempts: Number(parsed.failedAttempts) || 0,
      lockoutUntil: Number(parsed.lockoutUntil) || 0,
    };
  } catch {
    return { failedAttempts: 0, lockoutUntil: 0 };
  }
}

export function saveLockoutState(userId, state) {
  if (!isValidUserId(userId) || typeof localStorage === "undefined") {
    return;
  }
  try {
    const { lockoutKey } = getStorageKeys(userId);
    if (!lockoutKey) return;

    const serialized = JSON.stringify(state);
    localStorage.setItem(lockoutKey, serialized);
  } catch (err) {
    console.error("[appLock] saveLockoutState error:", err);
  }
}

export function getLockoutDurationSeconds(attempts) {
  if (attempts >= 6) return 300; // 5 minutes
  if (attempts === 5) return 60;  // 1 minute
  if (attempts === 4) return 30;  // 30 seconds
  return 0;
}

/**
 * One-time sanitization of legacy unscoped / contaminated keys.
 * Preserves E2EE keys, sessions, and valid user-scoped keys.
 */
export function sanitizeLegacyLockStorage() {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}:config:default`);
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}:lockout:default`);
    const activePrefix = `${STORAGE_KEY_PREFIX}:active:`;
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(activePrefix)) {
        const uid = k.slice(activePrefix.length);
        if (!loadLocalConfig(uid)) {
          localStorage.removeItem(k);
        }
      }
    }
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(SESSION_UNLOCKED_KEY);
    }
  } catch {}
}

// Auto-run legacy cleanup on import
sanitizeLegacyLockStorage();
