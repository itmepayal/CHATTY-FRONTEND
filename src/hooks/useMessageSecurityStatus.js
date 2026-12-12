import { useEffect, useState } from "react";
import { fetchActiveDevicesForUsers, verifyPeerIdentityKey } from "../lib/e2ee/e2eeDevice.js";
import { e2eeManager } from "../lib/e2ee/e2eeManager.js";
import { getGroupLatestVersion, hasGroupEncryptionKey, loadGroupKeys } from "../lib/e2ee.js";
import { E2EE_STATUS } from "../lib/e2ee/e2ee.constants.js";

export function useMessageSecurityStatus({ kind, conversationId, e2eeStatus, groupEnabled, keyRotationPending }) {
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let active = true;
    const check = async () => {
      setStatus("loading");
      if (kind === "group" && groupEnabled === false) {
        setStatus("unencrypted");
        return;
      }
      if (kind === "group" && groupEnabled == null) return;
      if (e2eeStatus !== E2EE_STATUS.READY) {
        setStatus([E2EE_STATUS.LOADING, E2EE_STATUS.SETTING_UP, E2EE_STATUS.RESTORING].includes(e2eeStatus) ? "loading" : "unavailable");
        return;
      }

      try {
        if (kind === "group") {
          if (keyRotationPending) {
            if (active) setStatus("pending");
            return;
          }
          const version = await loadGroupKeys(conversationId, { force: true });
          if (active) setStatus(version > 0 && getGroupLatestVersion(conversationId) === version && hasGroupEncryptionKey(conversationId, version) ? "encrypted" : "pending");
          return;
        }

        const me = e2eeManager.me;
        if (!me?.userId || !conversationId) {
          if (active) setStatus("unavailable");
          return;
        }
        const devices = await fetchActiveDevicesForUsers([conversationId]);
        if (!active) return;
        const key = devices.find((device) => String(device.userId) === String(conversationId))?.publicKey;
        if (!key) {
          setStatus("unavailable");
          return;
        }
        const trust = await verifyPeerIdentityKey(me.userId, conversationId, key);
        if (active) setStatus(trust.verified ? "encrypted" : "verification_required");
      } catch {
        if (active) setStatus("error");
      }
    };
    void check();
    return () => { active = false; };
  }, [kind, conversationId, e2eeStatus, groupEnabled, keyRotationPending]);

  return status;
}
