import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");

const adminApiSource = fs.readFileSync(path.join(clientRoot, "src/admin/services/adminApi.ts"), "utf8");
const statusBadgeSource = fs.readFileSync(path.join(clientRoot, "src/admin/components/AdminStatusBadge.tsx"), "utf8");
const healthPageSource = fs.readFileSync(path.join(clientRoot, "src/admin/pages/AdminSystemHealthPage.tsx"), "utf8");

describe("CHATTY System Health Frontend UI & API Verification", () => {
  it("compiles AdminSystemHealthPage.tsx, AdminStatusBadge.tsx, and adminApi.ts cleanly via esbuild", () => {
    for (const [name, src, loader] of [
      ["adminApi.ts", adminApiSource, "ts"],
      ["AdminStatusBadge.tsx", statusBadgeSource, "tsx"],
      ["AdminSystemHealthPage.tsx", healthPageSource, "tsx"],
    ]) {
      const result = transformSync(src, { loader, format: "esm" });
      assert.ok(result.code.length > 0, `Expected compiled output for ${name}`);
    }
  });

  it("exposes getSystemHealth, probeSystemHealth, getSystemHealthHistory, and getSystemHealthIncidents with AbortSignal support", () => {
    assert.match(adminApiSource, /async\s+getSystemHealth\s*\(signal\?:\s*AbortSignal\)/);
    assert.match(adminApiSource, /async\s+probeSystemHealth\s*\(signal\?:\s*AbortSignal\)/);
    assert.match(adminApiSource, /async\s+getSystemHealthHistory\s*\(signal\?:\s*AbortSignal\)/);
    assert.match(adminApiSource, /async\s+getSystemHealthIncidents\s*\(signal\?:\s*AbortSignal\)/);
    assert.match(adminApiSource, /\/admin\/system\/health\/probe/);
    assert.match(adminApiSource, /\/admin\/system\/health\/history/);
    assert.match(adminApiSource, /\/admin\/system\/health\/incidents/);
  });

  it("supports down, not_configured, degraded, and healthy status badges in AdminStatusBadge.tsx", () => {
    assert.match(statusBadgeSource, /healthy:/);
    assert.match(statusBadgeSource, /degraded:/);
    assert.match(statusBadgeSource, /down:/);
    assert.match(statusBadgeSource, /not_configured:/);
  });

  it("implements AbortController, stale-response request sequence guard, 429 handling, and real-time socket listeners", () => {
    assert.match(healthPageSource, /new AbortController\(\)/);
    assert.match(healthPageSource, /requestSeqRef/);
    assert.match(healthPageSource, /429/);
    assert.match(healthPageSource, /system:health:heartbeat/);
    assert.match(healthPageSource, /system:health:status-changed/);
    assert.match(healthPageSource, /Probe Now/);
    assert.match(healthPageSource, /Sparkline/);
    assert.match(healthPageSource, /Incidents &amp; Status Transitions/);
  });

  it("does not display sensitive hostnames, process PIDs, or secret tokens in the UI", () => {
    assert.doesNotMatch(healthPageSource, /process\.pid/);
    assert.doesNotMatch(healthPageSource, /hostname/);
    assert.doesNotMatch(healthPageSource, /RESEND_API_KEY.*process\.env/);
  });
});
