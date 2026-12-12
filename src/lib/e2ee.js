import { axiosInstance } from "./axios.js";
import { e2eeManager } from "./e2ee/e2eeManager.js";
import { getUserPublicKeyApi } from "./e2ee/e2ee.api.js";
import { CRYPTO_PARAMS, E2EE_STATUS } from "./e2ee/e2ee.constants.js";
import {
  getDeviceId,
  fetchActiveDevicesForUsers,
  clearDeviceCache,
  touchDeviceActivity,
  verifyPeerIdentityKey,
  computeSafetyNumber,
  markPeerVerified,
  acceptPeerKeyChange,
} from "./e2ee/e2eeDevice.js";
import {
  getCachedPlaintext,
  setCachedPlaintext,
} from "./e2ee/e2eeKeyStore.js";
import { customToast as toast } from "../components/toast/customToastService.js";

const subtle = globalThis.crypto?.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();
const ECDH = {
  name: CRYPTO_PARAMS.ECDH_NAME,
  namedCurve: CRYPTO_PARAMS.ECDH_CURVE,
};

export const assertCryptoSubtle = () => {
  if (!globalThis.crypto?.subtle) {
    const msg =
      "Encryption needs HTTPS. Open the app over https (use ngrok/cloudflared tunnel or deploy)";
    try {
      toast?.error?.(msg, { id: "e2ee-unsupported-https", duration: 8000 });
    } catch {
      // ignore in headless/test environments
    }
    throw new Error(msg);
  }
};

export const b64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
};

export const unb64 = (str) => {
  const clean = String(str || "")
    .trim()
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .replace(/\s+/g, "");
  const padded = clean.padEnd(Math.ceil(clean.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

const randomIv = () =>
  crypto.getRandomValues(new Uint8Array(CRYPTO_PARAMS.AES_GCM_IV_BYTES));

const normalizeId = (v) => {
  if (!v) return "";
  if (typeof v === "object") return String(v._id ?? v.id ?? "");
  return String(v);
};

export const buildDmMessageAad = (
  senderId,
  receiverId,
  senderDeviceId,
  keyVersion,
) =>
  enc.encode(
    `chatty:dm:v2|sender=${normalizeId(senderId)}|receiver=${normalizeId(receiverId)}|senderDevice=${String(senderDeviceId || "default")}|keyVersion=${Number(keyVersion || 1)}`,
  );

export const buildEnvelopeAad = (userId, deviceId, keyVersion) =>
  enc.encode(
    `chatty:env:v2|user=${normalizeId(userId)}|device=${String(deviceId || "default")}|keyVersion=${Number(keyVersion || 1)}`,
  );

export const buildGroupMessageAad = (groupId, senderId, keyVersion) =>
  enc.encode(
    `chatty:group:v2|group=${normalizeId(groupId)}|sender=${normalizeId(senderId)}|keyVersion=${Number(keyVersion || 1)}`,
  );

export const buildMediaAad = (mimeType, byteLength) =>
  enc.encode(
    `chatty:media:v2|mime=${String(mimeType || "application/octet-stream")}|size=${Number(byteLength || 0)}`,
  );

export const sha256Hex = async (bytes) => {
  const hashBuffer = await subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

export const parseMediaEnvelope = (text) => {
  if (
    typeof text !== "string" ||
    !text.startsWith(CRYPTO_PARAMS.MEDIA_ENVELOPE_PREFIX)
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      text.slice(CRYPTO_PARAMS.MEDIA_ENVELOPE_PREFIX.length),
    );
    if (!parsed || typeof parsed !== "object" || !parsed.mediaKey || !parsed.mediaIv) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

export const encryptMediaFile = async (input, options = {}) => {
  assertCryptoSubtle();
  let plainBytes;
  let mimeType = options.mimeType || "application/octet-stream";
  let fileName = options.fileName || "attachment";

  if (input instanceof Uint8Array) {
    plainBytes = input;
  } else if (input instanceof ArrayBuffer) {
    plainBytes = new Uint8Array(input);
  } else if (input && typeof input.arrayBuffer === "function") {
    plainBytes = new Uint8Array(await input.arrayBuffer());
    mimeType = input.type || mimeType;
    fileName = input.name || fileName;
  } else {
    throw new Error("invalid-media-input");
  }

  const mediaKeyRaw = crypto.getRandomValues(new Uint8Array(32));
  const mediaIv = randomIv();
  try {
    const mediaKey = await subtle.importKey("raw", mediaKeyRaw, "AES-GCM", false, [
      "encrypt",
    ]);
    const aad = buildMediaAad(mimeType, plainBytes.byteLength);
    const ct = await subtle.encrypt(
      { name: "AES-GCM", iv: mediaIv, additionalData: aad },
      mediaKey,
      plainBytes,
    );
    const encryptedBytes = new Uint8Array(ct);
    const cipherSha256 = await sha256Hex(encryptedBytes);
    const meta = {
      v: 2,
      mediaKey: b64(mediaKeyRaw),
      mediaIv: b64(mediaIv),
      mimeType,
      fileName,
      size: plainBytes.byteLength,
      cipherSize: encryptedBytes.byteLength,
      cipherSha256,
      duration: options.duration ?? null,
      kind: options.kind ?? null,
      caption: options.caption ?? "",
    };
    const metadataString = `${CRYPTO_PARAMS.MEDIA_ENVELOPE_PREFIX}${JSON.stringify(meta)}`;
    const encryptedBlob =
      typeof Blob !== "undefined"
        ? new Blob([encryptedBytes], { type: "application/octet-stream" })
        : null;
    return { encryptedBytes, encryptedBlob, metadataString, meta };
  } finally {
    mediaKeyRaw.fill(0);
  }
};

export const decryptMediaBytes = async (encryptedBytes, meta) => {
  assertCryptoSubtle();
  if (!meta?.mediaKey || !meta?.mediaIv) {
    throw new Error("INVALID_MEDIA_ENVELOPE");
  }
  const cipherBytes =
    encryptedBytes instanceof Uint8Array
      ? encryptedBytes
      : new Uint8Array(encryptedBytes);

  if (meta.cipherSha256) {
    const actualSha = await sha256Hex(cipherBytes);
    if (actualSha !== meta.cipherSha256) {
      throw new Error("MEDIA_INTEGRITY_FAILED");
    }
  }

  const keyBytes = unb64(meta.mediaKey);
  try {
    const mediaKey = await subtle.importKey("raw", keyBytes, "AES-GCM", false, [
      "decrypt",
    ]);
    const aad = buildMediaAad(meta.mimeType, meta.size);
    const pt = await subtle.decrypt(
      { name: "AES-GCM", iv: unb64(meta.mediaIv), additionalData: aad },
      mediaKey,
      cipherBytes,
    );
    return {
      bytes: new Uint8Array(pt),
      mimeType: meta.mimeType || "application/octet-stream",
      fileName: meta.fileName || "attachment",
    };
  } finally {
    keyBytes.fill(0);
  }
};

const peerCache = new Map();
const sharedCache = new Map();
const groupKeyCache = new Map();
const groupLatest = new Map();
const loading = new Map();
const lastLoad = new Map();
const mediaBlobUrlCache = new Map();

export const clearDecryptedMediaCache = () => {
  for (const url of mediaBlobUrlCache.values()) {
    try {
      if (typeof url === "string" && url.startsWith("blob:")) {
        URL.revokeObjectURL(url);
      }
    } catch {
      // ignore
    }
  }
  mediaBlobUrlCache.clear();
};

export {
  computeSafetyNumber,
  verifyPeerIdentityKey,
  markPeerVerified,
  acceptPeerKeyChange,
};

export const getE2EEStatus = () => e2eeManager.getStatus();
export const whenE2EEReady = () => e2eeManager.whenReady();

export const clearE2EECache = () => {
  e2eeManager.clear();
  clearDeviceCache();
  clearDecryptedMediaCache();
  peerCache.clear();
  sharedCache.clear();
  groupKeyCache.clear();
  groupLatest.clear();
  loading.clear();
  lastLoad.clear();
};

const clearDerived = () => {
  clearDeviceCache();
  peerCache.clear();
  sharedCache.clear();
  groupKeyCache.clear();
  groupLatest.clear();
  loading.clear();
  lastLoad.clear();
};

export { getDeviceId };

export const initE2EE = (userId) => {
  assertCryptoSubtle();
  clearDerived();
  return e2eeManager.init(userId);
};

export const resetE2EEKeys = async (userId, password) => {
  assertCryptoSubtle();
  clearDerived();
  return e2eeManager.resetIdentity(password);
};

export const wipeLocalKeys = () => {
  clearDerived();
  return e2eeManager.clear();
};

const importPublic = (jwk) =>
  subtle.importKey(
    "jwk",
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
    ECDH,
    true,
    [],
  );

const importPublicRaw = (raw) => subtle.importKey("raw", raw, ECDH, true, []);

const fetchPeer = (userId) => {
  const id = String(userId);
  if (peerCache.has(id)) return peerCache.get(id);

  const p = (async () => {
    const me = e2eeManager.me;
    if (me && id === String(me.userId)) {
      return { jwk: me.publicJwk, key: await importPublic(me.publicJwk) };
    }
    try {
      const data = await getUserPublicKeyApi(id);
      const jwk = data?.publicKey;
      if (jwk) {
        return { jwk, key: await importPublic(jwk) };
      }
      return null;
    } catch (e) {
      if (e?.response?.status === 404) return null;
      throw e;
    }
  })();

  peerCache.set(id, p);
  p.then((v) => !v && peerCache.delete(id)).catch(() => peerCache.delete(id));
  return p;
};

const deriveShared = async (privateKey, publicKey) => {
  const bits = await subtle.deriveBits(
    { name: "ECDH", public: publicKey },
    privateKey,
    256,
  );
  const hk = await subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
  return subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(CRYPTO_PARAMS.HKDF_SALT_LENGTH),
      info: enc.encode(CRYPTO_PARAMS.HKDF_INFO_STRING),
    },
    hk,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
};

const pairKey = (userId) => {
  const id = String(userId);
  if (sharedCache.has(id)) return sharedCache.get(id);

  const p = (async () => {
    await e2eeManager.whenReady();
    const me = e2eeManager.me;
    if (!me?.privateKey || e2eeManager.status !== E2EE_STATUS.READY) {
      throw new Error("e2ee-not-ready");
    }
    const peer = await fetchPeer(id);
    if (!peer) {
      throw new Error("peer-has-no-key");
    }
    return deriveShared(me.privateKey, peer.key);
  })();

  sharedCache.set(id, p);
  p.catch(() => sharedCache.delete(id));
  return p;
};

export const encryptFor = async (peerId, plaintext) => {
  assertCryptoSubtle();
  touchDeviceActivity()?.catch?.(() => {});
  await e2eeManager.whenReady();
  const me = e2eeManager.me;
  if (!me?.privateKey || e2eeManager.status !== E2EE_STATUS.READY) {
    throw new Error("e2ee-not-ready");
  }

  const myDeviceId = getDeviceId();
  const senderKeyVersion = me.version || 1;

  // 1. Random 32-byte AES-GCM message key, encrypt plaintext with a random 12-byte IV + v2 AAD
  const msgKeyRaw = crypto.getRandomValues(new Uint8Array(32));
  const msgKey = await subtle.importKey("raw", msgKeyRaw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  const msgIv = randomIv();
  const dmAad = buildDmMessageAad(
    me.userId,
    peerId,
    myDeviceId,
    senderKeyVersion,
  );
  const ct = await subtle.encrypt(
    { name: "AES-GCM", iv: msgIv, additionalData: dmAad },
    msgKey,
    enc.encode(plaintext),
  );

  // 2. Gather active devices of peer + me via fetchActiveDevicesForUsers([peerId, me.userId])
  const destDevices = await fetchActiveDevicesForUsers([peerId, me.userId]);

  // Fall back to fetchPeer(peerId) public key as deviceId "default" if peer has no device entries
  const hasPeerDevice = destDevices.some(
    (d) => String(d.userId) === String(peerId),
  );
  if (!hasPeerDevice) {
    const peer = await fetchPeer(peerId);
    if (!peer?.jwk) {
      throw new Error("peer-has-no-key");
    }
    destDevices.push({
      userId: String(peerId),
      deviceId: "default",
      publicKey: peer.jwk,
      keyVersion: 1,
    });
  }

  // Non-blocking peer identity verification check (TOFU / key-change detection)
  const primaryPeerDev = destDevices.find(
    (d) => String(d.userId) === String(peerId),
  );
  if (primaryPeerDev?.publicKey && String(peerId) !== String(me.userId)) {
    verifyPeerIdentityKey(me.userId, peerId, primaryPeerDev.publicKey)
      .then((res) => {
        if (res?.changed && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("e2ee:peer-key-changed", {
              detail: { peerId: String(peerId), ...res },
            }),
          );
        }
      })
      .catch(() => {});
  }

  // ALWAYS add my current device (getDeviceId(), me.publicJwk)
  const hasMyDevice = destDevices.some(
    (d) => String(d.userId) === String(me.userId) && d.deviceId === myDeviceId,
  );
  if (!hasMyDevice && me.publicJwk) {
    destDevices.push({
      userId: String(me.userId),
      deviceId: myDeviceId,
      publicKey: me.publicJwk,
      keyVersion: senderKeyVersion,
    });
  }

  // Deduplicate target devices by userId:deviceId
  const seenDev = new Set();
  const uniqueDevices = [];
  for (const d of destDevices) {
    if (!d || !d.publicKey || !d.deviceId || !d.userId) continue;
    const key = `${d.userId}:${d.deviceId}`;
    if (!seenDev.has(key)) {
      seenDev.add(key);
      uniqueDevices.push(d);
    }
  }

  // Throw "peer-has-no-key" if no envelope exists for the peer
  const peerExists = uniqueDevices.some(
    (d) => String(d.userId) === String(peerId),
  );
  if (!peerExists) {
    throw new Error("peer-has-no-key");
  }

  // 3. Generate ONE ephemeral ECDH key pair per message
  const ephemeralPair = await subtle.generateKey(ECDH, true, ["deriveBits"]);
  const ephemeralPublicRaw = await subtle.exportKey(
    "raw",
    ephemeralPair.publicKey,
  );
  const ephemeralPublicB64 = b64(ephemeralPublicRaw);

  // For each target device: wrapKey = deriveShared(ephemeralPrivate, devicePublic); wrap message key with AES-GCM + fresh IV + envelope AAD
  const keyEnvelopes = [];
  for (const dev of uniqueDevices) {
    try {
      const targetKeyVersion = dev.keyVersion || 1;
      const devPubKey = await importPublic(dev.publicKey);
      const wrapKey = await deriveShared(ephemeralPair.privateKey, devPubKey);
      const wrapIv = randomIv();
      const envAad = buildEnvelopeAad(
        dev.userId,
        dev.deviceId,
        targetKeyVersion,
      );
      const wrapped = await subtle.encrypt(
        { name: "AES-GCM", iv: wrapIv, additionalData: envAad },
        wrapKey,
        msgKeyRaw,
      );
      // 4. envelope = { deviceId, userId, wrappedKey: "v2:" + base64(ephemeralPublicRaw) + ":" + base64(wrapped), iv, keyVersion }
      keyEnvelopes.push({
        deviceId: String(dev.deviceId),
        userId: String(dev.userId),
        wrappedKey: `v2:${ephemeralPublicB64}:${b64(wrapped)}`,
        iv: b64(wrapIv),
        keyVersion: targetKeyVersion,
      });
    } catch {
      // Continue wrapping for remaining devices if one fails
    }
  }
  msgKeyRaw.fill(0);

  return {
    text: b64(ct),
    iv: b64(msgIv),
    keyEnvelopes,
    senderDeviceId: myDeviceId,
    keyVersion: senderKeyVersion,
    encryptionVersion: CRYPTO_PARAMS.PROTOCOL_VERSION,
    algorithm: CRYPTO_PARAMS.ALGORITHM_V2,
  };
};

export const decryptFrom = async (peerId, cipherB64, ivB64, message = null) => {
  assertCryptoSubtle();
  touchDeviceActivity()?.catch?.(() => {});
  await e2eeManager.whenReady();
  const me = e2eeManager.me;
  const myDeviceId = getDeviceId();
  const envelopes = message?.keyEnvelopes || [];
  const msgId = message?.id || message?._id || null;
  const cacheKey = msgId ? `${msgId}:${String(cipherB64 || "").slice(0, 24)}` : null;
  const isMlsV3 =
    message?.protocolVersion === "mls-v3" ||
    message?.encryptionVersion === 3 ||
    message?.algorithm === "MLS-RFC9420";
  if (isMlsV3) {
    const { webMlsCoordinator } = await import("./e2ee/mlsCoordinator.js");
    const res = await webMlsCoordinator.handleMlsSocketEvent("e2ee:mls:message", {
      id: msgId || undefined,
      mlsGroupId: message?.mlsGroupId,
      epoch: message?.mlsEpoch ?? 0,
      payload: cipherB64,
    });
    if (res?.handled && typeof res?.result?.plaintextUtf8 === "string") {
      return res.result.plaintextUtf8;
    }
    throw new Error(res?.reason || "MLS_DECRYPTION_UNAVAILABLE");
  }

  if (
    message?.encryptionVersion != null &&
    Number(message.encryptionVersion) > CRYPTO_PARAMS.PROTOCOL_VERSION
  ) {
    throw new Error("UNSUPPORTED_PROTOCOL_VERSION");
  }

  const isV2 =
    message?.encryptionVersion === CRYPTO_PARAMS.PROTOCOL_VERSION ||
    message?.algorithm === CRYPTO_PARAMS.ALGORITHM_V2;
  const msgSenderId = normalizeId(message?.senderId) || normalizeId(peerId);
  const msgReceiverId =
    normalizeId(message?.receiverId) ||
    (msgSenderId === normalizeId(me?.userId)
      ? normalizeId(peerId)
      : normalizeId(me?.userId));
  const msgSenderDeviceId = String(message?.senderDeviceId || "default");
  const msgKeyVersion = Number(message?.keyVersion || 1);
  const dmAad = isV2
    ? buildDmMessageAad(
        msgSenderId,
        msgReceiverId,
        msgSenderDeviceId,
        msgKeyVersion,
      )
    : null;

  if (!me?.privateKey || e2eeManager.status !== E2EE_STATUS.READY) {
    console.warn("[E2EE_DEBUG] decryptFrom aborted - not ready", {
      messageId: msgId,
      currentDeviceId: myDeviceId,
      hasPrivateKey: Boolean(me?.privateKey),
      status: e2eeManager.status,
      messageKeyVersion: message?.keyVersion ?? null,
      targetDeviceIds: envelopes.map((e) => e.deviceId),
    });
    throw new Error("e2ee-not-ready");
  }

  if (cacheKey) {
    const cachedPlain = getCachedPlaintext(me.userId, cacheKey);
    if (typeof cachedPlain === "string") {
      return cachedPlain;
    }
  }

  // Collect active key + archived rotated private keys (keyHistory)
  const candidateKeys = [
    { version: me.version || 1, privateKey: me.privateKey },
    ...((Array.isArray(me.keyHistory) ? [...me.keyHistory] : [])
      .reverse()
      .filter((k) => k?.privateKey)
      .map((k) => ({ version: k.version || 1, privateKey: k.privateKey }))),
  ];

  // Temporary debug logging (strictly no private key material logged)
  console.debug("[E2EE_DEBUG] decryptFrom attempt", {
    messageId: msgId,
    currentDeviceId: myDeviceId,
    hasPrivateKey: Boolean(me.privateKey),
    keyVersionsAvailable: candidateKeys.map((k) => k.version),
    messageKeyVersion: message?.keyVersion ?? null,
    targetDeviceIds: envelopes.map((e) => `${e.userId}:${e.deviceId}`),
  });

  const errors = [];

  // Take envelopes where userId === me.userId; try in order: my deviceId, "default", any other of mine
  if (Array.isArray(envelopes) && envelopes.length > 0) {
    const myEnvelopes = envelopes.filter(
      (e) => String(e.userId) === String(me.userId),
    );

    const orderedEnvelopes = [];
    const directDevEnv = myEnvelopes.find((e) => e.deviceId === myDeviceId);
    if (directDevEnv) orderedEnvelopes.push(directDevEnv);

    const defaultDevEnv = myEnvelopes.find(
      (e) => e.deviceId === "default" && e !== directDevEnv,
    );
    if (defaultDevEnv) orderedEnvelopes.push(defaultDevEnv);

    // Also include any other envelope belonging to me.userId so newly linked/restored devices can decrypt historical messages
    for (const env of myEnvelopes) {
      if (!orderedEnvelopes.includes(env)) {
        orderedEnvelopes.push(env);
      }
    }

    for (const env of orderedEnvelopes) {
      const targetVersion = env.keyVersion ?? message?.keyVersion ?? null;
      // Order private keys with matching keyVersion first, then remaining keyHistory
      const orderedKeys = targetVersion
        ? [
            ...candidateKeys.filter((k) => k.version === targetVersion),
            ...candidateKeys.filter((k) => k.version !== targetVersion),
          ]
        : candidateKeys;

      for (const keyEntry of orderedKeys) {
        try {
          let rawMsgKey = null;

          // if wrappedKey starts with "v2:": import ephemeral public key (raw, ECDH curve), derive shared with candidate private key, unwrap
          if (
            typeof env.wrappedKey === "string" &&
            env.wrappedKey.startsWith("v2:")
          ) {
            const parts = env.wrappedKey.split(":");
            if (parts.length === 3) {
              const ephemPubRaw = unb64(parts[1]);
              const wrappedBytes = unb64(parts[2]);
              const ephemPubKey = await importPublicRaw(ephemPubRaw);
              const wrapKey = await deriveShared(keyEntry.privateKey, ephemPubKey);
              const unwrapParams = isV2
                ? {
                    name: "AES-GCM",
                    iv: unb64(env.iv),
                    additionalData: buildEnvelopeAad(
                      env.userId || me.userId,
                      env.deviceId || myDeviceId,
                      env.keyVersion || 1,
                    ),
                  }
                : { name: "AES-GCM", iv: unb64(env.iv) };
              rawMsgKey = await subtle.decrypt(
                unwrapParams,
                wrapKey,
                wrappedBytes,
              );
            }
          } else if (!isV2) {
            // Legacy v1 envelope without AAD (never permitted on v2 messages)
            const isMyOwnMessage =
              message?.senderId != null &&
              String(message.senderId) === String(me.userId);
            const senderUserId = isMyOwnMessage ? me.userId : peerId;
            const senderPeer = await fetchPeer(senderUserId);
            if (senderPeer?.key) {
              const wrapKey = await deriveShared(keyEntry.privateKey, senderPeer.key);
              rawMsgKey = await subtle.decrypt(
                { name: "AES-GCM", iv: unb64(env.iv) },
                wrapKey,
                unb64(env.wrappedKey),
              );
            }
          }

          if (rawMsgKey) {
            const msgKey = await subtle.importKey(
              "raw",
              rawMsgKey,
              "AES-GCM",
              false,
              ["decrypt"],
            );
            const decryptParams = dmAad
              ? { name: "AES-GCM", iv: unb64(ivB64), additionalData: dmAad }
              : { name: "AES-GCM", iv: unb64(ivB64) };
            const pt = await subtle.decrypt(
              decryptParams,
              msgKey,
              unb64(cipherB64),
            );
            const decoded = dec.decode(pt);
            if (cacheKey) {
              setCachedPlaintext(me.userId, cacheKey, decoded);
            }
            return decoded;
          }
        } catch (err) {
          errors.push({
            deviceId: env.deviceId,
            keyVersion: keyEntry.version,
            error: err?.message || String(err),
          });
        }
      }
    }
  }

  if (isV2) {
    // Strictly reject v2 downgrade to unauthenticated pairwise v1 fallback
    if (Array.isArray(envelopes) && envelopes.length > 0) {
      const hasMyEnvelope = envelopes.some(
        (e) => String(e.userId) === String(me.userId),
      );
      if (!hasMyEnvelope) {
        throw new Error("DECRYPTION_KEY_UNAVAILABLE");
      }
    }
    throw new Error("MESSAGE_DECRYPTION_FAILED");
  }

  // if all fail on legacy v1 messages: pairwise decrypt (pairKey + historical keys) with one cache-clear retry
  const runPairwise = async () => {
    const peer = await fetchPeer(peerId);
    if (!peer?.key) throw new Error("peer-has-no-key");
    for (const keyEntry of candidateKeys) {
      try {
        const key = await deriveShared(keyEntry.privateKey, peer.key);
        const pt = await subtle.decrypt(
          { name: "AES-GCM", iv: unb64(ivB64) },
          key,
          unb64(cipherB64),
        );
        return dec.decode(pt);
      } catch (err) {
        errors.push({
          mode: "pairwise",
          keyVersion: keyEntry.version,
          error: err?.message || String(err),
        });
      }
    }
    const key = await pairKey(peerId);
    const pt = await subtle.decrypt(
      { name: "AES-GCM", iv: unb64(ivB64) },
      key,
      unb64(cipherB64),
    );
    return dec.decode(pt);
  };

  try {
    const plain = await runPairwise();
    if (cacheKey) {
      setCachedPlaintext(me.userId, cacheKey, plain);
    }
    return plain;
  } catch (pairErr1) {
    peerCache.delete(String(peerId));
    sharedCache.delete(String(peerId));
    try {
      const plain = await runPairwise();
      if (cacheKey) {
        setCachedPlaintext(me.userId, cacheKey, plain);
      }
      return plain;
    } catch (pairErr2) {
      console.error("[E2EE_DEBUG] decryptFrom failed", {
        messageId: msgId,
        currentDeviceId: myDeviceId,
        hasPrivateKey: Boolean(me.privateKey),
        keyVersionsAvailable: candidateKeys.map((k) => k.version),
        messageKeyVersion: message?.keyVersion ?? null,
        targetDeviceIds: envelopes.map((e) => e.deviceId),
        attemptErrors: errors.slice(0, 6),
        finalError: pairErr2?.message || pairErr1?.message || String(pairErr2),
      });
      // Check if message had envelopes but not for this user/device
      if (Array.isArray(envelopes) && envelopes.length > 0) {
        const hasMyEnvelope = envelopes.some(
          (e) => String(e.userId) === String(me.userId),
        );
        if (!hasMyEnvelope) {
          throw new Error("DECRYPTION_KEY_UNAVAILABLE");
        }
      }
      throw new Error("MESSAGE_DECRYPTION_FAILED");
    }
  }
};

const gk = (groupId, version) => `${groupId}:${version}`;

const importGroupKey = (raw) =>
  subtle.importKey("raw", raw, "AES-GCM", true, ["encrypt", "decrypt"]);

export const wrapGroupKey = async (raw, userId) => {
  assertCryptoSubtle();
  const key = await pairKey(userId);
  const iv = randomIv();
  const ct = await subtle.encrypt({ name: "AES-GCM", iv }, key, raw);
  return { wrappedKey: b64(ct), iv: b64(iv) };
};

export const buildGroupKeyEntries = async (userIds, version) => {
  assertCryptoSubtle();
  const ids = [...new Set(userIds.map(String))];
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const entries = await Promise.all(
    ids.map(async (userId) => ({
      userId,
      version,
      ...(await wrapGroupKey(raw, userId)),
    })),
  );
  return { raw, entries };
};

export const cacheGroupKeyRaw = async (groupId, version, raw) => {
  groupKeyCache.set(gk(groupId, version), await importGroupKey(raw));
  groupLatest.set(
    String(groupId),
    Math.max(groupLatest.get(String(groupId)) || 0, version),
  );
};

export const loadGroupKeys = (groupId, { force = false } = {}) => {
  const id = String(groupId);
  if (loading.has(id)) return loading.get(id);
  if (!force && Date.now() - (lastLoad.get(id) || 0) < 10_000) {
    return Promise.resolve(groupLatest.get(id) || 0);
  }

  const p = (async () => {
    await e2eeManager.whenReady();
    const me = e2eeManager.me;
    if (!me?.privateKey) return 0;

    const res = await axiosInstance.get(`/groups/${id}/keys`, {
      withCredentials: true,
    });
    const { latestVersion = 0, keys = [] } = res.data?.data || {};
    groupLatest.set(id, latestVersion);

    const candidateKeys = [
      me.privateKey,
      ...((Array.isArray(me.keyHistory) ? [...me.keyHistory] : [])
        .reverse()
        .map((h) => h?.privateKey)
        .filter(Boolean)),
    ];

    for (const k of keys) {
      const ck = gk(id, k.version);
      if (groupKeyCache.has(ck) || !k.wrapperPublicKey) continue;
      let wrapperPub = null;
      try {
        wrapperPub = await importPublic(k.wrapperPublicKey);
      } catch {
        continue;
      }
      for (const priv of candidateKeys) {
        try {
          const shared = await deriveShared(priv, wrapperPub);
          const raw = await subtle.decrypt(
            { name: "AES-GCM", iv: unb64(k.iv) },
            shared,
            unb64(k.wrappedKey),
          );
          groupKeyCache.set(ck, await importGroupKey(raw));
          break;
        } catch {
          void 0;
        }
      }
    }
    return latestVersion;
  })().finally(() => {
    loading.delete(id);
    lastLoad.set(id, Date.now());
  });

  loading.set(id, p);
  return p;
};

const getGroupKey = async (groupId, version) => {
  let k = groupKeyCache.get(gk(groupId, version));
  if (!k) {
    await loadGroupKeys(groupId);
    k = groupKeyCache.get(gk(groupId, version));
  }
  return k || null;
};

export const getGroupLatestVersion = (groupId) =>
  groupLatest.get(String(groupId)) || 0;

export const hasGroupEncryptionKey = (groupId, version) =>
  groupKeyCache.has(gk(groupId, version));

export const exportGroupKeyRaw = async (groupId, version) => {
  const k = await getGroupKey(groupId, version);
  return k ? new Uint8Array(await subtle.exportKey("raw", k)) : null;
};

export const encryptGroupText = async (groupId, plaintext) => {
  assertCryptoSubtle();
  await e2eeManager.whenReady();
  const me = e2eeManager.me;
  if (!me?.userId || e2eeManager.status !== E2EE_STATUS.READY) {
    throw new Error("e2ee-not-ready");
  }
  const id = String(groupId);
  let version = groupLatest.get(id);
  if (!version) version = await loadGroupKeys(id, { force: true });
  if (!version) {
    throw new Error("group-not-encrypted");
  }
  let key = await getGroupKey(id, version);
  if (!key) {
    version = await loadGroupKeys(id, { force: true });
    if (version) key = await getGroupKey(id, version);
  }
  if (!key) {
    throw new Error("no-group-key");
  }

  const iv = randomIv();
  const aad = buildGroupMessageAad(id, me.userId, version);
  const ct = await subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    enc.encode(plaintext),
  );
  return {
    text: b64(ct),
    iv: b64(iv),
    keyVersion: version,
    senderDeviceId: getDeviceId(),
    encryptionVersion: CRYPTO_PARAMS.PROTOCOL_VERSION,
    algorithm: CRYPTO_PARAMS.ALGORITHM_V2,
  };
};

export const decryptGroupText = async (
  groupId,
  version,
  cipherB64,
  ivB64,
  messageMeta = null,
) => {
  assertCryptoSubtle();
  await e2eeManager.whenReady();
  const gid = String(groupId);
  const ver = Number(version);
  const isMlsV3 =
    messageMeta?.protocolVersion === "mls-v3" ||
    messageMeta?.encryptionVersion === 3 ||
    messageMeta?.algorithm === "MLS-RFC9420";
  if (isMlsV3) {
    const { webMlsCoordinator } = await import("./e2ee/mlsCoordinator.js");
    const res = await webMlsCoordinator.handleMlsSocketEvent("e2ee:mls:message", {
      id: messageMeta?.id || messageMeta?._id || undefined,
      mlsGroupId: messageMeta?.mlsGroupId || gid,
      epoch: messageMeta?.mlsEpoch ?? 0,
      payload: cipherB64,
    });
    if (res?.handled && typeof res?.result?.plaintextUtf8 === "string") {
      return res.result.plaintextUtf8;
    }
    throw new Error(res?.reason || "MLS_DECRYPTION_UNAVAILABLE");
  }

  if (
    messageMeta?.encryptionVersion != null &&
    Number(messageMeta.encryptionVersion) > CRYPTO_PARAMS.PROTOCOL_VERSION
  ) {
    throw new Error("UNSUPPORTED_PROTOCOL_VERSION");
  }

  const key = await getGroupKey(gid, ver);
  if (!key) throw new Error("no-group-key");

  const isV2 =
    messageMeta?.encryptionVersion === CRYPTO_PARAMS.PROTOCOL_VERSION ||
    messageMeta?.algorithm === CRYPTO_PARAMS.ALGORITHM_V2;

  if (isV2) {
    const senderId = normalizeId(messageMeta?.senderId || messageMeta?.sender);
    if (!senderId) {
      throw new Error("GROUP_V2_MISSING_SENDER");
    }
    const aad = buildGroupMessageAad(gid, senderId, ver);
    const pt = await subtle.decrypt(
      { name: "AES-GCM", iv: unb64(ivB64), additionalData: aad },
      key,
      unb64(cipherB64),
    );
    return dec.decode(pt);
  }

  const pt = await subtle.decrypt(
    { name: "AES-GCM", iv: unb64(ivB64) },
    key,
    unb64(cipherB64),
  );
  return dec.decode(pt);
};

export const applyDecryptedMediaUrl = (msg, url, meta) => {
  if (!msg || !meta) return msg;
  const mimeType = meta.mimeType || "application/octet-stream";
  const kind =
    meta.kind ||
    (mimeType.startsWith("image/")
      ? "image"
      : mimeType.startsWith("video/")
        ? "video"
        : mimeType.startsWith("audio/")
          ? "voice"
          : "file");
  const out = { ...msg };
  if (kind === "image") {
    out.image = {
      url,
      mimeType,
      name: meta.fileName || "image",
      size: meta.size || 0,
    };
    out.file = null;
  } else if (kind === "video") {
    out.video = {
      url,
      mimeType,
      duration: meta.duration || 0,
      name: meta.fileName || "video",
      size: meta.size || 0,
    };
    out.file = null;
  } else if (kind === "voice") {
    out.audio = {
      url,
      mimeType,
      duration: meta.duration || 0,
      name: meta.fileName || "voice",
      size: meta.size || 0,
    };
    out.file = null;
  } else {
    out.file = {
      url,
      mimeType,
      name: meta.fileName || "attachment",
      size: meta.size || 0,
    };
  }
  return out;
};

export const cacheDecryptedMediaUrl = (encUrl, cipherSha256, objUrl) => {
  if (!encUrl || !objUrl) return;
  mediaBlobUrlCache.set(`${encUrl}:${cipherSha256 || ""}`, objUrl);
};

export const hydrateEncryptedMedia = async (msg) => {
  if (!msg || !msg.encryptedMedia || !msg.encryptedMediaMeta) return msg;
  if (
    msg.image?.url?.startsWith("blob:") ||
    msg.video?.url?.startsWith("blob:") ||
    msg.audio?.url?.startsWith("blob:") ||
    msg.file?.url?.startsWith("blob:")
  ) {
    return msg;
  }
  const meta = msg.encryptedMediaMeta;
  const encUrl =
    msg.file?.url || msg.image?.url || msg.audio?.url || msg.video?.url || null;
  if (!encUrl) return msg;

  const cacheKey = `${encUrl}:${meta.cipherSha256 || ""}`;
  const cachedUrl = mediaBlobUrlCache.get(cacheKey);
  if (cachedUrl) {
    return applyDecryptedMediaUrl(msg, cachedUrl, meta);
  }

  if (typeof fetch !== "function" || typeof URL?.createObjectURL !== "function") {
    return msg;
  }

  try {
    const resp = await fetch(encUrl);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const ab = await resp.arrayBuffer();
    const { bytes, mimeType } = await decryptMediaBytes(
      new Uint8Array(ab),
      meta,
    );
    const objUrl = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
    mediaBlobUrlCache.set(cacheKey, objUrl);
    return applyDecryptedMediaUrl(msg, objUrl, meta);
  } catch (err) {
    console.warn("[E2EE Media] Failed to decrypt media attachment:", err?.message);
    return {
      ...msg,
      image: null,
      video: null,
      audio: null,
      file: msg.file
        ? {
            ...msg.file,
            url: null,
            name: meta.fileName || msg.file.name || "Encrypted attachment",
            encryptedMediaLocked: true,
          }
        : null,
    };
  }
};

export const forgetGroup = (groupId) => {
  const id = String(groupId);
  groupLatest.delete(id);
  lastLoad.delete(id);
  for (const k of [...groupKeyCache.keys()]) {
    if (k.startsWith(`${id}:`)) groupKeyCache.delete(k);
  }
};
