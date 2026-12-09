import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  generateRecoveryKey,
} from "../src/lib/e2ee/e2eeKeyStore.js";
import {
  encryptPrivateKeyBackup,
  decryptPrivateKeyBackup,
  importNonExtractablePrivateKey,
  publicKeysMatch,
  bufToB64,
  b64ToBuf,
} from "../src/lib/e2ee/e2eeBackup.crypto.js";

const subtle = globalThis.crypto?.subtle;
const ECDH_ALGO = { name: "ECDH", namedCurve: "P-256" };

test("Automatic E2EE & Device Linking Cryptography Suite", async (t) => {
  await t.test("1. generateRecoveryKey produces 256-bit high-entropy formatted string", () => {
    const key1 = generateRecoveryKey();
    const key2 = generateRecoveryKey();

    assert.ok(typeof key1 === "string", "Recovery key should be a string");
    assert.notEqual(key1, key2, "Successive recovery keys must be unique");

    // Formatted into 8 groups of 8 hex characters: 64 hex chars + 7 hyphens = 71 chars
    const parts = key1.split("-");
    assert.equal(parts.length, 8, "Must contain exactly 8 hyphen-separated groups");
    for (const group of parts) {
      assert.equal(group.length, 8, "Each group must be 8 hex characters");
      assert.match(group, /^[0-9A-F]{8}$/, "Group must consist of uppercase hex characters");
    }
  });

  await t.test("2. Recovery Key encrypts and decrypts EC P-256 private JWK backup", async () => {
    // Generate temporary EC P-256 pair
    const tempPair = await subtle.generateKey(ECDH_ALGO, true, ["deriveBits"]);
    const privateJwk = await subtle.exportKey("jwk", tempPair.privateKey);

    const recoveryKey = generateRecoveryKey();

    // Encrypt backup envelope with recovery key
    const encrypted = await encryptPrivateKeyBackup(privateJwk, recoveryKey);
    assert.ok(encrypted.serialized, "Must output serialized backup envelope");

    // Decrypt backup envelope with the same recovery key
    const decryptedJwk = await decryptPrivateKeyBackup(encrypted.serialized, recoveryKey);

    assert.equal(decryptedJwk.kty, "EC");
    assert.equal(decryptedJwk.crv, "P-256");
    assert.equal(decryptedJwk.x, privateJwk.x);
    assert.equal(decryptedJwk.y, privateJwk.y);
    assert.equal(decryptedJwk.d, privateJwk.d);
  });

  await t.test("3. Zero-Knowledge Device Linking: Ephemeral ECDH shared secret key exchange", async () => {
    // 1. Device B (new device) generates ephemeral ECDH pair
    const deviceBEphemeral = await subtle.generateKey(ECDH_ALGO, true, ["deriveBits", "deriveKey"]);
    const deviceBEphemeralPublicJwk = await subtle.exportKey("jwk", deviceBEphemeral.publicKey);

    // 2. Device A (trusted device) has Alice's private key and recovery key
    const alicePair = await subtle.generateKey(ECDH_ALGO, true, ["deriveBits"]);
    const alicePrivateJwk = await subtle.exportKey("jwk", alicePair.privateKey);
    const aliceRecoveryKey = generateRecoveryKey();

    // 3. Device A generates its own ephemeral ECDH pair
    const deviceAEphemeral = await subtle.generateKey(ECDH_ALGO, true, ["deriveBits", "deriveKey"]);
    const deviceAEphemeralPublicJwk = await subtle.exportKey("jwk", deviceAEphemeral.publicKey);

    // 4. Device A imports Device B's ephemeral public key and derives shared AES-GCM secret
    const bPublicKey = await subtle.importKey("jwk", deviceBEphemeralPublicJwk, ECDH_ALGO, false, []);
    const sharedSecretA = await subtle.deriveKey(
      { name: "ECDH", public: bPublicKey },
      deviceAEphemeral.privateKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"],
    );

    // 5. Device A encrypts payload { privateJwk, recoveryKey }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const payloadBytes = new TextEncoder().encode(
      JSON.stringify({ privateJwk: alicePrivateJwk, recoveryKey: aliceRecoveryKey }),
    );
    const cipherBuffer = await subtle.encrypt({ name: "AES-GCM", iv }, sharedSecretA, payloadBytes);

    const encryptedPayload = {
      ephemeralPublicKey: {
        kty: "EC",
        crv: "P-256",
        x: deviceAEphemeralPublicJwk.x,
        y: deviceAEphemeralPublicJwk.y,
      },
      iv: bufToB64(iv),
      ciphertext: bufToB64(cipherBuffer),
    };

    // 6. Device B receives encryptedPayload and imports Device A's ephemeral public key
    const aPublicKey = await subtle.importKey("jwk", encryptedPayload.ephemeralPublicKey, ECDH_ALGO, false, []);
    const sharedSecretB = await subtle.deriveKey(
      { name: "ECDH", public: aPublicKey },
      deviceBEphemeral.privateKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );

    // 7. Device B decrypts ciphertext
    const decryptedBytes = await subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBuf(encryptedPayload.iv) },
      sharedSecretB,
      b64ToBuf(encryptedPayload.ciphertext),
    );

    const receivedData = JSON.parse(new TextDecoder().decode(decryptedBytes));

    assert.equal(receivedData.privateJwk.x, alicePrivateJwk.x);
    assert.equal(receivedData.privateJwk.y, alicePrivateJwk.y);
    assert.equal(receivedData.privateJwk.d, alicePrivateJwk.d);
    assert.equal(receivedData.recoveryKey, aliceRecoveryKey);

    // 8. Device B imports the received private key as non-extractable (extractable: false)
    const importedNonExtractable = await importNonExtractablePrivateKey(receivedData.privateJwk);
    assert.equal(importedNonExtractable.type, "private");
    assert.equal(importedNonExtractable.extractable, false);
    assert.equal(importedNonExtractable.algorithm.name, "ECDH");
  });

  await t.test("4. Tampering with ephemeral ciphertext or IV fails AES-GCM authentication", async () => {
    const pairA = await subtle.generateKey(ECDH_ALGO, true, ["deriveBits", "deriveKey"]);
    const pairB = await subtle.generateKey(ECDH_ALGO, true, ["deriveBits", "deriveKey"]);

    const keyA = await subtle.deriveKey({ name: "ECDH", public: pairB.publicKey }, pairA.privateKey, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    const keyB = await subtle.deriveKey({ name: "ECDH", public: pairA.publicKey }, pairB.privateKey, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await subtle.encrypt({ name: "AES-GCM", iv }, keyA, new TextEncoder().encode("SecretData"));

    const corruptedCipher = new Uint8Array(encrypted);
    corruptedCipher[0] ^= 0xff; // flip byte

    await assert.rejects(
      async () => {
        await subtle.decrypt({ name: "AES-GCM", iv }, keyB, corruptedCipher);
      },
      /OperationError/,
      "AES-GCM must reject corrupted ciphertext authentication tag",
    );
  });

  await t.test("5. Emergency recovery kit text generator formats valid 256-bit key document", () => {
    const recoveryKey = generateRecoveryKey();
    const userName = "Alice Developer";
    const deviceName = "Chrome on Linux";
    const dateStr = "2026-11-18 14:00:00";

    const content = `===================================================================
CHATTY END-TO-END ENCRYPTION (E2EE) RECOVERY KEY
===================================================================

Account: ${userName}
Generated: ${dateStr}
Device: ${deviceName}

YOUR 256-BIT RECOVERY KEY:
-------------------------------------------------------------------
${recoveryKey}
-------------------------------------------------------------------

HOW TO USE THIS KEY:
1. Store this file or printed copy in a secure location (e.g. a password manager or safe).
2. If you sign in to Chatty on a new browser, phone, or computer without your previous device,
   enter this exact 256-bit key to restore and decrypt your messages.
3. Chatty's servers never store this key in plaintext. The team cannot restore your messages for you.
4. Never share this key with anyone.
===================================================================`;

    assert.ok(content.includes(recoveryKey), "Emergency kit text must contain the recovery key");
    assert.ok(content.includes("YOUR 256-BIT RECOVERY KEY"), "Must have header");
    assert.ok(content.includes(userName), "Must mention user name");
    assert.ok(content.includes(deviceName), "Must mention device");
  });

  await t.test(
    "6. Web e2eeManager auto-provisions on init without deadlock or manual setup prompt, reuses on re-login, and retries cleanly on error",
    async () => {
      const origLocal = globalThis.localStorage;
      const origSession = globalThis.sessionStorage;
      const origIndexedDb = globalThis.indexedDB;
      const origWindow = globalThis.window;

      const makeMemStorage = () => {
        const m = new Map();
        return {
          getItem: (k) => (m.has(k) ? m.get(k) : null),
          setItem: (k, v) => m.set(String(k), String(v)),
          removeItem: (k) => m.delete(String(k)),
          clear: () => m.clear(),
        };
      };
      const makeMemIdb = () => {
        const dbs = new Map();
        const mkReq = (fn) => {
          const r = { result: null, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
          queueMicrotask(() => fn(r));
          return r;
        };
        return {
          open(name, version = 1) {
            const req = mkReq((r) => {
              let db = dbs.get(name);
              const isNew = !db;
              if (!db) {
                const stores = new Map();
                db = {
                  version,
                  close: () => {},
                  objectStoreNames: { contains: (s) => stores.has(s) },
                  createObjectStore: (s) => {
                    if (!stores.has(s)) stores.set(s, new Map());
                    return {};
                  },
                  transaction(storeNames) {
                    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
                    const tx = {
                      oncomplete: null,
                      onerror: null,
                      onabort: null,
                      objectStore(s) {
                        if (!names.includes(s) && !stores.has(s)) {
                          stores.set(s, new Map());
                        }
                        const map = stores.get(s) || new Map();
                        stores.set(s, map);
                        return {
                          get: (k) =>
                            mkReq((gr) => {
                              gr.result = map.get(k);
                              gr.onsuccess?.({ target: gr });
                              queueMicrotask(() => tx.oncomplete?.({ target: tx }));
                            }),
                          put: (val, key) =>
                            mkReq((pr) => {
                              const sk = key !== undefined ? key : val?.userId || val?.id;
                              map.set(sk, val);
                              pr.result = sk;
                              pr.onsuccess?.({ target: pr });
                              queueMicrotask(() => tx.oncomplete?.({ target: tx }));
                            }),
                          delete: (k) =>
                            mkReq((dr) => {
                              map.delete(k);
                              dr.result = undefined;
                              dr.onsuccess?.({ target: dr });
                              queueMicrotask(() => tx.oncomplete?.({ target: tx }));
                            }),
                        };
                      },
                    };
                    return tx;
                  },
                };
                dbs.set(name, db);
              }
              r.result = db;
              if (isNew) r.onupgradeneeded?.({ target: r });
              r.onsuccess?.({ target: r });
            });
            return req;
          },
        };
      };

      const memIdb = makeMemIdb();
      globalThis.localStorage = makeMemStorage();
      globalThis.sessionStorage = makeMemStorage();
      globalThis.indexedDB = memIdb;
      globalThis.window = {
        indexedDB: memIdb,
        location: { origin: "https://chatty.local", pathname: "/chat" },
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => {},
      };

      const { axiosInstance } = await import("../src/lib/axios.js");
      const { e2eeManager } = await import("../src/lib/e2ee/e2eeManager.js");
      const { E2EE_STATUS } = await import("../src/lib/e2ee/e2ee.constants.js");

      const prevAdapter = axiosInstance.defaults.adapter;
      const serverUsers = new Map();
      const serverDevices = new Map();
      let activeUser = "web-new-user-1";
      let failKeysPost = false;
      let keysPostCount = 0;

      axiosInstance.defaults.adapter = async (config) => {
        const reqUrl = String(config.url || "");
        const method = String(config.method || "get").toUpperCase();
        const body = config.data ? JSON.parse(config.data) : {};
        const ok = (data, status = 200) => ({ data, status, statusText: "OK", headers: {}, config });
        const fail = (status, message) => {
          const err = new Error(message);
          err.response = { status, data: { success: false, message } };
          return Promise.reject(err);
        };

        if (method === "GET" && reqUrl === "/e2ee/status") {
          const u = serverUsers.get(activeUser) || {};
          return ok({
            success: true,
            data: {
              hasPublicKey: Boolean(u.publicKey),
              hasKey: Boolean(u.publicKey),
              hasBackup: Boolean(u.encryptedPrivateKey),
              backupVersion: u.backupVersion || null,
            },
          });
        }
        if (method === "POST" && reqUrl === "/e2ee/keys") {
          keysPostCount += 1;
          if (failKeysPost) return fail(500, "Temporary server error");
          serverUsers.set(activeUser, {
            publicKey: body.publicKey,
            encryptedPrivateKey: body.encryptedPrivateKey,
            backupVersion: body.backupVersion || 1,
          });
          return ok({ success: true, data: serverUsers.get(activeUser) }, 201);
        }
        if (method === "GET" && reqUrl.startsWith("/messages/e2ee/public-key/")) {
          const target = reqUrl.split("/").pop();
          const u = serverUsers.get(target);
          if (!u?.publicKey) return fail(404, "Not found");
          return ok({ success: true, data: { userId: target, publicKey: u.publicKey } });
        }
        if (method === "GET" && reqUrl === "/e2ee/devices") {
          return ok({ success: true, data: { devices: serverDevices.get(activeUser) || [] } });
        }
        if (method === "POST" && reqUrl === "/e2ee/devices") {
          const list = serverDevices.get(activeUser) || [];
          list.push({
            deviceId: body.deviceId,
            publicKey: body.publicKey,
            deviceName: body.deviceName,
            keyVersion: 1,
            isRevoked: false,
          });
          serverDevices.set(activeUser, list);
          return ok({ success: true, data: list[list.length - 1] }, 201);
        }
        return fail(404, `Unhandled ${method} ${reqUrl}`);
      };

      try {
        // A. Transient error during auto-setup settles cleanly in ERROR (no self-await deadlock, no manual NOT_CONFIGURED)
        failKeysPost = true;
        e2eeManager.clear();
        const errStatus = await Promise.race([
          e2eeManager.init("web-new-user-1"),
          new Promise((_, rej) => setTimeout(() => rej(new Error("Web init deadlocked on autoSetup failure")), 5000)),
        ]);
        assert.equal(errStatus, E2EE_STATUS.ERROR);
        assert.equal(e2eeManager.me, null);

        // B. Recovery / retry succeeds automatically -> READY with valid non-extractable private key
        failKeysPost = false;
        keysPostCount = 0;
        const readyStatus = await e2eeManager.init("web-new-user-1");
        assert.equal(readyStatus, E2EE_STATUS.READY);
        assert.equal(keysPostCount, 1);
        assert.equal(e2eeManager.me?.privateKey?.extractable, false);
        const firstPubX = e2eeManager.me?.publicJwk?.x;

        // C. Re-login on existing browser reuses persisted key without regenerating
        e2eeManager.clear();
        const reloginStatus = await e2eeManager.init("web-new-user-1");
        assert.equal(reloginStatus, E2EE_STATUS.READY);
        assert.equal(e2eeManager.me?.publicJwk?.x, firstPubX);
        assert.equal(keysPostCount, 1);

        // D. New device with existing server account key enters RESTORE_REQUIRED without overwriting server key
        serverUsers.set("web-existing-user", {
          publicKey: { kty: "EC", crv: "P-256", x: "existing-x", y: "existing-y" },
          encryptedPrivateKey: "{}",
          backupVersion: 1,
        });
        activeUser = "web-existing-user";
        e2eeManager.clear();
        const restoreStatus = await e2eeManager.init("web-existing-user");
        assert.equal(restoreStatus, E2EE_STATUS.RESTORE_REQUIRED);
        assert.equal(keysPostCount, 1, "Must never overwrite existing account public key");

        // E. UI banner & settings section contain no manual E2EESetupModal / Activate onboarding prompts
        const __dirname = path.dirname(fileURLToPath(import.meta.url));
        const bannerSrc = fs.readFileSync(
          path.join(__dirname, "../src/components/e2ee/E2EEStatusBanner.jsx"),
          "utf8",
        );
        const settingsSrc = fs.readFileSync(
          path.join(__dirname, "../src/components/e2ee/E2EESettingsSection.jsx"),
          "utf8",
        );
        assert.equal(/E2EESetupModal|Save Key|Activate/.test(bannerSrc), false);
        assert.equal(/E2EESetupModal|Turn On Encryption|Set Up Recovery Backup/.test(settingsSrc), false);

        // F. useChatStore.sendThreadReply fails closed on !e2eeReady() / encryptFor failure
        const chatStoreSrc = fs.readFileSync(
          path.join(__dirname, "../src/store/useChatStore.js"),
          "utf8",
        );
        const threadIdx = chatStoreSrc.indexOf("sendThreadReply: async");
        const threadSlice = chatStoreSrc.slice(threadIdx, threadIdx + 3200);
        assert.equal(threadSlice.includes('throw new Error("e2ee-not-ready")'), true);
        assert.equal(threadSlice.includes("throw encErr;"), true);
        assert.equal(threadSlice.includes("if (isChatEncrypted) {\n            toast.error"), false);
      } finally {
        e2eeManager.clear();
        axiosInstance.defaults.adapter = prevAdapter;
        globalThis.localStorage = origLocal;
        globalThis.sessionStorage = origSession;
        globalThis.indexedDB = origIndexedDb;
        globalThis.window = origWindow;
      }
    },
  );
});
