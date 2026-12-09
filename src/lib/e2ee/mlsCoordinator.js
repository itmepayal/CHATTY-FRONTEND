import { MLS_ENGINE_STATUS, PROTOCOL_VERSIONS } from "./e2ee.constants.js";
import { clearDeviceCache } from "./e2eeDevice.js";
import { mlsWorkerClient } from "./mlsWorkerClient.js";
import { loadSealedMlsState, saveSealedMlsState } from "./mlsStateStore.js";
import { probeMlsBootstrapReadiness } from "./mlsBootstrap.js";
import {
  ackMlsWelcomeApi,
  listPendingMlsWelcomesApi,
  syncMlsConversationEventsApi,
} from "./mlsApi.js";

/**
 * Fail-closed MLS coordinator for Chatty Web.
 * Connects the Web Worker RPC, sealed IndexedDB storage, REST sync, and Socket.IO events.
 * Keeps `mlsActive: false` until the compiled OpenMLS WASM core is present and initialized.
 */
class WebMlsCoordinator {
  constructor() {
    this.userId = null;
    this.deviceId = null;
    this.readiness = {
      mlsActive: false,
      state: MLS_ENGINE_STATUS.UNINITIALIZED,
      wasmLoaded: false,
      storageReady: false,
      workerSupported: false,
      supportedProtocols: [PROTOCOL_VERSIONS.LEGACY_V1, PROTOCOL_VERSIONS.LEGACY_V2],
    };
    this.seenEventIds = new Set();
    this.pendingSyncGroups = new Set();
    this.subscribers = new Set();
  }

  subscribe(fn) {
    if (typeof fn !== "function") return () => {};
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  notify() {
    const snap = this.getSnapshot();
    for (const fn of this.subscribers) {
      try {
        fn(snap);
      } catch {
        // ignore listener errors
      }
    }
  }

  getSnapshot() {
    return {
      ...this.readiness,
      userId: this.userId,
      deviceId: this.deviceId,
      pendingSyncGroupCount: this.pendingSyncGroups.size,
    };
  }

  async initialize({ userId, deviceId, checkRemote = false } = {}) {
    this.userId = userId ? String(userId) : null;
    this.deviceId = deviceId ? String(deviceId) : null;
    this.readiness = await probeMlsBootstrapReadiness({
      userId: this.userId,
      checkRemote,
    });
    this.notify();
    return this.getSnapshot();
  }

  clearSession() {
    // Preserve sealed IndexedDB wrapping keys & MLS state across logout.
    this.userId = null;
    this.deviceId = null;
    this.seenEventIds.clear();
    this.pendingSyncGroups.clear();
    this.readiness = {
      mlsActive: false,
      state: MLS_ENGINE_STATUS.UNINITIALIZED,
      wasmLoaded: false,
      storageReady: false,
      workerSupported: false,
      supportedProtocols: [PROTOCOL_VERSIONS.LEGACY_V1, PROTOCOL_VERSIONS.LEGACY_V2],
    };
    this.notify();
  }

  isDuplicateEvent(payload) {
    const eventId = payload?.id || payload?.welcomeId;
    if (!eventId) return false;
    const key = String(eventId);
    if (this.seenEventIds.has(key)) return true;
    this.seenEventIds.add(key);
    if (this.seenEventIds.size > 2000) {
      const oldest = this.seenEventIds.values().next().value;
      this.seenEventIds.delete(oldest);
    }
    return false;
  }

  handleDeviceChangedEvent(payload) {
    clearDeviceCache();
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent("chatty:e2ee-device-changed", { detail: payload }),
      );
    }
    this.notify();
  }

  async handleMlsSocketEvent(eventName, payload) {
    if (!payload || this.isDuplicateEvent(payload)) {
      return { handled: false, duplicate: true };
    }

    const groupId = payload?.mlsGroupId ? String(payload.mlsGroupId) : null;
    if (groupId) {
      this.pendingSyncGroups.add(groupId);
    }

    // Never pretend decryption succeeded when WASM OpenMLS is not yet compiled.
    if (!this.readiness.wasmLoaded || this.readiness.state !== MLS_ENGINE_STATUS.READY) {
      if (
        typeof window !== "undefined" &&
        typeof window.dispatchEvent === "function" &&
        typeof CustomEvent === "function"
      ) {
        window.dispatchEvent(
          new CustomEvent("chatty:e2ee-mls-pending", {
            detail: { eventName, mlsGroupId: groupId, epoch: payload?.epoch ?? null },
          }),
        );
      }
      this.notify();
      return {
        handled: false,
        queuedForSync: Boolean(groupId),
        reason: "MLS_WASM_NOT_COMPILED",
      };
    }

    if (eventName === "e2ee:mls:welcome") {
      const res = await mlsWorkerClient.processWelcome({
        welcomePayload: payload.payload,
        mlsGroupId: groupId,
      });
      if (this.userId && this.deviceId) {
        const snapshot = await mlsWorkerClient.exportStateSnapshot({
          userId: this.userId,
          deviceId: this.deviceId,
        });
        await saveSealedMlsState(this.userId, this.deviceId, snapshot);
        if (payload.welcomeId) {
          await ackMlsWelcomeApi(payload.welcomeId, this.deviceId).catch(() => {});
        }
      }
      if (groupId) this.pendingSyncGroups.delete(groupId);
      return { handled: true, result: res };
    }

    if (eventName === "e2ee:mls:commit") {
      const res = await mlsWorkerClient.processCommit({
        mlsGroupId: groupId,
        commitPayload: payload.payload,
        epoch: payload.epoch,
      });
      if (groupId) this.pendingSyncGroups.delete(groupId);
      return { handled: true, result: res };
    }

    if (eventName === "e2ee:mls:proposal") {
      const res = await mlsWorkerClient.processProposal({
        mlsGroupId: groupId,
        proposalPayload: payload.payload,
        epoch: payload.epoch,
      });
      return { handled: true, result: res };
    }

    if (eventName === "e2ee:mls:message") {
      const res = await mlsWorkerClient.decryptMessage({
        mlsGroupId: groupId,
        ciphertextPayload: payload.payload,
        epoch: payload.epoch,
      });
      return { handled: true, result: res };
    }

    return { handled: false, reason: "UNKNOWN_MLS_EVENT" };
  }

  async syncPendingWelcomesAndGroups({ afterEpoch = 0 } = {}) {
    if (!this.userId || !this.deviceId) {
      throw new Error("Authenticated userId and deviceId required to sync MLS.");
    }
    if (!this.readiness.wasmLoaded) {
      const err = new Error("Compiled OpenMLS WASM binary is not loaded yet.");
      err.code = "MLS_WASM_NOT_COMPILED";
      throw err;
    }

    const sealed = await loadSealedMlsState(this.userId, this.deviceId);
    if (sealed) {
      await mlsWorkerClient.importStateSnapshot({
        userId: this.userId,
        deviceId: this.deviceId,
        snapshot: sealed,
      });
    }

    const welcomeRes = await listPendingMlsWelcomesApi(this.deviceId);
    for (const w of welcomeRes?.welcomes || []) {
      await this.handleMlsSocketEvent("e2ee:mls:welcome", w);
    }

    for (const gid of [...this.pendingSyncGroups]) {
      const syncRes = await syncMlsConversationEventsApi(gid, {
        deviceId: this.deviceId,
        afterEpoch,
      });
      for (const ev of syncRes?.events || []) {
        const evName = ev.messageType === "commit" ? "e2ee:mls:commit" : "e2ee:mls:proposal";
        await this.handleMlsSocketEvent(evName, { ...ev, mlsGroupId: gid });
      }
      this.pendingSyncGroups.delete(gid);
    }
    return this.getSnapshot();
  }
}

export const webMlsCoordinator = new WebMlsCoordinator();
export default WebMlsCoordinator;
