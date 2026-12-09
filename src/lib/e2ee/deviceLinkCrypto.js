/**
 * WebCrypto Device-Linking Cryptographic Helpers (v2)
 * Implements P-256 ECDH + HKDF-SHA256 + AES-256-GCM matching docs/device-linking.md.
 * Never logs or exports private key material from non-extractable keys.
 */

import { CRYPTO_PARAMS } from "./e2ee.constants.js";
import { bufToB64, b64ToBuf } from "./e2eeBackup.crypto.js";

const ECDH_ALGO = {
  name: CRYPTO_PARAMS.ECDH_NAME,
  namedCurve: CRYPTO_PARAMS.ECDH_CURVE,
};

const getSubtle = () => {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Secure WebCrypto API is unavailable in this environment.");
  }
  return subtle;
};

const normalizeUserId = (userId) => {
  if (!userId) return "";
  if (typeof userId === "object") {
    return String(userId._id ?? userId.id ?? "");
  }
  return String(userId).trim();
};

export const buildDeviceLinkAad = (userId) => {
  const uid = normalizeUserId(userId);
  if (!uid) {
    throw new Error("User ID is required for device-link AAD.");
  }
  return new TextEncoder().encode(`chatty:link:v2|user=${uid}`);
};

export const validatePublicJwk = (publicJwk) => {
  if (
    !publicJwk ||
    typeof publicJwk !== "object" ||
    "d" in publicJwk ||
    publicJwk.kty !== "EC" ||
    publicJwk.crv !== "P-256" ||
    typeof publicJwk.x !== "string" ||
    !publicJwk.x.trim() ||
    typeof publicJwk.y !== "string" ||
    !publicJwk.y.trim()
  ) {
    throw new Error("Invalid ECDH P-256 public key.");
  }
  return {
    kty: "EC",
    crv: "P-256",
    x: publicJwk.x.trim(),
    y: publicJwk.y.trim(),
  };
};

export const isValidPublicJwk = (publicJwk) => {
  try {
    validatePublicJwk(publicJwk);
    return true;
  } catch {
    return false;
  }
};

/**
 * Generates a fresh non-extractable ECDH P-256 keypair for a new device link request.
 * The private CryptoKey is non-extractable and can be stored safely in IndexedDB.
 */
export const generateDeviceKeyPair = async () => {
  const subtle = getSubtle();
  const pair = await subtle.generateKey(ECDH_ALGO, false, [
    "deriveBits",
    "deriveKey",
  ]);
  const exported = await subtle.exportKey("jwk", pair.publicKey);
  const publicJwk = validatePublicJwk({
    kty: "EC",
    crv: "P-256",
    x: exported.x,
    y: exported.y,
  });

  return {
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    publicJwk,
  };
};

/**
 * Derives an AES-256-GCM CryptoKey from an ECDH P-256 private CryptoKey and peer public JWK
 * using HKDF-SHA256 (32-byte zero salt, info = "chatty-device-link-v2").
 */
export const deriveSharedKey = async (
  privateKey,
  peerPublicJwk,
  usages = ["encrypt", "decrypt"],
) => {
  const subtle = getSubtle();
  if (!privateKey || privateKey.type !== "private") {
    throw new Error("Valid ECDH private key is required.");
  }
  const cleanPeerJwk = validatePublicJwk(peerPublicJwk);
  const peerKey = await subtle.importKey(
    "jwk",
    cleanPeerJwk,
    ECDH_ALGO,
    false,
    [],
  );

  const sharedBits = await subtle.deriveBits(
    { name: "ECDH", public: peerKey },
    privateKey,
    256,
  );
  const hkdfKey = await subtle.importKey("raw", sharedBits, "HKDF", false, [
    "deriveKey",
  ]);

  return subtle.deriveKey(
    {
      name: "HKDF",
      hash: CRYPTO_PARAMS.HKDF_HASH,
      salt: new Uint8Array(CRYPTO_PARAMS.HKDF_SALT_LENGTH),
      info: new TextEncoder().encode(CRYPTO_PARAMS.LINK_HKDF_INFO),
    },
    hkdfKey,
    { name: "AES-GCM", length: CRYPTO_PARAMS.AES_GCM_KEY_BITS },
    false,
    usages,
  );
};

/**
 * Encrypts account key material for a requesting device's public key.
 */
export const encryptKeyMaterial = async (
  keyMaterial,
  recipientPublicJwk,
  userId,
) => {
  const subtle = getSubtle();
  if (!keyMaterial?.privateJwk?.d) {
    throw new Error("Valid account key material is required.");
  }
  const cleanRecipientJwk = validatePublicJwk(recipientPublicJwk);
  const aad = buildDeviceLinkAad(userId);

  // Ephemeral keypair for this single approval transfer
  const ephemeral = await generateDeviceKeyPair();
  const sharedKey = await deriveSharedKey(
    ephemeral.privateKey,
    cleanRecipientJwk,
    ["encrypt"],
  );

  const iv = globalThis.crypto.getRandomValues(
    new Uint8Array(CRYPTO_PARAMS.AES_GCM_IV_BYTES),
  );
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(keyMaterial));
  const cipherBuffer = await subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: aad,
    },
    sharedKey,
    plaintextBytes,
  );

  return {
    linkVersion: 2,
    ephemeralPublicKey: ephemeral.publicJwk,
    iv: bufToB64(iv),
    ciphertext: bufToB64(cipherBuffer),
  };
};

/**
 * Decrypts key transfer payload on the requesting device using its non-extractable private key.
 */
export const decryptKeyMaterial = async (
  encryptedPayload,
  recipientPrivateKey,
  userId,
) => {
  const subtle = getSubtle();
  if (
    !encryptedPayload ||
    typeof encryptedPayload !== "object" ||
    !encryptedPayload.ephemeralPublicKey ||
    !encryptedPayload.iv ||
    !encryptedPayload.ciphertext
  ) {
    throw new Error("Malformed encrypted payload received.");
  }

  const linkVersion = Number(encryptedPayload.linkVersion || 2);
  if (linkVersion !== 2) {
    throw new Error(`Unsupported link payload version: ${linkVersion}`);
  }

  const sharedKey = await deriveSharedKey(
    recipientPrivateKey,
    encryptedPayload.ephemeralPublicKey,
    ["decrypt"],
  );
  const iv = b64ToBuf(encryptedPayload.iv);
  const cipherBytes = b64ToBuf(encryptedPayload.ciphertext);
  const aad = buildDeviceLinkAad(userId);

  let decryptedBuf;
  try {
    decryptedBuf = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: aad,
      },
      sharedKey,
      cipherBytes,
    );
  } catch {
    throw new Error("Failed to authenticate or decrypt device transfer payload.");
  }

  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(decryptedBuf));
  } catch {
    throw new Error("Decrypted device transfer payload is malformed.");
  }

  const priv = data?.privateJwk;
  if (
    !priv ||
    priv.kty !== "EC" ||
    priv.crv !== "P-256" ||
    !priv.x ||
    !priv.y ||
    !priv.d
  ) {
    throw new Error("Transferred key material is incomplete or invalid.");
  }

  return {
    privateJwk: {
      kty: "EC",
      crv: "P-256",
      x: priv.x,
      y: priv.y,
      d: priv.d,
    },
    recoveryKey: data.recoveryKey || null,
    keyVersion:
      Number.isInteger(data.keyVersion) && data.keyVersion >= 1
        ? data.keyVersion
        : 1,
    history: Array.isArray(data.history) ? data.history : [],
  };
};

const bufToB64Url = (buf) =>
  bufToB64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

const b64UrlToBuf = (b64Url) => {
  const b64 = String(b64Url || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  return b64ToBuf(padded);
};

/**
 * Computes cryptographic ECDH P-256 Proof-of-Possession MAC compatible with server verifyAndConsumeDevicePopChallenge.
 * Works directly with non-extractable ECDH CryptoKeys stored in IndexedDB.
 */
export const computeDevicePopProofMac = async ({
  privateKey,
  serverEphemeralPublicKey,
  nonce,
  userId,
  deviceId,
  challengeId,
  purpose = "device_verify",
  requestId = "",
}) => {
  const subtle = getSubtle();
  if (!privateKey || !serverEphemeralPublicKey || !nonce || !challengeId) {
    throw new Error("Missing parameters for cryptographic device proof.");
  }
  const serverPub = await subtle.importKey(
    "jwk",
    validatePublicJwk(serverEphemeralPublicKey),
    ECDH_ALGO,
    false,
    [],
  );
  const sharedBits = await subtle.deriveBits(
    { name: "ECDH", public: serverPub },
    privateKey,
    256,
  );
  const enc = new TextEncoder();
  const hkdfKey = await subtle.importKey("raw", sharedBits, "HKDF", false, [
    "deriveKey",
  ]);
  const hmacKey = await subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: b64UrlToBuf(nonce),
      info: enc.encode("chatty-device-pop-v1"),
    },
    hkdfKey,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign"],
  );

  const canonical = `chatty:device-pop:v1|${purpose}|${normalizeUserId(userId)}|${String(deviceId)}|${String(challengeId)}|${String(requestId || "")}`;
  const macBuf = await subtle.sign("HMAC", hmacKey, enc.encode(canonical));
  return bufToB64Url(macBuf);
};
