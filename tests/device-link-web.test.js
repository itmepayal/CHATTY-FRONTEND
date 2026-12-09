import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  generateDeviceKeyPair,
  deriveSharedKey,
  encryptKeyMaterial,
  decryptKeyMaterial,
  buildDeviceLinkAad,
  isValidPublicJwk,
} from "../src/lib/e2ee/deviceLinkCrypto.js";
import { E2EE_STATUS } from "../src/lib/e2ee/e2ee.constants.js";
import { generateRecoveryKey } from "../src/lib/e2ee/e2eeKeyStore.js";

const subtle = globalThis.crypto.subtle;
const ECDH_ALGO = { name: "ECDH", namedCurve: "P-256" };

const setupBrowserShims = () => {
  const makeMemStorage = () => {
    const store = new Map();
    return {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
  };

  const makeMemIdb = () => {
    const dbs = new Map();
    return {
      open(name, version = 1) {
        const req = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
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
                    const mkReq = (exec) => {
                      const r = { result: undefined, onsuccess: null, onerror: null };
                      queueMicrotask(() => exec(r));
                      return r;
                    };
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
          req.result = db;
          if (isNew) req.onupgradeneeded?.({ target: req });
          req.onsuccess?.({ target: req });
        });
        return req;
      },
    };
  };

  const memIdb = makeMemIdb();
  const dispatched = [];
  const ls = makeMemStorage();
  globalThis.localStorage = ls;
  globalThis.sessionStorage = makeMemStorage();
  globalThis.indexedDB = memIdb;
  if (!globalThis.CustomEvent) {
    globalThis.CustomEvent = class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    };
  }
  globalThis.window = {
    indexedDB: memIdb,
    localStorage: ls,
    location: { origin: "https://chatty.local", pathname: "/chat" },
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: (ev) => dispatched.push(ev),
  };

  return { memIdb, ls, dispatched };
};

test("Phase 2 Web Device Linking Crypto & End-to-End Integration", async (t) => {
  await t.test("ECDH P-256 + HKDF-SHA256 + AES-256-GCM key transfer round-trip & AAD/tamper verification", async () => {
    const userId = "user-crypto-123";
    const { privateKey, publicJwk } = await generateDeviceKeyPair();
    assert.equal(privateKey.extractable, false, "New device private key must be non-extractable");
    assert.equal(isValidPublicJwk(publicJwk), true);
    assert.equal(isValidPublicJwk({ ...publicJwk, kty: "RSA" }), false);

    // Account keypair to transfer
    const acctPair = await subtle.generateKey(ECDH_ALGO, true, ["deriveBits"]);
    const privateJwk = await subtle.exportKey("jwk", acctPair.privateKey);
    const recoveryKey = generateRecoveryKey();

    const encryptedPayload = await encryptKeyMaterial(
      { privateJwk, recoveryKey, keyVersion: 1, history: [] },
      publicJwk,
      userId,
    );

    assert.equal(encryptedPayload.linkVersion, 2);
    assert.equal(isValidPublicJwk(encryptedPayload.ephemeralPublicKey), true);
    assert.ok(encryptedPayload.iv);
    assert.ok(encryptedPayload.ciphertext);

    // HKDF derivation equivalence check (sender & receiver derive matching shared AES key)
    const receiverShared = await deriveSharedKey(
      privateKey,
      encryptedPayload.ephemeralPublicKey,
      ["decrypt"],
    );
    assert.equal(receiverShared.algorithm.name, "AES-GCM");
    assert.equal(receiverShared.algorithm.length, 256);

    const decrypted = await decryptKeyMaterial(
      encryptedPayload,
      privateKey,
      userId,
    );
    assert.equal(decrypted.privateJwk.d, privateJwk.d);
    assert.equal(decrypted.recoveryKey, recoveryKey);
    assert.equal(decrypted.keyVersion, 1);

    // Wrong userId (AAD mismatch) must fail AES-GCM authentication
    assert.notDeepEqual(
      buildDeviceLinkAad("wrong-user"),
      buildDeviceLinkAad(userId),
    );
    await assert.rejects(
      () => decryptKeyMaterial(encryptedPayload, privateKey, "wrong-user"),
      "Mismatched AAD userId must fail GCM authentication",
    );

    // Ciphertext tamper must fail closed
    const tampered = {
      ...encryptedPayload,
      ciphertext:
        encryptedPayload.ciphertext.slice(0, -4) +
        (encryptedPayload.ciphertext.endsWith("AAAA") ? "BBBB" : "AAAA"),
    };
    await assert.rejects(
      () => decryptKeyMaterial(tampered, privateKey, userId),
      "Tampered ciphertext must be rejected",
    );
  });

  await t.test("Manager workflows: initiate, dedup, trusted approve, single-use consume, deny, expiry, rate limit, mismatch & revocation", async () => {
    const { ls } = setupBrowserShims();

    const { axiosInstance } = await import("../src/lib/axios.js");
    const { e2eeManager } = await import("../src/lib/e2ee/e2eeManager.js");
    const {
      saveKeyRecord,
      saveRecoveryKey,
    } = await import("../src/lib/e2ee/e2eeKeyStore.js");
    const {
      encryptPrivateKeyBackup,
      importNonExtractablePrivateKey,
    } = await import("../src/lib/e2ee/e2eeBackup.crypto.js");
    const { getDeviceId, clearDeviceCache } = await import("../src/lib/e2ee/e2eeDevice.js");

    const prevAdapter = axiosInstance.defaults.adapter;

    const uid = "user-v2-web-test";
    const acctPair = await subtle.generateKey(ECDH_ALGO, true, ["deriveBits"]);
    const acctPrivateJwk = await subtle.exportKey("jwk", acctPair.privateKey);
    const acctPublicJwk = {
      kty: "EC",
      crv: "P-256",
      x: acctPrivateJwk.x,
      y: acctPrivateJwk.y,
    };
    const acctRecoveryKey = generateRecoveryKey();
    const backup = await encryptPrivateKeyBackup(acctPrivateJwk, acctRecoveryKey);

    let trustedDevices = [
      {
        id: "db-trusted-1",
        deviceId: "trusted-device-1",
        deviceName: "Trusted Desktop",
        platform: "web",
        trusted: true,
        publicKey: acctPublicJwk,
        lastActive: new Date().toISOString(),
        current: true,
      },
    ];
    let requests = new Map();
    let seq = 0;
    let simulateRateLimit = false;
    let createCalls = 0;

    const setActiveDeviceId = (devId) => {
      ls.setItem("chatty_e2ee_device_id", devId);
      clearDeviceCache();
    };

    axiosInstance.defaults.adapter = async (config) => {
      const url = String(config.url || "");
      const method = String(config.method || "get").toUpperCase();
      const body = config.data ? JSON.parse(config.data) : {};
      const callerDeviceId = config.headers?.["X-Device-Id"] || getDeviceId();
      const ok = (data, status = 200) => ({ data: { success: true, data }, status, statusText: "OK", headers: {}, config });
      const fail = (status, message) => {
        const err = new Error(message);
        err.response = { status, data: { success: false, message } };
        return Promise.reject(err);
      };

      if (method === "GET" && url === "/e2ee/status") {
        return ok({ hasPublicKey: true, hasKey: true, hasBackup: true, backupVersion: 1 });
      }
      if (method === "GET" && url === "/e2ee/backup") {
        return ok({ encryptedPrivateKey: backup.serialized, backupVersion: 1 });
      }
      if (method === "GET" && url.startsWith("/messages/e2ee/public-key/")) {
        return ok({ userId: uid, publicKey: acctPublicJwk });
      }
      if (method === "POST" && url === "/e2ee/devices") {
        const exists = trustedDevices.find((d) => d.deviceId === body.deviceId);
        if (!exists) {
          trustedDevices.push({
            id: `db-${body.deviceId}`,
            deviceId: body.deviceId,
            deviceName: body.deviceName || "Web Device",
            platform: body.platform || "web",
            trusted: true,
            publicKey: body.publicKey,
            lastActive: new Date().toISOString(),
          });
        }
        return ok({ deviceId: body.deviceId, trusted: true }, 201);
      }

      if (method === "POST" && url === "/devices/link-request") {
        if (simulateRateLimit) return fail(429, "Too many requests");
        createCalls += 1;
        const id = `req-${++seq}`;
        // Cancel existing pending for same device
        for (const r of requests.values()) {
          if (r.deviceId === body.deviceId && r.status === "pending") {
            r.status = "expired";
          }
        }
        const rec = {
          id,
          requestId: id,
          userId: uid,
          deviceId: body.deviceId,
          deviceName: body.deviceName || "Chrome on Linux",
          platform: body.platform || "web",
          location: "Ahmedabad",
          newDevicePublicKey: body.newDevicePublicKey,
          status: "pending",
          encryptedPayload: null,
          consumed: false,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
          hasTrustedDevices: trustedDevices.length > 0,
          trustedDeviceCount: trustedDevices.length,
        };
        requests.set(id, rec);
        return ok(rec, 201);
      }

      if (method === "GET" && url === "/devices/link-request/pending") {
        const isTrusted = trustedDevices.some((d) => d.deviceId === callerDeviceId && d.trusted);
        if (!isTrusted) return fail(403, "Only trusted devices can view pending requests");
        const pending = [...requests.values()].filter((r) => r.status === "pending");
        return ok({ requests: pending });
      }

      if (method === "GET" && url.startsWith("/devices/link-request/")) {
        const id = decodeURIComponent(url.split("/").pop());
        const r = requests.get(id);
        if (!r) return fail(404, "Request not found");
        if (r.deviceId !== callerDeviceId) return fail(403, "Forbidden for other devices");
        if (r.consumed) return fail(410, "Payload already retrieved");
        const resp = {
          id: r.id,
          requestId: r.requestId,
          status: r.status,
          expiresAt: r.expiresAt,
        };
        if (r.status === "approved" && r.encryptedPayload) {
          resp.encryptedPayload = r.encryptedPayload;
          r.consumed = true; // single-use retrieval!
        }
        return ok(resp);
      }

      if (method === "POST" && url.endsWith("/approve")) {
        const id = decodeURIComponent(url.split("/")[3]);
        const r = requests.get(id);
        if (!r) return fail(404, "Not found");
        const isTrusted = trustedDevices.some((d) => d.deviceId === callerDeviceId && d.trusted);
        if (!isTrusted) return fail(403, "Untrusted approver");
        if (r.status !== "pending") return fail(409, "Request already resolved");
        r.status = "approved";
        r.encryptedPayload = body.encryptedPayload;
        r.approverDeviceId = callerDeviceId;
        return ok({ success: true, id: r.id, requestId: r.requestId, status: "approved" });
      }

      if (method === "POST" && url.endsWith("/deny")) {
        const id = decodeURIComponent(url.split("/")[3]);
        const r = requests.get(id);
        if (!r) return fail(404, "Not found");
        const isTrusted = trustedDevices.some((d) => d.deviceId === callerDeviceId && d.trusted);
        if (!isTrusted) return fail(403, "Untrusted approver");
        r.status = "denied";
        return ok({ success: true, id: r.id, requestId: r.requestId, status: "denied", sessionRevoked: true });
      }

      if (method === "DELETE" && url.startsWith("/devices/link-request/")) {
        const id = decodeURIComponent(url.split("/").pop());
        requests.delete(id);
        return ok({ cancelled: true });
      }

      if (method === "GET" && url === "/devices") {
        return ok({ devices: trustedDevices });
      }

      if (method === "DELETE" && url.startsWith("/devices/")) {
        const target = decodeURIComponent(url.split("/").pop());
        trustedDevices = trustedDevices.filter((d) => d.id !== target && d.deviceId !== target);
        return ok({ revoked: true, deviceId: target, sessionRevoked: true });
      }

      return fail(404, `Unhandled ${method} ${url}`);
    };

    try {
      // 1. New device enters RESTORE_REQUIRED & initiates link request once (deduped on repeat call)
      setActiveDeviceId("new-device-2");
      e2eeManager.clear();
      const status = await e2eeManager.init(uid);
      assert.equal(status, E2EE_STATUS.RESTORE_REQUIRED);

      const req1 = await e2eeManager.initiateNewDeviceLinkRequest();
      assert.ok(req1.requestId);
      assert.equal(e2eeManager.newDeviceLinkState, "pending");
      assert.equal(createCalls, 1);

      // Calling initiate again reuses the active pending request without duplicate server calls
      const req1Again = await e2eeManager.initiateNewDeviceLinkRequest();
      assert.equal(req1Again.requestId, req1.requestId);
      assert.equal(createCalls, 1);

      // 2. Trusted device fetches pending request, approves with encrypted key material
      setActiveDeviceId("trusted-device-1");
      e2eeManager.clear();
      const nonExtAcctKey = await importNonExtractablePrivateKey(acctPrivateJwk);
      await saveKeyRecord(uid, { privateKey: nonExtAcctKey, publicJwk: acctPublicJwk, version: 1 });
      await saveRecoveryKey(uid, acctRecoveryKey, true);
      const trustedInit = await e2eeManager.init(uid);
      assert.equal(trustedInit, E2EE_STATUS.READY);

      const pendingList = await e2eeManager.refreshPendingApprovalRequests();
      assert.equal(pendingList.length, 1);
      assert.equal(pendingList[0].requestId, req1.requestId);

      // Approver encrypts & uploads payload (privateKey is encrypted cleanly)
      await e2eeManager.approveNewDeviceRequest(pendingList[0]);
      assert.equal(e2eeManager.pendingApprovalRequests.length, 0);
      assert.equal(requests.get(req1.requestId).status, "approved");

      // 3. New device polls, consumes single-use payload, verifies public key & becomes READY
      setActiveDeviceId("new-device-2");
      e2eeManager.me = null;
      e2eeManager.status = E2EE_STATUS.RESTORE_REQUIRED;
      // Delete the approver's key record in shared IDB to simulate isolated new browser storage while keeping its pending session
      const { deleteKeyRecord } = await import("../src/lib/e2ee/e2eeKeyStore.js");
      await deleteKeyRecord(uid);
      e2eeManager.currentUserId = uid;
      e2eeManager.newDeviceLinkRequest = req1;
      e2eeManager.newDeviceLinkState = "pending";

      const pollRes = await e2eeManager.pollNewDeviceLinkStatus(req1.requestId);
      assert.equal(pollRes.status, "approved");
      assert.equal(e2eeManager.status, E2EE_STATUS.READY);
      assert.equal(e2eeManager.me?.privateKey?.extractable, false);

      // Single-use retrieval: a second GET must fail with 410 -> expired/blocked
      const replayRes = await axiosInstance
        .get(`/devices/link-request/${req1.requestId}`, {
          headers: { "X-Device-Id": "new-device-2" },
        })
        .catch((err) => err.response);
      assert.equal(replayRes.status, 410);

      // 4. Deny flow wipes local state & sets denied state
      await deleteKeyRecord(uid);
      e2eeManager.clear();
      await e2eeManager.init(uid);
      const req2 = await e2eeManager.initiateNewDeviceLinkRequest({ force: true });
      setActiveDeviceId("trusted-device-1");
      await axiosInstance.post(
        `/devices/link-request/${req2.requestId}/deny`,
        { approverDeviceId: "trusted-device-1" },
        { headers: { "X-Device-Id": "trusted-device-1" } },
      );
      setActiveDeviceId("new-device-2");
      await e2eeManager.pollNewDeviceLinkStatus(req2.requestId);
      assert.equal(e2eeManager.newDeviceLinkState, "denied");
      assert.equal(e2eeManager.me, null);

      // 5. Expiry flow sets expired state
      const req3 = await e2eeManager.initiateNewDeviceLinkRequest({ force: true });
      requests.get(req3.requestId).status = "expired";
      await e2eeManager.pollNewDeviceLinkStatus(req3.requestId);
      assert.equal(e2eeManager.newDeviceLinkState, "expired");

      // 6. Rate limit error propagates user-friendly message cleanly
      simulateRateLimit = true;
      await assert.rejects(() => e2eeManager.initiateNewDeviceLinkRequest({ force: true }));
      assert.equal(e2eeManager.newDeviceLinkState, "error");
      assert.match(e2eeManager.newDeviceLinkError, /Too many/);
      simulateRateLimit = false;

      // 7. Revocation removes device & flags isDeviceRevoked when caller matches
      setActiveDeviceId("new-device-2");
      e2eeManager.handleDeviceRevocation("new-device-2");
      assert.equal(e2eeManager.isDeviceRevoked, true);
    } finally {
      axiosInstance.defaults.adapter = prevAdapter;
    }
  });

  await t.test("UI copy & old banner removal verification", () => {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const bannerSrc = fs.readFileSync(
      path.join(dir, "../src/components/e2ee/E2EEStatusBanner.jsx"),
      "utf8",
    );
    const requestScreenSrc = fs.readFileSync(
      path.join(dir, "../src/components/e2ee/DeviceLinkRequestScreen.jsx"),
      "utf8",
    );
    const approvalModalSrc = fs.readFileSync(
      path.join(dir, "../src/components/e2ee/DeviceLinkApprovalModal.jsx"),
      "utf8",
    );
    const requestCardSrc = fs.readFileSync(
      path.join(dir, "../src/components/e2ee/PendingDeviceRequestCard.jsx"),
      "utf8",
    );

    assert.doesNotMatch(bannerSrc, /New device detected|E2EEDeviceLinkModal|Link Device|Recovery Key/);
    assert.match(requestScreenSrc, /Waiting for approval on your other device\.\.\./);
    assert.match(requestScreenSrc, /Can&apos;t access your other device\?/);
    assert.doesNotMatch(requestScreenSrc, /\b(E2EE|encryption|recovery key)\b/i);
    assert.match(approvalModalSrc, /Is this you\?/);
    assert.match(requestCardSrc, /Yes, approve/);
    assert.match(requestCardSrc, /No, deny/);
  });
});
