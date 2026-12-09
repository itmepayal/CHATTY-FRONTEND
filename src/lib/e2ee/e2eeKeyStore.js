import { STORAGE_CONFIG } from "./e2ee.constants.js";

export const checkStorageAvailability = () => {
  const hasLocalStorage = (function () {
    try {
      if (typeof localStorage === "undefined") return false;
      const k = "__storage_test__";
      localStorage.setItem(k, "1");
      localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  })();

  const hasIndexedDB =
    typeof window !== "undefined" &&
    "indexedDB" in window &&
    window.indexedDB !== null;

  return {
    hasLocalStorage,
    hasIndexedDB,
    isFullySupported: hasLocalStorage && hasIndexedDB,
  };
};

const isIndexedDBSupported = () =>
  typeof window !== "undefined" &&
  "indexedDB" in window &&
  window.indexedDB !== null;

let dbInstancePromise = null;

const getDatabase = () => {
  if (!isIndexedDBSupported()) {
    return Promise.reject(
      new Error("IndexedDB is not supported in this environment."),
    );
  }

  if (dbInstancePromise) return dbInstancePromise;

  dbInstancePromise = new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(STORAGE_CONFIG.DB_NAME, 4);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORAGE_CONFIG.STORE_NAME)) {
          db.createObjectStore(STORAGE_CONFIG.STORE_NAME);
        }
        if (
          STORAGE_CONFIG.VAULT_STORE_NAME &&
          !db.objectStoreNames.contains(STORAGE_CONFIG.VAULT_STORE_NAME)
        ) {
          db.createObjectStore(STORAGE_CONFIG.VAULT_STORE_NAME);
        }
        if (
          STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME &&
          !db.objectStoreNames.contains(STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME)
        ) {
          db.createObjectStore(STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME);
        }
        if (
          STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME &&
          !db.objectStoreNames.contains(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME)
        ) {
          db.createObjectStore(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME);
        }
        if (
          STORAGE_CONFIG.MLS_STATE_STORE_NAME &&
          !db.objectStoreNames.contains(STORAGE_CONFIG.MLS_STATE_STORE_NAME)
        ) {
          db.createObjectStore(STORAGE_CONFIG.MLS_STATE_STORE_NAME);
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbInstancePromise = null;
        reject(request.error);
      };
      request.onblocked = () => {
        console.warn("[E2EE KeyStore] IndexedDB open blocked by other tab.");
      };
    } catch (e) {
      dbInstancePromise = null;
      reject(e);
    }
  });

  return dbInstancePromise;
};

/**
 * Retrieves a user's cryptographic record from IndexedDB.
 * Throws when storage is unavailable or access is denied so callers can transition to STORAGE_ERROR.
 * @param {string} userId - Authenticated user ID.
 * @returns {Promise<{ privateKey: CryptoKey, publicJwk: object, version?: number, updatedAt?: string } | null>}
 */
export const getKeyRecord = async (userId) => {
  if (!userId) return null;
  const uid = String(userId);

  const db = await getDatabase();
  const record = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORAGE_CONFIG.STORE_NAME, "readonly");
    const store = tx.objectStore(STORAGE_CONFIG.STORE_NAME);
    const req = store.get(uid);

    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });

  if (record) return record;

  // Check legacy store as fallback if not present in v2
  try {
    return await getLegacyKeyRecord(uid);
  } catch {
    return null;
  }
};

/**
 * Persists a user's identity record into IndexedDB, preserving keyHistory for rotated keys.
 * Requires privateKey to be a CryptoKey (preferably extractable: false).
 * @param {string} userId - Authenticated user ID.
 * @param {{ privateKey: CryptoKey, publicJwk: object, version?: number, keyHistory?: Array, overwriteHistory?: boolean }} record
 */
export const saveKeyRecord = async (
  userId,
  { privateKey, publicJwk, version = 1, keyHistory, overwriteHistory = false },
) => {
  if (!userId) throw new Error("userId is required to persist keys.");
  if (!privateKey) throw new Error("privateKey CryptoKey is required.");
  if (!publicJwk || !publicJwk.x || !publicJwk.y) {
    throw new Error("Valid publicJwk is required.");
  }

  const uid = String(userId);
  const existing = overwriteHistory ? null : await getKeyRecord(uid).catch(() => null);
  const db = await getDatabase();

  const mergedHistory = Array.isArray(keyHistory)
    ? [...keyHistory]
    : Array.isArray(existing?.keyHistory)
      ? [...existing.keyHistory]
      : [];

  const recordToStore = {
    userId: uid,
    privateKey,
    publicJwk: {
      kty: "EC",
      crv: "P-256",
      x: publicJwk.x,
      y: publicJwk.y,
    },
    version,
    keyHistory: mergedHistory,
    updatedAt: new Date().toISOString(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORAGE_CONFIG.STORE_NAME, "readwrite");
    const store = tx.objectStore(STORAGE_CONFIG.STORE_NAME);
    store.put(recordToStore, uid);

    tx.oncomplete = () => resolve(recordToStore);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(new Error("IndexedDB transaction was aborted."));
  });
};

/**
 * Rotates the user's active device key while archiving the previous key into keyHistory.
 */
export const rotateKeyRecord = async (
  userId,
  { privateKey, publicJwk, nextVersion },
) => {
  if (!userId) throw new Error("userId is required to rotate keys.");
  const uid = String(userId);
  const existing = await getKeyRecord(uid).catch(() => null);
  const prevHistory = Array.isArray(existing?.keyHistory) ? [...existing.keyHistory] : [];

  if (existing?.privateKey && existing?.publicJwk) {
    const prevVersion = existing.version || 1;
    const alreadyArchived = prevHistory.some(
      (h) =>
        h.version === prevVersion &&
        h.publicJwk?.x === existing.publicJwk.x &&
        h.publicJwk?.y === existing.publicJwk.y,
    );
    if (!alreadyArchived) {
      prevHistory.push({
        version: prevVersion,
        privateKey: existing.privateKey,
        publicJwk: existing.publicJwk,
        createdAt: existing.updatedAt || new Date().toISOString(),
      });
    }
  }

  const resolvedVersion =
    typeof nextVersion === "number" && nextVersion >= 1
      ? nextVersion
      : (existing?.version || 1) + 1;

  return saveKeyRecord(uid, {
    privateKey,
    publicJwk,
    version: resolvedVersion,
    keyHistory: prevHistory,
    overwriteHistory: true,
  });
};

const PLAINTEXT_CACHE_PREFIX = "chatty_e2ee_plaintext_";
const memoryPlaintextCache = new Map();

export const getCachedPlaintext = (userId, messageId) => {
  if (!userId || !messageId) return null;
  const uid = String(userId);
  const mid = String(messageId);
  const memKey = `${uid}:${mid}`;
  if (memoryPlaintextCache.has(memKey)) {
    return memoryPlaintextCache.get(memKey);
  }
  return null;
};

export const setCachedPlaintext = (userId, messageId, plaintext) => {
  if (!userId || !messageId || typeof plaintext !== "string") return;
  const uid = String(userId);
  const mid = String(messageId);
  memoryPlaintextCache.set(`${uid}:${mid}`, plaintext);
};

export const clearPlaintextCache = (userId) => {
  if (!userId) {
    memoryPlaintextCache.clear();
    return;
  }
  const uid = String(userId);
  for (const k of [...memoryPlaintextCache.keys()]) {
    if (k.startsWith(`${uid}:`)) memoryPlaintextCache.delete(k);
  }
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(`${PLAINTEXT_CACHE_PREFIX}${uid}`);
    }
  } catch {
    // ignore
  }
};

/**
 * Checks if a key record exists locally for the given user.
 * @param {string} userId - Authenticated user ID.
 * @returns {Promise<boolean>}
 */
export const hasKeyRecord = async (userId) => {
  if (!userId) return false;
  const record = await getKeyRecord(userId);
  return Boolean(record?.privateKey && record?.publicJwk);
};

/**
 * Generates a high-entropy 256-bit recovery key formatted into groups of 8 characters.
 * @returns {string} e.g. "E8F34B9A-10293847-56473829-90182736-47382910-18273645-09182734-65473829"
 */
export const generateRecoveryKey = () => {
  const bytes = new Uint8Array(32);
  if (typeof crypto === "undefined" || !crypto.getRandomValues) {
    throw new Error("Secure randomness is unavailable; encryption setup is disabled.");
  }
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return hex.match(/.{1,8}/g).join("-");
};

/**
 * Stores a user's recovery key securely in the local device vault.
 * @param {string} userId
 * @param {string} recoveryKey
 * @param {boolean} [acknowledged=false] - Whether user has confirmed saving/backing up the key.
 */
export const saveRecoveryKey = async (
  userId,
  recoveryKey,
  acknowledged = false,
) => {
  if (!userId || !recoveryKey) return;
  const uid = String(userId);
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORAGE_CONFIG.VAULT_STORE_NAME, "readwrite");
    const store = tx.objectStore(STORAGE_CONFIG.VAULT_STORE_NAME);
    store.put(
      {
        userId: uid,
        recoveryKey,
        acknowledged: Boolean(acknowledged),
        updatedAt: new Date().toISOString(),
      },
      uid,
    );
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(new Error("Vault transaction aborted"));
  });
};

/**
 * Retrieves the user's recovery key metadata from the local device vault.
 * @param {string} userId
 * @returns {Promise<{ userId: string, recoveryKey: string, acknowledged: boolean, updatedAt: string } | null>}
 */
export const getRecoveryKeyMetadata = async (userId) => {
  if (!userId) return null;
  const uid = String(userId);
  try {
    const db = await getDatabase();
    if (!db.objectStoreNames.contains(STORAGE_CONFIG.VAULT_STORE_NAME)) {
      return null;
    }
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORAGE_CONFIG.VAULT_STORE_NAME, "readonly");
      const store = tx.objectStore(STORAGE_CONFIG.VAULT_STORE_NAME);
      const req = store.get(uid);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error(
      `[E2EE KeyStore] Error getting recovery key metadata for ${uid}:`,
      err,
    );
    return null;
  }
};

/**
 * Marks a user's recovery key as acknowledged/backed up.
 * @param {string} userId
 * @param {boolean} [acknowledged=true]
 */
export const setRecoveryKeyAcknowledged = async (
  userId,
  acknowledged = true,
) => {
  if (!userId) return;
  const uid = String(userId);
  try {
    const db = await getDatabase();
    if (!db.objectStoreNames.contains(STORAGE_CONFIG.VAULT_STORE_NAME)) return;
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORAGE_CONFIG.VAULT_STORE_NAME, "readwrite");
      const store = tx.objectStore(STORAGE_CONFIG.VAULT_STORE_NAME);
      const req = store.get(uid);
      req.onsuccess = () => {
        const item = req.result;
        if (item) {
          item.acknowledged = Boolean(acknowledged);
          item.updatedAt = new Date().toISOString();
          store.put(item, uid);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(new Error("Vault transaction aborted"));
    });
  } catch (err) {
    console.warn(
      `[E2EE KeyStore] Failed to set recovery key acknowledged:`,
      err,
    );
  }
};

/**
 * Retrieves the user's recovery key from the local device vault.
 * @param {string} userId
 * @returns {Promise<string|null>}
 */
export const getRecoveryKey = async (userId) => {
  if (!userId) return null;
  const uid = String(userId);
  try {
    const db = await getDatabase();
    if (!db.objectStoreNames.contains(STORAGE_CONFIG.VAULT_STORE_NAME)) {
      return null;
    }
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORAGE_CONFIG.VAULT_STORE_NAME, "readonly");
      const store = tx.objectStore(STORAGE_CONFIG.VAULT_STORE_NAME);
      const req = store.get(uid);
      req.onsuccess = () => resolve(req.result?.recoveryKey || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error(
      `[E2EE KeyStore] Error getting recovery key for ${uid}:`,
      err,
    );
    return null;
  }
};

/**
 * Deletes the user's recovery key from the local device vault.
 * @param {string} userId
 */
export const deleteRecoveryKey = async (userId) => {
  if (!userId) return;
  const uid = String(userId);
  try {
    const db = await getDatabase();
    if (!db.objectStoreNames.contains(STORAGE_CONFIG.VAULT_STORE_NAME)) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORAGE_CONFIG.VAULT_STORE_NAME, "readwrite");
      tx.objectStore(STORAGE_CONFIG.VAULT_STORE_NAME).delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn(
      `[E2EE KeyStore] Failed to delete recovery key for ${uid}:`,
      err,
    );
  }
};

/**
 * Deletes a user's key record from local storage.
 * @param {string} userId - Authenticated user ID.
 */
export const deleteKeyRecord = async (userId) => {
  if (!userId) return;
  const uid = String(userId);

  try {
    const db = await getDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORAGE_CONFIG.STORE_NAME, "readwrite");
      tx.objectStore(STORAGE_CONFIG.STORE_NAME).delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // Also delete from local device vault
    await deleteRecoveryKey(uid);

    // Also delete from legacy store if present
    await deleteLegacyKeyRecord(uid);
  } catch (err) {
    console.warn(`[E2EE KeyStore] Failed to delete keys for user ${uid}:`, err);
  }
};

const PENDING_LINK_PREFIX = "pending_link_";

export const savePendingLinkSession = async (
  userId,
  { requestId, privateKey, publicJwk, expiresAt },
) => {
  if (!userId || !requestId || !privateKey || !publicJwk) return null;
  const uid = String(userId);
  const record = {
    userId: uid,
    requestId: String(requestId),
    privateKey,
    publicJwk: {
      kty: "EC",
      crv: "P-256",
      x: publicJwk.x,
      y: publicJwk.y,
    },
    expiresAt: expiresAt || null,
    updatedAt: new Date().toISOString(),
  };
  if (!isIndexedDBSupported()) return record;
  try {
    const db = await getDatabase();
    if (!db.objectStoreNames.contains(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME)) {
      return record;
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction(
        STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME,
        "readwrite",
      );
      tx.objectStore(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME).put(
        record,
        `${PENDING_LINK_PREFIX}${uid}`,
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(new Error("Pending link transaction aborted."));
    });
  } catch (err) {
    console.warn("[E2EE KeyStore] Failed to save pending link session:", err?.message);
  }
  return record;
};

export const getPendingLinkSession = async (userId) => {
  if (!userId || !isIndexedDBSupported()) return null;
  const uid = String(userId);
  try {
    const db = await getDatabase();
    if (!db.objectStoreNames.contains(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME)) {
      return null;
    }
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME,
        "readonly",
      );
      const req = tx
        .objectStore(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME)
        .get(`${PENDING_LINK_PREFIX}${uid}`);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
};

export const deletePendingLinkSession = async (userId) => {
  if (!userId || !isIndexedDBSupported()) return;
  const uid = String(userId);
  try {
    const db = await getDatabase();
    if (!db.objectStoreNames.contains(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME)) {
      return;
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction(
        STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME,
        "readwrite",
      );
      tx.objectStore(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME).delete(
        `${PENDING_LINK_PREFIX}${uid}`,
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
};

/**
 * Clears all key records across all accounts.
 */
export const clearAllKeys = async () => {
  memoryTrustedPeers.clear();
  try {
    const db = await getDatabase();
    await new Promise((resolve, reject) => {
      const storeNames = [
        STORAGE_CONFIG.STORE_NAME,
        STORAGE_CONFIG.VAULT_STORE_NAME,
        STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME,
      ].filter((name) => name && db.objectStoreNames.contains(name));
      const tx = db.transaction(storeNames, "readwrite");
      tx.objectStore(STORAGE_CONFIG.STORE_NAME).clear();
      if (db.objectStoreNames.contains(STORAGE_CONFIG.VAULT_STORE_NAME)) {
        tx.objectStore(STORAGE_CONFIG.VAULT_STORE_NAME).clear();
      }
      if (
        STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME &&
        db.objectStoreNames.contains(STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME)
      ) {
        tx.objectStore(STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn("[E2EE KeyStore] Failed to clear all keys:", err);
  }
};

/* ------------------------------------------------------------------ */
/*  Trusted Peer Identity Pinning (TOFU & Key-Change Detection)       */
/* ------------------------------------------------------------------ */

const memoryTrustedPeers = new Map();

export const clearTrustedPeerCache = () => {
  memoryTrustedPeers.clear();
};

export const getTrustedPeerIdentity = async (ownerUserId, peerUserId) => {
  if (!ownerUserId || !peerUserId) return null;
  const key = `${String(ownerUserId)}:${String(peerUserId)}`;
  if (memoryTrustedPeers.has(key)) {
    return memoryTrustedPeers.get(key);
  }
  if (!isIndexedDBSupported()) return null;
  try {
    const db = await getDatabase();
    if (
      !STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME ||
      !db.objectStoreNames.contains(STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME)
    ) {
      return null;
    }
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(
        STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME,
        "readonly",
      );
      const req = tx.objectStore(STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (record) memoryTrustedPeers.set(key, record);
    return record;
  } catch {
    return null;
  }
};

export const saveTrustedPeerIdentity = async (
  ownerUserId,
  peerUserId,
  record,
) => {
  if (!ownerUserId || !peerUserId || !record?.publicJwk) return null;
  const key = `${String(ownerUserId)}:${String(peerUserId)}`;
  const normalized = {
    ownerUserId: String(ownerUserId),
    peerUserId: String(peerUserId),
    publicJwk: {
      kty: "EC",
      crv: "P-256",
      x: record.publicJwk.x,
      y: record.publicJwk.y,
    },
    verified: Boolean(record.verified),
    verifiedAt: record.verified ? record.verifiedAt || new Date().toISOString() : null,
    pinnedAt: record.pinnedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  memoryTrustedPeers.set(key, normalized);
  if (!isIndexedDBSupported()) return normalized;
  try {
    const db = await getDatabase();
    if (
      !STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME ||
      !db.objectStoreNames.contains(STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME)
    ) {
      return normalized;
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction(
        STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME,
        "readwrite",
      );
      tx.objectStore(STORAGE_CONFIG.TRUSTED_PEERS_STORE_NAME).put(normalized, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // memory cache still holds the pinned identity for this session
  }
  return normalized;
};

/* ------------------------------------------------------------------ */
/*  Legacy Database Compatibility Helpers (chatty-e2ee store)          */
/* ------------------------------------------------------------------ */

const getLegacyKeyRecord = async (uid) => {
  if (!isIndexedDBSupported()) return null;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(STORAGE_CONFIG.LEGACY_DB_NAME, 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore(STORAGE_CONFIG.LEGACY_STORE_NAME);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORAGE_CONFIG.LEGACY_STORE_NAME)) {
          db.close();
          return resolve(null);
        }
        const tx = db.transaction(STORAGE_CONFIG.LEGACY_STORE_NAME, "readonly");
        const getReq = tx
          .objectStore(STORAGE_CONFIG.LEGACY_STORE_NAME)
          .get(uid);
        getReq.onsuccess = () => {
          db.close();
          resolve(getReq.result || null);
        };
        getReq.onerror = () => {
          db.close();
          resolve(null);
        };
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

const deleteLegacyKeyRecord = async (uid) => {
  if (!isIndexedDBSupported()) return;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(STORAGE_CONFIG.LEGACY_DB_NAME, 1);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORAGE_CONFIG.LEGACY_STORE_NAME)) {
          db.close();
          return resolve();
        }
        const tx = db.transaction(
          STORAGE_CONFIG.LEGACY_STORE_NAME,
          "readwrite",
        );
        tx.objectStore(STORAGE_CONFIG.LEGACY_STORE_NAME).delete(uid);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};
