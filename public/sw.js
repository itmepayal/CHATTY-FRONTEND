self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  try {
    const url = new URL(event.request.url);
    if (
      url.pathname.startsWith("/api/") ||
      url.pathname === "/api" ||
      url.pathname.startsWith("/socket.io/")
    ) {
      return;
    }
  } catch {
    return;
  }
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  try {
    const payload = event.data.json();
    const data = payload.data || {};
    const tag = payload.tag || data.collapseKey || `chatty-notif-${Date.now()}`;

    // Dismiss active ringing notification if the call ended or was answered elsewhere
    if (data.type === "call_ended" || data.type === "call_declined") {
      event.waitUntil(
        self.registration.getNotifications({ tag }).then((existing) => {
          for (const n of existing) n.close();
        }),
      );
      return;
    }

    const isE2EE = Boolean(data.isE2EE || data.e2ee || data.encrypted);
    const title = isE2EE ? (payload.title || "New message") : (payload.title || "Chatty");
    const body = isE2EE
      ? (payload.body || "You received a new encrypted message.")
      : (payload.body || "You have a new alert");

    const isCall = data.category === "call" || String(data.type || "").startsWith("call_incoming");
    let actions = [];
    if (data.reminderId) {
      actions = [
        { action: "snooze-10", title: "Snooze 10 min" },
        { action: "complete", title: "Complete" },
      ];
    } else if (isCall && data.callId) {
      actions = [
        { action: "call-answer", title: "Answer" },
        { action: "call-decline", title: "Decline" },
      ];
    } else if (data.notificationId) {
      actions = [{ action: "mark-read", title: "Mark read" }];
    }

    const options = {
      body,
      icon: "/chatty-favicon.png",
      badge: "/chatty-favicon.png",
      tag,
      data,
      renotify: Boolean(isCall || Number(data.groupedCount) > 1),
      requireInteraction: isCall || payload.priority === "critical" || payload.priority === "urgent",
      actions,
    };

    event.waitUntil(self.registration.showNotification(title, options));
  } catch {
    const text = event.data.text();
    event.waitUntil(
      self.registration.showNotification("Chatty", {
        body: text || "You have a new notification",
        icon: "/chatty-favicon.png",
      }),
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  if (data.reminderId && (event.action === "snooze-10" || event.action === "complete")) {
    const endpoint = event.action === "complete" ? "complete" : "snooze";
    const payload = event.action === "complete" ? {} : { preset: "10m" };
    event.waitUntil(
      fetch(`/api/v1/reminders/${encodeURIComponent(data.reminderId)}/${endpoint}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => {}),
    );
    return;
  }

  if (data.notificationId && event.action === "mark-read") {
    event.waitUntil(
      fetch(`/api/v1/notifications/${encodeURIComponent(data.notificationId)}/read`, {
        method: "PATCH",
        credentials: "include",
      }).catch(() => {}),
    );
    return;
  }

  if (data.notificationId) {
    fetch(`/api/v1/notifications/${encodeURIComponent(data.notificationId)}/opened`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  }

  let targetUrl = "/chat";
  const peerId = data.peerId || data.conversationId;

  if (peerId) {
    targetUrl = `/chat?user=${encodeURIComponent(peerId)}`;
  } else if (data.groupId) {
    targetUrl = `/chat?group=${encodeURIComponent(data.groupId)}`;
  } else if (data.callId) {
    targetUrl = `/chat?tab=calls&callId=${encodeURIComponent(data.callId)}&callAction=${encodeURIComponent(event.action || "open")}`;
  } else if (data.category === "contact" || data.requestId) {
    targetUrl = "/chat?tab=requests";
  } else if (data.storyId) {
    targetUrl = `/chat?storyId=${encodeURIComponent(data.storyId)}`;
  } else if (data.category === "security") {
    targetUrl = "/settings/security";
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url && "focus" in client) {
            client.postMessage({
              type: "CHATTY_NOTIFICATION_CLICK",
              action: event.action || "open",
              data,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      }),
  );
});
