import { AlertTriangle, Clock3, Lock, LockKeyhole, ShieldAlert } from "lucide-react";

/**
 * E2EENotice
 * Shared system encryption notice banner for both private (1:1) and group chats.
 *
 * Requirements:
 * 1. Single shared component and CSS classes for both private and group chats.
 * 2. Zero conditional styling based on chat type (isGroup / isPrivate / chatType).
 * 3. Exact layout metrics:
 *    - Container: display:flex; justify-content:center; width:100%; padding:12px 16px; box-sizing:border-box;
 *    - Notice box: max-width:520px; width:fit-content; margin:0 auto; padding:10px 16px; border-radius:12px; text-align:center; font-size:14px; line-height:1.4;
 * 4. Colors, icon, and text content are preserved.
 */
export const E2EENotice = ({
  onOpen,
  isGroup = false,
  status = "loading",
  text,
  className = "",
}) => {
  const Icon = status === "encrypted" ? LockKeyhole
    : status === "loading" || status === "pending" ? Clock3
      : status === "verification_required" || status === "error" ? ShieldAlert
        : status === "unencrypted" || status === "unavailable" ? AlertTriangle
          : Lock;
  const heading = isGroup ? "Group message security" : "Message security";
  const defaultText = status === "encrypted"
    ? isGroup
      ? "End-to-end encryption is active for this group. Verify members individually in group info. Tap to learn more."
      : "End-to-end encryption is active and this contact identity is verified. Tap to view security details."
    : status === "verification_required"
      ? "End-to-end encryption is active, but this contact identity is not verified. Compare the Safety Number before trusting it."
      : status === "pending"
        ? "Encryption keys are syncing or membership changes are pending. Message protection is not confirmed yet."
        : status === "loading"
          ? "Checking this conversation’s encryption status…"
          : status === "unencrypted"
            ? "End-to-end encryption is not enabled for this group."
            : status === "error"
              ? "Could not confirm encryption status. Try again later."
              : "Encryption is unavailable on this device or a required identity key is missing.";

  const messageText = text || defaultText;
  const tone = status === "encrypted" ? "success" : status === "loading" || status === "pending" || status === "verification_required" ? "warning" : "error";

  return (
    <div
      className="chat-e2ee-notice-container box-border flex w-full justify-center px-4 py-3"
      style={{
        display: "flex",
        justifyContent: "center",
        width: "100%",
        padding: "12px 16px",
        boxSizing: "border-box",
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        className={`chat-e2ee-notice-box w-fit max-w-[520px] mx-auto rounded-[12px] px-4 py-2.5 text-center text-[14px] leading-[1.4] border shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${tone === "success" ? "border-success/30 bg-success/10 text-base-content/80 hover:bg-success/15" : tone === "warning" ? "border-warning/30 bg-warning/15 text-base-content/80 hover:bg-warning/25" : "border-error/30 bg-error/10 text-base-content/80 hover:bg-error/15"} ${className}`}
        style={{
          maxWidth: "520px",
          width: "fit-content",
          margin: "0 auto",
          padding: "10px 16px",
          borderRadius: "12px",
          textAlign: "center",
          fontSize: "14px",
          lineHeight: "1.4",
        }}
      >
        <span className="block text-xs font-semibold mb-0.5">{heading}</span>
        <Icon className="mr-1 inline size-3.5 -translate-y-px" aria-hidden="true" />
        {messageText}
      </button>
    </div>
  );
};

export default E2EENotice;
