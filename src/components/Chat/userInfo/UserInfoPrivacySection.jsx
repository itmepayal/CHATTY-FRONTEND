import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Lock, Loader2, X, Delete, ShieldCheck, AlertTriangle, Copy, Check } from "lucide-react";
import { motion } from "framer-motion";
import { Section } from "./UserInfoUI.jsx";
import { useChatLockStore } from "../../../store/useChatLockStore.js";
import { usePrivacyStore } from "../../../store/usePrivacyStore.js";
import { useAuthStore } from "../../../store/useAuthStore.js";
import { customToast as toast } from "../../toast/customToastService.js";
import SecurityLockToggle from "../../common/SecurityLockToggle.jsx";
import {
  computeSafetyNumber,
  verifyPeerIdentityKey,
  markPeerVerified,
  acceptPeerKeyChange,
} from "../../../lib/e2ee.js";
import { getUserPublicKeyApi } from "../../../lib/e2ee/e2ee.api.js";
import { e2eeManager } from "../../../lib/e2ee/e2eeManager.js";
import { computeKeyFingerprint } from "../../../lib/e2ee/e2eeDevice.js";

export const VerifyPinModal = ({
  open,
  onClose,
  onVerify,
  loading,
  title = "Unlock Conversation",
  description = "Enter your 4-digit PIN to proceed",
}) => {
  const [pin, setPin] = useState("");
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (!open) {
      setPin("");
      setShake(false);
      return;
    }

    const onKey = (e) => {
      if (e.key >= "0" && e.key <= "9") {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        handleBackspace();
      } else if (e.key === "Escape" && !loading) {
        onClose();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pin, loading]);

  if (!open) return null;

  const handleDigit = async (d) => {
    if (loading || pin.length >= 4) return;
    const nextPin = pin + d;
    setPin(nextPin);

    if (nextPin.length === 4) {
      const ok = await onVerify(nextPin);
      if (!ok) {
        setShake(true);
        toast.error("Incorrect PIN");
        setTimeout(() => {
          setPin("");
          setShake(false);
        }, 400);
      }
    }
  };

  const handleBackspace = () => {
    if (loading) return;
    setPin((prev) => prev.slice(0, -1));
  };

  return createPortal(
    <div
      onClick={(e) => {
        e.stopPropagation();
        if (!loading) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs overflow-hidden rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            <Lock className="size-4 text-primary" />
            <h3 className="font-semibold text-sm text-base-content">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="btn btn-ghost btn-xs btn-circle"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="text-xs text-base-content/60 text-center mb-4">
          {description}
        </p>

        {/* Pin Dots */}
        <motion.div
          animate={shake ? { x: [-10, 10, -10, 10, 0] } : {}}
          transition={{ duration: 0.3 }}
          className="flex items-center justify-center gap-3.5 py-1 mb-4"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`size-3.5 rounded-full border-2 transition-all ${
                pin.length > idx
                  ? "bg-primary border-primary scale-110"
                  : "border-base-300 bg-base-200/50"
              }`}
            />
          ))}
        </motion.div>

        {loading ? (
          <div className="flex items-center justify-center gap-1.5 text-xs text-primary font-medium h-4 mb-2">
            <Loader2 className="size-3.5 animate-spin" />
            <span>Verifying…</span>
          </div>
        ) : (
          <div className="h-4 mb-2" />
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2 max-w-[210px] mx-auto select-none">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              type="button"
              disabled={loading}
              onClick={() => handleDigit(String(num))}
              className="size-12 rounded-xl bg-base-200/80 hover:bg-base-200 active:scale-95 text-base font-semibold text-base-content transition-transform flex items-center justify-center border border-base-300/40"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            type="button"
            disabled={loading}
            onClick={() => handleDigit("0")}
            className="size-12 rounded-xl bg-base-200/80 hover:bg-base-200 active:scale-95 text-base font-semibold text-base-content transition-transform flex items-center justify-center border border-base-300/40"
          >
            0
          </button>
          <button
            type="button"
            disabled={loading || pin.length === 0}
            onClick={handleBackspace}
            className="size-12 rounded-xl hover:bg-base-200/60 active:scale-95 text-base-content/70 hover:text-base-content transition-transform flex items-center justify-center"
          >
            <Delete className="size-4" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export const UserInfoPrivacySection = ({ selectedId }) => {
  const enableLockWithPin = useChatLockStore((s) => s.enableLockWithPin);
  const disableLockWithPin = useChatLockStore((s) => s.disableLockWithPin);

  // Single reliable source of truth for the selected conversation's lock status
  const isChatLocked = usePrivacyStore((s) => {
    if (!selectedId) return false;
    const lockedList = (s.privacy?.lockedChats || []).map(String);
    return lockedList.includes(String(selectedId));
  });

  const [isSaving, setIsSaving] = useState(false);
  const [authModalConfig, setAuthModalConfig] = useState({
    open: false,
    mode: "enable", // "enable" | "disable"
  });

  const handleToggleClick = (targetChecked) => {
    if (isSaving || !selectedId) return;

    if (!targetChecked) {
      // Disabling lock
      setAuthModalConfig({ open: true, mode: "disable" });
    } else {
      setAuthModalConfig({ open: true, mode: "enable" });
    }
  };

  const handleVerifyPin = async (enteredPin) => {
    setIsSaving(true);
    let ok = false;
    if (authModalConfig.mode === "enable") {
      ok = await enableLockWithPin(selectedId, enteredPin);
    } else {
      ok = await disableLockWithPin(selectedId, enteredPin);
    }
    setIsSaving(false);
    if (ok) {
      setAuthModalConfig({ open: false, mode: "enable" });
      return true;
    }
    return false;
  };

  const lockStatus = isSaving
    ? "verifying"
    : isChatLocked
      ? "active"
      : "inactive";

  const authUser = useAuthStore((s) => s.authUser);
  const myId = authUser?.id || authUser?._id;
  const [safetyData, setSafetyData] = useState(null);
  const [safetyUnavailable, setSafetyUnavailable] = useState(false);
  const [peerPubKey, setPeerPubKey] = useState(null);
  const [peerTrust, setPeerTrust] = useState({ status: "unconfigured", changed: false, verified: false });
  const [showSafety, setShowSafety] = useState(false);
  const [copiedSafety, setCopiedSafety] = useState(false);

  useEffect(() => {
    let alive = true;
    const myPub = e2eeManager.me?.publicJwk;
    (async () => {
      await Promise.resolve();
      if (!alive) return;
      setSafetyData(null);
      setSafetyUnavailable(false);
      setPeerPubKey(null);
      setPeerTrust({ status: "unconfigured", changed: false, verified: false });
      if (!selectedId || !myId || !myPub) {
        setSafetyUnavailable(true);
        return;
      }
      try {
        const [ownRes, res] = await Promise.all([
          getUserPublicKeyApi(myId), getUserPublicKeyApi(selectedId),
        ]);
        if (String(ownRes?.userId) !== String(myId) || String(res?.userId) !== String(selectedId)) {
          if (alive) setSafetyUnavailable(true);
          return;
        }
        const ownPub = ownRes?.publicKey;
        const pub = res?.publicKey;
        if (!alive) return;
        if (!ownPub?.x || !ownPub?.y || !pub?.x || !pub?.y) {
          setSafetyUnavailable(true);
          return;
        }
        const [ownFingerprint, localFingerprint] = await Promise.all([
          computeKeyFingerprint(ownPub), computeKeyFingerprint(myPub),
        ]);
        if (!ownFingerprint || !localFingerprint) {
          setSafetyUnavailable(true);
          return;
        }
        if (ownFingerprint !== localFingerprint) {
          if (alive) setPeerTrust({ status: "key_changed", changed: true, verified: false });
          if (alive) setSafetyUnavailable(true);
          return;
        }
        setPeerPubKey(pub);
        const [trust, safety] = await Promise.all([
          verifyPeerIdentityKey(myId, selectedId, pub),
          computeSafetyNumber(myId, ownPub, selectedId, pub),
        ]);
        if (!alive) return;
        setPeerTrust(trust);
        setSafetyData(safety);
        setSafetyUnavailable(!safety);
      } catch {
        if (alive) setSafetyUnavailable(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [selectedId, myId]);

  const handleMarkVerified = async () => {
    if (!myId || !selectedId || !peerPubKey) return;
    await markPeerVerified(myId, selectedId, peerPubKey);
    setPeerTrust({ status: "verified", changed: false, verified: true });
    toast.success("Contact identity marked as verified");
  };

  const handleAcceptKeyChange = async () => {
    if (!myId || !selectedId || !peerPubKey) return;
    await acceptPeerKeyChange(myId, selectedId, peerPubKey);
    setPeerTrust({ status: "pinned", changed: false, verified: false });
    toast.info("Updated contact key accepted. Compare Safety Numbers to verify.");
  };

  return (
    <>
      <Section title="Privacy & Security">
        <SecurityLockToggle
          label="Lock Conversation"
          description="Require PIN to open this chat"
          status={lockStatus}
          onToggle={handleToggleClick}
          disabled={isSaving}
        />

        {(safetyData || peerTrust.changed || safetyUnavailable) && (
          <div className="mt-3 rounded-xl border border-base-300/80 bg-base-200/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {peerTrust.changed ? (
                  <AlertTriangle className="size-4 text-warning shrink-0" />
                ) : (
                  <ShieldCheck
                    className={`size-4 shrink-0 ${
                      peerTrust.verified ? "text-success" : "text-primary"
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-base-content">
                    Safety Number Verification
                  </p>
                  <p className="text-[11px] text-base-content/65 truncate">
                    {safetyUnavailable && !peerTrust.changed
                      ? "Safety Number unavailable — identity key missing or invalid"
                      : peerTrust.changed
                      ? "Security key changed — re-verify contact"
                      : peerTrust.verified
                        ? "Verified end-to-end encryption identity"
                        : "Pinned identity (compare Safety Number to verify)"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSafety((v) => !v)}
                className="btn btn-xs btn-ghost text-primary"
              >
                {showSafety ? "Hide" : "Verify"}
              </button>
            </div>

            {peerTrust.changed && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-warning/15 px-2.5 py-1.5 text-[11px] text-warning">
                <span>Identity key changed or does not match the active account key. Verification is unavailable until keys are reconciled and compared again.</span>
                {peerPubKey && <button
                  type="button"
                  onClick={handleAcceptKeyChange}
                  className="font-semibold underline cursor-pointer shrink-0"
                >
                  Accept Key
                </button>}
              </div>
            )}
            {safetyUnavailable && !peerTrust.changed && (
              <p className="mt-2 rounded-lg bg-warning/15 px-2.5 py-1.5 text-[11px] text-warning">
                Safety Number verification is unavailable because a valid account identity key could not be confirmed. No verification code is shown.
              </p>
            )}

            {showSafety && safetyData && (
              <div className="mt-2.5 space-y-2 border-t border-base-300/60 pt-2.5">
                <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-base-100 p-2 font-mono text-[11px] tracking-wider text-base-content/90">
                  {safetyData.blocks.map((blk, i) => (
                    <span key={i} className="text-center">
                      {blk}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(safetyData.safetyNumber);
                      setCopiedSafety(true);
                      setTimeout(() => setCopiedSafety(false), 1800);
                    }}
                    className="btn btn-xs btn-ghost gap-1"
                  >
                    {copiedSafety ? (
                      <Check className="size-3 text-success" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    <span>{copiedSafety ? "Copied" : "Copy Code"}</span>
                  </button>
                  {!peerTrust.verified && !peerTrust.changed && (
                    <button
                      type="button"
                      onClick={handleMarkVerified}
                      className="btn btn-xs btn-primary"
                    >
                      Mark as Verified
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Section>

      <VerifyPinModal
        open={authModalConfig.open}
        loading={isSaving}
        title={
          authModalConfig.mode === "enable"
            ? "Lock Conversation"
            : "Unlock Conversation"
        }
        description={
          authModalConfig.mode === "enable"
            ? "Enter your 4-digit PIN to lock this conversation"
            : "Enter your 4-digit PIN to remove conversation lock"
        }
        onClose={() => setAuthModalConfig({ open: false, mode: "enable" })}
        onVerify={handleVerifyPin}
      />
    </>
  );
};
