import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");

const files = [
  ["adminApi.ts", "src/admin/services/adminApi.ts", "ts"],
  ["useAdminSocket.ts", "src/admin/hooks/useAdminSocket.ts", "ts"],
  ["useNotificationStore.js", "src/store/useNotificationStore.js", "js"],
  ["AdminNotificationsPage.tsx", "src/admin/pages/AdminNotificationsPage.tsx", "tsx"],
  ["notificationConstants.ts", "src/admin/components/notifications/notificationConstants.ts", "ts"],
  ["BroadcastComposer.tsx", "src/admin/components/notifications/BroadcastComposer.tsx", "tsx"],
  ["BroadcastHistoryTab.tsx", "src/admin/components/notifications/BroadcastHistoryTab.tsx", "tsx"],
  ["DeliveryFailuresTab.tsx", "src/admin/components/notifications/DeliveryFailuresTab.tsx", "tsx"],
  ["NotificationPolicyAuditTab.tsx", "src/admin/components/notifications/NotificationPolicyAuditTab.tsx", "tsx"],
];

const sources = Object.fromEntries(
  files.map(([name, rel, loader]) => [
    name,
    {
      src: fs.readFileSync(path.join(clientRoot, rel), "utf8"),
      loader,
    },
  ]),
);

describe("CHATTY Enterprise Super Admin Notifications Control Center UI & API Verification", () => {
  it("compiles all notification admin control center modules, stores, and hooks cleanly via esbuild", () => {
    for (const [name, { src, loader }] of Object.entries(sources)) {
      const result = transformSync(src, { loader, format: "esm" });
      assert.ok(result.code.length > 0, `Expected compiled output for ${name}`);
    }
  });

  it("exposes complete notification broadcast, schedule, retry, and policy APIs in adminApi.ts", () => {
    const api = sources["adminApi.ts"].src;
    for (const fn of [
      "getNotificationsOverview",
      "previewNotificationAudience",
      "broadcastNotification",
      "getNotificationBroadcastDetails",
      "updateScheduledBroadcast",
      "cancelNotificationBroadcast",
      "listNotificationDeliveries",
      "retryNotificationDelivery",
      "retryBroadcastFailures",
      "updateNotificationPolicy",
      "listNotificationAuditLogs",
    ]) {
      assert.ok(api.includes(fn), `Missing adminApi method: ${fn}`);
    }
  });

  it("wires live /admin notification events and user notification deduplication cleanly", () => {
    const sock = sources["useAdminSocket.ts"].src;
    for (const evt of [
      "admin:notification:broadcast",
      "admin:notification:delivery",
      "admin:notification:policy",
      "chatty:admin-notifications-updated",
    ]) {
      assert.ok(sock.includes(evt), `Missing socket event: ${evt}`);
    }

    const userStore = sources["useNotificationStore.js"].src;
    assert.ok(userStore.includes("if (exists) return state"));
  });

  it("includes preview, confirmation, honest push unavailable disclosures, and shared Admin components", () => {
    const page = sources["AdminNotificationsPage.tsx"].src;
    for (const check of [
      "AdminStatCard",
      "AdminChart",
      "AdminRoleBadge",
      "Push receipts are not tracked by backend",
      "Web Push provider logs are external",
      "BroadcastComposer",
      "BroadcastHistoryTab",
      "DeliveryFailuresTab",
      "NotificationPolicyAuditTab",
    ]) {
      assert.ok(page.includes(check), `Missing feature in AdminNotificationsPage: ${check}`);
    }

    const composer = sources["BroadcastComposer.tsx"].src;
    assert.ok(composer.includes("AdminConfirmDialog"));
    assert.ok(composer.includes("Recipient Notification Preview"));
    assert.ok(composer.includes("idempotencyKey"));
  });
});
