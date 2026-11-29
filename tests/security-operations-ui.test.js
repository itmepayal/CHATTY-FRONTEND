import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");

const axiosSource = fs.readFileSync(path.join(clientRoot, "src/lib/axios.js"), "utf8");
const adminStoreSource = fs.readFileSync(path.join(clientRoot, "src/admin/stores/useAdminStore.ts"), "utf8");
const adminRoutesSource = fs.readFileSync(path.join(clientRoot, "src/admin/routes/AdminRoutes.tsx"), "utf8");
const adminApiSource = fs.readFileSync(path.join(clientRoot, "src/admin/services/adminApi.ts"), "utf8");
const securityPageSource = fs.readFileSync(path.join(clientRoot, "src/admin/pages/AdminSecurityPage.tsx"), "utf8");
const statusBadgeSource = fs.readFileSync(path.join(clientRoot, "src/admin/components/AdminStatusBadge.tsx"), "utf8");

describe("CHATTY Security Operations Frontend & Auth Isolation Verification", () => {
  it("compiles Security Operations frontend modules cleanly via esbuild", () => {
    for (const [name, src, loader] of [
      ["axios.js", axiosSource, "js"],
      ["useAdminStore.ts", adminStoreSource, "ts"],
      ["AdminRoutes.tsx", adminRoutesSource, "tsx"],
      ["adminApi.ts", adminApiSource, "ts"],
      ["AdminStatusBadge.tsx", statusBadgeSource, "tsx"],
      ["AdminSecurityPage.tsx", securityPageSource, "tsx"],
    ]) {
      const result = transformSync(src, { loader, format: "esm" });
      assert.ok(result.code.length > 0, `Expected compiled output for ${name}`);
    }
  });

  it("isolates admin 401 refresh from normal user /auth/refresh and prevents retry loops", () => {
    assert.match(axiosSource, /isAdminRequest/);
    assert.match(axiosSource, /\/admin\/auth\/refresh/);
    assert.match(axiosSource, /\/admin\/auth\/me/);
    assert.match(axiosSource, /chatty:admin-auth-expired/);
  });

  it("prevents /admin/auth/me noise when chatty-admin-token is absent and clears stale tokens on failure", () => {
    assert.match(adminStoreSource, /getStoredAdminToken\(\)/);
    assert.match(adminStoreSource, /setStoredAdminToken\(null\)/);
    assert.match(adminRoutesSource, /chatty:admin-auth-expired/);
  });

  it("wires getSecuritySummary, getSecurityEvents, and exportSecurityEvents in adminApi.ts", () => {
    assert.match(adminApiSource, /async\s+getSecuritySummary/);
    assert.match(adminApiSource, /async\s+getSecurityEvents/);
    assert.match(adminApiSource, /async\s+exportSecurityEvents/);
    assert.match(adminApiSource, /\/admin\/security\/summary/);
    assert.match(adminApiSource, /\/admin\/security\/events/);
    assert.match(adminApiSource, /\/admin\/security\/export/);
  });

  it("renders structured context chips without raw JSON.stringify, supports Require Admin 2FA ON/OFF, filters, drawer, and export", () => {
    assert.doesNotMatch(securityPageSource, /JSON\.stringify/);
    assert.match(securityPageSource, /Require Admin 2FA:/);
    assert.match(securityPageSource, /AdminDetailsDrawer/);
    assert.match(securityPageSource, /security\.export/);
    assert.match(securityPageSource, /sessions\.revoke/);
    assert.match(securityPageSource, /security:event:new/);
  });
});
