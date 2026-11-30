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
    const title = payload.title || "Chatty";
    const options = {
      body: payload.body || "You have a new alert",
      icon: "/chatty-favicon.png",
      badge: "/chatty-favicon.png",
      tag: payload.tag || `chatty-notif-${Date.now()}`,
      data: payload.data || {},
      renotify: false,
      actions: payload.data?.reminderId
        ? [
            { action: "snooze-10", title: "Snooze 10 min" },
            { action: "complete", title: "Complete" },
          ]
        : [],
    };

    event.waitUntil(self.registration.showNotification(title, options));
  } catch {
    const text = event.data.text();
    event.waitUntil(
      self.registration.showNotification("Chatty", {
        body: text || "You have a new message",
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
    event.waitUntil(fetch(`/api/v1/reminders/${encodeURIComponent(data.reminderId)}/${endpoint}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {}));
    return;
  }
  let targetUrl = "/";

  if (data.peerId) {
    targetUrl = `/?user=${encodeURIComponent(data.peerId)}`;
  } else if (data.groupId) {
    targetUrl = `/?group=${encodeURIComponent(data.groupId)}`;
  } else if (data.callId) {
    targetUrl = "/?tab=calls";
  } else if (data.requestId) {
    targetUrl = "/?tab=requests";
  } else if (data.category === "security") {
    targetUrl = "/profile";
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url && "focus" in client) {
            client.postMessage({
              type: "CHATTY_NOTIFICATION_CLICK",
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
