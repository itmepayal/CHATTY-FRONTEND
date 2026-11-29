import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");

const auditPageSource = fs.readFileSync(path.join(clientRoot, "src/admin/pages/AdminAuditLogsPage.tsx"), "utf8");
const adminApiSource = fs.readFileSync(path.join(clientRoot, "src/admin/services/adminApi.ts"), "utf8");
const statusBadgeSource = fs.readFileSync(path.join(clientRoot, "src/admin/components/AdminStatusBadge.tsx"), "utf8");

describe("CHATTY Audit Logs Frontend Verification", () => {
  it("compiles AdminAuditLogsPage.tsx cleanly via esbuild", () => {
    const result = transformSync(auditPageSource, { loader: "tsx", format: "esm" });
    assert.ok(result.code.length > 0);
  });

  it("uses AbortController, requestSeqRef, dynamic availableTargetTypes, and filter-aware audit:log:new", () => {
    assert.match(auditPageSource, /new AbortController\(\)/);
    assert.match(auditPageSource, /requestSeqRef/);
    assert.match(auditPageSource, /availableTargetTypes/);
    assert.match(auditPageSource, /audit:log:new/);
    assert.match(auditPageSource, /matchesActiveAuditFilters/);
    assert.match(auditPageSource, /AdminDetailsDrawer/);
    assert.match(auditPageSource, /audit\.export/);
    assert.doesNotMatch(auditPageSource, /JSON\.stringify/);
  });

  it("supports denied status badge and exportAuditLogs API method", () => {
    assert.match(statusBadgeSource, /denied:/);
    assert.match(adminApiSource, /async\s+exportAuditLogs/);
    assert.match(adminApiSource, /\/admin\/audit-logs\/export/);
  });
});
