import {
  registerDeviceApi,
  getDevicesPublicKeysApi,
  getUserPublicKeyApi,
  heartbeatDeviceApi,
} from "./e2ee.api.js";
import {
  getTrustedPeerIdentity,
  saveTrustedPeerIdentity,
} from "./e2eeKeyStore.js";

const DEVICE_ID_KEY = "chatty_e2ee_device_id";
const DEVICE_CACHE_TTL_MS = 20_000;
const REGISTRATION_COOLDOWN_MS = 60_000;

let inMemoryDeviceId = null;
let lastRegisteredKey = null;
let lastRegisteredTime = 0;
let lastRegisteredResult = null;

const deviceCache = new Map();
const deviceCacheTimers = new Map();

const generateUuid = () => {
  if (typeof crypto?.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const isPersistentStorageAvailable = () => {
  try {
    const testKey = "__chatty_storage_test__";
    localStorage.setItem(testKey, "1");
    localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
};

export const getDeviceId = () => {
  try {
    if (typeof localStorage !== "undefined") {
      let id = localStorage.getItem(DEVICE_ID_KEY);
      if (
        id &&
        typeof id === "string" &&
        id.trim().length > 0 &&
        id !== "device-session-fallback"
      ) {
        try {
          localStorage.setItem("chatty:device_id", id.trim());
        } catch {}
        inMemoryDeviceId = id.trim();
        return id.trim();
      }
      const browserId = localStorage.getItem("chatty:device_id");
      if (
        browserId &&
        typeof browserId === "string" &&
        browserId.trim().length > 0 &&
        browserId !== "device-session-fallback"
      ) {
        id = browserId.trim();
      } else {
        id = generateUuid();
      }
      try {
        localStorage.setItem(DEVICE_ID_KEY, id);
        localStorage.setItem("chatty:device_id", id);
      } catch {}
      inMemoryDeviceId = id;
      return id;
    }
  } catch {}

  try {
    if (typeof sessionStorage !== "undefined") {
      let sessId = sessionStorage.getItem(DEVICE_ID_KEY);
      if (
        sessId &&
        typeof sessId === "string" &&
        sessId.trim().length > 0 &&
        sessId !== "device-session-fallback"
      ) {
        inMemoryDeviceId = sessId;
        return sessId;
      }
      sessId = generateUuid();
      try {
        sessionStorage.setItem(DEVICE_ID_KEY, sessId);
      } catch {}
      inMemoryDeviceId = sessId;
      return sessId;
    }
  } catch {}

  if (!inMemoryDeviceId || inMemoryDeviceId === "device-session-fallback") {
    inMemoryDeviceId = generateUuid();
    console.warn(
      "[E2EE Device] Browser storage unavailable. Using ephemeral in-memory device ID for this session.",
    );
  }
  return inMemoryDeviceId;
};

export const getDeviceName = () => {
  try {
    const ua = navigator.userAgent || "";
    let browser = "Web Client";
    if (ua.includes("Firefox")) browser = "Firefox";
    else if (ua.includes("Edg")) browser = "Edge";
    else if (ua.includes("Chrome")) browser = "Chrome";
    else if (ua.includes("Safari")) browser = "Safari";

    let os = "Device";
    if (ua.includes("Windows")) os = "Windows";
    else if (ua.includes("Android")) os = "Android";
    else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
    else if (ua.includes("Mac")) os = "Mac";
    else if (ua.includes("Linux")) os = "Linux";

    return `${browser} on ${os}`;
  } catch {
    return "Web Browser";
  }
};

export const registerCurrentDevice = async (userId, publicJwk) => {
  if (!userId || !publicJwk) return null;
  const deviceId = getDeviceId();
  const deviceName = getDeviceName();

  const fingerprint = `${userId}:${deviceId}:${publicJwk.x}:${publicJwk.y}`;
  const now = Date.now();

  // Deduplication check: if registered recently with identical key, just send a heartbeat
  if (
    lastRegisteredKey === fingerprint &&
    now - lastRegisteredTime < REGISTRATION_COOLDOWN_MS
  ) {
    heartbeatDeviceApi?.(deviceId).catch(() => {});
    return lastRegisteredResult;
  }

  try {
    const result = await registerDeviceApi({
      deviceId,
      publicKey: publicJwk,
      deviceName,
    });
    lastRegisteredKey = fingerprint;
    lastRegisteredTime = now;
    lastRegisteredResult = result;
    return result;
  } catch (err) {
    if (err?.response?.status === 403) {
      console.warn("[E2EE Device] Current device has been revoked on server.");
      return { isRevoked: true };
    }
    console.warn("[E2EE Device] Failed to register device key:", err?.message);
    return null;
  }
};

let lastHeartbeatTime = 0;
const HEARTBEAT_THROTTLE_MS = 60_000;

export const touchDeviceActivity = async () => {
  const now = Date.now();
  if (now - lastHeartbeatTime < HEARTBEAT_THROTTLE_MS) return null;
  lastHeartbeatTime = now;
  try {
    const deviceId = getDeviceId();
    if (!deviceId || deviceId === "device-session-fallback") return null;
    const res = await heartbeatDeviceApi(deviceId);
    return res;
  } catch (err) {
    if (err?.response?.status === 403) {
      console.warn("[E2EE Device] Device heartbeat failed: device is revoked.");
      return { isRevoked: true };
    }
    return null;
  }
};

/**
 * Clears the in-memory device public key cache and registration state.
 */
export const clearDeviceCache = () => {
  deviceCache.clear();
  deviceCacheTimers.clear();
  lastRegisteredKey = null;
  lastRegisteredTime = 0;
  lastRegisteredResult = null;
  lastHeartbeatTime = 0;
};

/**
 * Fetches active devices for target users (recipient + sender's other devices).
 * @param {string[]} userIds
 * @returns {Promise<Array<{ userId: string, deviceId: string, publicKey: object }>>}
 */
export const fetchActiveDevicesForUsers = async (userIds) => {
  const uniqueIds = [...new Set((userIds || []).map(String).filter(Boolean))];
  if (!uniqueIds.length) return [];

  const now = Date.now();
  const needed = uniqueIds.filter((id) => {
    const cachedTime = deviceCacheTimers.get(id);
    return !cachedTime || now - cachedTime > DEVICE_CACHE_TTL_MS;
  });

  if (needed.length > 0) {
    try {
      const res = await getDevicesPublicKeysApi(needed);
      const userDevices = res?.userDevices || {};

      for (const uid of needed) {
        const devices = userDevices[uid] || [];
        deviceCache.set(uid, devices);
        deviceCacheTimers.set(uid, now);
      }
    } catch (err) {
      console.warn("[E2EE Device] Batch device lookup failed:", err?.message);
    }
  }

  const allDevices = [];
  for (const uid of uniqueIds) {
    let devices = deviceCache.get(uid);

    if (!devices || devices.length === 0) {
      try {
        const pub = await getUserPublicKeyApi(uid);
        if (pub?.publicKey) {
          devices = [
            {
              deviceId: "default",
              publicKey: pub.publicKey,
            },
          ];
          deviceCache.set(uid, devices);
          deviceCacheTimers.set(uid, now);
        }
      } catch {
        devices = [];
      }
    }

    if (Array.isArray(devices)) {
      for (const d of devices) {
        if (d?.publicKey) {
          allDevices.push({
            userId: uid,
            deviceId: d.deviceId || "default",
            publicKey: d.publicKey,
          });
        }
      }
    }
  }

  return allDevices;
};

export const computeKeyFingerprint = async (publicJwk) => {
  try {
    const point = await canonicalP256Point(publicJwk);
    const hashBuffer = await crypto.subtle.digest("SHA-256", point);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hex = hashArray
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    return (
      hex
        .slice(0, 32)
        .match(/.{1,4}/g)
        ?.join(" ") || hex.slice(0, 32)
    );
  } catch {
    return "";
  }
};

const canonicalP256Point = async (jwk) => {
  if (!jwk?.x || !jwk?.y || (jwk.kty && jwk.kty !== "EC") || (jwk.crv && jwk.crv !== "P-256")) {
    throw new Error("Invalid P-256 public key");
  }
  const decode = (value) => {
    const clean = String(value).replace(/-/g, "+").replace(/_/g, "/");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) throw new Error("Invalid coordinate");
    const binary = atob(clean.padEnd(Math.ceil(clean.length / 4) * 4, "="));
    if (!binary.length || binary.length > 32) throw new Error("Invalid coordinate length");
    const bytes = new Uint8Array(32);
    for (let i = 0; i < binary.length; i++) bytes[32 - binary.length + i] = binary.charCodeAt(i);
    return bytes;
  };
  const x = decode(jwk.x), y = decode(jwk.y);
  const point = new Uint8Array(65);
  point[0] = 4; point.set(x, 1); point.set(y, 33);
  const toB64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: toB64Url(x), y: toB64Url(y), ext: true }, { name: "ECDH", namedCurve: "P-256" }, false, []);
  return point;
};

const compareBytes = (a, b) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};
const bytesToHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export const computeSafetyNumber = async (
  myUserId,
  myPublicJwk,
  peerUserId,
  peerPublicJwk,
) => {
  if (
    !myUserId ||
    !peerUserId ||
    !myPublicJwk?.x ||
    !myPublicJwk?.y ||
    !peerPublicJwk?.x ||
    !peerPublicJwk?.y
  ) {
    return null;
  }

  try {
  const keys = (await Promise.all([canonicalP256Point(myPublicJwk), canonicalP256Point(peerPublicJwk)])).sort(compareBytes);
  const prefix = new TextEncoder().encode("chatty-safety-v3\0");
  const raw = new Uint8Array(prefix.length + 4 + keys[0].length + 4 + keys[1].length);
  raw.set(prefix, 0);
  const view = new DataView(raw.buffer);
  let offset = prefix.length;
  view.setUint32(offset, keys[0].length, false); offset += 4; raw.set(keys[0], offset); offset += keys[0].length;
  view.setUint32(offset, keys[1].length, false); offset += 4; raw.set(keys[1], offset);
  const fingerprint = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
  const expand = async (counter) => {
    const input = new Uint8Array(fingerprint.length + 1);
    input.set(fingerprint);
    input[input.length - 1] = counter;
    return new Uint8Array(await crypto.subtle.digest("SHA-256", input));
  };
  const buf = new Uint8Array(64);
  buf.set(await expand(0), 0);
  buf.set(await expand(1), 32);

  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const blocks = [];
  for (let i = 0; i < 12; i++) {
    const n = dv.getUint32(i * 4, false) % 100000;
    blocks.push(String(n).padStart(5, "0"));
  }
  return {
    safetyNumber: blocks.join(" "),
    blocks,
    qrPayload: `chatty-safety-v3:${bytesToHex(keys[0])}:${bytesToHex(keys[1])}`,
  };
  } catch { return null; }
};

export const verifyPeerIdentityKey = async (
  ownerUserId,
  peerUserId,
  currentPublicJwk,
) => {
  if (!ownerUserId || !peerUserId || !currentPublicJwk?.x || !currentPublicJwk?.y) {
    return { status: "unconfigured", changed: false, verified: false };
  }
  const existing = await getTrustedPeerIdentity(ownerUserId, peerUserId);
  if (!existing?.publicJwk) {
    await saveTrustedPeerIdentity(ownerUserId, peerUserId, {
      publicJwk: currentPublicJwk,
      verified: false,
    });
    return { status: "pinned", changed: false, verified: false };
  }
  const [existingFingerprint, currentFingerprint] = await Promise.all([
    computeKeyFingerprint(existing.publicJwk), computeKeyFingerprint(currentPublicJwk),
  ]);
  if (existingFingerprint && existingFingerprint === currentFingerprint) {
    return {
      status: existing.verified ? "verified" : "pinned",
      changed: false,
      verified: Boolean(existing.verified),
    };
  }
  return {
    status: "key_changed",
    changed: true,
    verified: false,
    previousKey: existing.publicJwk,
    currentKey: currentPublicJwk,
  };
};

export const markPeerVerified = async (ownerUserId, peerUserId, publicJwk) => {
  if (!ownerUserId || !peerUserId || !publicJwk?.x || !publicJwk?.y) return null;
  return saveTrustedPeerIdentity(ownerUserId, peerUserId, {
    publicJwk,
    verified: true,
    verifiedAt: new Date().toISOString(),
  });
};

export const acceptPeerKeyChange = async (ownerUserId, peerUserId, newPublicJwk) => {
  if (!ownerUserId || !peerUserId || !newPublicJwk?.x || !newPublicJwk?.y) return null;
  return saveTrustedPeerIdentity(ownerUserId, peerUserId, {
    publicJwk: newPublicJwk,
    verified: false,
  });
};
