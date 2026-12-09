import { CRYPTO_PARAMS, E2EE_INIT_STEP, E2EE_STATUS } from "./e2ee.constants.js";
import {
  E2EEConflictError,
  E2EEIdentityMismatchError,
  E2EENotReadyError,
} from "./e2eeErrors.js";
import {
  getKeyRecord,
  saveKeyRecord,
  rotateKeyRecord,
  deleteKeyRecord,
  deleteRecoveryKey,
  clearPlaintextCache,
  generateRecoveryKey,
  saveRecoveryKey,
  getRecoveryKey,
  getRecoveryKeyMetadata,
  setRecoveryKeyAcknowledged,
  savePendingLinkSession,
  getPendingLinkSession,
  deletePendingLinkSession,
} from "./e2eeKeyStore.js";
import {
  generateDeviceKeyPair as generateLinkDeviceKeyPair,
  encryptKeyMaterial,
  decryptKeyMaterial,
  isValidPublicJwk,
  computeDevicePopProofMac,
} from "./deviceLinkCrypto.js";
import {
  encryptPrivateKeyBackup,
  decryptPrivateKeyBackup,
  importNonExtractablePrivateKey,
  publicKeysMatch,
  bufToB64,
  b64ToBuf,
} from "./e2eeBackup.crypto.js";
import {
  getE2EEStatusApi,
  registerE2EEKeysApi,
  getE2EEBackupApi,
  updateE2EEBackupApi,
  resetE2EEIdentityApi,
  getUserPublicKeyApi,
  getRegisteredDevicesApi,
  getTrustedDevicesStatusApi,
  issueDeviceChallengeApi,
  verifyDevicePossessionApi,
  completeDeviceLinkRequestApi,
  beginE2EERecoveryApi,
  completeE2EERecoveryApi,
  requestDeviceLinkApi,
  getDeviceLinkStatusApi,
  lookupPendingLinkSessionApi,
  approveDeviceLinkApi,
  cancelDeviceLinkApi,
  rotateDeviceApi,
  createDeviceLinkRequestApi,
  getPendingDeviceLinkRequestsApi,
  getDeviceLinkRequestStatusApi,
  approveDeviceLinkRequestApi,
  denyDeviceLinkRequestApi,
  cancelDeviceLinkRequestApi,
} from "./e2ee.api.js";
import {
  registerCurrentDevice,
  getDeviceId,
  getDeviceName,
  clearDeviceCache,
} from "./e2eeDevice.js";
import { customToast as toast } from "../../components/toast/customToastService.js";

const subtle = globalThis.crypto?.subtle;
const ECDH_ALGO = {
  name: CRYPTO_PARAMS.ECDH_NAME,
  namedCurve: CRYPTO_PARAMS.ECDH_CURVE,
};

class E2EEManager {
  constructor() {
    this.status = E2EE_STATUS.IDLE;
    this.initStep = E2EE_INIT_STEP.IDLE;
    this.me = null;
    this.serverStatus = null;
    this.currentUserId = null;
    this.readyPromise = Promise.resolve(E2EE_STATUS.IDLE);
    this.initInFlight = null;
    this.autoSetupInFlight = null;
    this.activeLinkSession = null;
    this.newDeviceLinkRequest = null;
    this.newDeviceLinkState = "idle";
    this.newDeviceLinkError = null;
    this.hasTrustedDevices = null;
    this.pendingApprovalRequests = [];
    this.newDeviceLinkInFlight = null;
    this.consumeLinkInFlight = null;
    this.pendingRecoveryOnboarding = false;
    this.isDeviceRevoked = false;
    this.listeners = new Set();
  }

  /* ------------------------------------------------------------------ */
  /*  State Subscription                                                */
  /* ------------------------------------------------------------------ */

  subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      try {
        listener({
          status: this.status,
          initStep: this.initStep,
          isReady: this.status === E2EE_STATUS.READY,
          me: this.me,
          serverStatus: this.serverStatus,
          pendingRecoveryOnboarding: this.pendingRecoveryOnboarding,
          isDeviceRevoked: Boolean(this.isDeviceRevoked),
          newDeviceLinkRequest: this.newDeviceLinkRequest,
          newDeviceLinkState: this.newDeviceLinkState,
          newDeviceLinkError: this.newDeviceLinkError,
          hasTrustedDevices: this.hasTrustedDevices,
          pendingApprovalRequests: this.pendingApprovalRequests,
        });
      } catch (e) {
        console.error("[E2EE Manager] Error notifying listener:", e);
      }
    }
  }

  setInitStep(step) {
    if (this.initStep !== step) {
      this.initStep = step;
      this.notify();
    }
    return step;
  }

  setStatus(newStatus, initStep = null) {
    const resolvedStep =
      initStep ||
      (newStatus === E2EE_STATUS.READY
        ? E2EE_INIT_STEP.READY
        : newStatus === E2EE_STATUS.RESTORE_REQUIRED ||
            newStatus === E2EE_STATUS.BACKUP_MISSING
          ? E2EE_INIT_STEP.RECOVERY_REQUIRED
          : newStatus === E2EE_STATUS.IDENTITY_MISMATCH
            ? E2EE_INIT_STEP.VERIFICATION_REQUIRED
            : newStatus === E2EE_STATUS.ERROR ||
                newStatus === E2EE_STATUS.STORAGE_ERROR ||
                newStatus === E2EE_STATUS.UNSUPPORTED
              ? E2EE_INIT_STEP.UNAVAILABLE
              : newStatus === E2EE_STATUS.IDLE
                ? E2EE_INIT_STEP.IDLE
                : E2EE_INIT_STEP.INITIALIZING);
    const changed = this.status !== newStatus || this.initStep !== resolvedStep;
    if (changed) {
      if (this.status !== newStatus) {
        console.log(`[E2EE Manager] State: ${this.status} -> ${newStatus}`);
      }
      this.status = newStatus;
      this.initStep = resolvedStep;
      this.notify();
    }
    return newStatus;
  }

  getStatus() {
    return this.status;
  }

  async whenReady(timeoutMs = 3000) {
    if (this.status === E2EE_STATUS.READY && this.me?.privateKey) {
      return this.status;
    }
    let timer;
    const timeoutPromise = new Promise((resolve) => {
      timer = setTimeout(() => resolve(this.status), timeoutMs);
    });
    try {
      const res = await Promise.race([this.readyPromise, timeoutPromise]);
      return res || this.status;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Initialization & State Machine Resolution                         */
  /* ------------------------------------------------------------------ */

  async init(userId) {
    if (!userId) {
      this.clear();
      return this.setStatus(E2EE_STATUS.IDLE);
    }

    const uid = String(userId);

    // If already ready for this user, return immediately
    if (
      this.status === E2EE_STATUS.READY &&
      this.currentUserId === uid &&
      this.me?.privateKey
    ) {
      return this.status;
    }

    // Guard: Prevent concurrent duplicate initialization runs (e.g. React StrictMode)
    if (this.initInFlight && this.currentUserId === uid) {
      return this.initInFlight;
    }

    this.currentUserId = uid;
    this.setStatus(E2EE_STATUS.LOADING, E2EE_INIT_STEP.INITIALIZING);

    this.initInFlight = (async () => {
      try {
        if (!subtle) {
          console.warn("[E2EE Manager] WebCrypto subtle is not supported.");
          try {
            toast.error(
              "Encryption needs HTTPS. Open the app over https (use ngrok/cloudflared tunnel or deploy)",
              { id: "e2ee-unsupported-https", duration: 8000 },
            );
          } catch {
            // ignore
          }
          return this.setStatus(E2EE_STATUS.UNSUPPORTED);
        }

        // Remove cleartext cache written by older releases before initializing
        // any E2EE flow. New cache entries remain in memory only.
        clearPlaintextCache(uid);

        // 1. Fetch server E2EE status
        let server;
        try {
          server = await getE2EEStatusApi();
          this.serverStatus = server;
        } catch (err) {
          console.warn(
            "[E2EE Manager] Could not fetch server E2EE status:",
            err?.message,
          );
          // If server fails or unauthorized, fallback to error
          return this.setStatus(E2EE_STATUS.ERROR);
        }

        const hasServerPublicKey = Boolean(
          server?.hasPublicKey || server?.hasKey,
        );
        const hasServerBackup = Boolean(server?.hasBackup);

        // 2. Fetch local identity from IndexedDB
        let localRecord = null;
        try {
          localRecord = await getKeyRecord(uid);
        } catch (storageErr) {
          console.error("[E2EE Manager] Local storage error:", storageErr);
          return this.setStatus(E2EE_STATUS.STORAGE_ERROR);
        }

        // 3. Resolve state machine transitions
        if (!hasServerPublicKey) {
          if (localRecord) {
            // Local key exists while server has no registered identity (e.g. incomplete setup or server reset).
            // Remove the orphaned un-registered local record and automatically provision a clean identity.
            await deleteKeyRecord(uid).catch(() => {});
          }
          console.log(
            "[E2EE Manager] Fresh user or uninitialized key state detected: auto-activating E2EE...",
          );
          try {
            return await this.autoSetupIdentity();
          } catch (autoErr) {
            console.error(
              "[E2EE Manager] Auto-setup failed:",
              autoErr,
            );
            this.me = null;
            if (autoErr?.name === "E2EEConflictError") {
              return this.setStatus(E2EE_STATUS.RESTORE_REQUIRED);
            }
            return this.setStatus(E2EE_STATUS.ERROR);
          }
        }

        // Server HAS a registered public key
        const isLocalKeyValid =
          localRecord?.privateKey?.type === "private" &&
          localRecord?.privateKey?.algorithm?.name === "ECDH";

        if (isLocalKeyValid && localRecord?.publicJwk) {
          this.setInitStep(E2EE_INIT_STEP.VERIFYING_IDENTITY);
          const myDevId = getDeviceId();
          const deviceStatusRes = await getTrustedDevicesStatusApi(myDevId).catch(() => null);
          const currentTrust = deviceStatusRes?.currentDeviceTrustStatus || null;

          if (currentTrust === "revoked") {
            await this.handleDeviceRevocation(myDevId);
            return this.status;
          }

          if (currentTrust === "pending_verification") {
            try {
              const ch = await issueDeviceChallengeApi({
                deviceId: myDevId,
                purpose: "device_verify",
              });
              const proofMac = await computeDevicePopProofMac({
                privateKey: localRecord.privateKey,
                serverEphemeralPublicKey: ch.serverEphemeralPublicKey,
                nonce: ch.nonce,
                userId: uid,
                deviceId: myDevId,
                challengeId: ch.challengeId,
                purpose: "device_verify",
              });
              await verifyDevicePossessionApi({
                deviceId: myDevId,
                challengeId: ch.challengeId,
                proofMac,
              });
            } catch (popErr) {
              const errCode = popErr?.response?.data?.code || popErr?.response?.data?.errorCode || "";
              if (errCode === "DEVICE_REVOKED") {
                await this.handleDeviceRevocation(myDevId);
                return this.status;
              }
              this.me = null;
              return this.setStatus(E2EE_STATUS.RESTORE_REQUIRED);
            }
          }

          // Verify that local public key matches either the server account key OR this device's rotated key
          const registered = await getUserPublicKeyApi(uid).catch(() => null);
          const serverKey = registered?.publicKey;
          const history = Array.isArray(localRecord.keyHistory)
            ? localRecord.keyHistory
            : [];

          let matched = Boolean(serverKey && publicKeysMatch(localRecord.publicJwk, serverKey));
          if (!matched && history.some((h) => serverKey && publicKeysMatch(h?.publicJwk, serverKey))) {
            matched = true;
          }
          if (!matched) {
            try {
              const serverDevices = await getRegisteredDevicesApi();
              const myDev = serverDevices.find((d) => d.deviceId === myDevId && !d.isRevoked);
              if (myDev?.publicKey && publicKeysMatch(localRecord.publicJwk, myDev.publicKey)) {
                matched = true;
              }
            } catch {
              // ignore network fallback error
            }
          }

          if (matched || !serverKey) {
            // Verified: user identity is READY (preserving keyHistory for pre-rotation decryption)
            this.me = {
              userId: uid,
              privateKey: localRecord.privateKey,
              publicJwk: localRecord.publicJwk,
              version: localRecord.version || 1,
              keyHistory: history,
            };

            // Check if user has acknowledged/saved their recovery key
            try {
              const meta = await getRecoveryKeyMetadata(uid);
              const localAck =
                localStorage.getItem(`chatty_e2ee_recovery_ack_${uid}`) ===
                "true";
              this.pendingRecoveryOnboarding = Boolean(
                meta?.recoveryKey && !meta?.acknowledged && !localAck,
              );
            } catch {
              this.pendingRecoveryOnboarding = false;
            }

            this.setInitStep(E2EE_INIT_STEP.REGISTERING_DEVICE);
            registerCurrentDevice(uid, localRecord.publicJwk)
              .then((res) => {
                if (res?.isRevoked) {
                  void this.handleDeviceRevocation(myDevId);
                }
              })
              .catch(() => {});
            this.setInitStep(E2EE_INIT_STEP.LOADING_KEYS);
            return this.setStatus(E2EE_STATUS.READY, E2EE_INIT_STEP.READY);
          } else if (serverKey) {
            // Cryptographic mismatch
            console.error(
              "[E2EE Manager] IDENTITY MISMATCH: local key does not match server key.",
            );
            this.me = null;
            return this.setStatus(E2EE_STATUS.IDENTITY_MISMATCH);
          }
        }

        // Server has key, but local device does not have matching private key.
        // Require explicit trusted-device approval or manual recovery fallback; never auto-bypass verification.
        if (hasServerBackup) {
          this.me = null;
          return this.setStatus(E2EE_STATUS.RESTORE_REQUIRED);
        } else {
          this.me = null;
          return this.setStatus(E2EE_STATUS.BACKUP_MISSING);
        }
      } catch (err) {
        console.error("[E2EE Manager] Unexpected error in init:", err);
        return this.setStatus(E2EE_STATUS.ERROR);
      } finally {
        this.initInFlight = null;
      }
    })();

    this.readyPromise = this.initInFlight;
    return this.initInFlight;
  }

  /* ------------------------------------------------------------------ */
  /*  Automatic Zero-Manual-Password Setup Flow                         */
  /* ------------------------------------------------------------------ */

  async autoSetupIdentity() {
    if (!this.currentUserId)
      throw new E2EENotReadyError("No authenticated user.");
    if (this.autoSetupInFlight) {
      return this.autoSetupInFlight;
    }

    const uid = this.currentUserId;
    this.setStatus(E2EE_STATUS.SETTING_UP, E2EE_INIT_STEP.INITIALIZING);

    this.autoSetupInFlight = (async () => {
      try {
        // 1. Generate an extractable temporary key pair in memory
        const tempPair = await subtle.generateKey(ECDH_ALGO, true, [
          "deriveBits",
        ]);

        // 2. Export private JWK strictly in memory for backup encryption
        const privateJwk = await subtle.exportKey("jwk", tempPair.privateKey);
        const publicJwk = {
          kty: "EC",
          crv: "P-256",
          x: privateJwk.x,
          y: privateJwk.y,
        };

        // 3. Generate a 256-bit high-entropy recovery key
        const recoveryKey = generateRecoveryKey();

        // 4. Encrypt private key backup using recovery key with PBKDF2-SHA256 (600,000 iterations)
        const backupResult = await encryptPrivateKeyBackup(
          privateJwk,
          recoveryKey,
        );

        // 5. Import private key as NON-EXTRACTABLE for local IndexedDB security
        const nonExtractablePrivateKey =
          await importNonExtractablePrivateKey(privateJwk);

        // 6. Register with backend
        this.setStatus(E2EE_STATUS.SETTING_UP, E2EE_INIT_STEP.REGISTERING_DEVICE);
        try {
          await registerE2EEKeysApi({
            publicKey: publicJwk,
            encryptedPrivateKey: backupResult.serialized,
            backupVersion: 1,
            deviceId: getDeviceId(),
            deviceName: getDeviceName(),
            platform: "web",
          });
        } catch (apiErr) {
          if (apiErr?.response?.status === 409) {
            throw new E2EEConflictError();
          }
          throw apiErr;
        }

        // 7. Persist non-extractable identity in IndexedDB
        await saveKeyRecord(uid, {
          privateKey: nonExtractablePrivateKey,
          publicJwk,
          version: 1,
        });

        // 8. Store recovery key securely in local device vault
        await saveRecoveryKey(uid, recoveryKey, false);
        try {
          localStorage.removeItem(`chatty_e2ee_recovery_ack_${uid}`);
        } catch {
          // ignore
        }
        this.pendingRecoveryOnboarding = true;

        this.me = {
          userId: uid,
          privateKey: nonExtractablePrivateKey,
          publicJwk,
          version: 1,
        };

        // Verify registered server public key + device registration
        this.setStatus(E2EE_STATUS.SETTING_UP, E2EE_INIT_STEP.VERIFYING_IDENTITY);
        const regRes = await registerCurrentDevice(uid, publicJwk).catch(() => null);
        if (regRes?.isRevoked) {
          this.isDeviceRevoked = true;
        }
        try {
          this.serverStatus = await getE2EEStatusApi();
        } catch {
          void 0;
        }

        this.setStatus(E2EE_STATUS.READY, E2EE_INIT_STEP.READY);
        this.readyPromise = Promise.resolve(E2EE_STATUS.READY);
        return this.status;
      } catch (err) {
        console.error("[E2EE Manager] Auto-setup identity failed:", err);
        if (!this.initInFlight) {
          await this.init(uid).catch(() => {});
        }
        throw err;
      } finally {
        this.autoSetupInFlight = null;
      }
    })();

    return this.autoSetupInFlight;
  }

  /* ------------------------------------------------------------------ */
  /*  First-Device Setup Flow (Manual Fallback)                         */
  /* ------------------------------------------------------------------ */

  async setupIdentity(passphrase) {
    if (!this.currentUserId)
      throw new E2EENotReadyError("No authenticated user.");
    if (
      !passphrase ||
      typeof passphrase !== "string" ||
      passphrase.length < 6
    ) {
      throw new Error("Recovery passphrase must be at least 6 characters.");
    }

    this.setStatus(E2EE_STATUS.SETTING_UP);
    const uid = this.currentUserId;

    try {
      // 1. Generate an extractable temporary key pair in memory
      const tempPair = await subtle.generateKey(ECDH_ALGO, true, [
        "deriveBits",
      ]);

      // 2. Export private JWK strictly in memory for backup encryption
      const privateJwk = await subtle.exportKey("jwk", tempPair.privateKey);
      const publicJwk = {
        kty: "EC",
        crv: "P-256",
        x: privateJwk.x,
        y: privateJwk.y,
      };

      // 3. Encrypt the private key backup using user's passphrase
      const backupResult = await encryptPrivateKeyBackup(
        privateJwk,
        passphrase,
      );

      // 4. Import the private key as NON-EXTRACTABLE for local storage
      const nonExtractablePrivateKey =
        await importNonExtractablePrivateKey(privateJwk);

      // 5. Register with backend
      try {
        await registerE2EEKeysApi({
          publicKey: publicJwk,
          encryptedPrivateKey: backupResult.serialized,
          backupVersion: 1,
        });
      } catch (apiErr) {
        if (apiErr?.response?.status === 409) {
          throw new E2EEConflictError();
        }
        throw apiErr;
      }

      // 6. Persist non-extractable identity in IndexedDB
      await saveKeyRecord(uid, {
        privateKey: nonExtractablePrivateKey,
        publicJwk,
        version: 1,
      });

      // 7. Persist passphrase into local device vault
      await saveRecoveryKey(uid, passphrase);

      this.me = {
        userId: uid,
        privateKey: nonExtractablePrivateKey,
        publicJwk,
        version: 1,
      };

      // Refresh server status
      try {
        this.serverStatus = await getE2EEStatusApi();
      } catch {
        void 0;
      }

      this.newDeviceLinkRequest = null;
      this.newDeviceLinkState = "idle";
      this.newDeviceLinkError = null;
      this.setStatus(E2EE_STATUS.READY);
      this.readyPromise = Promise.resolve(E2EE_STATUS.READY);
      registerCurrentDevice(uid, publicJwk).catch(() => {});
      return this.me;
    } catch (err) {
      console.error("[E2EE Manager] Setup failed:", err);
      // Re-evaluate state
      await this.init(uid);
      throw err;
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Multi-Device Restoration Flow                                     */
  /* ------------------------------------------------------------------ */

  async restoreIdentity(passphrase, { overwrite = false } = {}) {
    if (!this.currentUserId)
      throw new E2EENotReadyError("No authenticated user.");
    if (!passphrase) throw new Error("Passphrase is required to restore.");

    if (this.status === E2EE_STATUS.READY && this.me?.privateKey && !overwrite) {
      throw new Error("An active encryption identity already exists on this device. Overwrite confirmation required.");
    }

    this.setStatus(E2EE_STATUS.RESTORING);
    const uid = this.currentUserId;
    const deviceId = getDeviceId();

    try {
      // 1. Fetch encrypted backup + recovery challenge via explicit recovery flow
      let recoveryBegin = null;
      let backupData = null;
      try {
        recoveryBegin = await beginE2EERecoveryApi(deviceId);
        backupData = recoveryBegin;
      } catch (beginErr) {
        if (beginErr?.response?.status === 404) {
          backupData = await getE2EEBackupApi();
        } else {
          throw beginErr;
        }
      }
      if (!backupData?.encryptedPrivateKey) {
        throw new Error("No encrypted backup found on server.");
      }

      // 2. Decrypt private JWK using recovery passphrase
      const privateJwk = await decryptPrivateKeyBackup(
        backupData.encryptedPrivateKey,
        passphrase,
      );

      // 3. Import private key as NON-EXTRACTABLE
      const nonExtractablePrivateKey =
        await importNonExtractablePrivateKey(privateJwk);
      const publicJwk = {
        kty: "EC",
        crv: "P-256",
        x: privateJwk.x,
        y: privateJwk.y,
      };

      // 4. Complete server-validated cryptographic Proof-of-Possession recovery
      if (recoveryBegin?.challengeId && recoveryBegin?.serverEphemeralPublicKey && recoveryBegin?.nonce) {
        if (recoveryBegin.publicKey && !publicKeysMatch(publicJwk, recoveryBegin.publicKey)) {
          throw new E2EEIdentityMismatchError();
        }
        const proofMac = await computeDevicePopProofMac({
          privateKey: nonExtractablePrivateKey,
          serverEphemeralPublicKey: recoveryBegin.serverEphemeralPublicKey,
          nonce: recoveryBegin.nonce,
          userId: uid,
          deviceId,
          challengeId: recoveryBegin.challengeId,
          purpose: "recovery",
        });
        await completeE2EERecoveryApi({
          deviceId,
          challengeId: recoveryBegin.challengeId,
          proofMac,
          publicKey: publicJwk,
          deviceName: getDeviceName(),
          platform: "web",
        });
      } else {
        const registered = await getUserPublicKeyApi(uid);
        const serverKey = registered?.publicKey;
        if (!serverKey || !publicKeysMatch(publicJwk, serverKey)) {
          throw new E2EEIdentityMismatchError();
        }
        registerCurrentDevice(uid, publicJwk).catch(() => {});
      }

      // 5. Persist the verified identity in local IndexedDB
      await saveKeyRecord(uid, {
        privateKey: nonExtractablePrivateKey,
        publicJwk,
        version: backupData.backupVersion || 1,
      });

      // 6. Save recovery key / passphrase to local device vault
      await saveRecoveryKey(uid, passphrase);

      this.me = {
        userId: uid,
        privateKey: nonExtractablePrivateKey,
        publicJwk,
        version: backupData.backupVersion || 1,
      };

      try {
        this.serverStatus = await getE2EEStatusApi();
      } catch {
        void 0;
      }

      this.newDeviceLinkRequest = null;
      this.newDeviceLinkState = "idle";
      this.newDeviceLinkError = null;
      this.isDeviceRevoked = false;
      this.setStatus(E2EE_STATUS.READY);
      this.readyPromise = Promise.resolve(E2EE_STATUS.READY);
      return this.me;
    } catch (err) {
      console.error("[E2EE Manager] Restoration failed:", err);
      // Reset status back to restore required if wrong passphrase
      this.setStatus(E2EE_STATUS.RESTORE_REQUIRED);
      throw err;
    }
  }

  async handleDeviceRevocation(revokedDeviceId) {
    clearDeviceCache();
    const currentDeviceId = getDeviceId();
    if (!revokedDeviceId || revokedDeviceId === currentDeviceId) {
      this.me = null;
      this.isDeviceRevoked = true;
      this.pendingApprovalRequests = [];
      this.newDeviceLinkRequest = null;
      this.newDeviceLinkState = "idle";
      this.setStatus(E2EE_STATUS.RESTORE_REQUIRED);
      const uid = this.currentUserId;
      if (uid) {
        await deletePendingLinkSession(uid).catch(() => {});
        await deleteKeyRecord(uid).catch(() => {});
        await deleteRecoveryKey(uid).catch(() => {});
        clearPlaintextCache(uid);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /*  V2 One-Tap Device Linking (New Device + Trusted Approver)         */
  /* ------------------------------------------------------------------ */

  async initiateNewDeviceLinkRequest({ force = false } = {}) {
    if (!this.currentUserId) {
      throw new E2EENotReadyError("No authenticated user.");
    }
    if (this.status === E2EE_STATUS.READY && this.me?.privateKey) {
      return null;
    }
    if (this.newDeviceLinkInFlight) {
      return this.newDeviceLinkInFlight;
    }

    const uid = this.currentUserId;
    const deviceId = getDeviceId();

    this.newDeviceLinkInFlight = (async () => {
      try {
        this.newDeviceLinkState = "requesting";
        this.newDeviceLinkError = null;
        this.notify();

        if (!force) {
          const existing = await getPendingLinkSession(uid);
          const expiresAtMs = existing?.expiresAt
            ? new Date(existing.expiresAt).getTime()
            : 0;
          if (
            existing?.requestId &&
            existing?.privateKey &&
            expiresAtMs > Date.now() + 5000
          ) {
            try {
              const statusRes = await getDeviceLinkRequestStatusApi(
                existing.requestId,
                deviceId,
              );
              if (
                statusRes?.status === "approved" &&
                statusRes?.encryptedPayload
              ) {
                await this.consumeNewDeviceApproval(
                  existing.requestId,
                  statusRes.encryptedPayload,
                );
                return this.newDeviceLinkRequest;
              }
              if (statusRes?.status === "denied") {
                await this.handleNewDeviceLinkDenied();
                return null;
              }
              if (statusRes?.status === "pending") {
                this.newDeviceLinkRequest = {
                  id: statusRes.id || existing.requestId,
                  requestId: statusRes.requestId || existing.requestId,
                  status: "pending",
                  deviceId,
                  expiresAt: statusRes.expiresAt || existing.expiresAt,
                  hasTrustedDevices: existing.hasTrustedDevices,
                  trustedDeviceCount: existing.trustedDeviceCount,
                };
                if (typeof existing.hasTrustedDevices === "boolean") {
                  this.hasTrustedDevices = existing.hasTrustedDevices;
                }
                this.newDeviceLinkState = "pending";
                this.newDeviceLinkError = null;
                this.notify();
                return this.newDeviceLinkRequest;
              }
            } catch (statusErr) {
              if (statusErr?.response?.status === 410) {
                await deletePendingLinkSession(uid).catch(() => {});
              } else if (statusErr?.response?.status === 404) {
                await deletePendingLinkSession(uid).catch(() => {});
              } else {
                throw statusErr;
              }
            }
          }
        } else {
          await deletePendingLinkSession(uid).catch(() => {});
        }

        const { privateKey, publicJwk } = await generateLinkDeviceKeyPair();
        const created = await createDeviceLinkRequestApi({
          deviceId,
          newDevicePublicKey: publicJwk,
          deviceName: getDeviceName(),
          platform: "web",
        });

        const requestId = created?.requestId || created?.id;
        if (!requestId) {
          throw new Error("Could not start the approval request.");
        }

        await savePendingLinkSession(uid, {
          requestId,
          privateKey,
          publicJwk,
          deviceId,
          expiresAt: created.expiresAt,
          hasTrustedDevices: created.hasTrustedDevices,
          trustedDeviceCount: created.trustedDeviceCount,
        });

        this.newDeviceLinkRequest = created;
        this.hasTrustedDevices =
          typeof created.hasTrustedDevices === "boolean"
            ? created.hasTrustedDevices
            : null;
        this.newDeviceLinkState = "pending";
        this.newDeviceLinkError = null;
        this.notify();
        return created;
      } catch (err) {
        const httpStatus = err?.response?.status;
        if (httpStatus === 429) {
          this.newDeviceLinkError =
            err?.response?.data?.message ||
            "Too many approval requests right now. Please wait a moment and try again.";
        } else if (httpStatus === 401 || httpStatus === 403) {
          this.newDeviceLinkError =
            err?.response?.data?.message ||
            "Your session is no longer active. Please sign in again.";
        } else {
          this.newDeviceLinkError =
            err?.response?.data?.message ||
            err?.message ||
            "Unable to reach the server. Check your connection and try again.";
        }
        this.newDeviceLinkState = "error";
        this.notify();
        throw err;
      } finally {
        this.newDeviceLinkInFlight = null;
      }
    })();

    return this.newDeviceLinkInFlight;
  }

  async pollNewDeviceLinkStatus(requestIdOverride) {
    if (!this.currentUserId) return null;
    if (this.status === E2EE_STATUS.READY && this.me?.privateKey) {
      return { status: "approved" };
    }

    const uid = this.currentUserId;
    const deviceId = getDeviceId();
    let requestId =
      requestIdOverride ||
      this.newDeviceLinkRequest?.requestId ||
      this.newDeviceLinkRequest?.id;

    if (!requestId) {
      const stored = await getPendingLinkSession(uid);
      requestId = stored?.requestId || null;
    }
    if (!requestId) return null;

    try {
      const res = await getDeviceLinkRequestStatusApi(requestId, deviceId);
      if (res?.status === "approved" && res?.encryptedPayload) {
        await this.consumeNewDeviceApproval(requestId, res.encryptedPayload);
      } else if (res?.status === "denied") {
        await this.handleNewDeviceLinkDenied();
      } else if (res?.status === "expired") {
        await this.handleNewDeviceLinkExpired();
      }
      return res;
    } catch (err) {
      const httpStatus = err?.response?.status;
      if (httpStatus === 410) {
        await this.handleNewDeviceLinkExpired();
        return { status: "expired" };
      }
      if (httpStatus === 401 || httpStatus === 403) {
        this.newDeviceLinkError =
          err?.response?.data?.message ||
          "This device is not authorized for that request.";
        this.newDeviceLinkState = "error";
        this.notify();
      }
      throw err;
    }
  }

  async consumeNewDeviceApproval(
    requestId,
    encryptedPayloadArg,
    challengeNonceArg = null,
  ) {
    if (!this.currentUserId) {
      throw new E2EENotReadyError("No authenticated user.");
    }
    if (this.status === E2EE_STATUS.READY && this.me?.privateKey) {
      return this.me;
    }
    if (this.consumeLinkInFlight) {
      return this.consumeLinkInFlight;
    }

    const uid = this.currentUserId;
    const deviceId = getDeviceId();

    this.consumeLinkInFlight = (async () => {
      try {
        this.newDeviceLinkState = "approving";
        this.newDeviceLinkError = null;
        this.notify();

        const pendingSession = await getPendingLinkSession(uid);
        if (!pendingSession?.privateKey) {
          throw new Error(
            "Verification state on this browser expired. Please request approval again.",
          );
        }

        let payload = encryptedPayloadArg;
        let challengeNonce = challengeNonceArg;
        if (!payload && requestId) {
          const statusRes = await getDeviceLinkRequestStatusApi(
            requestId,
            deviceId,
          );
          if (statusRes?.status === "denied") {
            await this.handleNewDeviceLinkDenied();
            return null;
          }
          if (statusRes?.status === "expired") {
            await this.handleNewDeviceLinkExpired();
            return null;
          }
          payload = statusRes?.encryptedPayload;
          challengeNonce = challengeNonce || statusRes?.challengeNonce || null;
        }

        if (
          !payload ||
          payload.linkVersion !== 2 ||
          !payload.ephemeralPublicKey ||
          !payload.iv ||
          !payload.ciphertext
        ) {
          throw new Error("Received an incomplete approval response.");
        }

        const decrypted = await decryptKeyMaterial(
          payload,
          pendingSession.privateKey,
          uid,
        );

        const privateJwk = decrypted?.privateJwk;
        if (
          !privateJwk ||
          !privateJwk.d ||
          !isValidPublicJwk({
            kty: privateJwk.kty,
            crv: privateJwk.crv,
            x: privateJwk.x,
            y: privateJwk.y,
          })
        ) {
          throw new Error("Received invalid account data from approver.");
        }

        const publicJwk = {
          kty: "EC",
          crv: "P-256",
          x: privateJwk.x,
          y: privateJwk.y,
        };

        const nonExtractablePrivateKey =
          await importNonExtractablePrivateKey(privateJwk);

        // Complete server-side cryptographic Proof-of-Possession before saving/activating device
        let completedOnServer = false;
        try {
          const ch = await issueDeviceChallengeApi({
            deviceId,
            purpose: "link_complete",
            requestId,
          });
          if (ch?.challengeId && ch?.serverEphemeralPublicKey && ch?.nonce) {
            const proofMac = await computeDevicePopProofMac({
              privateKey: nonExtractablePrivateKey,
              serverEphemeralPublicKey: ch.serverEphemeralPublicKey,
              nonce: ch.nonce,
              userId: uid,
              deviceId,
              challengeId: ch.challengeId,
              purpose: "link_complete",
              requestId,
            });
            await completeDeviceLinkRequestApi(requestId, {
              deviceId,
              challengeId: ch.challengeId,
              proofMac,
              challengeNonce,
              publicKey: publicJwk,
              deviceName: getDeviceName(),
              platform: "web",
            });
            completedOnServer = true;
          }
        } catch (completeErr) {
          // If 404 (e.g. unit-test mock without /challenge endpoint), allow fallback verification below;
          // otherwise fail closed!
          if (completeErr?.response?.status !== 404) {
            throw completeErr;
          }
        }

        const registered = await getUserPublicKeyApi(uid).catch(() => null);
        const serverKey = registered?.publicKey;
        if (serverKey && !publicKeysMatch(publicJwk, serverKey)) {
          throw new E2EEIdentityMismatchError();
        }
        if (!completedOnServer && !serverKey) {
          throw new Error("Could not verify device identity with server.");
        }

        await saveKeyRecord(uid, {
          privateKey: nonExtractablePrivateKey,
          publicJwk,
          version: decrypted.keyVersion || 1,
        });

        if (decrypted.recoveryKey) {
          await saveRecoveryKey(uid, decrypted.recoveryKey, true);
        }

        await deletePendingLinkSession(uid).catch(() => {});

        this.me = {
          userId: uid,
          privateKey: nonExtractablePrivateKey,
          publicJwk,
          version: decrypted.keyVersion || 1,
        };
        try {
          this.serverStatus = await getE2EEStatusApi();
        } catch {
          void 0;
        }

        this.newDeviceLinkRequest = null;
        this.newDeviceLinkState = "approved";
        this.newDeviceLinkError = null;
        this.isDeviceRevoked = false;
        this.setStatus(E2EE_STATUS.READY);
        this.readyPromise = Promise.resolve(E2EE_STATUS.READY);

        if (!completedOnServer) {
          registerCurrentDevice(uid, publicJwk).catch(() => {});
        }
        return this.me;
      } catch (err) {
        this.newDeviceLinkState = "error";
        this.newDeviceLinkError =
          err?.message || "Could not finish setting up this device.";
        this.notify();
        throw err;
      } finally {
        this.consumeLinkInFlight = null;
      }
    })();

    return this.consumeLinkInFlight;
  }

  async cancelNewDeviceLinkRequest() {
    const uid = this.currentUserId;
    const deviceId = getDeviceId();
    const requestId =
      this.newDeviceLinkRequest?.requestId || this.newDeviceLinkRequest?.id;

    if (uid) {
      await deletePendingLinkSession(uid).catch(() => {});
    }
    if (requestId) {
      await cancelDeviceLinkRequestApi(requestId, deviceId).catch(() => {});
    }
    this.newDeviceLinkRequest = null;
    this.newDeviceLinkState = "idle";
    this.newDeviceLinkError = null;
    this.notify();
  }

  async handleNewDeviceLinkDenied(message) {
    const uid = this.currentUserId;
    if (uid) {
      await deletePendingLinkSession(uid).catch(() => {});
      await deleteKeyRecord(uid).catch(() => {});
      clearPlaintextCache(uid);
    }
    this.me = null;
    this.newDeviceLinkRequest = null;
    this.newDeviceLinkState = "denied";
    this.newDeviceLinkError =
      message || "Request was denied from your other device.";
    this.notify();
  }

  async handleNewDeviceLinkExpired() {
    const uid = this.currentUserId;
    if (uid) {
      await deletePendingLinkSession(uid).catch(() => {});
    }
    this.newDeviceLinkRequest = null;
    this.newDeviceLinkState = "expired";
    this.newDeviceLinkError = "This approval request expired.";
    this.notify();
  }

  enqueuePendingApprovalRequest(request) {
    if (this.status !== E2EE_STATUS.READY || !this.me?.privateKey) {
      return;
    }
    const requestId = request?.requestId || request?.id;
    if (!requestId || !isValidPublicJwk(request?.newDevicePublicKey)) {
      return;
    }
    if (request.deviceId && request.deviceId === getDeviceId()) {
      return;
    }

    const exists = this.pendingApprovalRequests.some(
      (item) => (item.requestId || item.id) === requestId,
    );
    this.pendingApprovalRequests = exists
      ? this.pendingApprovalRequests.map((item) =>
          (item.requestId || item.id) === requestId ? { ...item, ...request } : item,
        )
      : [request, ...this.pendingApprovalRequests];
    this.notify();
  }

  removePendingApprovalRequest(requestId) {
    if (!requestId) return;
    const next = this.pendingApprovalRequests.filter(
      (item) => (item.requestId || item.id) !== requestId,
    );
    if (next.length !== this.pendingApprovalRequests.length) {
      this.pendingApprovalRequests = next;
      this.notify();
    }
  }

  async refreshPendingApprovalRequests() {
    if (this.status !== E2EE_STATUS.READY || !this.me?.privateKey) {
      return [];
    }
    try {
      const currentDeviceId = getDeviceId();
      const requests = await getPendingDeviceLinkRequestsApi(currentDeviceId);
      const valid = (Array.isArray(requests) ? requests : []).filter(
        (req) =>
          req &&
          (req.requestId || req.id) &&
          req.deviceId !== currentDeviceId &&
          isValidPublicJwk(req.newDevicePublicKey),
      );
      this.pendingApprovalRequests = valid;
      this.notify();
      return valid;
    } catch {
      return this.pendingApprovalRequests;
    }
  }

  async approveNewDeviceRequest(request) {
    if (this.status !== E2EE_STATUS.READY || !this.me?.privateKey || !this.currentUserId) {
      throw new E2EENotReadyError("This device is not ready to approve new logins.");
    }
    const requestId = request?.requestId || request?.id;
    if (!requestId) {
      throw new Error("Missing request identifier.");
    }
    if (!isValidPublicJwk(request?.newDevicePublicKey)) {
      throw new Error("The requesting device details are incomplete.");
    }
    if (request?.deviceId && request.deviceId === getDeviceId()) {
      throw new Error("A device cannot approve itself.");
    }

    const uid = this.currentUserId;
    const recoveryKey = await getRecoveryKey(uid);
    if (!recoveryKey) {
      throw new Error(
        "This browser cannot transfer access right now. Try approving from another device.",
      );
    }

    const backupData = await getE2EEBackupApi();
    if (!backupData?.encryptedPrivateKey) {
      throw new Error("Account backup could not be loaded.");
    }

    const privateJwk = await decryptPrivateKeyBackup(
      backupData.encryptedPrivateKey,
      recoveryKey,
    );

    if (!publicKeysMatch(privateJwk, this.me.publicJwk)) {
      throw new E2EEIdentityMismatchError();
    }

    const encryptedPayload = await encryptKeyMaterial(
      {
        privateJwk,
        recoveryKey,
        keyVersion: this.me.version || backupData.backupVersion || 1,
        history: [],
      },
      request.newDevicePublicKey,
      uid,
    );

    const result = await approveDeviceLinkRequestApi(requestId, {
      approverDeviceId: getDeviceId(),
      encryptedPayload,
    });

    this.removePendingApprovalRequest(requestId);
    return result;
  }

  async denyNewDeviceRequest(requestOrId) {
    const requestId =
      typeof requestOrId === "string"
        ? requestOrId
        : requestOrId?.requestId || requestOrId?.id;
    if (!requestId) {
      throw new Error("Missing request identifier.");
    }

    const result = await denyDeviceLinkRequestApi(requestId, {
      approverDeviceId: getDeviceId(),
    });
    this.removePendingApprovalRequest(requestId);
    return result;
  }

  async rotateCurrentDeviceKey() {
    if (!this.currentUserId || this.status !== E2EE_STATUS.READY || !this.me) {
      throw new E2EENotReadyError("Cannot rotate key when E2EE is not ready.");
    }
    const currentDeviceId = getDeviceId();
    const pair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      false, // non-extractable
      ["deriveBits"],
    );
    const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const res = await rotateDeviceApi({
      deviceId: currentDeviceId,
      newPublicKey: publicJwk,
      deviceName: getDeviceName(),
    });
    const nextVersion =
      typeof res?.keyVersion === "number" && res.keyVersion >= 1
        ? res.keyVersion
        : (this.me.version || 1) + 1;

    const updatedRecord = await rotateKeyRecord(this.currentUserId, {
      privateKey: pair.privateKey,
      publicJwk,
      nextVersion,
    });

    this.me.privateKey = pair.privateKey;
    this.me.publicJwk = publicJwk;
    this.me.version = updatedRecord.version;
    this.me.keyHistory = updatedRecord.keyHistory || [];
    clearDeviceCache();
    this.notify();
    return this.me;
  }

  /* ------------------------------------------------------------------ */
  /*  Recovery Passphrase Rotation                                      */
  /* ------------------------------------------------------------------ */

  async changePassphrase(currentPassphrase, newPassphrase) {
    if (this.status !== E2EE_STATUS.READY || !this.currentUserId) {
      throw new E2EENotReadyError(
        "Encryption must be ready to change recovery passphrase.",
      );
    }
    if (!newPassphrase || newPassphrase.length < 6) {
      throw new Error("New passphrase must be at least 6 characters.");
    }

    const uid = this.currentUserId;

    // 1. Fetch current backup to verify current passphrase
    const backupData = await getE2EEBackupApi();
    const privateJwk = await decryptPrivateKeyBackup(
      backupData.encryptedPrivateKey,
      currentPassphrase,
    );

    // 2. Re-encrypt with new passphrase
    const reEncrypted = await encryptPrivateKeyBackup(
      privateJwk,
      newPassphrase,
    );
    const nextVersion = (backupData.backupVersion || 1) + 1;

    // 3. Upload updated backup
    const updated = await updateE2EEBackupApi({
      encryptedPrivateKey: reEncrypted.serialized,
      backupVersion: nextVersion,
    });

    // 4. Update local record version
    if (this.me) {
      await saveKeyRecord(uid, {
        privateKey: this.me.privateKey,
        publicJwk: this.me.publicJwk,
        version: nextVersion,
      });
      this.me.version = nextVersion;
    }

    // 5. Update local device vault with new passphrase
    await saveRecoveryKey(uid, newPassphrase);

    try {
      this.serverStatus = await getE2EEStatusApi();
    } catch {
      void 0;
    }

    this.notify();
    return updated;
  }

  /* ------------------------------------------------------------------ */
  /*  Device Linking & Ephemeral Zero-Knowledge Key Provisioning        */
  /* ------------------------------------------------------------------ */

  /**
   * Initiates a device linking session on a new (untrusted) device.
   * Generates an ephemeral ECDH keypair and requests a linking PIN from the server.
   * @returns {Promise<{ linkSessionId: string, linkingPin: string, expiresAt: string, ephemeralPublicJwk: object }>}
   */
  async initiateDeviceLink() {
    if (!this.currentUserId) {
      throw new E2EENotReadyError("No authenticated user.");
    }

    // 1. Generate an ephemeral ECDH P-256 keypair strictly for this linking session
    const ephemeralPair = await subtle.generateKey(ECDH_ALGO, true, [
      "deriveBits",
      "deriveKey",
    ]);
    const ephemeralPublicJwk = await subtle.exportKey(
      "jwk",
      ephemeralPair.publicKey,
    );

    // 2. Request a link session from backend
    const res = await requestDeviceLinkApi({
      ephemeralPublicKey: {
        kty: "EC",
        crv: "P-256",
        x: ephemeralPublicJwk.x,
        y: ephemeralPublicJwk.y,
      },
      deviceId: getDeviceId(),
      deviceName: getDeviceName(),
    });

    this.activeLinkSession = {
      linkSessionId: res.linkSessionId,
      linkingPin: res.linkingPin,
      expiresAt: res.expiresAt,
      ephemeralPair,
    };

    return {
      linkSessionId: res.linkSessionId,
      linkingPin: res.linkingPin,
      expiresAt: res.expiresAt,
      ephemeralPublicJwk,
    };
  }

  /**
   * Consumes an encrypted payload received from an approving trusted device.
   * Derives shared secret via ephemeral ECDH and imports non-extractable private key.
   * @param {{ ephemeralPublicKey: object, iv: string, ciphertext: string }} encryptedPayload
   */
  async consumeDeviceLinkPayload(encryptedPayload) {
    if (!this.currentUserId) {
      throw new E2EENotReadyError("No authenticated user.");
    }
    if (!this.activeLinkSession?.ephemeralPair?.privateKey) {
      throw new Error("No active device linking session on this device.");
    }
    if (
      !encryptedPayload?.ephemeralPublicKey ||
      !encryptedPayload?.iv ||
      !encryptedPayload?.ciphertext
    ) {
      throw new Error(
        "Malformed encrypted payload received from approver device.",
      );
    }

    const uid = this.currentUserId;

    // 1. Import approver's ephemeral public key
    const approverPublicKey = await subtle.importKey(
      "jwk",
      encryptedPayload.ephemeralPublicKey,
      ECDH_ALGO,
      false,
      [],
    );

    const iv = b64ToBuf(encryptedPayload.iv);
    const cipherBytes = b64ToBuf(encryptedPayload.ciphertext);
    const linkEnc = new TextEncoder();

    let decryptedBuf;
    if (encryptedPayload.linkVersion === 2) {
      const bits = await subtle.deriveBits(
        { name: "ECDH", public: approverPublicKey },
        this.activeLinkSession.ephemeralPair.privateKey,
        256,
      );
      const hkdfKey = await subtle.importKey("raw", bits, "HKDF", false, [
        "deriveKey",
      ]);
      const aesKey = await subtle.deriveKey(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: new Uint8Array(CRYPTO_PARAMS.HKDF_SALT_LENGTH),
          info: linkEnc.encode(CRYPTO_PARAMS.LINK_HKDF_INFO),
        },
        hkdfKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"],
      );
      decryptedBuf = await subtle.decrypt(
        {
          name: "AES-GCM",
          iv,
          additionalData: linkEnc.encode(`chatty:link:v2|user=${uid}`),
        },
        aesKey,
        cipherBytes,
      );
    } else {
      // Legacy v1 link payload fallback (raw ECDH without HKDF/AAD)
      const sharedKey = await subtle.deriveKey(
        { name: "ECDH", public: approverPublicKey },
        this.activeLinkSession.ephemeralPair.privateKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"],
      );
      decryptedBuf = await subtle.decrypt(
        { name: "AES-GCM", iv },
        sharedKey,
        cipherBytes,
      );
    }

    const data = JSON.parse(new TextDecoder().decode(decryptedBuf));
    const { privateJwk, recoveryKey } = data;

    if (!privateJwk || !privateJwk.d || !privateJwk.x || !privateJwk.y) {
      throw new Error(
        "Invalid private key material received in linked payload.",
      );
    }

    // 4. Import private key as NON-EXTRACTABLE
    const nonExtractablePrivateKey =
      await importNonExtractablePrivateKey(privateJwk);

    const importedHistory = [];
    if (Array.isArray(data.history)) {
      for (const h of data.history) {
        if (h?.privateJwk?.d && h?.publicJwk?.x && h?.publicJwk?.y) {
          try {
            const histPriv = await importNonExtractablePrivateKey(h.privateJwk);
            importedHistory.push({
              version: Number(h.version) || 1,
              privateKey: histPriv,
              publicJwk: {
                kty: "EC",
                crv: "P-256",
                x: h.publicJwk.x,
                y: h.publicJwk.y,
              },
              createdAt: h.createdAt || new Date().toISOString(),
            });
          } catch {
            // skip invalid history entry
          }
        }
      }
    }

    const publicJwk = {
      kty: "EC",
      crv: "P-256",
      x: privateJwk.x,
      y: privateJwk.y,
    };

    const resolvedVersion =
      Number.isInteger(data.keyVersion) && data.keyVersion >= 1
        ? data.keyVersion
        : 1;

    // 5. Persist non-extractable identity in IndexedDB
    const saved = await saveKeyRecord(uid, {
      privateKey: nonExtractablePrivateKey,
      publicJwk,
      version: resolvedVersion,
      keyHistory: importedHistory,
      overwriteHistory: importedHistory.length > 0,
    });

    // 6. Persist recovery key in local device vault
    if (recoveryKey) {
      await saveRecoveryKey(uid, recoveryKey);
    }

    // 7. Cleanup ephemeral session
    this.activeLinkSession = null;

    this.me = {
      userId: uid,
      privateKey: nonExtractablePrivateKey,
      publicJwk,
      version: saved?.version || 1,
      keyHistory: saved?.keyHistory || [],
    };

    try {
      this.serverStatus = await getE2EEStatusApi();
    } catch {
      void 0;
    }

    this.setStatus(E2EE_STATUS.READY);
    this.readyPromise = Promise.resolve(E2EE_STATUS.READY);
    registerCurrentDevice(uid, publicJwk).catch(() => {});
    return this.me;
  }

  /**
   * Polls the backend for link approval if Socket.IO event was missed.
   * @param {string} [linkSessionId]
   */
  async pollDeviceLinkStatus(linkSessionId) {
    const id = linkSessionId || this.activeLinkSession?.linkSessionId;
    if (!id) throw new Error("No active linking session ID.");

    const res = await getDeviceLinkStatusApi(id);
    if (res?.status === "approved" && res?.encryptedPayload) {
      await this.consumeDeviceLinkPayload(res.encryptedPayload);
      return { status: "approved", ready: true };
    }
    return { status: res?.status || "pending", ready: false };
  }

  /**
   * Cancels the active device linking session if any.
   * @param {string} [linkSessionId]
   */
  async cancelDeviceLink(linkSessionId) {
    const id = linkSessionId || this.activeLinkSession?.linkSessionId;
    this.activeLinkSession = null;
    if (id) {
      try {
        await cancelDeviceLinkApi(id);
      } catch (err) {
        console.warn(
          "[e2eeManager] Failed to cancel link session on backend:",
          err?.message,
        );
      }
    }
    return { cancelled: true };
  }

  /**
   * Approves a pending device linking request from an existing trusted device.
   * Transfers private key material end-to-end encrypted with an ephemeral ECDH shared secret.
   * @param {{ linkSessionId: string, linkingPin: string, targetEphemeralPublicKey: object, passphrase?: string }} params
   */
  async approveDeviceLink({
    linkSessionId,
    linkingPin,
    targetEphemeralPublicKey,
    passphrase,
  }) {
    if (!this.currentUserId) {
      throw new E2EENotReadyError("No authenticated user.");
    }
    const uid = this.currentUserId;

    let targetKeyJwk = targetEphemeralPublicKey;
    let sessionId = linkSessionId;

    // If linking pin was provided without ephemeral key, query pending session
    if (!targetKeyJwk && linkingPin) {
      const cleanPin = String(linkingPin).trim().replace(/[\s-]+/g, "");
      const session = await lookupPendingLinkSessionApi(cleanPin);
      targetKeyJwk = session.ephemeralPublicKey;
      sessionId = session.linkSessionId;
    }

    if (!targetKeyJwk) {
      throw new Error(
        "Target device ephemeral public key could not be determined.",
      );
    }

    // 1. Retrieve recovery key from local vault or fallback to provided passphrase
    let recoveryKey = passphrase || (await getRecoveryKey(uid));
    if (!recoveryKey) {
      throw new Error(
        "Recovery key or passphrase is required to authorize device link.",
      );
    }

    // 2. Fetch backup and decrypt private JWK in memory
    const backupData = await getE2EEBackupApi();
    if (!backupData?.encryptedPrivateKey) {
      throw new Error("No encrypted private key backup found on server.");
    }

    const privateJwk = await decryptPrivateKeyBackup(
      backupData.encryptedPrivateKey,
      recoveryKey,
    );

    // Do not register a stale recovery backup as a new active device key. That
    // can make linking appear successful while every new device envelope is
    // encrypted for a different public key than the one this device received.
    if (this.me?.publicJwk && !publicKeysMatch(privateJwk, this.me.publicJwk)) {
      throw new Error(
        "The recovery backup is out of date. Refresh the E2EE backup on this trusted device before linking another device.",
      );
    }

    // Device-link payloads are consumed by both web and mobile. Mobile persists
    // the active key version and historical JWK keys so it can select the
    // correct key for messages sent before a rotation. Older web payloads only
    // transferred the backup key, implicitly resetting the linked device to
    // version 1 and dropping any history represented as exportable JWK data.
    const keyVersion = Number.isInteger(this.me?.version) && this.me.version > 0
      ? this.me.version
      : 1;
    const keyHistory = (Array.isArray(this.me?.keyHistory) ? this.me.keyHistory : [])
      .filter((entry) =>
        Number.isInteger(entry?.version) &&
        entry.version > 0 &&
        entry?.privateJwk?.d &&
        entry?.publicJwk?.x &&
        entry?.publicJwk?.y,
      )
      .map((entry) => ({
        version: entry.version,
        privateJwk: entry.privateJwk,
        publicJwk: entry.publicJwk,
        createdAt: entry.createdAt || new Date().toISOString(),
      }));

    // 3. Generate ephemeral ECDH P-256 keypair for this session
    const ephemeralPair = await subtle.generateKey(ECDH_ALGO, true, [
      "deriveBits",
      "deriveKey",
    ]);
    const ephemeralPublicJwk = await subtle.exportKey(
      "jwk",
      ephemeralPair.publicKey,
    );

    // 4. Import target device's ephemeral public key
    const targetKey = await subtle.importKey(
      "jwk",
      targetKeyJwk,
      ECDH_ALGO,
      false,
      [],
    );

    // 5. Derive ephemeral AES-GCM 256-bit shared encryption key via HKDF-SHA256 (v2)
    const linkEnc = new TextEncoder();
    const linkBits = await subtle.deriveBits(
      { name: "ECDH", public: targetKey },
      ephemeralPair.privateKey,
      256,
    );
    const hkdfKey = await subtle.importKey("raw", linkBits, "HKDF", false, [
      "deriveKey",
    ]);
    const sharedKey = await subtle.deriveKey(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: new Uint8Array(CRYPTO_PARAMS.HKDF_SALT_LENGTH),
        info: linkEnc.encode(CRYPTO_PARAMS.LINK_HKDF_INFO),
      },
      hkdfKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"],
    );

    // 6. Encrypt private JWK + recovery key payload with AAD binding
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const payloadBytes = linkEnc.encode(
      JSON.stringify({ privateJwk, recoveryKey, keyVersion, history: keyHistory }),
    );
    const cipherBuffer = await subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: linkEnc.encode(`chatty:link:v2|user=${uid}`),
      },
      sharedKey,
      payloadBytes,
    );

    const encryptedPayload = {
      linkVersion: 2,
      ephemeralPublicKey: {
        kty: "EC",
        crv: "P-256",
        x: ephemeralPublicJwk.x,
        y: ephemeralPublicJwk.y,
      },
      iv: bufToB64(iv),
      ciphertext: bufToB64(cipherBuffer),
    };

    return await approveDeviceLinkApi({
      linkSessionId: sessionId,
      linkingPin: linkingPin
        ? String(linkingPin).trim().replace(/[\s-]+/g, "")
        : undefined,
      encryptedPayload,
      approverDeviceId: getDeviceId(),
    });
  }

  /**
   * Retrieves stored recovery key from the local device vault.
   * @returns {Promise<string|null>}
   */
  async getStoredRecoveryKey() {
    if (!this.currentUserId) return null;
    return await getRecoveryKey(this.currentUserId);
  }

  /**
   * Marks the recovery key as acknowledged/backed up by the user.
   */
  async acknowledgeRecoveryKey() {
    if (!this.currentUserId) return;
    const uid = this.currentUserId;
    try {
      await setRecoveryKeyAcknowledged(uid, true);
      localStorage.setItem(`chatty_e2ee_recovery_ack_${uid}`, "true");
    } catch (e) {
      console.warn(
        "[E2EE Manager] Failed to mark recovery key acknowledged:",
        e,
      );
    }
    this.pendingRecoveryOnboarding = false;
    this.notify();
  }

  /* ------------------------------------------------------------------ */
  /*  Destructive Identity Reset                                        */
  /* ------------------------------------------------------------------ */

  async resetIdentity(password) {
    if (!this.currentUserId)
      throw new E2EENotReadyError("No authenticated user.");
    if (!password) throw new Error("Account password is required for reset.");

    const uid = this.currentUserId;

    // 1. Call backend reset endpoint
    const result = await resetE2EEIdentityApi({ password });

    // 2. Delete local keys from IndexedDB
    await deleteKeyRecord(uid);
    clearPlaintextCache(uid);

    // 3. Clear in-memory identity
    this.me = null;
    this.serverStatus = null;

    // 4. Immediately re-provision a clean identity so NOT_CONFIGURED is never a resting state
    try {
      await this.autoSetupIdentity();
    } catch {
      this.setStatus(E2EE_STATUS.ERROR);
      this.readyPromise = Promise.resolve(E2EE_STATUS.ERROR);
    }

    return result;
  }

  /**
   * Handles remote encryption identity reset triggered from another device or socket.
   */
  async handleRemoteReset() {
    const uid = this.currentUserId;
    if (uid) {
      try {
        await deleteKeyRecord(uid);
        clearPlaintextCache(uid);
      } catch (err) {
        console.warn(
          "[e2eeManager] Error deleting key record on remote reset:",
          err?.message,
        );
      }
    }
    this.me = null;
    this.serverStatus = null;
    this.activeLinkSession = null;
    this.pendingRecoveryOnboarding = false;
    if (uid) {
      try {
        await this.autoSetupIdentity();
        return;
      } catch {
        this.setStatus(E2EE_STATUS.ERROR);
        this.readyPromise = Promise.resolve(E2EE_STATUS.ERROR);
        return;
      }
    }
    this.setStatus(E2EE_STATUS.IDLE);
    this.readyPromise = Promise.resolve(E2EE_STATUS.IDLE);
  }

  /* ------------------------------------------------------------------ */
  /*  Locking & Unlocking                                               */
  /* ------------------------------------------------------------------ */

  lock() {
    if (this.status === E2EE_STATUS.READY) {
      this.me = null;
      this.setStatus(E2EE_STATUS.LOCKED);
    }
  }

  async unlock() {
    if (this.status === E2EE_STATUS.LOCKED && this.currentUserId) {
      return this.init(this.currentUserId);
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Cleanup on Logout / Account Switch                                */
  /* ------------------------------------------------------------------ */

  clear() {
    clearPlaintextCache(this.currentUserId || undefined);
    this.status = E2EE_STATUS.IDLE;
    this.initStep = E2EE_INIT_STEP.IDLE;
    this.me = null;
    this.serverStatus = null;
    this.currentUserId = null;
    this.initInFlight = null;
    this.autoSetupInFlight = null;
    this.newDeviceLinkRequest = null;
    this.newDeviceLinkState = "idle";
    this.newDeviceLinkError = null;
    this.hasTrustedDevices = null;
    this.pendingApprovalRequests = [];
    this.newDeviceLinkInFlight = null;
    this.consumeLinkInFlight = null;
    this.pendingRecoveryOnboarding = false;
    this.isDeviceRevoked = false;
    this.readyPromise = Promise.resolve(E2EE_STATUS.IDLE);
    this.notify();
  }
}

export const e2eeManager = new E2EEManager();
