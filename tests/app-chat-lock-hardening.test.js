/* global Buffer */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { register } from "node:module";

const esbuildUrl = import.meta.resolve("esbuild");
const tsLoaderSource = `
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import esbuild from ${JSON.stringify(esbuildUrl)};
export async function load(url, context, nextLoad) {
  if (url.endsWith(".ts")) {
    const code = fs.readFileSync(fileURLToPath(url), "utf8");
    const out = esbuild.transformSync(code, { loader: "ts", format: "esm" });
    return { format: "module", source: out.code, shortCircuit: true };
  }
  return nextLoad(url, context);
}
`;
register(`data:text/javascript;base64,${Buffer.from(tsLoaderSource).toString("base64")}`, import.meta.url);

class MockStorage {
  constructor() {
    this.store = new Map();
  }
  getItem(key) {
    return this.store.get(String(key)) ?? null;
  }
  setItem(key, value) {
    this.store.set(String(key), String(value));
  }
  removeItem(key) {
    this.store.delete(String(key));
  }
  clear() {
    this.store.clear();
  }
  get length() {
    return this.store.size;
  }
  key(index) {
    return Array.from(this.store.keys())[index] ?? null;
  }
}

const docListeners = new Map();
globalThis.localStorage = new MockStorage();
globalThis.sessionStorage = new MockStorage();
globalThis.window = {
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => {},
  location: { hostname: "localhost" },
  focus: () => {},
};
globalThis.document = {
  visibilityState: "visible",
  addEventListener: (ev, fn) => {
    if (!docListeners.has(ev)) docListeners.set(ev, new Set());
    docListeners.get(ev).add(fn);
  },
  removeEventListener: (ev, fn) => {
    docListeners.get(ev)?.delete(fn);
  },
  hasFocus: () => true,
};

const {
  TIMEOUT_MS,
  saveLocalConfig,
  isSessionUnlocked,
  setSessionUnlocked,
  isAppLockActiveSync,
} = await import("../src/lib/appLockStorage.js");
const { hashPinPbkdf2, verifyPinPbkdf2 } = await import("../src/lib/appLockCrypto.js");
const { useAppLockStore } = await import("../src/store/useAppLockStore.js");
const { useChatLockStore } = await import("../src/store/useChatLockStore.js");
const { usePrivacyStore } = await import("../src/store/usePrivacyStore.js");
const { axiosInstance } = await import("../src/lib/axios.js");

test("Web App Lock & Chat Lock Hardening Suite", async (t) => {
  axiosInstance.post = async (url, body) => {
    if (url.includes("/lock/setup")) {
      return { data: { data: { unlockToken: `tok_${body.scope || "app"}`, appLockTimeout: body.timeout } } };
    }
    if (url.includes("/lock/verify")) {
      return { data: { data: { unlockToken: `tok_${body.chatId || body.scope || "app"}` } } };
    }
    if (url.includes("/lock/disable")) {
      return { data: { data: { appLockEnabled: false } } };
    }
    return { data: { data: {} } };
  };

  t.after(() => {
    useAppLockStore.getState().reset();
    useChatLockStore.getState().reset();
  });

  await t.test("1. Supports 30s timeout and never persists 'true' for 'immediately'", () => {
    assert.equal(TIMEOUT_MS["30s"], 30_000);
    setSessionUnlocked("u_imm", true, 0);
    assert.equal(isSessionUnlocked("u_imm", "immediately"), false);
    setSessionUnlocked("u_30s", true, TIMEOUT_MS["30s"]);
    assert.equal(isSessionUnlocked("u_30s", "30s"), true);
  });

  await t.test("2. Chat Lock unlock token strictly isolated per chatId (no app fallback) and Chat A unlock keeps Chat B locked", async () => {
    const chatA = "65aa11111111111111111111";
    const chatB = "65aa22222222222222222222";
    usePrivacyStore.setState({
      privacy: {
        ...usePrivacyStore.getState().privacy,
        lockedChats: [chatA, chatB],
        chatLockEnabled: true,
      },
    });
    useChatLockStore.setState({
      unlockedInSession: new Set(),
      unlockTokens: { app: "tok_app_should_never_leak" },
      activeLockModalChatId: null,
    });

    // Must NOT fall back to "app" token for any chat
    assert.equal(useChatLockStore.getState().getUnlockToken(chatA), null);
    assert.equal(useChatLockStore.getState().getUnlockToken(chatB), null);
    assert.equal(useChatLockStore.getState().isChatLocked(chatA), true);
    assert.equal(useChatLockStore.getState().isChatLocked(chatB), true);

    // Unlock Chat A -> Chat A unlocked, Chat B STILL locked
    assert.equal(await useChatLockStore.getState().unlockChatWithPin(chatA, "1234"), true);
    assert.equal(useChatLockStore.getState().isChatLocked(chatA), false);
    assert.equal(useChatLockStore.getState().getUnlockToken(chatA), `tok_${chatA}`);
    assert.equal(useChatLockStore.getState().isChatLocked(chatB), true);
    assert.equal(useChatLockStore.getState().getUnlockToken(chatB), null);
  });

  await t.test("3. Background visibility immediately locks 'immediately' timeout and cascades to re-lock chats; Chat Lock survives App Lock disable", async () => {
    const uid = "u_cascade";
    const chatA = "65bb11111111111111111111";
    const { verifier } = await hashPinPbkdf2("0420");
    saveLocalConfig(uid, { enabled: true, verifier, timeout: "immediately", biometricsEnabled: false });
    await useAppLockStore.getState().initAppLock(null, uid);
    assert.equal(useAppLockStore.getState().isLocked, true);
    assert.equal(await useAppLockStore.getState().unlock("0420"), true);
    assert.equal(useAppLockStore.getState().isLocked, false);

    // Also unlock Chat A
    usePrivacyStore.setState({
      privacy: {
        ...usePrivacyStore.getState().privacy,
        lockedChats: [chatA],
        chatLockEnabled: true,
      },
    });
    assert.equal(await useChatLockStore.getState().unlockChatWithPin(chatA, "9999"), true);
    assert.equal(useChatLockStore.getState().isChatLocked(chatA), false);

    // Hide browser tab with "immediately" -> App Lock locks AND cascades to Chat Lock
    globalThis.document.visibilityState = "hidden";
    for (const fn of docListeners.get("visibilitychange") || []) fn();
    assert.equal(useAppLockStore.getState().isLocked, true);
    // Allow microtask cascade to settle
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(useChatLockStore.getState().isChatLocked(chatA), true);

    // Unlock App Lock again and disable App Lock -> lockedChats list stays active!
    assert.equal(await useAppLockStore.getState().unlock("0420"), true);
    assert.equal(await useAppLockStore.getState().disablePin("0420"), true);
    assert.equal(useAppLockStore.getState().isConfigured, false);
    assert.equal(useChatLockStore.getState().isChatLockConfigured(chatA), true);
    assert.equal(useChatLockStore.getState().isChatLocked(chatA), true);
  });

  await t.test("4. Boot-time synchronous guard prevents route/deep-link flash and Web Modal exposes 30s + constant-time verify", async () => {
    const uid = "u_sync_boot";
    const { verifier } = await hashPinPbkdf2("0007");
    saveLocalConfig(uid, { enabled: true, verifier, timeout: "30s", biometricsEnabled: false });
    assert.equal(isAppLockActiveSync(uid), true);
    assert.equal(await verifyPinPbkdf2("0007", verifier), true);
    assert.equal(await verifyPinPbkdf2("0008", verifier), false);

    const appSrc = fs.readFileSync(path.resolve(import.meta.dirname, "../src/App.jsx"), "utf8");
    const declIdx = appSrc.indexOf("const isAppLocked =");
    const initDeclIdx = appSrc.indexOf("const isAppLockInitializing =");
    const syncDeclIdx = appSrc.indexOf("const needsSyncLockCheck =");
    const firstUsageIdx = appSrc.indexOf("if (!authUser || !search || isAppLocked");
    const depUsageIdx = appSrc.indexOf("[authUser, search, isAppLocked, isAppLockInitializing, needsSyncLockCheck]");
    assert.ok(declIdx > 0 && initDeclIdx > 0 && syncDeclIdx > 0, "Lock state declarations must exist in App.jsx");
    assert.ok(firstUsageIdx > declIdx && depUsageIdx > syncDeclIdx, "App Lock selectors/flags must be initialized BEFORE useEffect uses them (prevent TDZ ReferenceError)");
    assert.ok(appSrc.includes("needsSyncLockCheck"), "App.jsx must guard initial boot sync check before rendering protected routes");
    assert.ok(appSrc.includes("!authUser || !search || isAppLocked || isAppLockInitializing || needsSyncLockCheck"));

    const modalSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, "../src/components/settings/privacy/AppLockModal.jsx"),
      "utf8",
    );
    assert.ok(modalSrc.includes('"30s"'), "AppLockModal must offer 30s option");
  });
});
