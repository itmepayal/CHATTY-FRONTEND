import { MLS_ENGINE_STATUS, PROTOCOL_VERSIONS, E2EE_UI_MESSAGES } from "./e2ee.constants.js";
import { checkStorageAvailability } from "./e2eeKeyStore.js";
import { getOrCreateMlsWrappingKey } from "./mlsStateStore.js";
import { mlsWorkerClient } from "./mlsWorkerClient.js";
import { getMlsStatusApi } from "./mlsApi.js";

/**
 * Preparation-only bootstrap state machine for future automatic mls-v3 initialization.
 * Preserves legacy-v1/legacy-v2 chat availability and NEVER activates mls-v3 encryption
 * or blocks Chats until the compiled OpenMLS WASM core is integrated and verified.
 */
export async function probeMlsBootstrapReadiness({ userId, checkRemote = false } = {}) {
  const result = {
    mlsActive: false,
    supportedProtocols: [PROTOCOL_VERSIONS.LEGACY_V1, PROTOCOL_VERSIONS.LEGACY_V2],
    state: MLS_ENGINE_STATUS.CHECKING_WASM,
    storageReady: false,
    workerSupported: false,
    wasmLoaded: false,
    serverCapabilities: null,
    retryable: true,
    userMessage: null,
  };

  const storageCheck = checkStorageAvailability();
  if (!storageCheck.hasIndexedDB || !globalThis.crypto?.subtle) {
    return {
      ...result,
      state: MLS_ENGINE_STATUS.UNSUPPORTED,
      retryable: false,
      userMessage: E2EE_UI_MESSAGES.INIT_FAILED_RETRY,
    };
  }

  if (userId) {
    try {
      await getOrCreateMlsWrappingKey(userId);
      result.storageReady = true;
    } catch {
      return {
        ...result,
        state: MLS_ENGINE_STATUS.STORAGE_ERROR,
        retryable: true,
        userMessage: E2EE_UI_MESSAGES.INIT_FAILED_RETRY,
      };
    }
  }

  const probe = await mlsWorkerClient.probe();
  result.workerSupported = Boolean(probe.supported);
  result.wasmLoaded = Boolean(probe.wasmLoaded);

  if (!probe.supported) {
    return {
      ...result,
      state: MLS_ENGINE_STATUS.UNSUPPORTED,
      retryable: false,
      userMessage: E2EE_UI_MESSAGES.INIT_FAILED_RETRY,
    };
  }

  if (!probe.wasmLoaded) {
    return {
      ...result,
      state: MLS_ENGINE_STATUS.ENGINE_NOT_COMPILED,
      retryable: true,
      userMessage: E2EE_UI_MESSAGES.INIT_FAILED_RETRY,
    };
  }

  if (checkRemote) {
    result.serverCapabilities = await getMlsStatusApi();
  }

  // Note: mlsActive stays false in this preparation phase until Rust OpenMLS integration lands.
  return {
    ...result,
    state: MLS_ENGINE_STATUS.READY,
  };
}
