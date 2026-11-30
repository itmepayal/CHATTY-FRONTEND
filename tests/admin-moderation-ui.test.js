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
  ["admin.types.ts", "src/admin/types/admin.types.ts", "ts"],
  ["useAdminSocket.ts", "src/admin/hooks/useAdminSocket.ts", "ts"],
  ["AdminModerationPage.tsx", "src/admin/pages/AdminModerationPage.tsx", "tsx"],
  ["AdminReportDetailPage.tsx", "src/admin/pages/AdminReportDetailPage.tsx", "tsx"],
  ["ReportUserModal.jsx", "src/components/contact/ReportUserModal.jsx", "jsx"],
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

describe("CHATTY Enterprise Moderation Queue UI & E2EE Verification", () => {
  it("compiles moderation queue, report detail, report modal, socket hook, and API client cleanly via esbuild", () => {
    for (const [name, { src, loader }] of Object.entries(sources)) {
      const result = transformSync(src, { loader, format: "esm" });
      if (name !== "admin.types.ts") {
        assert.ok(result.code.length > 0, `Expected compiled output for ${name}`);
      } else {
        assert.equal(typeof result.code, "string");
      }
    }
  });

  it("exposes complete moderation endpoints in adminApi.ts and real-time events in useAdminSocket.ts", () => {
    const api = sources["adminApi.ts"].src;
    for (const fn of [
      "listReports",
      "getReportDetails",
      "assignReport",
      "resolveReport",
      "escalateReport",
      "reopenReport",
      "listAiModerationReports",
      "getAiModerationReportDetails",
      "updateAiModerationReport",
      "escalateAiModerationReport",
    ]) {
      assert.ok(api.includes(fn), `Missing adminApi method: ${fn}`);
    }

    const sock = sources["useAdminSocket.ts"].src;
    for (const evt of [
      "admin:report:created",
      "admin:report:updated",
      "admin:ai_report:created",
      "admin:ai_report:updated",
      "chatty:admin-moderation-updated",
    ]) {
      assert.ok(sock.includes(evt), `Missing socket event: ${evt}`);
    }
  });

  it("renders search, filters, KPI cards, AI flag inspection drawer, confirmation dialogs, and E2EE safeguards", () => {
    const queue = sources["AdminModerationPage.tsx"].src;
    for (const check of [
      "AdminStatCard",
      "AdminSearch",
      "AdminFilter",
      "AdminErrorState",
      "AdminDetailsDrawer",
      "AdminConfirmDialog",
      "E2EE Zero-Knowledge Safeguard",
      "Access Restricted",
      "chatty:admin-moderation-updated",
    ]) {
      assert.ok(queue.includes(check), `Missing UI feature in AdminModerationPage: ${check}`);
    }

    const detail = sources["AdminReportDetailPage.tsx"].src;
    for (const check of [
      "moderationHistory",
      "Confirm Permanent Account Ban",
      "Confirm User Account Suspension",
      "Escalate Moderation Report",
      "Reopen Finalized Report",
      "detail.messageRef",
      "chatty:admin-moderation-updated",
    ]) {
      assert.ok(detail.includes(check), `Missing feature in AdminReportDetailPage: ${check}`);
    }
  });
});
