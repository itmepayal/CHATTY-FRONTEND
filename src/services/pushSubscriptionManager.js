import { axiosInstance } from "../lib/axios.js";
import { getDeviceId } from "../lib/e2ee/e2eeDevice.js";
import { getBrowserDeviceId } from "../lib/appLockStorage.js";

const SESSION_REGISTERED_ENDPOINT_KEY = "chatty_push_registered_endpoint";

const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
};

export const detectWebPlatform = () => {
  if (typeof navigator === "undefined") return "web";
  const ua = navigator.userAgent || "";
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
    ? "mobile_browser"
    : "web";
};

const resolveClientDeviceId = () => {
  try {
    return getDeviceId() || getBrowserDeviceId() || null;
  } catch {
    return null;
  }
};

export const isWebPushSupported = () =>
  typeof window !== "undefined" &&
  typeof navigator !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

export async function ensureWebPushSubscribed({
  requestPermissionIfNeeded = false,
  forceRefresh = false,
} = {}) {
  if (!isWebPushSupported()) {
    return { subscribed: false, reason: "unsupported" };
  }

  let permission = window.Notification.permission;
  if (permission === "default" && requestPermissionIfNeeded) {
    try {
      permission = await window.Notification.requestPermission();
    } catch {
      permission = window.Notification.permission;
    }
  }
  if (permission !== "granted") {
    return { subscribed: false, reason: `permission_${permission}` };
  }

  try {
    const cfgRes = await axiosInstance.get("/notifications/push/vapid-public-key");
    const vapidKey =
      cfgRes?.data?.data?.vapidPublicKey || cfgRes?.data?.data?.publicKey;
    if (!vapidKey) {
      return { subscribed: false, reason: "vapid_not_configured" };
    }

    const registration = await navigator.serviceWorker.ready;
    if (!registration?.pushManager) {
      return { subscribed: false, reason: "push_manager_unavailable" };
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }

    const json = typeof subscription.toJSON === "function" ? subscription.toJSON() : subscription;
    if (!json?.endpoint || !json?.keys?.p256dh || !json?.keys?.auth) {
      return { subscribed: false, reason: "invalid_browser_subscription" };
    }

    const deviceId = resolveClientDeviceId();
    const cacheVal = `${deviceId || ""}:${json.endpoint}`;
    if (!forceRefresh) {
      try {
        if (sessionStorage.getItem(SESSION_REGISTERED_ENDPOINT_KEY) === cacheVal) {
          return { subscribed: true, cached: true, endpoint: json.endpoint };
        }
      } catch {
        void 0;
      }
    }

    await axiosInstance.post("/settings/notifications/push-endpoint", {
      provider: "web_push",
      platform: detectWebPlatform(),
      deviceId: deviceId || undefined,
      userAgent: navigator.userAgent || "",
      subscription: {
        endpoint: json.endpoint,
        keys: json.keys,
      },
    });

    try {
      sessionStorage.setItem(SESSION_REGISTERED_ENDPOINT_KEY, cacheVal);
    } catch {
      void 0;
    }

    return { subscribed: true, endpoint: json.endpoint };
  } catch (err) {
    console.warn("[WebPush] Auto-subscribe failed:", err?.message || err);
    return { subscribed: false, reason: err?.message || "subscribe_failed" };
  }
}

export async function unregisterWebPushSubscription() {
  try {
    sessionStorage.removeItem(SESSION_REGISTERED_ENDPOINT_KEY);
  } catch {
    void 0;
  }
  if (!isWebPushSupported()) return { removed: false };

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration?.pushManager?.getSubscription();
    const deviceId = resolveClientDeviceId();
    const endpoint = subscription?.endpoint || null;

    if (endpoint || deviceId) {
      await axiosInstance
        .delete("/settings/notifications/push-endpoint", {
          data: {
            ...(endpoint ? { endpoint } : {}),
            ...(deviceId ? { deviceId } : {}),
            reason: "user_logout",
          },
        })
        .catch(() => {});
    }
    if (subscription) {
      await subscription.unsubscribe().catch(() => {});
    }
    return { removed: true };
  } catch {
    return { removed: false };
  }
}
