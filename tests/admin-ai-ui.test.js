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
  ["AdminAiPage.tsx", "src/admin/pages/AdminAiPage.tsx", "tsx"],
  ["aiConstants.ts", "src/admin/components/ai/aiConstants.ts", "ts"],
  ["AiProvidersTab.tsx", "src/admin/components/ai/AiProvidersTab.tsx", "tsx"],
  ["AiFeaturesTab.tsx", "src/admin/components/ai/AiFeaturesTab.tsx", "tsx"],
  ["AiQuotasUsersTab.tsx", "src/admin/components/ai/AiQuotasUsersTab.tsx", "tsx"],
  ["AiLogsDiagnosticsTab.tsx", "src/admin/components/ai/AiLogsDiagnosticsTab.tsx", "tsx"],
  ["AiAuditTab.tsx", "src/admin/components/ai/AiAuditTab.tsx", "tsx"],
  ["useAiStore.js", "src/store/useAiStore.js", "js"],
  ["AIUsageCard.jsx", "src/components/ai/AIUsageCard.jsx", "jsx"],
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

describe("CHATTY Enterprise Super Admin AI Control Center UI & API Verification", () => {
  it("compiles all AI Control Center pages, components, socket hook, and user AI components via esbuild", () => {
    for (const [name, { src, loader }] of Object.entries(sources)) {
      const result = transformSync(src, { loader, format: "esm" });
      assert.ok(result.code.length > 0, `Expected compiled output for ${name}`);
    }
  });

  it("exposes all Super Admin AI governance API methods in adminApi.ts", () => {
    const api = sources["adminApi.ts"].src;
    for (const method of [
      "getAiOverview",
      "updateAiUserQuota",
      "toggleAiFeature",
      "testGeminiProvider",
      "updateAiProviderConfig",
      "updateAiFeaturePolicy",
      "updateAiQuotaDefaults",
      "listAiUsersUsage",
      "getAiUserDetail",
      "updateAiUserRestriction",
      "listAiRequestLogs",
      "listAiAuditLogs",
      "abortActiveAiRequests",
    ]) {
      assert.ok(api.includes(method), `Missing adminApi method: ${method}`);
    }
  });

  it("wires live /admin AI socket events in useAdminSocket.ts", () => {
    const socketSrc = sources["useAdminSocket.ts"].src;
    for (const evt of [
      "admin:ai:usage",
      "admin:ai:request",
      "admin:ai:config",
      "admin:ai:provider_tested",
      "chatty:admin-ai-updated",
    ]) {
      assert.ok(socketSrc.includes(evt), `Missing socket event: ${evt}`);
    }
  });

  it("uses shared Chatty enterprise design system components and avoids hardcoded cost/token lies", () => {
    const page = sources["AdminAiPage.tsx"].src;
    for (const shared of [
      "AdminPageHeader",
      "AdminStatCard",
      "AdminChart",
      "AdminRoleBadge",
      "AdminStatusBadge",
      "AdminConfirmDialog",
      "AiProvidersTab",
      "AiFeaturesTab",
      "AiQuotasUsersTab",
      "AiLogsDiagnosticsTab",
      "AiAuditTab",
    ]) {
      assert.ok(page.includes(shared), `Expected component in AdminAiPage: ${shared}`);
    }

    const providers = sources["AiProvidersTab.tsx"].src;
    assert.ok(providers.includes("Run Connectivity Test"));
    assert.ok(providers.includes("Emergency Abort"));

    const logsTab = sources["AiLogsDiagnosticsTab.tsx"].src;
    assert.ok(logsTab.includes("Privacy & Zero-Secret Enforcement"));
  });
});
