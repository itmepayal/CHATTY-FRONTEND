export const PROTOCOL_VERSIONS = Object.freeze({
  LEGACY_V1: "legacy-v1",
  LEGACY_V2: "legacy-v2",
  MLS_V3: "mls-v3",
});

export const MLS_ENGINE_STATUS = Object.freeze({
  UNINITIALIZED: "uninitialized",
  CHECKING_WASM: "checking_wasm",
  ENGINE_NOT_COMPILED: "engine_not_compiled",
  READY: "ready",
  STORAGE_ERROR: "storage_error",
  UNSUPPORTED: "unsupported",
});

export const E2EE_STATUS = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  NOT_CONFIGURED: "not_configured",
  SETTING_UP: "setting_up",
  RESTORE_REQUIRED: "restore_required",
  RESTORING: "restoring",
  READY: "ready",
  LOCKED: "locked",
  BACKUP_MISSING: "backup_missing",
  IDENTITY_MISMATCH: "identity_mismatch",
  STORAGE_ERROR: "storage_error",
  UNSUPPORTED: "unsupported",
  ERROR: "error",
});

export const E2EE_INIT_STEP = Object.freeze({
  IDLE: "idle",
  INITIALIZING: "initializing",
  VERIFYING_IDENTITY: "verifying_identity",
  REGISTERING_DEVICE: "registering_device",
  LOADING_KEYS: "loading_keys",
  READY: "ready",
  UNAVAILABLE: "unavailable",
  VERIFICATION_REQUIRED: "verification_required",
  RECOVERY_REQUIRED: "recovery_required",
});

export const CRYPTO_PARAMS = Object.freeze({
  PROTOCOL_VERSION: 2,
  ALGORITHM_V1: "ECDH-P256-HKDF-AES-256-GCM",
  ALGORITHM_V2: "ECDH-P256-HKDF-AES-256-GCM-V2",
  ECDH_NAME: "ECDH",
  ECDH_CURVE: "P-256",
  HKDF_NAME: "HKDF",
  HKDF_HASH: "SHA-256",
  HKDF_SALT_LENGTH: 32,
  HKDF_INFO_STRING: "chatty-e2ee-v1",
  LINK_HKDF_INFO: "chatty-device-link-v2",
  MEDIA_ENVELOPE_PREFIX: "__chatty_media_v2__:",
  AES_GCM_NAME: "AES-GCM",
  AES_GCM_KEY_BITS: 256,
  AES_GCM_IV_BYTES: 12,

  // Private key backup parameters
  BACKUP_VERSION: 1,
  BACKUP_ALGORITHM: "AES-256-GCM",
  BACKUP_KDF: "PBKDF2-SHA256",
  PBKDF2_ITERATIONS: 600000, // 600,000 iterations
  PBKDF2_SALT_BYTES: 16,
});

export const RESET_CONFIRM_KEYWORD = "RESET_E2EE_IDENTITY";

export const STORAGE_CONFIG = Object.freeze({
  DB_NAME: "chatty-e2ee-v2",
  STORE_NAME: "identities",
  VAULT_STORE_NAME: "device_vault",
  TRUSTED_PEERS_STORE_NAME: "trusted_peers",
  WRAPPING_KEY_STORE_NAME: "wrapping_keys",
  MLS_STATE_STORE_NAME: "mls_protocol_state",
  LEGACY_DB_NAME: "chatty-e2ee",
  LEGACY_STORE_NAME: "keys",
});

export const E2EE_UI_MESSAGES = Object.freeze({
  PEER_NO_KEY:
    "This user hasn't set up encryption yet. Ask them to open the app once.",
  NOT_READY: "Encryption isn't ready yet. Please try again in a moment.",
  GROUP_NOT_ENCRYPTED: "This group has no encryption key yet.",
  NO_GROUP_KEY: "You don't have this group's encryption key yet.",
  DECRYPT_FAILED_TEXT: "🔒 Encrypted message",
  NEW_DEVICE_HISTORY_NOTE:
    "Your new device is ready for encrypted messaging. Previous message history is not available on this device.",
  INIT_FAILED_RETRY:
    "Secure messaging setup couldn't finish. Your messages are still protected. Please try again.",
});
