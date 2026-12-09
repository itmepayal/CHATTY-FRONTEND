import test from "node:test";
import assert from "node:assert/strict";

import {
  PROTOCOL_VERSIONS,
  MLS_ENGINE_STATUS,
  E2EE_UI_MESSAGES,
  STORAGE_CONFIG,
} from "../src/lib/e2ee/e2ee.constants.js";
import {
  getOrCreateMlsWrappingKey,
  saveSealedMlsState,
  loadSealedMlsState,
  clearSealedMlsState,
} from "../src/lib/e2ee/mlsStateStore.js";
import MlsWorkerClient from "../src/lib/e2ee/mlsWorkerClient.js";
import { webMlsCoordinator } from "../src/lib/e2ee/mlsCoordinator.js";

function installInMemoryIndexedDb() {
  const dbs = new Map();

  function makeReq(run) {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
    queueMicrotask(() => {
      try {
        run(req);
      } catch (err) {
        req.error = err;
        req.onerror?.({ target: req });
      }
    });
    return req;
  }

  return {
    open(name, version = 1) {
      const req = { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => {
        let db = dbs.get(name);
        const upgrade = !db || db.version < version;
        if (!db) {
          db = {
            name,
            version,
            stores: new Map(),
            objectStoreNames: { contains: (s) => db.stores.has(s) },
            createObjectStore: (s) => {
              if (!db.stores.has(s)) db.stores.set(s, new Map());
              return {};
            },
            transaction(storeNames) {
              const names = Array.isArray(storeNames) ? storeNames : [storeNames];
              const tx = {
                oncomplete: null,
                onerror: null,
                onabort: null,
                objectStore(s) {
                  if (!names.includes(s) && !db.stores.has(s)) {
                    throw new Error(`Missing object store ${s}`);
                  }
                  const map = db.stores.get(s) || new Map();
                  db.stores.set(s, map);
                  return {
                    get: (k) =>
                      makeReq((r) => {
                        r.result = map.get(k);
                        r.onsuccess?.({ target: r });
                        queueMicrotask(() => tx.oncomplete?.({ target: tx }));
                      }),
                    put: (val, k) =>
                      makeReq((r) => {
                        map.set(k, val);
                        r.result = k;
                        r.onsuccess?.({ target: r });
                        queueMicrotask(() => tx.oncomplete?.({ target: tx }));
                      }),
                    delete: (k) =>
                      makeReq((r) => {
                        map.delete(k);
                        r.result = undefined;
                        r.onsuccess?.({ target: r });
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
        if (upgrade) {
          db.version = version;
          req.result = db;
          req.onupgradeneeded?.({ target: { result: db } });
        }
        req.result = db;
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };
}

test("Web MLS Preparation: Worker Fail-Closed Probe & Non-Extractable AES-GCM IndexedDB State Sealing", async (t) => {
  const prevWindow = globalThis.window;
  const prevIndexedDb = globalThis.indexedDB;

  const mockIndexedDb = installInMemoryIndexedDb();
  globalThis.indexedDB = mockIndexedDb;
  globalThis.window = { indexedDB: mockIndexedDb };

  t.after(() => {
    globalThis.window = prevWindow;
    globalThis.indexedDB = prevIndexedDb;
  });

  await t.test("1. Protocol constants & unsupported browser detection fail safely", () => {
    assert.equal(PROTOCOL_VERSIONS.LEGACY_V1, "legacy-v1");
    assert.equal(PROTOCOL_VERSIONS.LEGACY_V2, "legacy-v2");
    assert.equal(PROTOCOL_VERSIONS.MLS_V3, "mls-v3");
    assert.ok(E2EE_UI_MESSAGES.NEW_DEVICE_HISTORY_NOTE.includes("Previous message history is not available"));

    const client = new MlsWorkerClient();
    const support = client.checkBrowserSupport();
    // Node has no global Worker constructor -> graceful unsupported detection
    assert.equal(support.hasWorker, false);
    assert.equal(support.supported, false);
  });

  await t.test("2. Wrapping key is non-extractable and seals serialized MLS state per account/device", async () => {
    const aliceKey = await getOrCreateMlsWrappingKey("alice-user-1");
    assert.equal(aliceKey.extractable, false, "Wrapping CryptoKey MUST be non-extractable");
    assert.equal(aliceKey.algorithm.name, "AES-GCM");

    // Attempting to export non-extractable key must fail
    await assert.rejects(
      async () => globalThis.crypto.subtle.exportKey("raw", aliceKey),
    );

    const secretSnapshot = JSON.stringify({
      epoch: 4,
      groupId: "dm:alice:bob",
      epochSecretHex: "super-secret-openmls-state-never-plaintext",
    });

    const saved = await saveSealedMlsState("alice-user-1", "web-dev-1", secretSnapshot);
    assert.equal(saved.persisted, true);

    // Ensure IndexedDB stored ciphertext only, NOT plaintext
    const db = await new Promise((res) => {
      const r = mockIndexedDb.open(STORAGE_CONFIG.DB_NAME, 4);
      r.onsuccess = () => res(r.result);
    });
    const storedMap = db.stores.get(STORAGE_CONFIG.MLS_STATE_STORE_NAME);
    const storedEntry = storedMap.get("alice-user-1:web-dev-1");
    assert.ok(storedEntry.ciphertext instanceof Uint8Array);
    const decodedCipher = new TextDecoder().decode(storedEntry.ciphertext);
    assert.equal(decodedCipher.includes("super-secret-openmls-state"), false);

    // Authorized read succeeds
    const loaded = await loadSealedMlsState("alice-user-1", "web-dev-1", { asText: true });
    assert.equal(loaded, secretSnapshot);

    // Cross-account / cross-device isolation via AAD + separate wrapping key
    const bobRead = await loadSealedMlsState("bob-user-2", "web-dev-1", { asText: true });
    assert.equal(bobRead, null);

    // Tampered ciphertext rejected by AES-GCM tag
    storedEntry.ciphertext[0] ^= 0xff;
    await assert.rejects(
      async () => loadSealedMlsState("alice-user-1", "web-dev-1", { asText: true }),
    );

    await clearSealedMlsState("alice-user-1", "web-dev-1");
    assert.equal(
      await loadSealedMlsState("alice-user-1", "web-dev-1", { asText: true }),
      null,
    );
  });

  await t.test("3. Worker RPC rejects cleanly when compiled WASM core is absent", async () => {
    const prevWorker = globalThis.Worker;
    globalThis.Worker = class MockWorker {
      constructor() {
        this.onmessage = null;
      }
      postMessage(msg) {
        queueMicrotask(() => {
          if (msg.method === "probeCapabilities") {
            this.onmessage?.({
              data: { id: msg.id, ok: true, result: { wasmLoaded: false, status: "engine_not_compiled" } },
            });
          } else {
            this.onmessage?.({
              data: { id: msg.id, ok: false, error: { code: "MLS_WASM_NOT_COMPILED", message: "Not compiled" } },
            });
          }
        });
      }
      terminate() {}
    };

    try {
      const client = new MlsWorkerClient();
      const probe = await client.probe();
      assert.equal(probe.status, MLS_ENGINE_STATUS.ENGINE_NOT_COMPILED);
      await assert.rejects(
        async () => client.call("initEngine"),
        (err) => err.code === "MLS_WASM_NOT_COMPILED",
      );
      client.dispose();
    } finally {
      globalThis.Worker = prevWorker;
    }
  });

  await t.test("4. WebMlsCoordinator fails closed on MLS socket events and preserves state on logout", async () => {
    const snap = await webMlsCoordinator.initialize({
      userId: "alice-coord-1",
      deviceId: "web-coord-1",
      checkRemote: false,
    });
    assert.equal(snap.mlsActive, false);
    assert.equal(snap.storageReady, true);

    const commitRes = await webMlsCoordinator.handleMlsSocketEvent("e2ee:mls:commit", {
      id: "ev-1",
      mlsGroupId: "grp-1",
      epoch: 1,
      payload: "b3BhcXVl",
    });
    assert.equal(commitRes.handled, false);
    assert.equal(commitRes.queuedForSync, true);

    const dupRes = await webMlsCoordinator.handleMlsSocketEvent("e2ee:mls:commit", {
      id: "ev-1",
      mlsGroupId: "grp-1",
      epoch: 1,
      payload: "b3BhcXVl",
    });
    assert.equal(dupRes.duplicate, true);

    webMlsCoordinator.clearSession();
    assert.equal(webMlsCoordinator.getSnapshot().userId, null);
  });
});
