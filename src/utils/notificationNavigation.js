import { useChatStore } from "../store/useChatStore.js";
import { useGroupStore } from "../store/useGroupStore.js";
import { useContactStore } from "../store/useContactStore.js";
import { useStoryStore } from "../store/useStoryStore.js";
import { useNotificationStore } from "../store/useNotificationStore.js";

/**
 * Navigates to the exact destination for any notification payload (click or cold-start deep link).
 * Deduplicates rapid repeated clicks cleanly and records notification open metrics.
 */
let lastNavKey = "";
let lastNavAt = 0;

export async function navigateForNotification(notif, { navigate, onClose } = {}) {
  if (!notif) return;

  const id = notif.id || notif._id;
  const data = notif.data || {};
  const category = notif.category || data.category;
  const type = notif.type || data.type || "";

  const navSig = `${id || ""}:${category || ""}:${data.peerId || data.groupId || data.callId || data.storyId || ""}`;
  const now = Date.now();
  if (navSig === lastNavKey && now - lastNavAt < 800) {
    return;
  }
  lastNavKey = navSig;
  lastNavAt = now;

  if (id) {
    useNotificationStore.getState().markNotificationOpened(id);
  }

  if (category === "message" || data.peerId || data.conversationId) {
    const targetPeerId = data.peerId || data.conversationId || notif.sender?.id || notif.sender?._id;
    if (type === "scheduled_message_sent" || type === "scheduled_message_failed") {
      if (data.groupId) {
        await useGroupStore.getState().selectGroup({ _id: data.groupId });
      } else if (targetPeerId) {
        useChatStore.getState().setSelectedUser(notif.sender || { _id: targetPeerId });
      }
      navigate?.("/chat");
    } else if (targetPeerId) {
      if (data.messageId) {
        try {
          sessionStorage.setItem("chatty:jump-to-message", String(data.messageId));
        } catch {
          void 0;
        }
      }
      useChatStore.getState().setSelectedUser(notif.sender || { _id: targetPeerId });
      navigate?.("/chat");
    }
    onClose?.();
    return;
  }

  if (category === "group" || data.groupId) {
    if (data.messageId) {
      try {
        sessionStorage.setItem("chatty:jump-to-message", String(data.messageId));
      } catch {
        void 0;
      }
      useGroupStore.getState().setJumpToMessageId?.(String(data.messageId));
    }
    if (data.groupId) {
      await useGroupStore.getState().selectGroup({ _id: data.groupId });
    }
    navigate?.("/chat");
    onClose?.();
    return;
  }

  if (category === "story" || data.storyId) {
    const storyStore = useStoryStore.getState();
    if (data.storyId && storyStore.openMyStoryViewer) {
      storyStore.openMyStoryViewer(data.storyId);
    } else if (storyStore.openViewer) {
      storyStore.openViewer(0, 0);
    }
    navigate?.("/chat");
    onClose?.();
    return;
  }

  if (category === "contact" || data.requestId) {
    try {
      useContactStore.getState().fetchPendingRequests?.();
      useContactStore.getState().fetchContacts?.();
    } catch {
      void 0;
    }
    navigate?.("/chat?tab=requests");
    onClose?.();
    return;
  }

  if (category === "call" || data.callId) {
    navigate?.(`/chat?tab=calls${data.callId ? `&callId=${encodeURIComponent(data.callId)}` : ""}`);
    onClose?.();
    return;
  }

  if (category === "security") {
    navigate?.("/settings/security");
    onClose?.();
    return;
  }

  navigate?.("/chat");
  onClose?.();
}

export function getDateGroupLabel(isoDate) {
  if (!isoDate) return "Earlier";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "Earlier";

  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startTarget) / 86_400_000);

  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays <= 7) return "This Week";
  return "Earlier";
}

export function groupNotificationsByDate(list = []) {
  const groups = [];
  const byLabel = new Map();
  for (const item of list) {
    const label = getDateGroupLabel(item.createdAt);
    if (!byLabel.has(label)) {
      const bucket = { label, items: [] };
      byLabel.set(label, bucket);
      groups.push(bucket);
    }
    byLabel.get(label).items.push(item);
  }
  return groups;
}
