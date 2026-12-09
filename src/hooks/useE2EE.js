import { useState, useEffect, useCallback } from "react";
import { e2eeManager } from "../lib/e2ee/e2eeManager.js";
import { webMlsCoordinator } from "../lib/e2ee/mlsCoordinator.js";
import { getDeviceId } from "../lib/e2ee/e2eeDevice.js";
import { E2EE_STATUS } from "../lib/e2ee/e2ee.constants.js";
import { useAuthStore } from "../store/useAuthStore.js";

export function useE2EE() {
  const authUser = useAuthStore((state) => state.authUser);
  const userId = authUser?._id ?? authUser?.id;

  const [mlsState, setMlsState] = useState(() => webMlsCoordinator.getSnapshot());
  const [state, setState] = useState(() => ({
    status: e2eeManager.getStatus(),
    initStep: e2eeManager.initStep,
    isReady: e2eeManager.getStatus() === E2EE_STATUS.READY,
    me: e2eeManager.me,
    serverStatus: e2eeManager.serverStatus,
    pendingRecoveryOnboarding: e2eeManager.pendingRecoveryOnboarding || false,
    isDeviceRevoked: e2eeManager.isDeviceRevoked || false,
    newDeviceLinkRequest: e2eeManager.newDeviceLinkRequest || null,
    newDeviceLinkState: e2eeManager.newDeviceLinkState || "idle",
    newDeviceLinkError: e2eeManager.newDeviceLinkError || null,
    hasTrustedDevices: e2eeManager.hasTrustedDevices ?? null,
    pendingApprovalRequests: e2eeManager.pendingApprovalRequests || [],
  }));

  useEffect(() => {
    const unsubscribe = e2eeManager.subscribe((nextState) => {
      setState(nextState);
    });
    const unsubscribeMls = webMlsCoordinator.subscribe((nextMls) => {
      setMlsState(nextMls);
    });

    // If manager is not initialized or user changed, sync
    if (userId && e2eeManager.currentUserId !== String(userId)) {
      e2eeManager.init(userId);
      void webMlsCoordinator.initialize({
        userId,
        deviceId: getDeviceId(),
      });
    }

    return () => {
      unsubscribe();
      unsubscribeMls();
    };
  }, [userId]);

  const setup = useCallback(async (passphrase) => {
    return e2eeManager.setupIdentity(passphrase);
  }, []);

  const restore = useCallback(async (passphrase) => {
    return e2eeManager.restoreIdentity(passphrase);
  }, []);

  const changePassphrase = useCallback(async (oldPassphrase, newPassphrase) => {
    return e2eeManager.changePassphrase(oldPassphrase, newPassphrase);
  }, []);

  const resetIdentity = useCallback(async (password) => {
    return e2eeManager.resetIdentity(password);
  }, []);

  const refresh = useCallback(async () => {
    if (userId) {
      return e2eeManager.init(userId);
    }
  }, [userId]);

  const lock = useCallback(() => {
    e2eeManager.lock();
  }, []);

  const unlock = useCallback(async () => {
    return e2eeManager.unlock();
  }, []);

  const initiateDeviceLink = useCallback(async () => {
    return e2eeManager.initiateDeviceLink();
  }, []);

  const consumeDeviceLinkPayload = useCallback(async (payload) => {
    return e2eeManager.consumeDeviceLinkPayload(payload);
  }, []);

  const pollDeviceLinkStatus = useCallback(async (sessionId) => {
    return e2eeManager.pollDeviceLinkStatus(sessionId);
  }, []);

  const approveDeviceLink = useCallback(async (params) => {
    return e2eeManager.approveDeviceLink(params);
  }, []);

  const getStoredRecoveryKey = useCallback(async () => {
    return e2eeManager.getStoredRecoveryKey();
  }, []);

  const acknowledgeRecoveryKey = useCallback(async () => {
    return e2eeManager.acknowledgeRecoveryKey();
  }, []);

  const initiateNewDeviceLinkRequest = useCallback(async (opts) => {
    return e2eeManager.initiateNewDeviceLinkRequest(opts);
  }, []);

  const pollNewDeviceLinkStatus = useCallback(async (requestId) => {
    return e2eeManager.pollNewDeviceLinkStatus(requestId);
  }, []);

  const cancelNewDeviceLinkRequest = useCallback(async () => {
    return e2eeManager.cancelNewDeviceLinkRequest();
  }, []);

  const consumeNewDeviceApproval = useCallback(async (requestId, payload) => {
    return e2eeManager.consumeNewDeviceApproval(requestId, payload);
  }, []);

  const refreshPendingApprovalRequests = useCallback(async () => {
    return e2eeManager.refreshPendingApprovalRequests();
  }, []);

  const approveNewDeviceRequest = useCallback(async (request) => {
    return e2eeManager.approveNewDeviceRequest(request);
  }, []);

  const denyNewDeviceRequest = useCallback(async (requestOrId) => {
    return e2eeManager.denyNewDeviceRequest(requestOrId);
  }, []);

  const retryMlsProbe = useCallback(async () => {
    if (!userId) return null;
    return webMlsCoordinator.initialize({
      userId,
      deviceId: getDeviceId(),
      checkRemote: true,
    });
  }, [userId]);

  return {
    ...state,
    mlsStatus: mlsState.state,
    mlsActive: Boolean(mlsState.mlsActive),
    mlsWasmLoaded: Boolean(mlsState.wasmLoaded),
    mlsStorageReady: Boolean(mlsState.storageReady),
    retryMlsProbe,
    initStep: state.initStep,
    pendingRecoveryOnboarding: Boolean(state.pendingRecoveryOnboarding),
    isLoading:
      state.status === E2EE_STATUS.LOADING ||
      state.status === E2EE_STATUS.SETTING_UP ||
      state.status === E2EE_STATUS.RESTORING,
    isRestoreRequired: state.status === E2EE_STATUS.RESTORE_REQUIRED,
    isNotConfigured: state.status === E2EE_STATUS.NOT_CONFIGURED,
    isBackupMissing: state.status === E2EE_STATUS.BACKUP_MISSING,
    isMismatch: state.status === E2EE_STATUS.IDENTITY_MISMATCH,
    isLocked: state.status === E2EE_STATUS.LOCKED,
    isUnsupported: state.status === E2EE_STATUS.UNSUPPORTED,
    isStorageError: state.status === E2EE_STATUS.STORAGE_ERROR,
    isError: state.status === E2EE_STATUS.ERROR,
    isDeviceRevoked: Boolean(state.isDeviceRevoked),
    setup,
    restore,
    changePassphrase,
    resetIdentity,
    refresh,
    lock,
    unlock,
    initiateDeviceLink,
    consumeDeviceLinkPayload,
    pollDeviceLinkStatus,
    approveDeviceLink,
    getStoredRecoveryKey,
    acknowledgeRecoveryKey,
    initiateNewDeviceLinkRequest,
    pollNewDeviceLinkStatus,
    cancelNewDeviceLinkRequest,
    consumeNewDeviceApproval,
    refreshPendingApprovalRequests,
    approveNewDeviceRequest,
    denyNewDeviceRequest,
  };
}

export default useE2EE;
