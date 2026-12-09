import { STORAGE_CONFIG } from "./e2ee.constants.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

function isIndexedDbReady() {
  return (
    typeof window !== "undefined" &&
    "indexedDB" in window &&
    window.indexedDB !== null
  );
}

function assertWebCryptoAesGcm() {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error("WebCrypto AES-GCM is unavailable in this browser context.");
  }
}

function openVaultDb() {
  if (!isIndexedDbReady()) {
    return Promise.reject(new Error("IndexedDB is unavailable."));
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(STORAGE_CONFIG.DB_NAME, 4);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME)) {
        db.createObjectStore(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME);
      }
      if (!db.objectStoreNames.contains(STORAGE_CONFIG.MLS_STATE_STORE_NAME)) {
        db.createObjectStore(STORAGE_CONFIG.MLS_STATE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

function wrappingKeyId(userId) {
  return `wrap:${String(userId)}`;
}

function stateRecordId(userId, deviceId) {
  return `${String(userId)}:${String(deviceId)}`;
}

function buildStateAad(userId, deviceId, version = 1) {
  return enc.encode(
    `chatty:mls-state:v${version}|user=${String(userId)}|device=${String(deviceId)}`,
  );
}

/**
 * Retrieves or generates a non-extractable AES-256-GCM CryptoKey for sealing
 * serialized OpenMLS protocol state at rest inside IndexedDB.
 * Never touches localStorage and cannot be exported from WebCrypto.
 */
export async function getOrCreateMlsWrappingKey(userId) {
  if (!userId) throw new Error("userId is required for wrapping key.");
  assertWebCryptoAesGcm();
  const db = await openVaultDb();
  const keyId = wrappingKeyId(userId);

  const existing = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME, "readonly");
    const req = tx.objectStore(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME).get(keyId);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });

  if (existing?.key instanceof CryptoKey) {
    if (existing.key.extractable) {
      throw new Error("Insecure extractable wrapping key detected.");
    }
    return existing.key;
  }

  const wrappingKey = await globalThis.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false, // NON-EXTRACTABLE: cannot be exported out of browser crypto boundary
    ["encrypt", "decrypt"],
  );

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME, "readwrite");
    tx.objectStore(STORAGE_CONFIG.WRAPPING_KEY_STORE_NAME).put(
      {
        userId: String(userId),
        key: wrappingKey,
        createdAt: new Date().toISOString(),
      },
      keyId,
    );
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return wrappingKey;
}

/**
 * Encrypts and stores serialized OpenMLS protocol state at rest in IndexedDB
 * using the account's non-extractable AES-256-GCM wrapping CryptoKey.
 */
export async function saveSealedMlsState(userId, deviceId, plaintextStateBytesOrString) {
  if (!userId || !deviceId) {
    throw new Error("userId and deviceId are required to persist MLS state.");
  }
  const wrappingKey = await getOrCreateMlsWrappingKey(userId);
  const rawBytes =
    plaintextStateBytesOrString instanceof Uint8Array
      ? plaintextStateBytesOrString
      : enc.encode(
          typeof plaintextStateBytesOrString === "string"
            ? plaintextStateBytesOrString
            : JSON.stringify(plaintextStateBytesOrString),
        );

  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const aad = buildStateAad(userId, deviceId, 1);
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    wrappingKey,
    rawBytes,
  );

  const db = await openVaultDb();
  const record = {
    version: 1,
    userId: String(userId),
    deviceId: String(deviceId),
    iv: new Uint8Array(iv),
    ciphertext: new Uint8Array(ciphertext),
    updatedAt: new Date().toISOString(),
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORAGE_CONFIG.MLS_STATE_STORE_NAME, "readwrite");
    tx.objectStore(STORAGE_CONFIG.MLS_STATE_STORE_NAME).put(
      record,
      stateRecordId(userId, deviceId),
    );
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return { persisted: true, updatedAt: record.updatedAt };
}

/**
 * Loads and decrypts sealed OpenMLS protocol state for an account/device pair.
 */
export async function loadSealedMlsState(userId, deviceId, { asText = false } = {}) {
  if (!userId || !deviceId) return null;
  assertWebCryptoAesGcm();
  const db = await openVaultDb();
  const record = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORAGE_CONFIG.MLS_STATE_STORE_NAME, "readonly");
    const req = tx
      .objectStore(STORAGE_CONFIG.MLS_STATE_STORE_NAME)
      .get(stateRecordId(userId, deviceId));
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });

  if (!record?.ciphertext || !record?.iv) return null;

  const wrappingKey = await getOrCreateMlsWrappingKey(userId);
  const aad = buildStateAad(userId, deviceId, record.version || 1);
  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: record.iv, additionalData: aad },
    wrappingKey,
    record.ciphertext,
  );
  const bytes = new Uint8Array(plainBuf);
  return asText ? dec.decode(bytes) : bytes;
}

export async function clearSealedMlsState(userId, deviceId) {
  if (!userId || !deviceId) return false;
  const db = await openVaultDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORAGE_CONFIG.MLS_STATE_STORE_NAME, "readwrite");
    tx.objectStore(STORAGE_CONFIG.MLS_STATE_STORE_NAME).delete(
      stateRecordId(userId, deviceId),
    );
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return true;
}
